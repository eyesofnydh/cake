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
    key.position.set(3.5, 6, 4);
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
      new THREE.ShadowMaterial({ opacity: 0.15 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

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
    this.cakeRoot.position.y = .32;
    scene.add(this.cakeRoot);

    this._positionCamera();
  }

  // ---- Build / rebuild the cake from a design --------------------------------

  setDesign(design) {
    if (!this.ok) return;
    const prevShape = this.design?.shape;
    const prevSize = this.design?.sizeId;
    const prevFinish = this.design?.finishId;
    const geometryChanged = !this.design || prevShape !== design.shape || prevSize !== design.sizeId || prevFinish !== design.finishId;
    this.design = design;

    if (geometryChanged) {
      this._rebuildCake(design);
    } else {
      this._updateFrosting(design.frostingId);
      this._syncDecorations(design);
      this._updateMessage(design);
    }
    this.needsRender = true;
    this._kick();
  }

  _rebuildCake(design) {
    // Dispose previous cake contents.
    this._clearGroup(this.cakeRoot);

    const geo = SIZE_GEO[design.sizeId] || SIZE_GEO.s8;
    const frosting = byId(CONFIG.frostings, design.frostingId);
    this.frostingColor = new THREE.Color(frosting?.hex || "#D98BA0");

    this.frostingMat = new THREE.MeshStandardMaterial({
      color: this.frostingColor.clone(), roughness: 0.78,
      bumpMap: this.icingTexture, bumpScale: 0.009,
    });
    this.ribMat = null;
    const porcelain = new THREE.MeshStandardMaterial({ color: 0xffebde, roughness: .29 });
    const edge = geo.radius + .22;
    const profile = [
      [.001, -.32], [.55, -.32], [.6, -.285], [.58, -.25], [.34, -.22],
      [.23, -.14], [.21, -.06], [.3, 0], [edge - .06, .04],
      [edge, .07], [edge, .105], [edge - .04, .14], [.001, .14],
    ].map(([r, y]) => new THREE.Vector2(r, y));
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
    CONFIG.decorations.forEach((d) => {
      const g = this._buildDecoration(d.id);
      g.visible = false;
      this.cakeRoot.add(g);
      this.decoGroups[d.id] = g;
    });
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
    const shells = new THREE.InstancedMesh(geo, this.frostingMat, count);
    const shell = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = i / count * Math.PI * 2;
      shell.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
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
    pts.push(new THREE.Vector2(radius, height - edge));
    const seg = 8;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - edge + Math.cos(a) * edge, height - edge + Math.sin(a) * edge));
    }
    pts.push(new THREE.Vector2(0.001, height));
    const g = new THREE.LatheGeometry(pts, 72);
    g.computeVertexNormals();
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
    this.topY = baseY + geo.height;
    this.topRadius = geo.radius * 0.8;
  }

  _applyFinish(design) {
    if (this.finishGroup) { this._clearGroup(this.finishGroup); this.cakeRoot.remove(this.finishGroup); }
    this.finishGroup = new THREE.Group();
    this.cakeRoot.add(this.finishGroup);

    if (design.shape !== "round") return; // ribbing/drip authored for round geometry

    if (design.finishId === "ribbed") {
      const n = 48, r = this.topRadius + 0.02;
      const ribMat = new THREE.MeshStandardMaterial({ color: this.frostingColor.clone(), roughness: 0.55 });
      this.ribMat = ribMat;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, this.topY - 0.18, 4, 8), ribMat);
        rib.position.set(Math.cos(a) * r, (this.topY) / 2 + 0.07, Math.sin(a) * r);
        rib.castShadow = true;
        this.finishGroup.add(rib);
      }
    } else if (design.finishId === "drip") {
      const n = 26, r = this.topRadius;
      const dripMat = new THREE.MeshStandardMaterial({ color: 0x3a241b, roughness: 0.25, metalness: 0.05 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
        const len = 0.18 + Math.random() * 0.33;
        const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, len, 4, 8), dripMat);
        drip.position.set(Math.cos(a) * r, this.topY - len / 2, Math.sin(a) * r);
        drip.castShadow = true;
        this.finishGroup.add(drip);
      }
      // Glossy collar at the top rim.
      const collar = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 12, 72), dripMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = this.topY - 0.02;
      this.finishGroup.add(collar);
    }
  }

  // ---- Decorations (reusable groups toggled by visibility) -------------------

  _buildDecoration(id) {
    const g = new THREE.Group();
    g.userData.id = id;
    if (id === "berries") {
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
    const active = new Set(design.decorations.map((d) => d.id));
    Object.entries(this.decoGroups).forEach(([id, g]) => {
      const chosen = design.decorations.find((d) => d.id === id);
      g.visible = active.has(id);
      if (g.visible) this._placeDecoration(id, g, chosen.placement);
    });
  }

  _placeDecoration(id, g, placement) {
    const top = this.topY, r = this.topRadius;
    const children = g.children;
    const ring = (count, radius, y, jitter = 0) => {
      for (let i = 0; i < children.length; i++) {
        const a = (i / count) * Math.PI * 2;
        children[i].position.set(Math.cos(a) * radius, y + (Math.random() - 0.5) * jitter, Math.sin(a) * radius);
      }
    };
    if (id === "berries") {
      if (placement === "rim") ring(children.length, r - 0.12, top + 0.08, 0.02);
      else children.forEach((fruit, i) => {
        const angle = Math.PI + i * .28;
        const radius = r * (.64 + (i % 2) * .16);
        fruit.position.set(Math.cos(angle) * radius, top + .115, Math.sin(angle) * radius);
      });
    } else if (id === "pearls") {
      if (placement === "side") children.forEach((c, i) => { const a = (i / children.length) * Math.PI * 2 * 3; const y = 0.25 + (i / children.length) * (top - 0.4); c.position.set(Math.cos(a) * (r + 0.02), y, Math.sin(a) * (r + 0.02)); });
      else ring(children.length, r - 0.05, top + 0.05, 0);
    } else if (id === "sprinkles") {
      if (placement === "top") children.forEach((c) => { const a = Math.random() * Math.PI * 2; const rr = Math.random() * (r - 0.15); c.position.set(Math.cos(a) * rr, top + 0.04, Math.sin(a) * rr); c.rotation.set(Math.random(), Math.random(), Math.random()); });
      else children.forEach((c) => { const a = Math.random() * Math.PI * 2; const y = 0.25 + Math.random() * (top - 0.4); c.position.set(Math.cos(a) * (r + 0.01), y, Math.sin(a) * (r + 0.01)); c.rotation.set(Math.random(), Math.random(), Math.random()); });
    } else if (id === "candles") {
      children.forEach((c, i) => { const a = (i / children.length) * Math.PI * 2; const rr = r * 0.45; c.position.set(Math.cos(a) * rr, top, Math.sin(a) * rr); });
    } else if (id === "topper") {
      g.position.set(0, top + 0.55, 0);
    }
    if (id !== "topper") g.position.set(0, 0, 0);
  }

  // ---- Message plaque --------------------------------------------------------

  _updateMessage(design) {
    const text = (design.message || "").trim();
    if (this.plaque) { this.cakeRoot.remove(this.plaque); this.plaque.material.map?.dispose(); this.plaque.geometry.dispose(); this.plaque = null; }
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
    const dur = motionPreference.matches ? 1 : 210;
    const start = performance.now();
    const tween = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const c = from.clone().lerp(to, t);
      this.frostingMat.color.copy(c);
      if (this.ribMat) this.ribMat.color.copy(c);
      this.needsRender = true;
      return t < 1;
    };
    this.tweens.push(tween);
    this._kick();
  }

  // ---- Camera / orbit --------------------------------------------------------

  _positionCamera() {
    const distance = this.camDist / Math.min(1, this.camera.aspect);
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
    for (let i = group.children.length - 1; i >= 0; i--) {
      const c = group.children[i];
      c.traverse?.((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.()); });
      group.remove(c);
    }
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    this._io?.disconnect();
    this._sizeObserver?.disconnect();
    this.icingTexture?.dispose();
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
