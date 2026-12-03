import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

/* ============================================================================
 * Visor 3D — Calle Santutxu 37, 5º E (Bilbao)
 * Unidades en centímetros. Planta original: X ∈ [84.5, 959.5], Z ∈ [89, 1157.5],
 * altura libre 253 cm. Se recentra en el origen (X=0, Z=0) con suelo en Y=0.
 * ==========================================================================*/

const EYE_HEIGHT = 165;          // altura de ojos en modo paseo (cm)
const CEILING = 253;             // altura libre (cm)

// --- Escena / cámara / renderer ---------------------------------------------
const appEl = document.getElementById('app');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e7e4dc');

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 15000);
camera.position.set(720, 680, 760);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
appEl.appendChild(renderer.domElement);

// --- Controles de órbita ------------------------------------------------------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 120;
controls.maxDistance = 5000;
controls.maxPolarAngle = Math.PI / 2 + 0.06;
controls.target.set(0, 110, 0);
controls.update();

// --- Grupos de escena --------------------------------------------------------
const modelGroup = new THREE.Group();      // geometría cargada (recentrada)
const labelsGroup = new THREE.Group();     // sprites de etiquetas
labelsGroup.visible = false;               // ocultas por defecto
const furnitureGroup = new THREE.Group();  // mobiliario esquemático
const measureGroup = new THREE.Group();    // regla de medición
const doorsGroup = new THREE.Group();      // puertas blancas
scene.add(modelGroup, labelsGroup, furnitureGroup, measureGroup, doorsGroup);

// Suelo base exterior para recibir sombras
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(4000, 4000),
  new THREE.MeshStandardMaterial({ color: '#cfc9bc', roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -2;
ground.receiveShadow = true;
scene.add(ground);

// --- Iluminación ------------------------------------------------------------
const hemi = new THREE.HemisphereLight('#fff6e8', '#b0a899', 0.85);
scene.add(hemi);

const sunNE = new THREE.DirectionalLight('#fff2dd', 2.6);   // sol desde el Noreste (balcón, -Z)
sunNE.position.set(220, 700, -620);
sunNE.castShadow = true;
sunNE.shadow.mapSize.set(2048, 2048);
sunNE.shadow.camera.left = -750;
sunNE.shadow.camera.right = 750;
sunNE.shadow.camera.top = 750;
sunNE.shadow.camera.bottom = -750;
sunNE.shadow.camera.near = 10;
sunNE.shadow.camera.far = 2500;
sunNE.shadow.bias = -0.00025;
scene.add(sunNE);
scene.add(sunNE.target);

const sunSE = new THREE.DirectionalLight('#e9ecff', 1.1);   // relleno desde patio Sureste (+Z)
sunSE.position.set(560, 640, 640);
scene.add(sunSE);
scene.add(sunSE.target);

// --- Utilidades --------------------------------------------------------------
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Madera roble/elondo satinado con veta procedural
function woodTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b8874f'; ctx.fillRect(0, 0, w, h);
    const tones = ['#b8874f', '#c08a52', '#b37f48', '#c68e56'];
    const planks = 4, ph = h / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(0, i * ph, w, ph);
      for (let g = 0; g < 70; g++) {
        const x = Math.random() * w, y = i * ph + Math.random() * ph;
        const len = 70 + Math.random() * 220;
        ctx.strokeStyle = 'rgba(90,55,25,' + (0.05 + Math.random() * 0.13) + ')';
        ctx.lineWidth = 0.6 + Math.random() * 1.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + len * 0.3, y + (Math.random() * 7 - 3.5), x + len * 0.6, y + (Math.random() * 7 - 3.5), x + len, y + (Math.random() * 7 - 3.5));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(60,35,15,0.55)'; ctx.fillRect(0, i * ph, w, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, i * ph + 2, w, 1);
    }
  });
}

// Baldosa cerámica gris claro mate con junta sutil
function tileTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c9c9c9'; ctx.fillRect(0, 0, w, h);
    const tiles = 2, s = w / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const v = 196 + Math.floor(Math.random() * 18);
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
      }
    }
    ctx.strokeStyle = 'rgba(120,120,120,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke();
    }
  });
}

// Gres exterior antideslizante gris piedra
function stoneTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b6b4af'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = 150 + Math.floor(Math.random() * 70);
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.12 + Math.random() * 0.2) + ')';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
    ctx.strokeStyle = 'rgba(90,90,90,0.25)'; ctx.lineWidth = 3;
    const g = 128;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(i * g, 0); ctx.lineTo(i * g, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * g); ctx.lineTo(w, i * g); ctx.stroke();
    }
  });
}

// Materiales
const woodTex = woodTexture(); woodTex.repeat.set(1 / 80, 1 / 80);
const tileTex = tileTexture(); tileTex.repeat.set(1 / 60, 1 / 60);
const stoneTex = stoneTexture(); stoneTex.repeat.set(1 / 40, 1 / 40);

const MATERIALS = {
  'Suelo_Tarima_Vivienda': new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42, metalness: 0.05 }),
  'Suelo_Bano':           new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.9, metalness: 0.0 }),
  'Suelo_Cocina':         new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.9, metalness: 0.0 }),
  'Suelo_Balcon_NE':      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 1.0, metalness: 0.0 }),
  'Muros_Exteriores':     new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.85, metalness: 0.0 }),
  'Tabiques_Interiores':  new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.85, metalness: 0.0 }),
  'Antepecho_Balcon_NE':  new THREE.MeshStandardMaterial({ color: '#d0d3d4', roughness: 0.7, metalness: 0.0 }),
  'Pilares_y_Bajante':    new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.85, metalness: 0.0 }),
};

const EDGE_GROUPS = ['Muros_Exteriores', 'Tabiques_Interiores', 'Antepecho_Balcon_NE', 'Pilares_y_Bajante'];

// --- UVs planares por triángulo (el OBJ no trae coordenadas UV) --------------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _cb = new THREE.Vector3(), _ab = new THREE.Vector3(), _n = new THREE.Vector3();
function applyPlanarUVs(geometry) {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i);
    _b.fromBufferAttribute(pos, i + 1);
    _c.fromBufferAttribute(pos, i + 2);
    _cb.subVectors(_c, _b); _ab.subVectors(_a, _b); _n.crossVectors(_cb, _ab).normalize();
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? _a : (k === 1 ? _b : _c);
      let u, vv;
      if (ay >= ax && ay >= az)       { u = v.x; vv = v.z; }   // suelo / techo
      else if (ax >= ay && ax >= az)  { u = v.y; vv = v.z; }   // muro perpendicular a X
      else                            { u = v.x; vv = v.y; }   // muro perpendicular a Z
      uv[(i + k) * 2] = u;
      uv[(i + k) * 2 + 1] = vv;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// --- Etiquetas (sprites billboard) -------------------------------------------
function fitFont(ctx, text, maxWidth, startSize, weight) {
  let size = startSize;
  ctx.font = weight + ' ' + size + 'px "Segoe UI", sans-serif';
  while (ctx.measureText(text).width > maxWidth && size > 20) {
    size -= 2;
    ctx.font = weight + ' ' + size + 'px "Segoe UI", sans-serif';
  }
  return size;
}
function makeLabel(main, sub, { scale = 1, bg = 'rgba(18,20,26,0.86)', accent = '#d8b06a' } = {}) {
  const w = 512, h = 176;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const r = 26;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const mainSize = fitFont(ctx, main, w - 40, 58, '600');
  ctx.fillText(main, w / 2, sub ? 56 : h / 2);
  if (sub) {
    ctx.fillStyle = accent;
    fitFont(ctx, sub, w - 40, 44, '600');
    ctx.fillText(sub, w / 2, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const worldW = 250 * scale;
  sp.scale.set(worldW, worldW * (h / w), 1);
  sp.renderOrder = 999;
  return sp;
}

// --- Datos de estancias (coordenadas en el espacio original del OBJ) ---------
const ROOMS = [
  { id: 'salita',  name: 'Salita',               area: '11,89 m²', x: 808, z: 416, label: true,  cam: true,  dir: [0, -1] },
  { id: 'estudio', name: 'Estudio (Hab. 1)',     area: '9,22 m²',  x: 236, z: 367, label: true,  cam: true,  dir: [0, -1] },
  { id: 'hab2',    name: 'Habitación 2',         area: '9,15 m²',  x: 522, z: 367, label: true,  cam: true,  dir: [0, -1] },
  { id: 'cocina',  name: 'Cocina',               area: '9,73 m²',  x: 454, z: 1006, label: true, cam: true,  dir: [1, 0] },
  { id: 'bano',    name: 'Baño',                 area: '3,12 m²',  x: 488, z: 740,  label: true,  cam: true,  dir: [0, 1] },
  { id: 'dorm',    name: 'Dormitorio Principal', area: '10,68 m²', x: 790, z: 800,  label: true,  cam: true,  dir: [0, 1] },
  { id: 'pasillo', name: 'Pasillo',              area: '6,15 m²',  x: 340, z: 700,  label: true,  cam: false },
  { id: 'balcon',  name: 'Balcón',               area: '7,80 m²',  x: 522, z: 140,  label: true,  cam: false },
];

// Puntos de luz interior (Y = 235 cm)
const LIGHT_POINTS = [
  { x: 236, z: 367 },  // Estudio
  { x: 522, z: 367 },  // Habitación 2
  { x: 808, z: 416 },  // Salita
  { x: 340, z: 700 },  // Pasillo
  { x: 488, z: 740 },  // Baño
  { x: 454, z: 1006 }, // Cocina
  { x: 790, z: 800 },  // Dormitorio principal
];

// --- Estado de interacción ----------------------------------------------------
let mode = 'orbit';           // 'orbit' | 'walk'
let measureMode = false;
let cx = 0, cz = 0;           // centro de la planta (para recentrar)

// Paseo en primera persona
let yaw = 0, pitch = 0;
const keys = {};
const EYE = new THREE.Vector3();
const tmpF = new THREE.Vector3(), tmpR = new THREE.Vector3();

// Transición suave de cámara
const tween = { active: false, t: 0, dur: 1.0, fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(), fromTgt: new THREE.Vector3(), toTgt: new THREE.Vector3() };

function pos(x, y, z) { return new THREE.Vector3(x - cx, y, z - cz); }

// --- Carga del modelo --------------------------------------------------------
const loader = new OBJLoader();
loader.load('./Piso_Santutxu_37_5E_Estructura.obj?v=' + Date.now(), (obj) => {
  // 1) Calcular centro y recentrar
  const box = new THREE.Box3().setFromObject(obj);
  cx = (box.min.x + box.max.x) / 2;
  cz = (box.min.z + box.max.z) / 2;
  modelGroup.position.set(-cx, 0, -cz);
  modelGroup.add(obj);

  // 2) Materiales por grupo + UVs + aristas
  const meshes = [];
  obj.traverse((child) => { if (child.isMesh) meshes.push(child); });

  for (const mesh of meshes) {
    const mat = MATERIALS[mesh.name];
    if (!mat) continue;
    if (mat.map) applyPlanarUVs(mesh.geometry);
    mesh.material = mat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (EDGE_GROUPS.includes(mesh.name)) {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry, 20),
        new THREE.LineBasicMaterial({ color: '#8a8a8a', transparent: true, opacity: 0.16 })
      );
      edges.name = mesh.name + '_edges';
      modelGroup.add(edges);
    }
  }

  buildWorld();
  getMeshRefs();
  document.getElementById('mode-btn').textContent = 'Órbita (perspectiva / cenital)';
});

// --- Construcción de luces, etiquetas, mobiliario y cámaras -------------------
function buildWorld() {
  // Puntos de luz cálidos
  for (const lp of LIGHT_POINTS) {
    const light = new THREE.PointLight('#ffd9b3', 55, 0, 2);
    light.position.copy(pos(lp.x, 235, lp.z));
    scene.add(light);
  }

  // Etiquetas de estancias
  for (const r of ROOMS) {
    if (!r.label) continue;
    const label = makeLabel(r.name, r.area);
    label.position.copy(pos(r.x, 178, r.z));
    labelsGroup.add(label);
  }

  buildFurniture();
  buildDoors();
  setupCameraPresets();
}

// --- Puertas blancas ----------------------------------------------------------
function buildDoors() {
  const doorMat = new THREE.MeshStandardMaterial({ color: '#f7f6f2', roughness: 0.45, metalness: 0.02 });
  const handleMat = new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.3, metalness: 0.7 });

  // hingeX/hingeZ: punto de bisagra · width: ancho de hoja · closedAngle: ángulo (rad) de la
  // hoja cerrada (0=+Z sur, PI/2=+X este) · swingDeg: giro adicional (entreabierta)
  function door(hingeX, hingeZ, width, closedAngle, swingDeg) {
    const rot = closedAngle + THREE.MathUtils.degToRad(swingDeg);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(4, 203, width), doorMat);
    leaf.position.copy(pos(hingeX + Math.sin(rot) * width / 2, 101.5, hingeZ + Math.cos(rot) * width / 2));
    leaf.rotation.y = rot;
    leaf.castShadow = true; leaf.receiveShadow = true;
    doorsGroup.add(leaf);

    // manilla cromada junto al borde libre
    const handle = new THREE.Mesh(new THREE.BoxGeometry(2.5, 14, 2), handleMat);
    handle.position.set(0, 100, width / 2 - 7);
    leaf.add(handle);
  }

  door(365, 539, 80, -Math.PI / 2, -35);  // estudio (Hab 1) — bisagra este, abre al interior
  door(625, 539, 80, -Math.PI / 2, -35);  // habitación 2 — bisagra este, abre al interior
  door(665, 628, 80, Math.PI, -35);       // salita — bisagra sur, abre al interior
  door(300, 863, 80, Math.PI / 2, -35);   // cocina
  door(415.5, 637, 75, Math.PI / 2, -35); // baño
  door(574, 645, 90, Math.PI / 2, -35);   // dormitorio principal
  door(270, 733, 90, 0, 35);              // entrada
}

// --- Mobiliario esquemático ---------------------------------------------------
function box(w, h, d, color, { x, y, z, rough = 0.8 } = {}) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: rough })
  );
  m.position.copy(pos(x, y, z));
  m.castShadow = true; m.receiveShadow = true;
  furnitureGroup.add(m);
  return m;
}
function cyl(rTop, rBot, h, color, p, seg = 24) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, seg),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );
  m.position.copy(pos(p.x, p.y, p.z));
  m.castShadow = true; m.receiveShadow = true;
  furnitureGroup.add(m);
  return m;
}

function buildFurniture() {
  // --- Dormitorio principal (matrimonial · cálido / madera) ---
  // Estancia: cabecero al ESTE (X≈944,5), puerta+armario al NORTE (Z≈642),
  // ventana al SUR (Z≈957,5), muro oeste RECTO (X≈574); bajante dentro del baño.
  const roble = '#9a6b43', lino = '#f4f1ea';

  // Alfombra bajo la cama
  box(250, 1.5, 190, '#d8c8b0', { x: 820, y: 0.75, z: 830, rough: 1 });

  // Cama canapé 135 × 200 (cabecero al este) · centrada entre armario y ventana
  box(200, 40, 135, '#8a5f3b', { x: 844, y: 20, z: 830, rough: 0.7 });   // canapé (base)
  box(190, 14, 130, lino, { x: 844, y: 47, z: 832, rough: 0.9 });        // colchón
  box(50, 12, 55, '#efe8dc', { x: 905, y: 51, z: 802, rough: 0.9 });     // almohada
  box(50, 12, 55, '#efe8dc', { x: 905, y: 51, z: 858, rough: 0.9 });     // almohada
  box(6, 120, 140, roble, { x: 941, y: 60, z: 830, rough: 0.55 });       // cabecero panelado

  // Mesillas (2) + apliques de lectura
  box(40, 50, 40, roble, { x: 924, y: 25, z: 752, rough: 0.55 });
  box(40, 50, 40, roble, { x: 924, y: 25, z: 908, rough: 0.55 });
  box(6, 26, 6, '#ffd9a0', { x: 941, y: 118, z: 752, rough: 0.5 });      // aplique
  box(6, 26, 6, '#ffd9a0', { x: 941, y: 118, z: 908, rough: 0.5 });      // aplique

  // Armario empotrado suelo-techo (muro norte) · puertas correderas · 15 cm más estrecho junto a la puerta
  box(272, 253, 60, roble, { x: 816, y: 126.5, z: 672, rough: 0.55 });
  box(3, 240, 2, '#7a5436', { x: 770.5, y: 126.5, z: 701, rough: 0.5 }); // junta entre puertas
  box(3, 240, 2, '#7a5436', { x: 861.5, y: 126.5, z: 701, rough: 0.5 }); // junta entre puertas

  // Radiador eléctrico bajo la ventana (muro sur)
  box(140, 60, 10, '#f4f4f4', { x: 790, y: 30, z: 953, rough: 0.6 });

  // --- Baño (3,52 m² · Opción B: ducha walk-in + corredera + sin bidé) ---
  // Estancia: X 408–564 · Z 642–858; bajante en la esquina SE (X 512–569 · Z 801–863).
  const gres = '#cfd2d4', blanco = '#f4f4f4', cromo = '#c8ccd0';

  // Ducha walk-in 70 × 100 en la esquina SO (lado largo contra el tabique del vestíbulo, X 408)
  box(70, 6, 100, gres, { x: 443, y: 3, z: 808, rough: 0.7 });   // plato 70 (X) × 100 (Z)
  { // mampara fija de cristal (transparente), lado este (X 478)
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 200, 100),
      new THREE.MeshStandardMaterial({ color: '#cfe4ec', roughness: 0.05, transparent: true, opacity: 0.25 })
    );
    glass.position.copy(pos(478, 100, 808));
    glass.castShadow = true; glass.receiveShadow = true;
    furnitureGroup.add(glass);
  }
  cyl(2.5, 2.5, 95, cromo, { x: 411, y: 47, z: 800 }, 12);       // barra deslizante
  cyl(5, 5, 3, cromo, { x: 411, y: 95, z: 800 }, 16);            // rociador

  // Lavabo con mueble + espejo en la pared este (tramo superior)
  box(45, 72, 60, blanco, { x: 541, y: 36, z: 680, rough: 0.6 });   // mueble bajo
  box(48, 3, 65, '#b9bec1', { x: 540, y: 73, z: 680, rough: 0.3 }); // encimera
  cyl(14, 12, 6, blanco, { x: 541, y: 75, z: 680 }, 24);            // lavabo ovalado
  cyl(2, 2, 16, cromo, { x: 541, y: 86, z: 664 }, 12);              // grifería lavabo
  { // espejo retroiluminado (ligeramente emisivo)
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(4, 90, 60),
      new THREE.MeshStandardMaterial({ color: '#e9f1f6', roughness: 0.1, emissive: '#dbeaf2', emissiveIntensity: 0.5 })
    );
    mirror.position.copy(pos(560, 135, 680));
    furnitureGroup.add(mirror);
  }

  // Inodoro en la pata de la L (E-O, tanque contra la columna)
  box(46, 40, 36, blanco, { x: 566, y: 20, z: 833, rough: 0.5 });   // taza (apunta al oeste)
  box(14, 55, 36, blanco, { x: 597, y: 47, z: 833, rough: 0.5 });   // tanque bajo (contra la columna)
  box(42, 5, 32, '#eef0f1', { x: 564, y: 41, z: 833, rough: 0.6 }); // tapa

  // Toallero + perchero en la pared oeste (tramo entre puerta y ducha)
  box(3, 3, 50, '#2c2c2c', { x: 410, y: 150, z: 690, rough: 0.5 }); // toallero
  box(3, 30, 4, cromo, { x: 411, y: 90, z: 655, rough: 0.4 });      // perchero
}

// --- Cámaras rápidas ----------------------------------------------------------
const CAMERA_PRESETS = {
  planta: () => ({ p: new THREE.Vector3(0, 1250, 0), t: new THREE.Vector3(0, 0, 0) }),
  salita: () => ({ p: pos(808, 165, 470), t: pos(808, 120, 300) }),
  estudio: () => ({ p: pos(236, 165, 430), t: pos(236, 120, 260) }),
  hab2: () => ({ p: pos(522, 165, 430), t: pos(522, 120, 260) }),
  cocina: () => ({ p: pos(454, 165, 1010), t: pos(600, 120, 1006) }),
  bano: () => ({ p: pos(488, 165, 740), t: pos(450, 120, 740) }),
  dorm: () => ({ p: pos(790, 165, 800), t: pos(790, 120, 980) }),
};

function setupCameraPresets() {
  document.querySelectorAll('.cam').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = CAMERA_PRESETS[btn.dataset.cam];
      if (!preset) return;
      if (mode === 'walk') setMode('orbit');
      flyTo(preset().p, preset().t);
      document.querySelectorAll('.cam').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

function flyTo(p, t) {
  tween.fromPos.copy(camera.position);
  tween.toPos.copy(p);
  tween.fromTgt.copy(controls.target);
  tween.toTgt.copy(t);
  tween.t = 0;
  tween.active = true;
  controls.enabled = false;
}

// --- Modo paseo (primera persona) ---------------------------------------------
function setMode(m) {
  mode = m;
  const btn = document.getElementById('mode-btn');
  if (m === 'walk') {
    btn.textContent = 'Paseo (1ª persona) — clic para mirar';
    btn.classList.remove('active');
    controls.enabled = false;
    enterWalk();
  } else {
    btn.textContent = 'Órbita (perspectiva / cenital)';
    btn.classList.add('active');
    exitWalk();
    controls.enabled = !measureMode;
  }
}

function enterWalk() {
  const f = tmpF.subVectors(controls.target, camera.position).setY(0).normalize();
  yaw = Math.atan2(-f.x, -f.z);
  pitch = 0;
  camera.position.y = EYE_HEIGHT;
  camera.rotation.set(0, yaw, 0);
  requestLock();
}
function exitWalk() {
  if (document.pointerLockElement) document.exitPointerLock();
}
function requestLock() {
  try { renderer.domElement.requestPointerLock(); } catch (e) { /* noop */ }
}

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && mode === 'walk') setMode('orbit');
});
document.addEventListener('mousemove', (e) => {
  if (mode === 'walk' && document.pointerLockElement) {
    yaw -= e.movementX * 0.0026;
    pitch -= e.movementY * 0.0026;
    pitch = Math.max(-1.45, Math.min(1.45, pitch));
  }
});
window.addEventListener('keydown', (e) => { keys[e.code] = true; });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// --- Regla de medición ---------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const measurePoints = [];

function clearMeasure() {
  measurePoints.length = 0;
  measureGroup.clear();
  document.getElementById('measure-result').textContent = 'Haz clic en dos puntos del suelo o paredes.';
}
document.getElementById('measure-clear').addEventListener('click', clearMeasure);

document.getElementById('measure-btn').addEventListener('click', () => {
  measureMode = !measureMode;
  const btn = document.getElementById('measure-btn');
  btn.classList.toggle('active', measureMode);
  renderer.domElement.style.cursor = measureMode ? 'crosshair' : 'grab';
  if (measureMode) {
    if (mode === 'walk') setMode('orbit');
    controls.enabled = false;
  } else {
    clearMeasure();
    controls.enabled = (mode === 'orbit');
  }
});

function pickPoint(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(modelGroup, true).filter((h) => h.object.isMesh);
  return hits.length ? hits[0].point : null;
}

function addMeasureMarker(point) {
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(3.5, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#e2574c' })
  );
  s.position.copy(point);
  measureGroup.add(s);
}

renderer.domElement.addEventListener('click', (e) => {
  if (mode === 'walk') { requestLock(); return; }
  if (!measureMode) return;
  const p = pickPoint(e);
  if (!p) return;

  addMeasureMarker(p);
  measurePoints.push(p.clone());

  if (measurePoints.length === 2) {
    const a = measurePoints[0], b = measurePoints[1];
    const dist = a.distanceTo(b);           // en cm
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    measureGroup.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#e2574c' })));
    const mid = a.clone().lerp(b, 0.5);
    const label = makeLabel(`${dist.toFixed(0)} cm`, `${(dist / 100).toFixed(2)} m`, { scale: 0.6 });
    label.position.copy(mid.clone().add(new THREE.Vector3(0, 30, 0)));
    measureGroup.add(label);
    document.getElementById('measure-result').innerHTML =
      `Distancia: <b>${dist.toFixed(0)} cm</b> (${(dist / 100).toFixed(2)} m)`;
    measurePoints.length = 0;
  } else {
    document.getElementById('measure-result').textContent = 'Selecciona el segundo punto…';
  }
});

// --- UI: toggles y modo ---------------------------------------------------------
document.getElementById('collapse-btn').addEventListener('click', () => {
  document.getElementById('panel-body').classList.toggle('collapsed');
  document.getElementById('collapse-btn').textContent =
    document.getElementById('panel-body').classList.contains('collapsed') ? '+' : '–';
});
document.getElementById('mode-btn').addEventListener('click', () => {
  setMode(mode === 'orbit' ? 'walk' : 'orbit');
});

const meshRefs = {};
function getMeshRefs() {
  modelGroup.traverse((c) => { if (c.isMesh && MATERIALS[c.name]) meshRefs[c.name] = c; });
}

document.getElementById('t-muros').addEventListener('change', (e) => {
  toggleEdges('Muros_Exteriores', e.target.checked);
});
document.getElementById('t-tabiques').addEventListener('change', (e) => {
  toggleEdges('Tabiques_Interiores', e.target.checked);
});
function toggleEdges(name, visible) {
  if (meshRefs[name]) meshRefs[name].visible = visible;
  const edges = modelGroup.getObjectByName(name + '_edges');
  if (edges) edges.visible = visible;
}
document.getElementById('t-etiquetas').addEventListener('change', (e) => {
  labelsGroup.visible = e.target.checked;
});
document.getElementById('t-mobiliario').addEventListener('change', (e) => {
  furnitureGroup.visible = e.target.checked;
});
document.getElementById('t-puertas').addEventListener('change', (e) => {
  doorsGroup.visible = e.target.checked;
});

// --- Bucle principal -------------------------------------------------------------
const clock = new THREE.Clock();
const MOVE_SPEED = 170;   // cm/s

function smoothstep(t) { return t * t * (3 - 2 * t); }

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // Transición de cámara
  if (tween.active) {
    tween.t += dt / tween.dur;
    const k = smoothstep(Math.min(1, tween.t));
    camera.position.lerpVectors(tween.fromPos, tween.toPos, k);
    controls.target.lerpVectors(tween.fromTgt, tween.toTgt, k);
    if (tween.t >= 1) {
      tween.active = false;
      controls.enabled = (mode === 'orbit') && !measureMode;
    }
    camera.lookAt(controls.target);
  }

  // Movimiento en primera persona
  if (mode === 'walk' && document.pointerLockElement) {
    let fwd = 0, strafe = 0;
    if (keys['KeyW'] || keys['ArrowUp']) fwd += 1;
    if (keys['KeyS'] || keys['ArrowDown']) fwd -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) strafe -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) strafe += 1;
    if (fwd || strafe) {
      const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? MOVE_SPEED * 2.2 : MOVE_SPEED;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      camera.position.x += (fx * fwd + rx * strafe) * speed * dt;
      camera.position.z += (fz * fwd + rz * strafe) * speed * dt;
    }
    // límites del piso (margen interior)
    camera.position.x = Math.max(84.5 - cx + 8, Math.min(959.5 - cx - 8, camera.position.x));
    camera.position.z = Math.max(89 - cz + 8, Math.min(1157.5 - cz - 8, camera.position.z));
    camera.position.y = EYE_HEIGHT;
    camera.rotation.set(pitch, yaw, 0);
  } else if (mode === 'orbit' && controls.enabled && !tween.active) {
    controls.update();
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
