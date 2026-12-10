// ============================================================================
// Cake Plus — 3D cake engine (Three.js).
//
// Builds a believable procedural cake (round or heart) with named frosting,
// finishes (smooth / ribbed / chocolate drip), toggleable decorations kept as
// reusable groups, and a live message plaque. Provides a custom horizontal-only
// orbit (so vertical swipes still scroll the page), rotate buttons, keyboard
// control, a reset view, a gentle one-time intro turn, reduced-motion support,
// and render pausing when idle or offscreen.
//
// Rendering is deliberately separable from catalog/ordering logic: if WebGL is
// unavailable or a build fails, onFail() fires and the page shows a still + text.
// ============================================================================

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CONFIG, byId } from "./config.js";
import { buildSlice, crumbTexture } from "./slice3d.js";

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

// Size → geometry dimensions (world units). Two-tier stacks two rounds.
const SIZE_GEO = {
  s6: { radius: 1.05, height: 0.78, tiers: 1 },
  s8: { radius: 1.3, height: 0.92, tiers: 1 },
  s10: { radius: 1.6, height: 1.02, tiers: 1 },
  tier2: { radius: 1.55, height: 1.9, tiers: 2 },
};

export function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

export class CakeViewer {
  /**
   * @param {HTMLElement} container
   * @param {object} opts { interactive, intro, onReady, onFail }
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this.ok = false;
    this.running = false;
    this.needsRender = true;
    this.azimuth = -0.5;         // current camera angle around the cake
    this.targetAzimuth = -0.5;   // where it is easing toward
    this.introDone = motionPreference.matches;
    this.view = "whole";
    this.zoom = 1;
    this.spinning = false;
    this.lastFrame = 0;
    this.tweens = [];
    this.design = null;
    this.disposed = false;
    this._drag = null;
  }

  init() {
    if (!webglAvailable()) { this.opts.onFail?.("WebGL unavailable"); return false; }
    try {
      this._setup();
      this.ok = true;
      this._observe();
      this._bindInput();
      this.opts.onReady?.();
      return true;
    } catch (err) {
      console.error("[cake3d] setup failed", err);
      this.opts.onFail?.(String(err));
      return false;
    }
  }

  _setup() {
    const { clientWidth: w, clientHeight: h } = this.container;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w || 400, h || 400);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.container.appendChild(renderer.domElement);
    renderer.domElement.classList.add("cake-canvas");
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // Soft studio environment for believable PBR highlights.
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const aspect = (w || 400) / (h || 400);
    const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 100);
    this.camera = camera;
    this.camDist = 6.4;
    this.camHeight = 2.95;
    this.target = new THREE.Vector3(0, 0.75, 0);

    // Key + fill + hemisphere — soft, warm studio feel.
    const key = new THREE.DirectionalLight(0xfff4e8, 2.2);
    key.position.set(2.4, 7, 3.1);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1; key.shadow.camera.far = 20;
    key.shadow.camera.left = -4; key.shadow.camera.right = 4;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005; key.shadow.radius = 6;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
    fill.position.set(-4, 2.5, 2);
    scene.add(fill);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c7b8, 0.55));

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.045 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = shadowCanvas.height = 128;
    const shadowCtx = shadowCanvas.getContext("2d");
    const gradient = shadowCtx.createRadialGradient(64,64,4,64,64,64);
    gradient.addColorStop(0,"rgba(83,42,36,.29)");
    gradient.addColorStop(.45,"rgba(83,42,36,.14)");
    gradient.addColorStop(1,"rgba(83,42,36,0)");
    shadowCtx.fillStyle = gradient;
    shadowCtx.fillRect(0,0,128,128);
    this.contactTexture = new THREE.CanvasTexture(shadowCanvas);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(3.8,3.1), new THREE.MeshBasicMaterial({
      map: this.contactTexture, transparent: true, depthWrite: false, toneMapped: false,
    }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(-.13,.002,-.08);
    scene.add(contact);

    // Fine spatula marks catch the light without changing the frosting colour.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const ripple = Math.sin(y * .7 + Math.sin(x * Math.PI / 64) * 2);
        const value = 128 + ripple * 16 + (Math.random() - .5) * 30;
        const offset = (y * 128 + x) * 4;
        pixels.data.set([value, value, value, 255], offset);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    this.icingTexture = new THREE.CanvasTexture(canvas);
    this.icingTexture.wrapS = this.icingTexture.wrapT = THREE.RepeatWrapping;
    this.icingTexture.repeat.set(4, 2);

    // Root group that holds the whole cake (we rotate the CAMERA, not this, so
    // decorations/shadows stay put — but keep a pivot for convenience).
    this.cakeRoot = new THREE.Group();
    this.cakeRoot.position.y = .54;
    scene.add(this.cakeRoot);

    this._positionCamera();
  }

  // ---- Build / rebuild the cake from a design --------------------------------

  setDesign(design) {
    if (!this.ok) return;
    const previous = this.design;
    this.design = design;
    if (!previous || ["shape", "sizeId", "finishId"].some((key) => previous[key] !== design[key])) {
      this.tweens.length = 0;
      this._rebuildCake(design);
    } else {
      if (previous.frostingId !== design.frostingId || previous.pipingId !== design.pipingId) this._updateFrosting(design.frostingId);
      if (JSON.stringify(previous.decorations) !== JSON.stringify(design.decorations)) this._syncDecorations(design);
      if (previous.message !== design.message) this._updateMessage(design);
    }
    if (this.view === "slice") this._showSlice();
    this.renderOnce();
  }

  setView(mode) {
    this.view = mode === "slice" ? "slice" : "whole";
    this.cakeRoot.visible = this.view === "whole";
    if (this.slice) this.slice.visible = this.view === "slice";
    if (this.view === "slice") this._showSlice();
    else this.target.y = this.cakeRoot.position.y + this.topY * .58;
    this.renderer.domElement.setAttribute("aria-label", this.view === "slice"
      ? "3D slice showing the selected sponge, filling and frosting. Use arrow keys to rotate."
      : "3D cake design. Use arrow keys to rotate.");
    this.renderOnce();
  }

  setZoom(value) {
    this.zoom = Math.max(.8, Math.min(1.4, value));
    this.renderOnce();
  }

  _showSlice() {
    const key = [this.design.flavourId, this.design.fillingId, this.design.frostingId, this.design.pipingId, this.design.finishId].join("/");
    if (key !== this.sliceKey) {
      if (this.slice) { this._clearGroup(this.slice); this.scene.remove(this.slice); }
      this.crumb ||= crumbTexture();
      this.slice = buildSlice(this.design, this.crumb, this.icingTexture);
      this.scene.add(this.slice);
      this.sliceKey = key;
    }
    this.slice.visible = true;
    this.target.y = .68;
  }

  _rebuildCake(design) {
    // Dispose previous cake contents.
    this.plaque?.material.map?.dispose();
    this._clearGroup(this.cakeRoot);

    const geo = SIZE_GEO[design.sizeId] || SIZE_GEO.s8;
    const frosting = byId(CONFIG.frostings, design.frostingId);
    this.frostingColor = new THREE.Color(frosting?.hex || "#D98BA0");

    this.frostingMat = new THREE.MeshStandardMaterial({
      color: this.frostingColor.clone(), roughness: 0.78,
      bumpMap: this.icingTexture, bumpScale: 0.009,
    });
    this.pipingMat = this.frostingMat.clone();
    this.pipingMat.color.set(byId(CONFIG.frostings, design.pipingId)?.hex || frosting.hex);
    this.heartPoints = null;
    const porcelain = new THREE.MeshStandardMaterial({ color: 0xffebde, roughness: .29 });
    const edge = geo.radius + .22;
    const profile = [
      [.001, -.32], [.55, -.32], [.6, -.285], [.58, -.25], [.34, -.22],
      [.23, -.14], [.21, -.06], [.3, 0], [edge - .06, .04],
      [edge, .07], [edge, .105], [edge - .04, .14], [.001, .14],
    ].map(([r, y]) => new THREE.Vector2(r, y < 0 ? y * .54 / .32 : y));
    const plate = new THREE.Mesh(new THREE.LatheGeometry(profile, 80), porcelain);
    plate.castShadow = plate.receiveShadow = true;
    this.cakeRoot.add(plate);

    this.topY = 0;
    this.topRadius = geo.radius;

    if (design.shape === "heart") {
      this._buildHeart(geo, 0.14);
    } else {
      this._buildRoundTiers(geo, 0.14);
    }

    // Finish (ribbed piping / chocolate drip) applied to the top tier.
    this._applyFinish(design);

    // Decoration groups (reusable, toggled by visibility).
    this.decoGroups = {};
    this._syncDecorations(design);

    // Message plaque.
    this.plaque = null;
    this._updateMessage(design);

    this.target.set(0, this.cakeRoot.position.y + this.topY * .58, 0);
  }

  _buildRoundTiers(geo, baseY) {
    const tierH = geo.height / geo.tiers;
    let y = baseY;
    this.tiers = [];
    for (let t = 0; t < geo.tiers; t++) {
      const r = geo.radius * (t === 0 ? 1 : 0.72);
      const mesh = this._latheCake(r, tierH, 0.12);
      mesh.position.y = y;
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.cakeRoot.add(mesh);
      this.tiers.push(mesh);
      this._pipeBorder(r - .035, y + .015, .072);
      if (this.design.finishId !== "drip") this._pipeBorder(r - .09, y + tierH - .02, .118);
      y += tierH;
      this.topRadius = r;
    }
    this.topY = y;
  }

  _pipeBorder(radius, y, size) {
    // A fluted piping tip leaves spiral ridges in each buttercream shell.
    const profile = [[.02,0], [.8,.08], [1,.35], [.87,.65], [.54,.91], [.15,1.12], [.015,1.25]];
    const geo = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r * size,h * size)), 48);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i) / size;
      const radiusScale = 1 + .17 * Math.cos(8 * (Math.atan2(z,x) + h * .6));
      pos.setXYZ(i, x * radiusScale + .28 * size * h * h, pos.getY(i), z * radiusScale);
    }
    geo.computeVertexNormals();
    const count = Math.round(Math.PI * radius / size);
    const shells = new THREE.InstancedMesh(geo, this.pipingMat, count);
    const shell = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = i / count * Math.PI * 2;
      shell.position.copy(this._rimPoint(i / count, radius, y));
      shell.rotation.y = -angle;
      shell.updateMatrix();
      shells.setMatrixAt(i, shell.matrix);
    }
    shells.castShadow = shells.receiveShadow = true;
    this.cakeRoot.add(shells);
  }

  _latheCake(radius, height, edge) {
    // Profile from bottom-centre up the side, around a rounded top edge, to the top-centre.
    const pts = [];
    pts.push(new THREE.Vector2(0.001, 0));
    pts.push(new THREE.Vector2(radius, 0.02));
    // Extra side rings hold the cylindrical normals between the rounded edges.
    for (let i = 1; i < 28; i++) {
      const t = i / 28;
      pts.push(new THREE.Vector2(radius + .0035 * Math.sin(t * 54), .035 + (height - edge - .04) * t));
    }
    const seg = 8;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - edge + Math.cos(a) * edge, height - edge + Math.sin(a) * edge));
    }
    pts.push(new THREE.Vector2(0.001, height));
    const g = new THREE.LatheGeometry(pts, 96);
    return new THREE.Mesh(g, this.frostingMat);
  }

  _buildHeart(geo, baseY) {
    const s = geo.radius * 0.95;
    const shape = new THREE.Shape();
    // Heart curve (pointing down), centred roughly at origin.
    shape.moveTo(0, -0.9 * s);
    shape.bezierCurveTo(0.0, -0.4 * s, 0.9 * s, -0.2 * s, 0.9 * s, 0.35 * s);
    shape.bezierCurveTo(0.9 * s, 0.8 * s, 0.45 * s, 0.95 * s, 0, 0.55 * s);
    shape.bezierCurveTo(-0.45 * s, 0.95 * s, -0.9 * s, 0.8 * s, -0.9 * s, 0.35 * s);
    shape.bezierCurveTo(-0.9 * s, -0.2 * s, 0.0, -0.4 * s, 0, -0.9 * s);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: geo.height, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 4, curveSegments: 48,
    });
    g.rotateX(-Math.PI / 2);     // extrude along Y (up)
    g.computeBoundingBox();
    const bb = g.boundingBox;
    g.translate(-(bb.max.x + bb.min.x) / 2, 0, -(bb.max.z + bb.min.z) / 2);
    const mesh = new THREE.Mesh(g, this.frostingMat);
    mesh.position.y = baseY;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.cakeRoot.add(mesh);
    this.tiers = [mesh];
    this.topY = baseY + geo.height + .095;
    this.topRadius = s;
    this.heartPoints = shape.getSpacedPoints(192).slice(0, -1).map((p) => new THREE.Vector2(
      (p.x - (bb.max.x + bb.min.x) / 2) / s, (-p.y - (bb.max.z + bb.min.z) / 2) / s));
    this._pipeBorder(s + .05, baseY, .07);
    if (this.design.finishId !== "drip") this._pipeBorder(s - .01, this.topY - .02, .105);
  }

  _rimPoint(t, radius, height) {
    if (this.heartPoints) {
      const points = this.heartPoints;
      const u = ((t % 1 + 1) % 1) * points.length;
      const i = Math.floor(u);
      const point = points[i].clone().lerp(points[(i + 1) % points.length], u - i);
      if (radius > this.topRadius) {
        // Extrusion bevels extend along the edge normal, including in the cleft.
        const tangent = points[(i + 1) % points.length].clone().sub(points[(i + points.length - 1) % points.length]).normalize();
        const extra = radius - this.topRadius;
        return new THREE.Vector3(point.x * this.topRadius - tangent.y * extra, height, point.y * this.topRadius + tangent.x * extra);
      }
      return new THREE.Vector3(point.x * radius, height, point.y * radius);
    }
    const a = t * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * radius, height, Math.sin(a) * radius);
  }

  _applyFinish(design) {
    const finish = design.finishId;
    if (finish === "smooth") return;
    const r = this.topRadius + (this.heartPoints ? .108 : .006);
    const top = this.topY - (this.heartPoints ? .095 : .045);
    const bottom = .14;
    if (design.sizeId === "tier2") {
      const mid = bottom + SIZE_GEO.tier2.height / 2;
      this._finishTier(finish, SIZE_GEO.tier2.radius + .006, mid - .045, bottom);
      this._finishTier(finish, r, top, mid);
    } else this._finishTier(finish, r, top, bottom);
  }

  _finishTier(finish, r, top, bottom) {
    const height = top - bottom;
    const group = new THREE.Group();
    this.cakeRoot.add(group);
    const band = (radius, yAt, thickness, material) => {
      const points = Array.from({ length: 144 }, (_, i) => this._rimPoint(i / 144, radius, yAt(i / 144)));
      const path = new THREE.CatmullRomCurve3(points, true);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 256, thickness, 10, true), material);
      tube.castShadow = true;
      group.add(tube);
    };
    if (finish === "ribbed") {
      for (let i = 1; i <= 8; i++) band(r, () => bottom + height * i / 9, .026, this.frostingMat);
    } else if (finish === "vintage") {
      for (let row = 0; row < 3; row++) {
        band(r, (t) => top - height * (.12 + row * .042 + .27 * Math.abs(Math.sin(t * Math.PI * 8))), row === 1 ? .024 : .017, this.pipingMat);
      }
      const pearl = new THREE.SphereGeometry(.041, 12, 8);
      for (let i = 0; i < 8; i++) {
        const knot = new THREE.Mesh(pearl, this.pipingMat);
        knot.scale.set(1,1.36,1);
        knot.position.copy(this._rimPoint(i / 8, r + .005, top - height * .125));
        group.add(knot);
      }
    } else if (finish === "drip") {
      const chocolate = new THREE.MeshStandardMaterial({ color: 0x44211c, roughness: .27 });
      band(r, () => top, .058, chocolate);
      for (let i = 0; i < 25; i++) {
        const length = (.08 + .2 * (1 + Math.sin(i * 4.2)) / 2) * height;
        const drop = new THREE.Mesh(new THREE.CapsuleGeometry(.04 + .012 * Math.cos(i), length, 4, 10), chocolate);
        drop.position.copy(this._rimPoint(i / 25, r, top - length / 2));
        drop.castShadow = true;
        group.add(drop);
      }
    }
  }

  // ---- Decorations (reusable groups toggled by visibility) -------------------

  _buildDecoration(id) {
    const g = new THREE.Group();
    g.userData.id = id;
    if (id === "cherries") {
      const fruit = new THREE.MeshPhysicalMaterial({ color: 0x96132c, roughness: .27, clearcoat: .45 });
      const stem = new THREE.MeshStandardMaterial({ color: 0x5b4c26, roughness: .7 });
      const cherryBody = new THREE.SphereGeometry(.14, 24, 16);
      const stemPath = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,.095,0), new THREE.Vector3(.025,.29,.015), new THREE.Vector3(.13,.38,.045));
      const stemGeo = new THREE.TubeGeometry(stemPath, 12, .009, 6, false);
      for (let i = 0; i < 7; i++) {
        const cherry = new THREE.Group();
        const body = new THREE.Mesh(cherryBody, fruit);
        body.scale.set(1,.91,1);
        body.castShadow = true;
        cherry.add(body, new THREE.Mesh(stemGeo, stem));
        cherry.rotation.y = i * 2.4;
        g.add(cherry);
      }
    } else if (id === "flowers") {
      const white = new THREE.MeshStandardMaterial({ color: 0xffeee0, roughness: .76 });
      const pollen = new THREE.MeshStandardMaterial({ color: 0xeab04c, roughness: .85 });
      const petal = new THREE.SphereGeometry(1, 12, 8);
      for (let i = 0; i < 7; i++) {
        const flower = new THREE.Group();
        for (let j = 0; j < 8; j++) {
          const angle = j * Math.PI / 4;
          const lobe = new THREE.Mesh(petal, white);
          lobe.position.set(Math.sin(angle) * .095, .01, Math.cos(angle) * .095);
          lobe.rotation.y = angle;
          lobe.scale.set(.04, .026, .091);
          flower.add(lobe);
        }
        const centre = new THREE.Mesh(petal, pollen);
        centre.position.y = .042;
        centre.scale.set(.057,.038,.057);
        flower.add(centre);
        flower.rotation.y = i;
        g.add(flower);
      }
    } else if (id === "berries") {
      const fruitMat = new THREE.MeshStandardMaterial({ color: 0xa31c35, roughness: .57 });
      const drupelet = new THREE.SphereGeometry(.037, 8, 6);
      const bead = new THREE.Object3D();
      for (let i = 0; i < 9; i++) {
        const fruit = new THREE.InstancedMesh(drupelet, fruitMat, 56);
        fruit.castShadow = true;
        for (let j = 0; j < fruit.count; j++) {
          const v = (j + .5) / fruit.count;
          const latitude = Math.acos(1 - 2 * v);
          const angle = j * 2.399963;
          const radius = .099 * Math.sin(latitude) * (.75 + v * .4);
          bead.position.set(radius * Math.cos(angle), .14 * Math.cos(latitude), radius * Math.sin(angle));
          bead.updateMatrix();
          fruit.setMatrixAt(j, bead.matrix);
        }
        fruit.rotation.z = Math.sin(i * 2) * .25;
        g.add(fruit);
      }
    } else if (id === "pearls") {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.15, metalness: 0.5 });
      for (let i = 0; i < 40; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), mat);
        p.castShadow = true;
        g.add(p);
      }
    } else if (id === "sprinkles") {
      const colors = [0xef6f6c, 0xf6c445, 0x6cc3c0, 0xc08adf, 0xffffff];
      for (let i = 0; i < 60; i++) {
        const m = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4 });
        const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.09, 2, 6), m);
        s.castShadow = true;
        g.add(s);
      }
    } else if (id === "candles") {
      const stick = new THREE.MeshStandardMaterial({ color: 0xf2d6e0, roughness: 0.5 });
      const flame = new THREE.MeshStandardMaterial({ color: 0xffb648, emissive: 0xff7a00, emissiveIntensity: 1.1, roughness: 0.3 });
      for (let i = 0; i < 5; i++) {
        const c = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12), stick);
        body.position.y = 0.25; body.castShadow = true;
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 10), flame);
        fl.position.y = 0.57;
        c.add(body, fl);
        g.add(c);
      }
    } else if (id === "topper") {
      const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.95 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 16, 48), gold);
      ring.rotation.x = Math.PI / 2.1;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10), gold);
      stem.position.y = -0.2;
      const star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), gold);
      star.position.y = 0.0;
      ring.castShadow = star.castShadow = true;
      g.add(ring, stem, star);
    }
    return g;
  }

  _syncDecorations(design) {
    if (!this.decoGroups) return;
    for (const group of Object.values(this.decoGroups)) group.visible = false;
    for (const choice of design.decorations) {
      if (!this.decoGroups[choice.id]) {
        this.decoGroups[choice.id] = this._buildDecoration(choice.id);
        this.cakeRoot.add(this.decoGroups[choice.id]);
      }
      const group = this.decoGroups[choice.id];
      group.visible = true;
      if (group.userData.placement !== choice.placement) {
        this._placeDecoration(choice.id, group, choice.placement);
        group.userData.placement = choice.placement;
      }
    }
  }

  _placeDecoration(id, g, placement) {
    const top = this.topY, r = this.topRadius;
    const children = g.children;
    const ring = (count, radius, y, jitter = 0) => {
      for (let i = 0; i < children.length; i++) {
        children[i].position.copy(this._rimPoint(i / count, radius, y + Math.sin(i) * jitter));
      }
    };
    const sidePoint = (t, y) => {
      const isLowerTier = this.design.sizeId === "tier2" && y < .14 + SIZE_GEO.tier2.height / 2;
      const radius = isLowerTier ? SIZE_GEO.tier2.radius : r;
      return this._rimPoint(t, radius + (this.heartPoints ? .11 : .018), y);
    };
    if (id === "cherries" || id === "flowers") {
      const lift = id === "cherries" ? .145 : .045;
      children.forEach((item, i) => {
        const t = placement === "rim" ? i / children.length : .4 + i * .044;
        const radius = placement === "rim" ? r - .13 : r * (.52 + (i % 2) * .21);
        item.position.copy(this._rimPoint(t, radius, top + lift));
      });
    } else if (id === "berries") {
      if (placement === "rim") ring(children.length, r - 0.12, top + 0.08, 0.02);
      else children.forEach((fruit, i) => {
        const angle = Math.PI + i * .28;
        const radius = r * (.64 + (i % 2) * .16);
        fruit.position.copy(this._rimPoint(angle / (Math.PI * 2), radius, top + .115));
      });
    } else if (id === "pearls") {
      if (placement === "side") children.forEach((c, i) => {
        const t = i / children.length;
        c.position.copy(sidePoint(t * 3, .25 + t * (top - .4)));
      });
      else ring(children.length, r - .05, top + .05);
    } else if (id === "sprinkles") {
      children.forEach((c) => {
        const t = Math.random();
        const position = placement === "top"
          ? this._rimPoint(t, Math.sqrt(Math.random()) * (r - .15), top + .035)
          : sidePoint(t, .25 + Math.random() * (top - .4));
        c.position.copy(position);
        c.rotation.set(Math.random(), Math.random(), Math.random());
      });
    } else if (id === "candles") {
      ring(children.length, r * .45, top);
    } else if (id === "topper") {
      g.position.set(0, top + 0.55, 0);
    }
    if (id !== "topper") g.position.set(0, 0, 0);
  }

  // ---- Message plaque --------------------------------------------------------

  _updateMessage(design) {
    const text = (design.message || "").trim();
    if (this.plaque) { this.cakeRoot.remove(this.plaque); this.plaque.material.map?.dispose(); this.plaque.material.dispose(); this.plaque.geometry.dispose(); this.plaque = null; }
    if (!text) return;

    const cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 512;
    const ctx = cv.getContext("2d");
    // Plaque background (chocolate disc).
    ctx.fillStyle = "#3a241b";
    roundRect(ctx, 20, 120, 984, 272, 60); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 6;
    roundRect(ctx, 20, 120, 984, 272, 60); ctx.stroke();
    ctx.fillStyle = "#f6ead7";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let fs = 150;
    ctx.font = `${fs}px "DM Serif Text", Georgia, serif`;
    while (ctx.measureText(text).width > 900 && fs > 48) { fs -= 6; ctx.font = `${fs}px "DM Serif Text", Georgia, serif`; }
    ctx.fillText(text, 512, 256);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5 });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), mat);
    // Rest it on the cake top, tilted up slightly, clear of a topper.
    plane.position.set(0, this.topY + 0.02, this.topRadius * 0.15);
    plane.rotation.x = -Math.PI / 2 + 0.18;
    this.plaque = plane;
    this.cakeRoot.add(plane);
  }

  // ---- Frosting colour blend -------------------------------------------------

  _updateFrosting(frostingId) {
    const frosting = byId(CONFIG.frostings, frostingId);
    if (!frosting || !this.frostingMat) return;
    const to = new THREE.Color(frosting.hex);
    const from = this.frostingMat.color.clone();
    this.frostingColor = to.clone();
    const accent = new THREE.Color(byId(CONFIG.frostings, this.design.pipingId)?.hex || frosting.hex);
    const previousAccent = this.pipingMat.color.clone();
    this.tweens.length = 0;
    const dur = motionPreference.matches ? 1 : 210;
    const start = performance.now();
    const tween = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const c = from.clone().lerp(to, t);
      this.frostingMat.color.copy(c);
      this.pipingMat.color.lerpColors(previousAccent, accent, t);
      this.needsRender = true;
      return t < 1;
    };
    this.tweens.push(tween);
    this._kick();
  }

  // ---- Camera / orbit --------------------------------------------------------

  _positionCamera() {
    const distance = (this.view === "slice" ? 4.9 : this.camDist) / (this.zoom * Math.min(1, this.camera.aspect));
    const x = Math.sin(this.azimuth) * distance;
    const z = Math.cos(this.azimuth) * distance;
    this.camera.position.set(x, this.camHeight, z);
    this.camera.lookAt(this.target);
  }

  setSpinning(enabled) {
    this.spinning = enabled;
    this.opts.spinButton?.setAttribute("aria-pressed", String(enabled));
    if (enabled) {
      this.lastFrame = performance.now();
      this._kick();
    }
  }

  rotateBy(delta) {
    this.setSpinning(false);
    this.targetAzimuth += delta;
    this.introDone = true;
    this._kick();
  }
  resetView() { this.setSpinning(false); this.targetAzimuth = -0.5; this.introDone = true; this._kick(); }

  startIntro() {
    if (motionPreference.matches || this.introDone) return;
    this.introDone = true;
    this.targetAzimuth = this.azimuth + 0.9; // one gentle partial turn
    this._kick();
  }

  _bindInput() {
    const el = this.renderer.domElement;
    el.style.touchAction = "pan-y"; // keep vertical scroll on touch
    this.opts.spinButton?.addEventListener("click", () => this.setSpinning(!this.spinning));
    const onDown = (e) => {
      this.setSpinning(false);
      this.introDone = true;
      this._drag = { x: (e.touches ? e.touches[0].clientX : e.clientX), az: this.targetAzimuth };
    };
    const onMove = (e) => {
      if (!this._drag) return;
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      this.targetAzimuth = this._drag.az + (cx - this._drag.x) * 0.01;
      this._kick();
    };
    const onUp = () => { this._drag = null; };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    this._input = { onDown, onMove, onUp, el };

    // Keyboard: the canvas is focusable for accessibility.
    el.tabIndex = 0;
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "Interactive 3D preview of your cake. Use the left and right arrow keys to rotate.");
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { this.rotateBy(-0.25); e.preventDefault(); }
      else if (e.key === "ArrowRight") { this.rotateBy(0.25); e.preventDefault(); }
    });
  }

  // ---- Render loop (on-demand; pauses when idle/offscreen) --------------------

  _observe() {
    this.visible = true;
    if ("IntersectionObserver" in window) {
      this._io = new IntersectionObserver((entries) => {
        this.visible = entries[0].isIntersecting;
        if (this.visible) this._kick();
      }, { threshold: 0.05 });
      this._io.observe(this.container);
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this._kick(); });
    this._sizeObserver = new ResizeObserver(() => this._resize());
    this._sizeObserver.observe(this.container);
  }

  _resize() {
    if (!this.ok) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
    this._kick();
  }

  _kick() {
    if (!this.running && this.ok) { this.running = true; this._loop(); }
  }

  _loop = () => {
    if (this.disposed || !this.ok) { this.running = false; return; }
    const now = performance.now();

    if (this.spinning) {
      this.targetAzimuth += Math.min(now - this.lastFrame, 40) * .00032;
      this.lastFrame = now;
    }
    // Ease button and pointer turns toward the target.
    const diff = this.targetAzimuth - this.azimuth;
    if (Math.abs(diff) > 0.0005) { this.azimuth += diff * (motionPreference.matches ? 1 : .12); this.needsRender = true; }
    else this.azimuth = this.targetAzimuth;
    this._positionCamera();

    // Run colour/other tweens.
    this.tweens = this.tweens.filter((t) => t(now));

    const animating = this.spinning || Math.abs(this.targetAzimuth - this.azimuth) > 0.0005 || this.tweens.length > 0;

    if ((this.needsRender || animating) && this.visible && !document.hidden) {
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;
    }

    // Keep running only while there is something to do and we're on screen.
    if ((animating || this.needsRender) && this.visible && !document.hidden) {
      requestAnimationFrame(this._loop);
    } else {
      this.running = false;
    }
  };

  renderOnce() { this.needsRender = true; this._kick(); }

  _clearGroup(group) {
    if (!group) return;
    const geometries = new Set(), materials = new Set();
    group.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        const items = Array.isArray(object.material) ? object.material : [object.material];
        items.forEach((material) => materials.add(material));
      }
      if (object.isInstancedMesh) object.dispose();
    });
    group.clear();
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    this._io?.disconnect();
    this._sizeObserver?.disconnect();
    this.icingTexture?.dispose();
    this.crumb?.dispose();
    this.contactTexture?.dispose();
    if (this._input) {
      window.removeEventListener("pointermove", this._input.onMove);
      window.removeEventListener("pointerup", this._input.onUp);
    }
    this._clearGroup(this.scene);
    this.renderer?.dispose();
    this.renderer?.domElement?.remove();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
