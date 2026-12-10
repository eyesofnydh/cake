import * as THREE from "three";
import { byId, CONFIG } from "./config.js";

// A repeating crumb texture modulates the sponge colour on the exposed faces.
export function crumbTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff8eb";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 37;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6800; i++) {
    const x = random() * 256, y = random() * 256;
    const size = .35 + random() ** 3 * 2.65;
    ctx.fillStyle = `rgba(81,52,29,${.1 + random() * .48})`;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * .67, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.35, 1.35);
  return texture;
}

export function buildSlice(design, crumb, icing) {
  const group = new THREE.Group();
  const flavour = byId(CONFIG.flavours, design.flavourId);
  const filling = byId(CONFIG.fillings, design.fillingId);
  const frosting = byId(CONFIG.frostings, design.frostingId);
  const sponge = new THREE.MeshStandardMaterial({ color: flavour.hex, map: crumb, bumpMap: crumb, bumpScale: .024, roughness: .95 });
  const cream = new THREE.MeshStandardMaterial({ color: filling.hex, roughness: .43 });
  const coat = new THREE.MeshStandardMaterial({ color: frosting.hex, roughness: .68, bumpMap: icing, bumpScale: .012 });
  const radius = 2.05, opening = .43, tip = -1.04;
  const wedge = new THREE.Shape();
  wedge.moveTo(tip, 0);
  wedge.lineTo(tip + radius * Math.cos(opening), -radius * Math.sin(opening));
  wedge.absarc(tip, 0, radius, -opening, opening, false);
  wedge.closePath();
  let height = .04;
  function addLayer(shape, depth, y, material) {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 36 });
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const hasFilling = filling.id !== "none";
  for (let i = 0; i < (hasFilling ? 3 : 1); i++) {
    const depth = hasFilling ? .29 : .93;
    addLayer(wedge, depth, height, sponge);
    height += depth;
    if (hasFilling && i < 2) {
      addLayer(wedge, .085, height, cream);
      height += .085;
    }
  }
  const rim = new THREE.Shape();
  rim.absarc(tip, 0, radius + .045, -opening, opening, false);
  rim.absarc(tip, 0, radius - .005, opening, -opening, true);
  rim.closePath();
  addLayer(rim, height + .045, .04, coat);
  addLayer(wedge, .085, height, coat);
  // A continuous piped rosette spirals up from the broad end of the wedge.
  const piping = new THREE.MeshStandardMaterial({
    color: byId(CONFIG.frostings, design.pipingId)?.hex || frosting.hex, roughness: .72, bumpMap: icing, bumpScale: .006,
  });
  const swirl = Array.from({ length: 62 }, (_, i) => {
    const t = i / 61, angle = t * Math.PI * 4.3;
    const r = .156 * (1 - t);
    return new THREE.Vector3(.56 + Math.cos(angle) * r, height + .115 + t * .147, Math.sin(angle) * r);
  });
  const rosette = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swirl), 64, .045, 9, false), piping);
  rosette.castShadow = true;
  group.add(rosette);
  if (design.finishId === "drip") {
    const chocolate = new THREE.MeshStandardMaterial({ color: 0x44211c, roughness: .29 });
    addLayer(wedge, .026, height + .084, chocolate);
    for (let i = 0; i < 5; i++) {
      const angle = -.32 + i * .16;
      const length = .09 + .14 * (1 + Math.sin(i * 2)) / 2;
      const drop = new THREE.Mesh(new THREE.CapsuleGeometry(.037, length, 4, 10), chocolate);
      drop.position.set(tip + (radius + .045) * Math.cos(angle), height + .04 - length / 2, -radius * Math.sin(angle));
      group.add(drop);
    }
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.31, .1, 80), new THREE.MeshStandardMaterial({ color: 0xfff1d8, roughness: .26 }));
  plate.position.y = -.01;
  plate.receiveShadow = plate.castShadow = true;
  group.add(plate);
  group.rotation.y = -.18;
  group.position.y = .06;
  return group;
}
