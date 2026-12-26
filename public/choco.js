import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(800, 600);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#eadfe6");
scene.add(new THREE.HemisphereLight("#ffffff", "#8a6a55", 1.8));
for (const [x, y, z, power] of [[-3, 5, 4, 2], [3, -5, 2, 1.2]]) {
  const light = new THREE.DirectionalLight("#ffffff", power);
  light.position.set(x, y, z);
  scene.add(light);
}
const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 100);
const model = new THREE.Group();
scene.add(model);

function add(geometry, color, x = 0, y = 0, z = 0) {
  const material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.4 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  model.add(mesh);
}

function rect(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  return s;
}

const slab = (shape, depth) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4, curveSegments: 32 })
    .rotateX(-Math.PI / 2)
    .translate(0, -depth / 2, 0);

function build({ shape, color, topping }) {
  model.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
  model.clear();
  let top = 0.35;

  if (shape === "bar") {
    add(slab(rect(3.3, 2.2), 0.2), color);
    for (const x of [-1.1, 0, 1.1])
      for (const z of [-0.55, 0.55]) add(slab(rect(0.85, 0.85), 0.15), color, x, 0.25, z);
    top = 0.43;
  } else if (shape === "square") {
    add(slab(rect(2.1, 2.1), 0.6), color);
    add(slab(rect(1.5, 1.5), 0.1), color, 0, 0.42, 0);
    top = 0.57;
  } else if (shape === "truffle") {
    add(new THREE.SphereGeometry(1.2, 48, 32, 0, Math.PI * 2, 0, Math.PI / 2), color, 0, -0.5, 0);
    add(new THREE.CircleGeometry(1.2, 48).rotateX(Math.PI / 2), color, 0, -0.5, 0);
  } else if (shape === "heart") {
    const h = new THREE.Shape();
    h.moveTo(0, -1.3);
    h.bezierCurveTo(-2.1, 0, -1.4, 1.7, 0, 0.7);
    h.bezierCurveTo(1.4, 1.7, 2.1, 0, 0, -1.3);
    add(slab(h, 0.5), color);
  } else {
    add(new THREE.CylinderGeometry(1.3, 1.38, 0.4, 48), color);
    add(new THREE.TorusGeometry(0.95, 0.08, 16, 48).rotateX(Math.PI / 2), color, 0, 0.2, 0);
    top = 0.2;
  }

  if (!topping) return;
  for (const [x, z] of [[0, 0], [0.5, 0.3], [-0.5, 0.25], [0.2, -0.5], [-0.3, -0.4], [0.55, -0.2], [-0.1, 0.5]]) {
    const y = shape === "truffle" ? Math.sqrt(1.44 - x * x - z * z) - 0.5 : top;
    add(new THREE.DodecahedronGeometry(0.14), topping, x, y + 0.05, z);
  }
}

const views = { angle: [4, 4.5, 6], top: [0, 8, 0.01], side: [0, 0.2, 8], bottom: [0, -8, 0.01] };
const cache = new Map();

export function photo(product, view = "angle") {
  const key = product.id + view;
  if (!cache.has(key)) {
    build(product);
    camera.position.set(...views[view]);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    cache.set(key, renderer.domElement.toDataURL("image/jpeg", 0.9));
  }
  return cache.get(key);
}