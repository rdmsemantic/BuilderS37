import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// --- Versión móvil ligera ----------------------------------------------------
// El script de <head> marca <html class="is-mobile">. En móvil no se
// inicializan el minimapa ni las instalaciones (no se crean canvas ni mallas).
const IS_MOBILE = document.documentElement.classList.contains('is-mobile');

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

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = IS_MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
appEl.appendChild(renderer.domElement);

// Entorno PBR: reflejos y luz indirecta suaves (sin assets externos).
// En móvil se omite para aligerar el shader.
if (!IS_MOBILE) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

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
const medidasGroup = new THREE.Group();    // capa de mediciones (cotas)
medidasGroup.visible = false;
const windowsGroup = new THREE.Group();    // ventanas, persianas y barandilla
const terraceGroup = new THREE.Group();    // decoración de la terraza
const notesGroup = new THREE.Group();      // anotaciones / chinchetas
const installGroup = new THREE.Group();    // instalaciones (enchufes, agua...)
scene.add(modelGroup, labelsGroup, furnitureGroup, measureGroup, doorsGroup, medidasGroup, windowsGroup, terraceGroup, notesGroup, installGroup);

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
sunNE.shadow.mapSize.set(IS_MOBILE ? 1024 : 2048, IS_MOBILE ? 1024 : 2048);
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

// --- Estado de iluminación ----------------------------------------------------
let lightingMode = 'custom';
const interiorLights = [];
const envMaterials = [];

function collectInteriorLights() {
  interiorLights.length = 0;
  scene.traverse((o) => {
    if (o.isPointLight) {
      // La escena está en cm: la atenuación 1/d² exige escalar la intensidad ×100²
      interiorLights.push({ light: o, base: o.intensity * 10000, plafon: o.userData.plafon === true });
    }
  });
}

// --- Plafones LED circulares --------------------------------------------------
const CEILING_LIGHTS = [
  { x: 236, z: 367, d: 45, i: 55, c: '#ffd9b3' },  // estudio · 48 W
  { x: 522, z: 367, d: 45, i: 55, c: '#ffd9b3' },  // hab. 2 · 48 W
  { x: 808, z: 416, d: 60, i: 80, c: '#ffd9b3' },  // salita · 72 W
  { x: 470, z: 588, d: 25, i: 24, c: '#ffd9b3' },  // pasillo · 18 W
  { x: 340, z: 748, d: 25, i: 24, c: '#ffd9b3' },  // vestíbulo · 18 W
  { x: 488, z: 740, d: 30, i: 30, c: '#f2f6ff' },  // baño · 24 W (4000 K)
  { x: 454, z: 1006, d: 40, i: 42, c: '#f2f6ff' }, // cocina · 36 W (4000 K)
  { x: 790, z: 800, d: 45, i: 55, c: '#ffd9b3' },  // dormitorio · 48 W
];

function buildCeilingLights() {
  const discMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: 0.7, roughness: 0.4,
  });
  for (const cl of CEILING_LIGHTS) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(cl.d / 2, cl.d / 2, 1.2, 32), discMat);
    disc.position.copy(pos(cl.x, 250, cl.z));
    scene.add(disc);
    const light = new THREE.PointLight(cl.c, cl.i, 0, 2);
    light.position.copy(pos(cl.x, 240, cl.z));
    light.userData.plafon = true;
    scene.add(light);
  }
}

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

// Relieve sutil para paredes (ruido en escala de grises)
const wallBump = makeCanvas(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = 110 + Math.floor(Math.random() * 40);
    ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
});
wallBump.repeat.set(1 / 80, 1 / 80);

// Materiales
const woodTex = woodTexture(); woodTex.repeat.set(1 / 80, 1 / 80);
const tileTex = tileTexture(); tileTex.repeat.set(1 / 60, 1 / 60);
const stoneTex = stoneTexture(); stoneTex.repeat.set(1 / 40, 1 / 40);

const MATERIALS = {
  'Suelo_Tarima_Vivienda': new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: 0.5, roughness: 0.42, metalness: 0.05 }),
  'Suelo_Bano':           new THREE.MeshStandardMaterial({ map: tileTex, bumpMap: tileTex, bumpScale: 0.3, roughness: 0.9, metalness: 0.0 }),
  'Suelo_Cocina':         new THREE.MeshStandardMaterial({ map: tileTex, bumpMap: tileTex, bumpScale: 0.3, roughness: 0.9, metalness: 0.0 }),
  'Suelo_Balcon_NE':      new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 0.5, roughness: 1.0, metalness: 0.0 }),
  'Muros_Exteriores':     new THREE.MeshStandardMaterial({ color: '#f4f3ef', bumpMap: wallBump, bumpScale: 0.12, roughness: 0.85, metalness: 0.0 }),
  'Tabiques_Interiores':  new THREE.MeshStandardMaterial({ color: '#f4f3ef', bumpMap: wallBump, bumpScale: 0.12, roughness: 0.85, metalness: 0.0 }),
  'Antepecho_Balcon_NE':  new THREE.MeshStandardMaterial({ color: '#d0d3d4', roughness: 0.7, metalness: 0.0 }),
  'Pilares_y_Bajante':    new THREE.MeshStandardMaterial({ color: '#f4f3ef', bumpMap: wallBump, bumpScale: 0.12, roughness: 0.85, metalness: 0.0 }),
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
    if (mat.map || mat.bumpMap) applyPlanarUVs(mesh.geometry);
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

  // El antepecho macizo del balcón se sustituye por una barandilla blanca
  modelGroup.traverse((c) => {
    if (c.name === 'Antepecho_Balcon_NE' || c.name === 'Antepecho_Balcon_NE_edges') c.visible = false;
  });

  buildWorld();
  getMeshRefs();
  document.getElementById('mode-btn').textContent = 'Órbita (perspectiva / cenital)';
});

// --- Construcción de luces, etiquetas, mobiliario y cámaras -------------------
function buildWorld() {
  buildCeilingLights();

  // Etiquetas de estancias
  for (const r of ROOMS) {
    if (!r.label) continue;
    const label = makeLabel(r.name, r.area);
    label.position.copy(pos(r.x, 178, r.z));
    labelsGroup.add(label);
  }

  buildFurniture();
  buildDoors();
  buildWindows();
  buildTerrace();
  buildVestibulo();
  buildEstudio();
  buildGuestRoom();
  buildSalita();
  if (!IS_MOBILE) buildInstallations();
  if (IS_MOBILE) {
    mergeStaticGroup(furnitureGroup, 'mobiliario');
    mergeStaticGroup(terraceGroup, 'terraza');
  }
  buildPaint();
  buildMedidas();
  setupCameraPresets();

  // Intensidad del entorno PBR (que no lave los colores)
  scene.traverse((o) => {
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.isMeshStandardMaterial) {
          m.envMapIntensity = 0.25;
          envMaterials.push(m);
        }
      }
    }
  });

  collectInteriorLights();
  applyTime(12);
  loadState();
}

// --- Puertas blancas ----------------------------------------------------------
// Definiciones fijas: bisagra (hx,hz), ancho (w), ángulo cerrado (ca) y sentido de apertura (dir)
const DOOR_DEFS = [
  { hx: 365, hz: 539, w: 80, ca: -Math.PI / 2, dir: -1 }, // estudio
  { hx: 625, hz: 539, w: 80, ca: -Math.PI / 2, dir: -1 }, // habitación 2
  { hx: 665, hz: 628, w: 80, ca: Math.PI, dir: -1 },      // salita
  { hx: 300, hz: 863, w: 80, ca: Math.PI / 2, dir: -1 },  // cocina
  { hx: 415.5, hz: 637, w: 75, ca: Math.PI / 2, dir: -1 },// baño
  { hx: 574, hz: 645, w: 90, ca: Math.PI / 2, dir: -1 },  // dormitorio principal
  { hx: 270, hz: 733, w: 90, ca: 0, dir: 1, locked: true }, // entrada (siempre cerrada)
];

let doorState = 'open'; // 'closed' | 'ajar' | 'open'

function buildDoors(state = doorState) {
  doorState = state;

  // vaciar el grupo (se reconstruye con el nuevo ángulo)
  while (doorsGroup.children.length) {
    doorsGroup.remove(doorsGroup.children[0]);
  }

  const doorMat = new THREE.MeshStandardMaterial({ color: '#f7f6f2', roughness: 0.45, metalness: 0.02 });
  const handleMat = new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.3, metalness: 0.7 });

  // amplitud del giro según el estado
  const mag = state === 'closed' ? 0 : (state === 'open' ? 85 : 35);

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

  for (const d of DOOR_DEFS) {
    const swing = d.locked ? 0 : d.dir * mag;
    door(d.hx, d.hz, d.w, d.ca, swing);
  }

  // --- Puertas de balcón: doble hoja de cristal con marco blanco ---
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#cfe4ec', roughness: 0.05, transparent: true, opacity: 0.16, metalness: 0,
  });

  function glassLeaf(width, height) {
    const g = new THREE.Group();
    const P = 7, W = width, H = height;
    const mk = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), doorMat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    };
    mk(4, P, W, 0, H / 2 - P / 2, 0);   // travesaño superior
    mk(4, P, W, 0, -H / 2 + P / 2, 0);  // travesaño inferior
    mk(4, H, P, 0, 0, -W / 2 + P / 2);  // jamba
    mk(4, H, P, 0, 0, W / 2 - P / 2);   // jamba
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, H - 2 * P, W - 2 * P), glassMat);
    g.add(glass);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(5, 12, 2), handleMat);
    handle.position.set(0, 0, W / 2 - 9);
    g.add(handle);
    return g;
  }

  const BALCONY_OPEN = [
    { x0: 232.5, x1: 317.5 },   // estudio
    { x0: 517.5, x1: 602.5 },   // habitación 2
    { x0: 717.5, x1: 802.5 },   // salita
  ];
  const BZ = 195, BH = 208;

  for (const b of BALCONY_OPEN) {
    const hw = (b.x1 - b.x0) / 2;
    for (const leaf of [
      { hx: b.x0, ca: Math.PI / 2, s: -mag },   // hoja izquierda (abre hacia dentro)
      { hx: b.x1, ca: -Math.PI / 2, s: mag },   // hoja derecha (abre hacia dentro)
    ]) {
      const rot = leaf.ca + THREE.MathUtils.degToRad(leaf.s);
      const g = glassLeaf(hw, BH);
      g.position.copy(pos(leaf.hx + Math.sin(rot) * hw / 2, BH / 2, BZ + Math.cos(rot) * hw / 2));
      g.rotation.y = rot;
      doorsGroup.add(g);
    }
    // umbral
    const th = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 2, 8), doorMat);
    th.position.copy(pos((b.x0 + b.x1) / 2, 1, BZ));
    th.receiveShadow = true;
    doorsGroup.add(th);
  }
}

// --- Ventanas, persianas y barandilla del balcón ------------------------------
function buildWindows() {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#f7f6f2', roughness: 0.35, metalness: 0.02 });
  const sillMat = new THREE.MeshStandardMaterial({ color: '#f1f0ea', roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#cfe4ec', roughness: 0.05, transparent: true, opacity: 0.16, metalness: 0 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.45 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#dedacf', roughness: 0.9 });

  // Textura procedural de lamas de madera (persianas)
  const slatTex = makeCanvas(64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b38768'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = 'rgba(80,48,22,0.40)'; ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = 'rgba(255,225,185,0.12)'; ctx.fillRect(0, y + 3, w, 2);
    }
  });
  slatTex.repeat.set(1, 2);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, map: slatTex });

  const add = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.copy(pos(x, y, z));
    m.castShadow = true; m.receiveShadow = true;
    windowsGroup.add(m);
    return m;
  };

  // Unidad de ventana: orient 'x' (hueco a lo largo de X) o 'z' (a lo largo de Z)
  function windowUnit(orient, a0, a1, y0, y1, plane, inward, withSill = true) {
    const W = a1 - a0, H = y1 - y0, ca = (a0 + a1) / 2, cy = (y0 + y1) / 2, P = 6, D = 7;
    const put = (along, hgt, dep, ac, yc) => {
      if (orient === 'x') add(along, hgt, dep, frameMat, ac, yc, plane);
      else add(dep, hgt, along, frameMat, plane, yc, ac);
    };
    put(W, P, D, ca, y0 + P / 2);        // inferior
    put(W, P, D, ca, y1 - P / 2);        // superior
    put(P, H, D, a0 + P / 2, cy);        // jamba
    put(P, H, D, a1 - P / 2, cy);        // jamba
    put(4, H - 2 * P, D * 0.8, ca, cy);  // parteluz
    const gw = W - 2 * P, gh = H - 2 * P;
    if (orient === 'x') add(gw, gh, 1, glassMat, ca, cy, plane);
    else add(1, gh, gw, glassMat, plane, cy, ca);
    // alféizar blanco (hacia el interior)
    if (withSill) {
      if (orient === 'x') add(W + 8, 3, 18, sillMat, ca, y0 - 1.5, plane + inward * 2);
      else add(18, 3, W + 8, sillMat, plane + inward * 2, y0 - 1.5, ca);
    }
    // persiana de madera medio bajada (lado exterior)
    const sh = 55, sz = plane - inward * 4.5;
    if (orient === 'x') add(W - 4, sh, 2, woodMat, ca, y1 - sh / 2, sz);
    else add(2, sh, W - 4, woodMat, sz, y1 - sh / 2, ca);
  }

  // Ventanas de la fachada norte (plano Z=195, interior +Z)
  windowUnit('x', 130, 220, 90, 210, 195, 1);   // estudio
  windowUnit('x', 415, 505, 90, 210, 195, 1);   // habitación 2
  windowUnit('x', 815, 905, 90, 210, 195, 1);   // salita
  // Cocina (muro este, plano X=638, interior -X). Sin alféizar: lleva encimera debajo.
  windowUnit('z', 1002.5, 1112.5, 90, 210, 638, -1, false);
  // Dormitorio (muro sur, plano Z=965, interior -Z)
  windowUnit('x', 731, 851, 90, 210, 965, -1);

  // --- Barandilla blanca (sustituye el antepecho macizo) ---
  const rbox = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
    m.position.copy(pos(x, y, z));
    m.castShadow = true; m.receiveShadow = true;
    windowsGroup.add(m);
  };
  const X0 = 98, X1 = 946, Z0 = 97, Z1 = 187, BW = 3;
  // frente
  rbox(X1 - X0, 6, 8, (X0 + X1) / 2, 102, Z0);
  rbox(X1 - X0, 4, 5, (X0 + X1) / 2, 8, Z0);
  {
    const n = Math.round((X1 - X0) / 13);
    for (let i = 0; i <= n; i++) rbox(BW, 90, BW, X0 + (X1 - X0) * i / n, 55, Z0);
  }
  // lateral este (el oeste pasa a ser muro del edificio)
  for (const x of [X1]) {
    rbox(8, 6, Z1 - Z0, x, 102, (Z0 + Z1) / 2);
    rbox(5, 4, Z1 - Z0, x, 8, (Z0 + Z1) / 2);
    const n = Math.round((Z1 - Z0) / 13);
    for (let i = 0; i <= n; i++) rbox(BW, 90, BW, x, 55, Z0 + (Z1 - Z0) * i / n);
  }

  // Muro macizo del edificio en el lateral oeste (X 84,5–99,5)
  add(15, 253, 92.5, wallMat, 92, 126.5, 141.25);
}

// --- Terraza / balcón: mobiliario y decoración --------------------------------
function buildTerrace() {
  const teca = '#b08a5e', tecaOsc = '#96704a', metal = '#3a3d42',
        verde = '#4e7d4f', verde2 = '#3f6a43', terra = '#b06a4a';
  const cache = {};
  const mat = (c, rough = 0.65) => cache[c] || (cache[c] = new THREE.MeshStandardMaterial({ color: c, roughness: rough }));

  const add = (w, h, d, color, x, y, z, rough) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, rough));
    m.position.copy(pos(x, y, z));
    m.castShadow = true; m.receiveShadow = true;
    terraceGroup.add(m);
    return m;
  };
  const cylT = (rt, rb, h, color, x, y, z, seg = 20) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
    m.position.copy(pos(x, y, z));
    m.castShadow = true; m.receiveShadow = true;
    terraceGroup.add(m);
    return m;
  };
  const sph = (r, color, x, y, z, sy = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(color, 0.85));
    m.position.copy(pos(x, y, z));
    m.scale.y = sy;
    m.castShadow = true; m.receiveShadow = true;
    terraceGroup.add(m);
    return m;
  };

  // --- Mueble alto de almacenaje (teca) contra el muro oeste ---
  add(40, 180, 80, teca, 119.5, 96, 145);          // cuerpo (6-186)
  add(42, 3, 82, tecaOsc, 119.5, 187.5, 145);      // tapa
  add(38, 6, 78, tecaOsc, 119.5, 3, 145);          // zócalo
  add(2, 170, 37, teca, 140.5, 93, 126.5);         // puertas
  add(2, 170, 37, teca, 140.5, 93, 163.5);
  add(2.5, 14, 2.5, metal, 142.5, 100, 142);       // tiradores
  add(2.5, 14, 2.5, metal, 142.5, 100, 148);

  // --- Mesa plegable Ø50 + 2 sillas plegables junto a la ventana de la salita ---
  cylT(25, 25, 3, teca, 870, 72, 155, 32);         // tablero
  for (const [lx, lz] of [[857, 142], [883, 142], [857, 168], [883, 168]]) {
    add(3, 71, 3, tecaOsc, lx, 35.5, lz);
  }
  function silla(cx, back) {
    add(40, 4, 40, teca, cx, 45, 155);             // asiento
    for (const ox of [-17, 17]) for (const oz of [-17, 17]) {
      add(3, 43, 3, tecaOsc, cx + ox, 21.5, 155 + oz);
    }
    add(4, 45, 40, teca, cx + back * 19, 67.5, 155); // respaldo
  }
  silla(830, -1);
  silla(910, 1);

  // --- Alfombra exterior ---
  add(140, 1, 52, '#cbb89a', 870, 0.5, 155, 1);

  // --- Maceteros con planta ---
  function maceta(x, z) {
    cylT(11, 9, 30, terra, x, 15, z);              // maceta
    cylT(10, 10, 2, '#3a2b22', x, 30.5, z);        // tierra
    sph(12, verde, x, 43, z, 1.15);
    sph(8, verde2, x - 5, 50, z + 3);
    sph(7, verde2, x + 6, 48, z - 4);
  }
  maceta(158, 115);
  maceta(650, 115);
  maceta(928, 115);

  // --- Farolillo sobre la mesa (luz cálida) ---
  cylT(6, 6, 1.5, metal, 870, 74.5, 155, 16);
  {
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.5, 9, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.1, transparent: true, opacity: 0.85 })
    );
    glass.position.copy(pos(870, 80, 155));
    terraceGroup.add(glass);
  }
  cylT(5, 5, 1.5, metal, 870, 85.5, 155, 16);

  // --- Aplique de pared sobre el mueble alto (muro oeste) ---
  add(4, 6, 12, metal, 101.5, 205, 145);
  {
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 6, 10, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.0, transparent: true, opacity: 0.8 })
    );
    shade.position.copy(pos(104, 203, 145));
    terraceGroup.add(shade);
  }
  const lamp = new THREE.PointLight('#ffd9a3', 25, 260, 2);
  lamp.position.copy(pos(114, 205, 145));
  terraceGroup.add(lamp);
}

// --- Vestíbulo: recibidor, zapatero, espejo, perchero y paragüero -------------
function buildVestibulo() {
  const roble = '#d8be9c', robleOsc = '#b99a75', metal = '#3a3d42';

  // Mueble recibidor / zapatero (pared este, X 368-403)
  box(35, 84, 100, roble, { x: 385.5, y: 42, z: 760, rough: 0.55 });
  box(33, 6, 96, robleOsc, { x: 385.5, y: 3, z: 760, rough: 0.5 });      // zócalo
  box(37, 3, 102, robleOsc, { x: 385.5, y: 85.5, z: 760, rough: 0.5 });  // encimera
  box(1.5, 74, 48, roble, { x: 367.2, y: 45, z: 735, rough: 0.5 });      // puertas
  box(1.5, 74, 48, roble, { x: 367.2, y: 45, z: 785, rough: 0.5 });
  box(2, 10, 2, metal, { x: 366, y: 55, z: 754, rough: 0.35 });          // tiradores
  box(2, 10, 2, metal, { x: 366, y: 55, z: 766, rough: 0.35 });

  // Bandeja + planta sobre el mueble
  box(20, 1, 14, robleOsc, { x: 385, y: 87.5, z: 745, rough: 0.5 });
  cyl(4, 3, 8, '#b06a4a', { x: 385, y: 91, z: 792 }, 16);
  {
    const p = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#4e7d4f', roughness: 0.85 }));
    p.position.copy(pos(385, 99, 792));
    p.castShadow = true;
    furnitureGroup.add(p);
  }

  // Espejo con marco (pared este)
  {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 100, 80),
      new THREE.MeshStandardMaterial({ color: '#e9f1f6', roughness: 0.08, metalness: 0.2, emissive: '#dbeaf2', emissiveIntensity: 0.35 }));
    m.position.copy(pos(401.5, 155, 760));
    furnitureGroup.add(m);
  }
  box(2.5, 3, 84, robleOsc, { x: 401.2, y: 205, z: 760 });   // marco
  box(2.5, 3, 84, robleOsc, { x: 401.2, y: 105, z: 760 });
  box(2.5, 100, 3, robleOsc, { x: 401.2, y: 155, z: 720 });
  box(2.5, 100, 3, robleOsc, { x: 401.2, y: 155, z: 800 });

  // Perchero (pared este, tramo norte)
  box(2, 45, 50, roble, { x: 402, y: 172.5, z: 670, rough: 0.55 });      // paleta
  box(12, 2, 50, robleOsc, { x: 397, y: 196, z: 670, rough: 0.5 });      // repisa
  for (const hz of [655, 670, 685]) {
    box(8, 2.5, 2, metal, { x: 397, y: 182, z: hz, rough: 0.35 });       // ganchos
  }

  // Paragüero junto al mueble
  cyl(9, 9, 45, metal, { x: 388, y: 22.5, z: 825 }, 20);
  cyl(9.5, 9.5, 2, '#2b2d30', { x: 388, y: 1, z: 825 }, 20);
  cyl(1, 1, 75, '#2f3a52', { x: 386, y: 37.5, z: 824 }, 8);              // paraguas
  cyl(1, 1, 70, '#3a2f2f', { x: 390, y: 35, z: 826 }, 8);

  // Alfombra beige (zona libre del giro de la puerta)
  box(90, 1, 55, '#cbb89a', { x: 345, y: 0.5, z: 672.5, rough: 1 });

  // Aplique de pared sobre el espejo
  box(2, 8, 10, robleOsc, { x: 402, y: 220, z: 760, rough: 0.5 });
  {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(4, 6, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.1, transparent: true, opacity: 0.85 }));
    sh.position.copy(pos(398, 216, 760));
    furnitureGroup.add(sh);
  }
  const lamp = new THREE.PointLight('#ffd9a3', 12, 220, 2);
  lamp.position.copy(pos(392, 214, 760));
  furnitureGroup.add(lamp);
}

// --- Salita: salón + rincón de costura ----------------------------------------
function buildSalita() {
  const madera = '#d8be9c', maderaOsc = '#b99a75', blanco = '#f7f4ee',
        negro = '#2f3236', beige = '#c9bfb1', salvia = '#9aab9b', terra = '#c47f5c';

  // --- Sofá 3 plazas (pared este) ---
  box(90, 35, 220, beige, { x: 899.5, y: 17.5, z: 360, rough: 0.85 });
  box(20, 45, 220, beige, { x: 934.5, y: 57.5, z: 360, rough: 0.85 });     // respaldo
  for (const cz of [289, 361, 433]) {
    box(66, 12, 68, '#d6cdc0', { x: 888, y: 41, z: cz, rough: 0.9 });      // cojines
  }
  box(70, 18, 12, beige, { x: 889, y: 44, z: 256, rough: 0.85 });          // brazos
  box(70, 18, 12, beige, { x: 889, y: 44, z: 464, rough: 0.85 });
  box(26, 24, 8, salvia, { x: 916, y: 56, z: 300, rough: 0.95 });          // cojines deco
  box(26, 24, 8, terra, { x: 916, y: 56, z: 420, rough: 0.95 });

  // --- Mesa de centro + alfombra ---
  box(150, 1.5, 220, '#d9cdb9', { x: 795, y: 0.75, z: 390, rough: 1 });
  box(60, 4, 110, madera, { x: 785, y: 40, z: 370, rough: 0.5 });
  for (const [lx, lz] of [[760, 320], [810, 320], [760, 420], [810, 420]]) {
    box(4, 38, 4, maderaOsc, { x: lx, y: 19, z: lz, rough: 0.5 });
  }

  // --- TV + mueble bajo (pared oeste) ---
  box(45, 45, 130, blanco, { x: 692.5, y: 22.5, z: 375, rough: 0.45 });
  for (const dz of [341, 409]) {
    box(1.5, 18, 60, blanco, { x: 716, y: 15, z: dz, rough: 0.4 });
    box(1.5, 18, 60, blanco, { x: 716, y: 33, z: dz, rough: 0.4 });
    box(12, 1.5, 1.5, negro, { x: 717, y: 24, z: dz, rough: 0.35 });
  }
  box(3, 60, 100, '#15171b', { x: 672, y: 130, z: 375, rough: 0.25 });     // TV 55"
  box(1, 56, 96, '#2a3540', { x: 673.6, y: 130, z: 375, rough: 0.1 });

  // --- Rincón de costura (pared sur) ---
  // Mesa extensible (cerrada a 140, hoja guardada bajo el tablero)
  box(140, 3, 60, madera, { x: 830, y: 75.5, z: 602, rough: 0.5 });
  for (const [lx, lz] of [[765, 577], [895, 577], [765, 627], [895, 627]]) {
    box(5, 74, 5, maderaOsc, { x: lx, y: 37, z: lz, rough: 0.5 });
  }
  box(0.8, 0.8, 56, maderaOsc, { x: 860, y: 77.3, z: 602 });               // junta de la hoja
  box(38, 2, 54, maderaOsc, { x: 870, y: 71, z: 602, rough: 0.5 });        // hoja guardada
  // Cajonera bajo el extremo este
  box(38, 70, 52, blanco, { x: 879, y: 35, z: 602, rough: 0.45 });
  for (const dy of [13, 35, 57]) {
    box(34, 19, 1.5, blanco, { x: 879, y: dy, z: 575.2, rough: 0.4 });
    box(14, 1.5, 1.5, negro, { x: 879, y: dy, z: 574, rough: 0.35 });
  }
  // Máquina de coser
  box(40, 5, 22, '#f2efe9', { x: 818, y: 79.5, z: 605, rough: 0.4 });      // base
  box(22, 20, 14, '#e8e4dc', { x: 808, y: 92, z: 612, rough: 0.4 });       // columna
  box(36, 8, 12, '#e8e4dc', { x: 818, y: 98, z: 607, rough: 0.4 });        // brazo
  box(14, 14, 14, '#e8e4dc', { x: 830, y: 91, z: 607, rough: 0.4 });       // cabezal
  box(1.5, 8, 1.5, '#8a9096', { x: 830, y: 81, z: 605, rough: 0.3 });      // aguja
  box(16, 1, 10, '#cfd2d4', { x: 830, y: 77.5, z: 605, rough: 0.3 });      // placa
  {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 2, 18),
      new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.4 }));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.copy(pos(798, 92, 612));
    furnitureGroup.add(wheel);
  }
  // Silla de labores
  box(38, 4, 38, madera, { x: 809, y: 45, z: 564, rough: 0.5 });
  box(34, 3, 34, terra, { x: 809, y: 48.5, z: 566, rough: 0.95 });
  for (const [lx, lz] of [[792, 547], [826, 547], [792, 581], [826, 581]]) {
    box(3, 43, 3, maderaOsc, { x: lx, y: 21.5, z: lz, rough: 0.5 });
  }
  box(38, 40, 4, madera, { x: 809, y: 67, z: 547, rough: 0.5 });           // respaldo
  // Estante de pared
  box(140, 3, 18, madera, { x: 830, y: 150, z: 623, rough: 0.5 });
  box(26, 16, 14, salvia, { x: 790, y: 159.5, z: 623, rough: 0.8 });
  box(24, 12, 14, terra, { x: 830, y: 157.5, z: 623, rough: 0.8 });
  box(22, 14, 14, '#e8ddc9', { x: 870, y: 158.5, z: 623, rough: 0.8 });
  // Lámpara de trabajo
  cyl(5, 6, 1.5, negro, { x: 770, y: 77.75, z: 600 }, 16);
  box(1.5, 22, 1.5, negro, { x: 770, y: 88, z: 600, rough: 0.4 });
  {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(4, 7, 7, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.1 }));
    sh.position.copy(pos(775, 100, 600));
    furnitureGroup.add(sh);
  }

  // --- Iluminación y vegetación ---
  cyl(12, 12, 2, negro, { x: 890, y: 1, z: 495 }, 16);
  cyl(1.2, 1.2, 140, negro, { x: 890, y: 71, z: 495 }, 10);
  {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 16, 18),
      new THREE.MeshStandardMaterial({ color: '#f1e7d3', emissive: '#ffcf80', emissiveIntensity: 0.8, transparent: true, opacity: 0.92 }));
    sh.position.copy(pos(890, 155, 495));
    furnitureGroup.add(sh);
  }
  const salitaLamp = new THREE.PointLight('#ffd9a3', 16, 260, 2);
  salitaLamp.position.copy(pos(890, 150, 495));
  furnitureGroup.add(salitaLamp);
  cyl(9, 8, 30, '#8a6a52', { x: 930, y: 15, z: 228 }, 16);
  {
    const p = new THREE.Mesh(new THREE.SphereGeometry(12, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#4e7d4f', roughness: 0.9 }));
    p.position.copy(pos(930, 40, 228));
    p.scale.y = 1.2;
    furnitureGroup.add(p);
  }

  // --- Cortinas (fachada norte) ---
  box(275, 2, 2, maderaOsc, { x: 807, y: 218, z: 206, rough: 0.5 });
  box(35, 200, 4, '#e9e2d6', { x: 690, y: 118, z: 206.5, rough: 0.9 });
  box(35, 200, 4, '#e9e2d6', { x: 925, y: 118, z: 206.5, rough: 0.9 });
  box(95, 8, 8, blanco, { x: 760, y: 214, z: 205, rough: 0.5 });           // estor del balcón
}

// --- Instalaciones (enchufes, interruptores, agua y desagües) ----------------
const INSTALL_POINTS = [
  // Estudio
  { type: 'enchufe', x: 99.5, y: 30, z: 400, face: 'e' },
  { type: 'enchufe', x: 375, y: 30, z: 300, face: 'w' },
  { type: 'enchufe', x: 250, y: 30, z: 534, face: 'n' },
  { type: 'interruptor', x: 280, y: 110, z: 534, face: 'n' },
  // Habitación 2
  { type: 'enchufe', x: 385, y: 30, z: 500, face: 'e' },
  { type: 'enchufe', x: 660, y: 30, z: 300, face: 'w' },
  { type: 'enchufe', x: 500, y: 30, z: 534, face: 'n' },
  { type: 'interruptor', x: 632, y: 110, z: 534, face: 'n' },
  // Salita
  { type: 'enchufe', x: 670, y: 30, z: 500, face: 'e' },
  { type: 'enchufe', x: 670, y: 30, z: 375, face: 'e' },
  { type: 'enchufe', x: 944.5, y: 30, z: 600, face: 'w' },
  { type: 'interruptor', x: 670, y: 110, z: 540, face: 'e' },
  // Pasillo
  { type: 'enchufe', x: 277.5, y: 30, z: 550, face: 'e' },
  { type: 'enchufe', x: 660, y: 30, z: 550, face: 'w' },
  { type: 'interruptor', x: 277.5, y: 110, z: 600, face: 'e' },
  // Vestíbulo
  { type: 'enchufe', x: 403, y: 30, z: 700, face: 'w' },
  { type: 'interruptor', x: 277.5, y: 110, z: 760, face: 'e' },
  // Baño
  { type: 'enchufe', x: 564, y: 30, z: 700, face: 'w' },
  { type: 'interruptor', x: 490.5, y: 110, z: 642, face: 's' },
  { type: 'agua_fria', x: 564, y: 65, z: 680, face: 'w' },
  { type: 'agua_caliente', x: 564, y: 55, z: 680, face: 'w' },
  { type: 'desague', x: 540, y: 5, z: 680, face: 'u' },
  { type: 'agua_fria', x: 408, y: 60, z: 800, face: 'e' },
  { type: 'agua_caliente', x: 408, y: 50, z: 800, face: 'e' },
  { type: 'desague', x: 443, y: 5, z: 808, face: 'u' },
  // Cocina
  { type: 'agua_fria', x: 630.5, y: 60, z: 1055, face: 'w' },
  { type: 'agua_caliente', x: 630.5, y: 50, z: 1055, face: 'w' },
  { type: 'desague', x: 600, y: 5, z: 1055, face: 'u' },
  { type: 'desague', x: 600, y: 5, z: 958, face: 'u' },
  { type: 'interruptor', x: 390, y: 110, z: 868, face: 's' },
  // Dormitorio
  { type: 'enchufe', x: 574, y: 30, z: 700, face: 'e' },
  { type: 'enchufe', x: 944.5, y: 30, z: 700, face: 'w' },
  { type: 'enchufe', x: 700, y: 30, z: 957.5, face: 'n' },
  { type: 'interruptor', x: 570, y: 110, z: 642, face: 's' },
  // Terraza
  { type: 'enchufe', x: 99.5, y: 30, z: 140, face: 'e' },
];

function buildInstallations() {
  const plate = new THREE.MeshStandardMaterial({ color: '#f7f6f2', roughness: 0.5 });
  const hole = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.4 });
  const cold = new THREE.MeshStandardMaterial({ color: '#4a7fb5', roughness: 0.4 });
  const hot = new THREE.MeshStandardMaterial({ color: '#c05a4a', roughness: 0.4 });
  const drain = new THREE.MeshStandardMaterial({ color: '#8a9096', roughness: 0.6 });

  const front = { e: [1, 0, 0.8], w: [-1, 0, 0.8], n: [0, 0, -0.8], s: [0, 0, 0.8] };

  for (const p of INSTALL_POINTS) {
    if (p.type === 'enchufe' || p.type === 'interruptor') {
      const f = front[p.face] || [0, 0, 1];
      const alongX = p.face === 'e' || p.face === 'w';
      const plateMesh = new THREE.Mesh(
        new RoundedBoxGeometry(alongX ? 1 : 8, 8, alongX ? 8 : 1, 2, 0.3), plate);
      plateMesh.position.copy(pos(p.x + f[0] * 0.5, p.y, p.z + f[2] * 0.5));
      installGroup.add(plateMesh);
      const nDots = p.type === 'enchufe' ? 2 : 1;
      for (let i = 0; i < nDots; i++) {
        const dy = nDots === 2 ? (i === 0 ? -2 : 2) : 0;
        const dot = new THREE.Mesh(
          new RoundedBoxGeometry(alongX ? 0.4 : 2.2, 2.2, alongX ? 2.2 : 0.4, 1, 0.2), hole);
        dot.position.copy(pos(p.x + f[0] * 1.2, p.y + dy, p.z + f[2] * 1.2));
        installGroup.add(dot);
      }
    } else if (p.type === 'agua_fria' || p.type === 'agua_caliente') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10),
        p.type === 'agua_fria' ? cold : hot);
      const f = front[p.face] || [0, 0, 1];
      m.position.copy(pos(p.x + f[0] * 1.2, p.y, p.z + f[2] * 1.2));
      installGroup.add(m);
    } else if (p.type === 'desague') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1, 16), drain);
      m.position.copy(pos(p.x, p.y, p.z));
      installGroup.add(m);
    }
  }
}


// --- Pintura de paredes (toda la estancia) -----------------------------------
// Se colorean los triángulos reales de los muros que dan a cada estancia.
const PAINT_BASE = '#f4f3ef';
const PAINT_ROOMS = [
  { id: 'estudio', name: 'Estudio', poly: [[99.5, 202.5], [375, 202.5], [375, 534], [99.5, 534]] },
  { id: 'hab2', name: 'Habitación 2', poly: [[385, 202.5], [660, 202.5], [660, 534], [385, 534]] },
  { id: 'salita', name: 'Salita', poly: [[670, 202.5], [944.5, 202.5], [944.5, 632], [670, 632]] },
  { id: 'pasillo', name: 'Pasillo / Recibidor', poly: [[277.5, 544], [660, 544], [660, 632], [403, 632], [403, 858], [277.5, 858]] },
  { id: 'bano', name: 'Baño', poly: [[408, 642], [564, 642], [564, 858], [408, 858]] },
  { id: 'dorm', name: 'Dormitorio', poly: [[574, 642], [944.5, 642], [944.5, 957.5], [638, 957.5], [638, 858], [574, 858]] },
  { id: 'cocina', name: 'Cocina', poly: [[277.5, 868], [630.5, 868], [630.5, 1142.5], [277.5, 1142.5]] },
  { id: 'balcon', name: 'Balcón', poly: [[99.5, 95], [944.5, 95], [944.5, 187.5], [99.5, 187.5]] },
];
const paintColors = Object.fromEntries(PAINT_ROOMS.map((r) => [r.id, PAINT_BASE]));
const paintRefs = {};   // id -> [{ geo, indices: [...] }]
let paintReady = false;

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function buildPaint() {
  for (const k of Object.keys(paintRefs)) delete paintRefs[k];
  const wallNames = ['Muros_Exteriores', 'Tabiques_Interiores', 'Pilares_y_Bajante'];
  const meshes = [];
  modelGroup.traverse((o) => { if (o.isMesh && wallNames.includes(o.name)) meshes.push(o); });

  const base = new THREE.Color(PAINT_BASE);
  const roomColors = PAINT_ROOMS.map((r) => new THREE.Color(paintColors[r.id]));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const cb = new THREE.Vector3(), ab = new THREE.Vector3(), nrm = new THREE.Vector3();
  const cen = new THREE.Vector3();

  for (const mesh of meshes) {
    let geo = mesh.geometry;
    if (geo.index) { geo = geo.toNonIndexed(); mesh.geometry = geo; }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const posA = geo.attributes.position;
    const count = posA.count;
    const colors = new Float32Array(count * 3);
    const roomOf = new Int16Array(count).fill(-1);
    const refs = PAINT_ROOMS.map(() => []);

    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(posA, i);
      b.fromBufferAttribute(posA, i + 1);
      c.fromBufferAttribute(posA, i + 2);
      cb.subVectors(c, b); ab.subVectors(a, b); nrm.crossVectors(cb, ab);
      if (nrm.lengthSq() < 1e-8) continue;
      nrm.normalize();
      if (Math.abs(nrm.y) > 0.9) continue;   // caras horizontales (suelo/techo de muro)
      cen.copy(a).add(b).add(c).multiplyScalar(1 / 3);

      let rid = -1;
      for (const s of [1, -1]) {
        const px = cen.x + nrm.x * 0.6 * s;
        const py = cen.y + nrm.y * 0.6 * s;
        const pz = cen.z + nrm.z * 0.6 * s;
        if (py < 0 || py > 253) continue;
        for (let r = 0; r < PAINT_ROOMS.length; r++) {
          if (pointInPoly(px, pz, PAINT_ROOMS[r].poly)) { rid = r; break; }
        }
        if (rid >= 0) break;
      }
      if (rid < 0) continue;

      for (let k = 0; k < 3; k++) {
        roomOf[i + k] = rid;
        refs[rid].push(i + k);
      }
    }

    for (let i = 0; i < count; i++) {
      const rid = roomOf[i];
      const col = rid >= 0 ? roomColors[rid] : base;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.material.vertexColors = true;
    mesh.material.color.set('#ffffff');
    mesh.material.needsUpdate = true;

    refs.forEach((indices, rid) => {
      if (!indices.length) return;
      const id = PAINT_ROOMS[rid].id;
      (paintRefs[id] || (paintRefs[id] = [])).push({ geo, indices });
    });
  }
  paintReady = true;
}

function applyRoomColor(id, color) {
  const refs = paintRefs[id];
  if (!refs) return;
  const col = new THREE.Color(color);
  for (const ref of refs) {
    const attr = ref.geo.attributes.color;
    const arr = attr.array;
    for (const i of ref.indices) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    attr.needsUpdate = true;
  }
}

function setPaintColor(id, color, save = true) {
  if (!PAINT_ROOMS.some((r) => r.id === id)) return;
  paintColors[id] = color;
  if (paintReady) applyRoomColor(id, color);
  if (save) scheduleSave();
}

// Ayuda de verificación: consola -> paintDebug() / paintDebug(true)
window.paintDebug = (restore = false) => {
  const palette = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6'];
  const counts = {};
  PAINT_ROOMS.forEach((r, i) => {
    counts[r.name] = (paintRefs[r.id] || []).reduce((n, x) => n + x.indices.length / 3, 0);
    if (restore) applyRoomColor(r.id, paintColors[r.id]);
    else applyRoomColor(r.id, palette[i % palette.length]);
  });
  console.table(counts);
  return counts;
};

function buildEstudio() {
  const roble = '#d8be9c', negro = '#2f3236';
  const tela = '#b3aa9c', tela2 = '#c6bdae';

  // --- Escritorio elevable (pared oeste, X 100-170) ---
  box(70, 3, 140, roble, { x: 135, y: 73.5, z: 280, rough: 0.5 });        // tablero
  for (const lz of [230, 330]) {
    box(8, 42, 8, negro, { x: 135, y: 21, z: lz, rough: 0.35 });          // pata
    box(6, 33, 6, '#55595e', { x: 135, y: 55.5, z: lz, rough: 0.3 });     // telescópica
    box(60, 3, 10, negro, { x: 135, y: 1.5, z: lz, rough: 0.3 });         // pie
  }
  box(6, 4, 96, negro, { x: 135, y: 63, z: 280, rough: 0.35 });           // travesaño
  box(2, 8, 14, '#3a3d42', { x: 170, y: 68, z: 250, rough: 0.35 });       // panel de control
  for (let i = 0; i < 4; i++) box(1, 1.4, 1.6, '#8a9096', { x: 171.2, y: 65.5 + i * 1.6, z: 246 });

  // Monitor (el usuario se sienta al este, mirando al oeste)
  box(16, 2, 20, negro, { x: 125, y: 76, z: 280, rough: 0.35 });          // base
  box(4, 12, 8, '#3a3d42', { x: 125, y: 83, z: 280, rough: 0.35 });       // pie
  box(3, 36, 64, '#1b1d21', { x: 129, y: 107, z: 280, rough: 0.25 });     // carcasa
  box(1, 32, 60, '#2a3540', { x: 130.6, y: 107, z: 280, rough: 0.1 });    // pantalla
  box(14, 2, 44, '#d9dde0', { x: 152, y: 76, z: 280, rough: 0.4 });       // teclado
  box(7, 2, 11, '#d9dde0', { x: 152, y: 76, z: 320, rough: 0.4 });        // ratón
  cyl(6, 7, 1.5, '#3a3d42', { x: 110, y: 75.75, z: 335 }, 16);            // lámpara de mesa
  cyl(1, 1, 34, '#3a3d42', { x: 110, y: 93, z: 335 }, 8);
  {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(4, 7, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.0 }));
    shade.position.copy(pos(110, 112, 335));
    furnitureGroup.add(shade);
  }

  // --- Silla ergonómica (mirando al oeste) ---
  const chairMat = new THREE.MeshStandardMaterial({ color: '#3a3f45', roughness: 0.6 });
  cyl(4, 4, 36, '#55595e', { x: 195, y: 26, z: 280 }, 12);                // pistón
  box(45, 6, 45, '#4a4e53', { x: 195, y: 48, z: 280, rough: 0.7 });       // asiento
  box(6, 55, 45, '#3a3f45', { x: 216, y: 78, z: 280, rough: 0.7 });       // respaldo
  box(4, 12, 25, '#3a3f45', { x: 218, y: 110, z: 280, rough: 0.7 });      // cabecera
  box(5, 4, 40, '#3a3f45', { x: 205, y: 62, z: 256, rough: 0.7 });        // apoyabrazos
  box(5, 4, 40, '#3a3f45', { x: 205, y: 62, z: 304, rough: 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 30), chairMat);
    arm.position.copy(pos(195 + Math.sin(a) * 14, 6, 280 + Math.cos(a) * 14));
    arm.rotation.y = a;
    arm.castShadow = true;
    furnitureGroup.add(arm);
    cyl(3, 3, 4, '#1f2124', { x: 195 + Math.sin(a) * 28, y: 3, z: 280 + Math.cos(a) * 28 }, 10);
  }

  // --- Librería en L: pared oeste + 1 m en la pared sur ---
  // Tramo oeste (X 100-130, Z 355-534)
  box(2, 236, 179, '#c9b18e', { x: 101, y: 120, z: 444.5, rough: 0.6 });   // trasera
  box(30, 240, 4, roble, { x: 115, y: 120, z: 357, rough: 0.5 });          // lateral norte
  box(30, 240, 4, roble, { x: 115, y: 120, z: 504, rough: 0.5 });          // esquinero
  box(30, 4, 179, roble, { x: 115, y: 238, z: 444.5, rough: 0.5 });        // techo
  box(30, 4, 179, roble, { x: 115, y: 2, z: 444.5, rough: 0.5 });          // base
  for (const sy of [33, 62, 91, 120, 149, 178, 207]) {
    box(28, 3, 145, roble, { x: 115, y: sy, z: 431.5, rough: 0.5 });       // baldas
  }
  // Tramo sur (X 130-230, Z 504-534)
  box(100, 236, 2, '#c9b18e', { x: 180, y: 120, z: 533, rough: 0.6 });     // trasera
  box(4, 240, 30, roble, { x: 228, y: 120, z: 519, rough: 0.5 });          // lateral este
  box(4, 240, 30, roble, { x: 130, y: 120, z: 519, rough: 0.5 });          // esquinero
  box(100, 4, 30, roble, { x: 180, y: 238, z: 519, rough: 0.5 });          // techo
  box(100, 4, 30, roble, { x: 180, y: 2, z: 519, rough: 0.5 });            // base
  for (const sy of [33, 62, 91, 120, 149, 178, 207]) {
    box(94, 3, 28, roble, { x: 179, y: sy, z: 519, rough: 0.5 });          // baldas
  }

  // Librería llena: 8 baldas por tramo, libros de 2,2–3,2 cm (semilla fija)
  const bookRowY = [4, 34.5, 63.5, 92.5, 121.5, 150.5, 179.5, 208.5];
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const books = new THREE.InstancedMesh(bookGeo, bookMat, 760);
  const dummy = new THREE.Object3D();
  const palette = ['#a5573f', '#b08a5e', '#8a9a7b', '#7d8ba1', '#c2a878',
                   '#9a6b56', '#6f7d6a', '#b7a38a', '#8f5b4a', '#5f6b7a',
                   '#c9b18e', '#7a5c46'];
  // PRNG determinista (semilla 7) para un número exacto de libros
  const mulberry32 = (a) => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const rnd = mulberry32(7);
  let bi = 0;
  for (let r = 0; r < 8; r++) {
    let z = 360.5;                                 // tramo oeste
    while (true) {
      const w = 2.2 + rnd() * 1.0;
      const h = 17 + rnd() * 6;
      if (z + w > 503.5) break;
      dummy.position.copy(pos(112, bookRowY[r] + h / 2, z + w / 2));
      dummy.scale.set(18, h, w);
      dummy.updateMatrix();
      books.setMatrixAt(bi, dummy.matrix);
      books.setColorAt(bi, new THREE.Color(palette[bi % palette.length]));
      bi++; z += w;
    }
    let x = 132.5;                                 // tramo sur
    while (true) {
      const w = 2.2 + rnd() * 1.0;
      const h = 17 + rnd() * 6;
      if (x + w > 225.5) break;
      dummy.position.copy(pos(x + w / 2, bookRowY[r] + h / 2, 519));
      dummy.scale.set(w, h, 18);
      dummy.updateMatrix();
      books.setMatrixAt(bi, dummy.matrix);
      books.setColorAt(bi, new THREE.Color(palette[bi % palette.length]));
      bi++; x += w;
    }
  }
  books.count = bi;
  books.instanceMatrix.needsUpdate = true;
  if (books.instanceColor) books.instanceColor.needsUpdate = true;
  books.castShadow = true;
  books.receiveShadow = true;
  books.frustumCulled = false;
  furnitureGroup.add(books);

  // Planta junto a la librería (suelo, al este del tramo sur)
  cyl(6, 5, 20, '#b06a4a', { x: 244, y: 10, z: 520 }, 16);
  {
    const p = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#4e7d4f', roughness: 0.85 }));
    p.position.copy(pos(244, 25, 520));
    furnitureGroup.add(p);
  }

  // --- Sofá pequeño (pared este) ---
  box(70, 40, 140, tela, { x: 340, y: 20, z: 370, rough: 0.85 });          // base
  box(18, 45, 140, tela, { x: 366, y: 62.5, z: 370, rough: 0.85 });        // respaldo
  box(52, 12, 64, tela2, { x: 331, y: 46, z: 335, rough: 0.9 });           // cojines
  box(52, 12, 64, tela2, { x: 331, y: 46, z: 405, rough: 0.9 });
  box(52, 18, 12, tela, { x: 331, y: 49, z: 306, rough: 0.85 });           // brazos
  box(52, 18, 12, tela, { x: 331, y: 49, z: 434, rough: 0.85 });
  box(30, 25, 8, tela2, { x: 358, y: 58, z: 320, rough: 0.9 });            // cojines deco
  box(30, 25, 8, tela2, { x: 358, y: 58, z: 420, rough: 0.9 });

  // --- Lámpara de pie ---
  cyl(12, 12, 2, '#3a3d42', { x: 345, y: 1, z: 255 }, 16);
  cyl(1.2, 1.2, 145, '#3a3d42', { x: 345, y: 73.5, z: 255 }, 10);
  {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 16, 18),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.0, transparent: true, opacity: 0.9 }));
    shade.position.copy(pos(345, 155, 255));
    furnitureGroup.add(shade);
  }
  const studyLamp = new THREE.PointLight('#ffd9a3', 18, 260, 2);
  studyLamp.position.copy(pos(345, 150, 255));
  furnitureGroup.add(studyLamp);
}

// --- Habitación infantil (hab. 2): cama, armario, juegos y decoración ---------
function buildGuestRoom() {
  const roble = '#d8be9c', robleOsc = '#b99a75', blanco = '#f7f4ee',
        lino = '#ece5d8', salvia = '#a9b8a8', terra = '#c47f5c', negro = '#2f3236';

  // --- Cama 120 x 200 (cabecero al sur) ---
  box(120, 28, 200, blanco, { x: 445, y: 14, z: 434, rough: 0.5 });
  box(114, 18, 194, lino, { x: 445, y: 37, z: 434, rough: 0.9 });
  box(116, 7, 150, lino, { x: 445, y: 50, z: 415, rough: 0.95 });
  box(40, 10, 24, '#f4efe6', { x: 425, y: 52, z: 515, rough: 0.95 });
  box(40, 10, 24, '#f4efe6', { x: 465, y: 52, z: 515, rough: 0.95 });
  box(116, 7, 40, salvia, { x: 445, y: 53, z: 360, rough: 0.95 });
  box(120, 90, 5, roble, { x: 445, y: 45, z: 531.5, rough: 0.6 });

  // --- Armario (pared este) ---
  box(60, 200, 120, blanco, { x: 630, y: 100, z: 305, rough: 0.45 });
  box(2, 192, 57, blanco, { x: 599, y: 100, z: 275, rough: 0.4 });
  box(2, 192, 57, blanco, { x: 599, y: 100, z: 335, rough: 0.4 });
  box(2, 10, 2, robleOsc, { x: 597.5, y: 100, z: 292, rough: 0.4 });
  box(2, 10, 2, robleOsc, { x: 597.5, y: 100, z: 318, rough: 0.4 });
  box(56, 6, 116, '#e6e1d8', { x: 630, y: 3, z: 305, rough: 0.6 });

  // --- Consola + espejo redondo (pared oeste) ---
  box(50, 75, 90, roble, { x: 410, y: 37.5, z: 285, rough: 0.55 });
  box(52, 3, 92, robleOsc, { x: 410, y: 75.5, z: 285, rough: 0.5 });
  box(2, 18, 76, roble, { x: 436, y: 40, z: 285, rough: 0.5 });
  box(8, 2, 2, negro, { x: 437.5, y: 40, z: 285, rough: 0.35 });
  {
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(32, 32, 2, 32),
      new THREE.MeshStandardMaterial({ color: robleOsc, roughness: 0.5 }));
    frame.rotation.z = Math.PI / 2;
    frame.position.copy(pos(386, 140, 285));
    furnitureGroup.add(frame);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(29, 29, 1.2, 32),
      new THREE.MeshStandardMaterial({ color: '#e9f1f6', roughness: 0.08, metalness: 0.2, emissive: '#dbeaf2', emissiveIntensity: 0.3 }));
    glass.rotation.z = Math.PI / 2;
    glass.position.copy(pos(387.5, 140, 285));
    furnitureGroup.add(glass);
  }

  // --- Mesilla + lampara (lado este de la cama) ---
  box(35, 50, 30, roble, { x: 525.5, y: 25, z: 515, rough: 0.55 });
  box(37, 3, 32, robleOsc, { x: 525.5, y: 51.5, z: 515, rough: 0.5 });
  cyl(4, 5, 1.5, negro, { x: 525.5, y: 53.75, z: 515 }, 16);
  cyl(1, 1, 18, negro, { x: 525.5, y: 63, z: 515 }, 8);
  {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.0 }));
    sh.position.copy(pos(525.5, 74, 515));
    furnitureGroup.add(sh);
  }

  // --- Alfombra ---
  box(160, 1.5, 110, '#d9cdb9', { x: 490, y: 0.75, z: 270, rough: 1 });

  // --- Cuadro sobre el cabecero ---
  box(70, 50, 2, robleOsc, { x: 475, y: 135, z: 532.5, rough: 0.5 });
  box(64, 44, 1, '#dfe6e2', { x: 475, y: 135, z: 531.4, rough: 0.9 });

  // --- Cortinas + estor ---
  box(110, 1.5, 1.5, robleOsc, { x: 460, y: 218, z: 206, rough: 0.5 });
  box(25, 205, 4, lino, { x: 417.5, y: 110.5, z: 206.5, rough: 0.9 });
  box(25, 205, 4, lino, { x: 502.5, y: 110.5, z: 206.5, rough: 0.9 });
  box(90, 8, 8, blanco, { x: 560, y: 214, z: 205, rough: 0.5 });

  // --- Planta ---
  cyl(9, 8, 28, '#8a6a52', { x: 632, y: 14, z: 222 }, 16);
  {
    const p = new THREE.Mesh(new THREE.SphereGeometry(11, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#4e7d4f', roughness: 0.9 }));
    p.position.copy(pos(632, 38, 222));
    p.scale.y = 1.2;
    furnitureGroup.add(p);
  }

  // --- Lampara colgante neutra ---
  box(1, 18, 1, '#d9d7d1', { x: 520, y: 244, z: 370, rough: 0.5 });
  {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(8, 16, 14, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: lino, roughness: 0.8, side: THREE.DoubleSide }));
    shade.position.copy(pos(520, 235, 370));
    furnitureGroup.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf80', emissiveIntensity: 1.2 }));
    bulb.position.copy(pos(520, 233, 370));
    furnitureGroup.add(bulb);
  }
}

// --- Capa de mediciones (cotas fijas) -----------------------------------------
function buildMedidas() {
  const lineMat = new THREE.LineBasicMaterial({ color: '#c0392b', depthTest: false, transparent: true, opacity: 0.9 });

  // Línea de cota con marcas en los extremos y etiqueta en cm
  function dimLine(x1, z1, x2, z2) {
    const p1 = pos(x1, 3, z1);
    const p2 = pos(x2, 3, z2);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 1) return;
    const dist = Math.round(len);
    medidasGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), lineMat));

    const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(7);
    for (const p of [p1, p2]) {
      medidasGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([p.clone().sub(perp), p.clone().add(perp)]),
        lineMat
      ));
    }

    const mid = p1.clone().lerp(p2, 0.5);
    mid.y = 16;
    const label = makeLabel(dist + ' cm', '', { scale: 0.35 });
    label.position.copy(mid);
    medidasGroup.add(label);
  }

  // Cotas de cada estancia: [minX, maxX, minZ, maxZ] (paredes interiores del modelo)
  const ESTANCIAS = [
    { minX: 99.5, maxX: 375, minZ: 202.5, maxZ: 534 },     // Estudio (Hab 1)
    { minX: 385, maxX: 660, minZ: 202.5, maxZ: 534 },       // Habitación 2
    { minX: 670, maxX: 944.5, minZ: 202.5, maxZ: 632 },     // Salita
    { minX: 277.5, maxX: 660, minZ: 544, maxZ: 632 },       // Pasillo (tramo principal)
    { minX: 277.5, maxX: 403, minZ: 637, maxZ: 858 },       // Vestíbulo
    { minX: 408, maxX: 564, minZ: 642, maxZ: 858 },         // Baño
    { minX: 574, maxX: 944.5, minZ: 642, maxZ: 957.5 },     // Dormitorio principal
    { minX: 277.5, maxX: 630.5, minZ: 868, maxZ: 1142.5 },  // Cocina
    { minX: 99.5, maxX: 944.5, minZ: 95, maxZ: 187.5 },     // Balcón
  ];

  for (const r of ESTANCIAS) {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    // Ancho (X): línea hacia la franja superior de la estancia
    dimLine(r.minX, r.minZ + d * 0.22, r.maxX, r.minZ + d * 0.22);
    // Largo (Z): línea hacia la franja izquierda de la estancia
    dimLine(r.minX + w * 0.22, r.minZ, r.minX + w * 0.22, r.maxZ);
  }
}

// --- Mobiliario esquemático ---------------------------------------------------
function box(w, h, d, color, { x, y, z, rough = 0.8 } = {}) {
  const minDim = Math.min(w, h, d);
  const radius = Math.max(0.04, Math.min(1.1, minDim * 0.16));
  const geo = IS_MOBILE
    ? new THREE.BoxGeometry(w, h, d)
    : new RoundedBoxGeometry(w, h, d, 2, radius);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color, roughness: rough })
  );
  m.position.copy(pos(x, y, z));
  m.castShadow = true; m.receiveShadow = true;
  furnitureGroup.add(m);
  return m;
}
function cyl(rTop, rBot, h, color, p, seg = 24) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, IS_MOBILE ? 12 : seg),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );
  m.position.copy(pos(p.x, p.y, p.z));
  m.castShadow = true; m.receiveShadow = true;
  furnitureGroup.add(m);
  return m;
}

// --- Optimización móvil: fusiona mallas estáticas por vertex colors ----------
// Mete el color de cada mueble en los vértices y fusiona todos los opacos
// aunque tengan colores distintos. Reduce draw calls de cientos a una decena.
function mergeStaticGroup(group, label) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  let skipped = 0;

  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh || !o.visible || !o.geometry) { skipped++; return; }
    const mat = o.material;
    if (!mat || Array.isArray(mat)) { skipped++; return; }
    if (mat.transparent || (mat.opacity != null && mat.opacity < 1)) { skipped++; return; }
    if (mat.type !== 'MeshStandardMaterial') { skipped++; return; }
    if (mat.vertexColors) { skipped++; return; }
    if (mat.map || mat.bumpMap || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.emissiveMap) { skipped++; return; }
    if (mat.alphaTest) { skipped++; return; }
    if (!mat.depthWrite || !mat.depthTest) { skipped++; return; }
    if (!o.geometry.attributes.position || !o.geometry.attributes.normal) { skipped++; return; }

    const rough = mat.roughness != null ? Math.round(mat.roughness * 5) / 5 : 0.8;
    const metal = mat.metalness != null ? Math.round(mat.metalness * 2) / 2 : 0;
    const emissive = mat.emissive ? mat.emissive.getHexString() : '000000';
    const emissiveIntensity = mat.emissive
      ? Math.round((mat.emissiveIntensity != null ? mat.emissiveIntensity : 1) * 10) / 10
      : 1;
    const key = [rough, metal, emissive, emissiveIntensity, mat.side, mat.flatShading ? 1 : 0].join('|');

    let b = buckets.get(key);
    if (!b) {
      b = {
        rough,
        metal,
        emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity,
        side: mat.side,
        flatShading: !!mat.flatShading,
        items: [],
      };
      buckets.set(key, b);
    }
    b.items.push(o);
  });

  let before = 0, after = 0, mergedGroups = 0, singles = 0, failed = 0;
  for (const b of buckets.values()) {
    before += b.items.length;
    if (b.items.length < 2) { after += b.items.length; singles += b.items.length; continue; }

    const geos = [];
    for (const o of b.items) {
      const col = o.material.color || new THREE.Color(0xffffff);
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.applyMatrix4(inv);
      for (const name of Object.keys(g.attributes)) {
        if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      }
      const n = g.attributes.position.count;
      const colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geos.push(g);
    }

    const merged = mergeGeometries(geos, false);
    if (!merged) {
      for (const g of geos) g.dispose();
      after += b.items.length;
      failed += b.items.length;
      continue;
    }

    const mergedMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: b.rough,
      metalness: b.metal,
      emissive: b.emissive,
      emissiveIntensity: b.emissiveIntensity,
      side: b.side,
      flatShading: b.flatShading,
    });

    for (const o of b.items) o.parent.remove(o);
    const mesh = new THREE.Mesh(merged, mergedMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    for (const g of geos) g.dispose();
    after += 1;
    mergedGroups++;
  }

  // En móvil no queremos sombras de mobiliario, tampoco en las mallas no fusionadas
  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
  });

  console.info(`[móvil] ${label}: ${before} -> ${after} (grupos ${mergedGroups}, sueltas ${singles}, fallidas ${failed}, omitidas ${skipped})`);
}

function buildFurniture() {
  // --- Dormitorio principal (matrimonial · cálido / madera) ---
  // Estancia: cabecero al ESTE (X≈944,5), puerta+armario al NORTE (Z≈642),
  // ventana al SUR (Z≈957,5), muro oeste RECTO (X≈574); bajante dentro del baño.
  const roble = '#d8be9c', lino = '#f4f1ea';

  // Alfombra bajo la cama
  box(250, 1.5, 190, '#d8c8b0', { x: 820, y: 0.75, z: 830, rough: 1 });

  // Cama canapé 135 × 200 (cabecero al este) · centrada entre armario y ventana
  box(200, 40, 135, '#c9ae8b', { x: 844, y: 20, z: 830, rough: 0.7 });   // canapé (base)
  box(190, 14, 130, lino, { x: 844, y: 47, z: 832, rough: 0.9 });        // colchón
  box(50, 12, 55, '#efe8dc', { x: 905, y: 51, z: 802, rough: 0.9 });     // almohada
  box(50, 12, 55, '#efe8dc', { x: 905, y: 51, z: 858, rough: 0.9 });     // almohada
  box(6, 120, 140, roble, { x: 941, y: 60, z: 830, rough: 0.55 });       // cabecero panelado

  // Mesillas (2) + apliques de lectura
  box(40, 50, 40, roble, { x: 924, y: 25, z: 752, rough: 0.55 });
  box(40, 50, 40, roble, { x: 924, y: 25, z: 908, rough: 0.55 });
  box(6, 26, 6, '#ffd9a0', { x: 941, y: 118, z: 752, rough: 0.5 });      // aplique
  box(6, 26, 6, '#ffd9a0', { x: 941, y: 118, z: 908, rough: 0.5 });      // aplique

  // --- Armario empotrado (carcasa hueca, puerta central abierta) ---
  // X 680–952 · Z 642–702 · Y 0–253 · 3 módulos con divisores
  box(272, 253, 4, roble, { x: 816, y: 126.5, z: 644, rough: 0.55 });    // trasera
  box(6, 253, 60, roble, { x: 683, y: 126.5, z: 672, rough: 0.55 });      // lateral izq.
  box(6, 253, 60, roble, { x: 949, y: 126.5, z: 672, rough: 0.55 });      // lateral der.
  box(272, 8, 60, roble, { x: 816, y: 249, z: 672, rough: 0.55 });        // techo
  box(272, 8, 60, roble, { x: 816, y: 4, z: 672, rough: 0.55 });          // suelo
  box(4, 237, 52, '#b99a75', { x: 768.5, y: 126.5, z: 672, rough: 0.5 }); // divisor
  box(4, 237, 52, '#b99a75', { x: 864, y: 126.5, z: 672, rough: 0.5 });   // divisor

  // Puertas correderas (la central, desplazada a la derecha)
  box(90.5, 240, 3, roble, { x: 725.25, y: 126, z: 698.5, rough: 0.5 });  // izq. cerrada
  box(90.5, 240, 3, roble, { x: 906.75, y: 126, z: 698.5, rough: 0.5 });  // der. cerrada
  box(90.5, 240, 3, roble, { x: 906.75, y: 126, z: 701.5, rough: 0.5 });  // central abierta
  box(2, 30, 2, '#3a3d42', { x: 766, y: 120, z: 700.5, rough: 0.35 });    // tiradores
  box(2, 30, 2, '#3a3d42', { x: 862.5, y: 120, z: 703.5, rough: 0.35 });

  // --- Interior del módulo central (X 770,5–861,5) ---
  box(86, 2, 2, '#8f9498', { x: 816, y: 218, z: 672, rough: 0.3 });       // barra de colgar
  const prendas = [
    { x: 777, h: 88, c: '#b8b0a2' }, { x: 791, h: 76, c: '#cdbfb0' },
    { x: 805, h: 95, c: '#a9b0b3' }, { x: 819, h: 70, c: '#d9c9b6' },
    { x: 833, h: 84, c: '#b7a58f' }, { x: 847, h: 92, c: '#9aa3a0' },
  ];
  for (const g of prendas) {
    box(1.5, 5, 1.5, '#c8ccd0', { x: g.x, y: 215, z: 672 });              // percha
    box(13, g.h, 32, g.c, { x: g.x, y: 213 - g.h / 2, z: 673, rough: 0.9 }); // prenda
  }
  // Cajones inferiores
  box(91, 78, 51, roble, { x: 816, y: 47, z: 671.5, rough: 0.55 });
  box(87, 34, 2, roble, { x: 816, y: 31, z: 698, rough: 0.5 });
  box(87, 34, 2, roble, { x: 816, y: 66, z: 698, rough: 0.5 });
  box(24, 2, 2, '#3a3d42', { x: 816, y: 42, z: 699.5, rough: 0.35 });
  box(24, 2, 2, '#3a3d42', { x: 816, y: 77, z: 699.5, rough: 0.35 });
  // Ropa doblada sobre los cajones
  box(26, 18, 30, '#cfc3b4', { x: 792, y: 95, z: 671, rough: 0.9 });
  box(24, 14, 28, '#b9b2a6', { x: 838, y: 93, z: 671, rough: 0.9 });
  // Balda superior + cajas
  box(91, 3, 51, '#b99a75', { x: 816, y: 231.5, z: 671.5, rough: 0.5 });
  box(30, 12, 34, '#b7a58f', { x: 795, y: 239, z: 671, rough: 0.8 });
  box(26, 10, 30, '#a9a39a', { x: 838, y: 238, z: 671, rough: 0.8 });
  { // Tira LED
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(86, 1, 2),
      new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf80', emissiveIntensity: 1.2 })
    );
    led.position.copy(pos(816, 230, 695));
    furnitureGroup.add(led);
  }
  const wardrobeLamp = new THREE.PointLight('#ffd9a3', 8, 150, 2);
  wardrobeLamp.position.copy(pos(816, 200, 675));
  furnitureGroup.add(wardrobeLamp);

  // Radiador eléctrico bajo la ventana (muro sur)
  box(140, 60, 10, '#f4f4f4', { x: 790, y: 30, z: 953, rough: 0.6 });

  // Armario alto de esquina junto al tabique del baño (detrás de la puerta)
  // X 574–614 (fondo 40) · Z 740–801 (ancho 61) · 200 alto · deja ~130 cm de paso a la cama
  box(40, 200, 61, roble, { x: 594, y: 100, z: 770.5, rough: 0.55 });
  box(2, 190, 55, '#b99a75', { x: 615, y: 98, z: 770.5, rough: 0.5 });   // hoja de puerta
  box(2.5, 20, 2.5, '#c8ccd0', { x: 617.5, y: 100, z: 775.5, rough: 0.3 }); // tirador vertical

  // Cómoda estrecha en el tabique de la cocina (cara este X 645,5)
  // X 645,5–680,5 (fondo 35) · Z 850–950 (largo 100) · 80 alto · deja ~64 cm de paso a la cama
  box(35, 80, 100, roble, { x: 663, y: 40, z: 900, rough: 0.55 });
  box(37, 3, 102, '#b99a75', { x: 663, y: 81.5, z: 900, rough: 0.5 }); // encimera
  for (let i = 0; i < 3; i++) {                                         // 3 cajones
    const cy = 18 + i * 23;
    box(2, 19, 92, '#d2b692', { x: 681.5, y: cy, z: 900, rough: 0.5 });
    box(2.5, 2.5, 26, '#c8ccd0', { x: 683.5, y: cy, z: 900, rough: 0.3 }); // tirador
  }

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
  cyl(2.5, 2.5, 95, cromo, { x: 443, y: 47, z: 853 }, 12);       // barra deslizante (muro cocina)
  cyl(5, 5, 3, cromo, { x: 443, y: 95, z: 853 }, 16);            // rociador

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

  // Mueble columna alto junto al lavabo (pared este, al sur del lavabo)
  // X 532–564 (fondo 32) · Z 714–754 (ancho 40) · 200 alto
  box(32, 200, 40, blanco, { x: 548, y: 100, z: 734, rough: 0.45 });      // cuerpo
  box(30, 6, 38, '#e3e1dc', { x: 548, y: 3, z: 734, rough: 0.5 });        // zócalo
  box(1.5, 72, 36, '#f7f6f2', { x: 531.2, y: 44, z: 734, rough: 0.4 });   // puerta inferior
  box(1.5, 18, 36, '#f7f6f2', { x: 531.2, y: 91, z: 734, rough: 0.4 });   // cajón 1
  box(1.5, 18, 36, '#f7f6f2', { x: 531.2, y: 111, z: 734, rough: 0.4 });  // cajón 2
  box(1.5, 76, 36, '#f7f6f2', { x: 531.2, y: 160, z: 734, rough: 0.4 });  // puerta superior
  box(2, 14, 2, cromo, { x: 529.8, y: 60, z: 750, rough: 0.3 });          // tirador puerta inf.
  box(2, 2, 20, cromo, { x: 529.8, y: 91, z: 734, rough: 0.3 });          // tirador cajón 1
  box(2, 2, 20, cromo, { x: 529.8, y: 111, z: 734, rough: 0.3 });         // tirador cajón 2
  box(2, 14, 2, cromo, { x: 529.8, y: 170, z: 750, rough: 0.3 });         // tirador puerta sup.

  // Inodoro en la pata de la L (E-O, tanque contra la columna)
  box(46, 40, 36, blanco, { x: 566, y: 20, z: 833, rough: 0.5 });   // taza (apunta al oeste)
  box(14, 55, 36, blanco, { x: 597, y: 47, z: 833, rough: 0.5 });   // tanque bajo (contra la columna)
  box(42, 5, 32, '#eef0f1', { x: 564, y: 41, z: 833, rough: 0.6 }); // tapa

  // Toallero eléctrico de escalera + perchero en la pared oeste
  box(3, 80, 3, cromo, { x: 414, y: 100, z: 668, rough: 0.35 });    // colector
  box(3, 80, 3, cromo, { x: 414, y: 100, z: 712, rough: 0.35 });    // colector
  for (let i = 0; i < 7; i++) {
    box(3, 2.5, 44, cromo, { x: 414, y: 66 + i * 11, z: 690, rough: 0.35 }); // barras
  }
  box(6, 8, 4, '#e8e6e1', { x: 414, y: 56, z: 690, rough: 0.4 });   // control
  box(3, 30, 4, cromo, { x: 411, y: 90, z: 655, rough: 0.4 });      // perchero

  buildKitchen();
}

// --- Cocina (Opción A: L norte+este + columna oeste + mesa para 4) ------------
function buildKitchen() {
  const blanc = '#f3f2ee', granito = '#2b2b30', acero = '#b9bdc1',
        negro = '#15161a', madera = '#c8a271', maderaOsc = '#a9855a';

  // ---- Encimera norte (Z 868-928): placa + trabajo ----
  box(250.5, 86, 60, blanc, { x: 505.25, y: 43, z: 898, rough: 0.3 });
  box(252.5, 4, 62, granito, { x: 506.25, y: 88, z: 898, rough: 0.4 });
  for (const x of [420, 480, 600]) {
    box(58, 78, 1, '#e8e6e1', { x, y: 41, z: 928.6, rough: 0.35 });   // frentes
    box(26, 2, 2, '#3a3d42', { x, y: 80, z: 930, rough: 0.4 });       // tiradores
  }
  box(60, 2, 50, negro, { x: 520, y: 91, z: 898, rough: 0.15 });      // vitrocerámica
  for (const [hx, hz] of [[505, 886], [535, 886], [505, 910], [535, 910]]) {
    cyl(7, 7, 0.6, '#33353a', { x: hx, y: 92.3, z: hz }, 20);         // zonas
  }

  // ---- Encimera este (Z 928-1142,5), bajo la ventana ----
  box(60, 86, 154.5, blanc, { x: 600.5, y: 43, z: 1065.25, rough: 0.3 });
  box(62, 4, 213.5, granito, { x: 600.5, y: 88, z: 1035.75, rough: 0.4 });
  box(40, 0.6, 30, '#6f7579', { x: 597, y: 90.2, z: 1035, rough: 0.25 });  // cubetas
  box(40, 0.6, 30, '#6f7579', { x: 597, y: 90.2, z: 1075, rough: 0.25 });
  cyl(2, 2, 24, acero, { x: 619, y: 102, z: 1055 }, 12);              // grifo
  box(4, 2, 14, acero, { x: 611, y: 113, z: 1055, rough: 0.3 });

  // ---- Lavadora (bajo encimera, Z 928-988) ----
  box(58, 85, 58, '#f4f4f4', { x: 601, y: 42.5, z: 958, rough: 0.3 });
  {
    const door = new THREE.Mesh(
      new THREE.CylinderGeometry(19, 19, 2, 24),
      new THREE.MeshStandardMaterial({ color: '#2a2d31', roughness: 0.2 })
    );
    door.rotation.z = Math.PI / 2;               // eje del cilindro en X → mira al oeste
    door.position.copy(pos(571, 40, 958));
    furnitureGroup.add(door);
  }
  box(2, 8, 52, '#d9dde0', { x: 571.5, y: 79, z: 958, rough: 0.3 }); // panel

  for (const z of [1010, 1070, 1120]) {
    box(1, 78, 52, '#e8e6e1', { x: 569.6, y: 41, z, rough: 0.35 });   // frentes este
    box(2, 2, 24, '#3a3d42', { x: 568.4, y: 80, z, rough: 0.4 });
  }

  // ---- Muebles altos ----
  box(250.5, 55, 33, blanc, { x: 505.25, y: 202.5, z: 884.5, rough: 0.3 }); // norte
  box(33, 55, 50, blanc, { x: 614, y: 202.5, z: 926, rough: 0.3 });   // este (mitad norte)
  { // tira LED bajo los muebles altos (luz de trabajo)
    const strip = new THREE.Mesh(new THREE.BoxGeometry(250, 1, 2),
      new THREE.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffcf80', emissiveIntensity: 0.9 }));
    strip.position.copy(pos(505.25, 174.5, 902));
    furnitureGroup.add(strip);
  }

  // Termo eléctrico 75 L en el hueco liberado (Z 951-1002,5)
  {
    const rT = 22.5, cxT = 608, czT = 977, y0T = 145, y1T = 230;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(rT, rT, y1T - y0T, 28),
      new THREE.MeshStandardMaterial({ color: '#f0efeb', roughness: 0.35 })
    );
    body.position.copy(pos(cxT, (y0T + y1T) / 2, czT));
    body.castShadow = true; body.receiveShadow = true;
    furnitureGroup.add(body);
    cyl(rT + 0.5, rT + 0.5, 2, '#d9d7d1', { x: cxT, y: y1T, z: czT }, 28);   // tapa sup.
    cyl(rT + 0.5, rT + 0.5, 2, '#d9d7d1', { x: cxT, y: y0T, z: czT }, 28);   // tapa inf.
    box(2, 14, 12, '#3a3d42', { x: cxT - rT + 0.5, y: 180, z: czT, rough: 0.4 }); // panel
    cyl(1.2, 1.2, 23, '#b9bdc1', { x: cxT - 6, y: 241.5, z: czT - 7 }, 10);  // tubos
    cyl(1.2, 1.2, 23, '#b9bdc1', { x: cxT - 6, y: 241.5, z: czT + 7 }, 10);
  }
  // Campana extractora de 90 cm (cubre la placa de 60)
  box(90, 22, 50, acero, { x: 520, y: 164, z: 892.5, rough: 0.35 });        // cuerpo
  box(92, 3, 52, '#9aa0a4', { x: 520, y: 151.5, z: 892.5, rough: 0.4 });    // ribete
  box(70, 1.5, 32, '#6f7579', { x: 520, y: 150, z: 892.5, rough: 0.5 });    // filtro
  box(6, 1, 6, '#ffe2b0', { x: 500, y: 149.2, z: 892.5, rough: 0.4 });      // luces
  box(6, 1, 6, '#ffe2b0', { x: 540, y: 149.2, z: 892.5, rough: 0.4 });
  for (const x of [460, 560]) box(1, 55, 1, '#dad8d2', { x, y: 202.5, z: 901.2 });

  // Salpicadero (90-150)
  box(250.5, 60, 1.2, '#f0efeb', { x: 505.25, y: 120, z: 868.6, rough: 0.35 });
  box(1.2, 60, 74.5, '#f0efeb', { x: 629.9, y: 120, z: 965.25, rough: 0.35 });
  box(1.2, 60, 30, '#f0efeb', { x: 629.9, y: 120, z: 1127.5, rough: 0.35 });

  // ---- Columna de altos en la pared oeste (Z 1012,5-1142,5) ----
  // (despensa eliminada; hueco libre Z 950-1012,5 junto a la entrada)
  box(60, 185, 70, blanc, { x: 307.5, y: 92.5, z: 1107.5, rough: 0.3 }); // frigorífico
  box(2, 40, 2, acero, { x: 339, y: 120, z: 1136.5, rough: 0.3 });       // tirador frigo

  box(60, 230, 60, blanc, { x: 307.5, y: 115, z: 1042.5, rough: 0.3 });  // columna horno
  box(3, 35, 44, acero, { x: 339, y: 167, z: 1042.5, rough: 0.3 });      // microondas
  box(1, 26, 34, negro, { x: 341, y: 167, z: 1042.5, rough: 0.15 });
  box(3, 50, 50, acero, { x: 339, y: 112, z: 1042.5, rough: 0.3 });      // horno
  box(1, 38, 42, negro, { x: 341, y: 112, z: 1042.5, rough: 0.15 });

  // ---- Mesa 120×70 + 4 sillas (contra la pared sur, sillas medio metidas) ----
  box(70, 4, 120, madera, { x: 455, y: 74, z: 1082.5, rough: 0.5 });
  for (const lx of [424, 486]) for (const lz of [1026.5, 1138.5]) {
    box(5, 72, 5, maderaOsc, { x: lx, y: 36, z: lz, rough: 0.5 });
  }
  function chair(cx, cz, backSide) {
    box(40, 4, 40, '#efe9df', { x: cx, y: 45, z: cz, rough: 0.5 });      // asiento
    for (const ox of [-17, 17]) for (const oz of [-17, 17]) {
      box(3, 43, 3, maderaOsc, { x: cx + ox, y: 21.5, z: cz + oz, rough: 0.5 });
    }
    box(4, 45, 40, '#efe9df', { x: cx + backSide * 18, y: 67.5, z: cz, rough: 0.5 }); // respaldo
  }
  chair(420, 1052.5, -1);  // lado oeste
  chair(420, 1112.5, -1);
  chair(490, 1052.5, 1);   // lado este
  chair(490, 1112.5, 1);

  // ---- Pequeños electrodomésticos (encimera norte, al oeste de la placa) ----
  // Freidora de aire
  box(30, 34, 34, '#33363a', { x: 401, y: 107, z: 897, rough: 0.45 });
  box(26, 2, 30, '#4a4e53', { x: 401, y: 125, z: 897, rough: 0.35 });
  box(24, 15, 1.5, '#22252a', { x: 401, y: 99, z: 914.2, rough: 0.4 });
  box(14, 3, 2, '#8a9096', { x: 401, y: 106, z: 916, rough: 0.3 });
  box(10, 4, 0.5, '#1a1c1f', { x: 401, y: 118, z: 914.3 });

  // Cafetera tipo Dolce Gusto (girada: frente al pasillo)
  box(20, 6, 30, '#26292d', { x: 436, y: 93, z: 897, rough: 0.4 });
  box(20, 28, 8, '#2e3237', { x: 436, y: 110, z: 886, rough: 0.4 });
  box(16, 7, 14, '#3a3f45', { x: 436, y: 120.5, z: 899, rough: 0.35 });
  box(14, 1.5, 10, '#4a4e53', { x: 436, y: 97, z: 899, rough: 0.4 });
  box(3, 6, 3, '#8a9096', { x: 436, y: 114, z: 899, rough: 0.3 });

  // Tostadora
  box(30, 16, 18, '#e2e5e8', { x: 467, y: 98, z: 893, rough: 0.4 });
  box(28, 1, 16, '#c9cdd0', { x: 467, y: 90.5, z: 893, rough: 0.4 });
  box(20, 0.6, 3, '#3a3d42', { x: 467, y: 106.3, z: 889 });
  box(20, 0.6, 3, '#3a3d42', { x: 467, y: 106.3, z: 897 });
  box(2, 6, 2, '#3a3d42', { x: 482.5, y: 101, z: 893, rough: 0.4 });

  // ---- Enchufes en la pared ----
  // Pared norte
  for (const sx of [385, 440, 600]) {
    box(8, 8, 1.5, '#f7f6f2', { x: sx, y: 130, z: 869.3, rough: 0.4 });
    box(2.5, 2.5, 0.6, '#3a3d42', { x: sx - 2.2, y: 130.5, z: 870.2 });
    box(2.5, 2.5, 0.6, '#3a3d42', { x: sx + 2.2, y: 130.5, z: 870.2 });
  }
  // Pared este (tramos de pared a ambos lados de la ventana)
  for (const sz of [970, 1125]) {
    box(1.5, 8, 8, '#f7f6f2', { x: 629.1, y: 130, z: sz, rough: 0.4 });
    box(0.6, 2.5, 2.5, '#3a3d42', { x: 628.2, y: 130.5, z: sz - 2.2 });
    box(0.6, 2.5, 2.5, '#3a3d42', { x: 628.2, y: 130.5, z: sz + 2.2 });
  }
}

// --- Cámaras rápidas ----------------------------------------------------------
const CAMERA_PRESETS = {
  planta: () => ({ p: new THREE.Vector3(0, 1250, 0), t: new THREE.Vector3(0, 0, 0) }),
  salita: () => ({ p: pos(700, 185, 560), t: pos(900, 110, 340) }),
  estudio: () => ({ p: pos(340, 185, 500), t: pos(150, 100, 340) }),
  hab2: () => ({ p: pos(600, 180, 500), t: pos(430, 90, 400) }),
  cocina: () => ({ p: pos(330, 175, 905), t: pos(540, 95, 1090) }),
  bano: () => ({ p: pos(488, 165, 740), t: pos(450, 120, 740) }),
  dorm: () => ({ p: pos(790, 165, 800), t: pos(790, 120, 980) }),
  armario: () => ({ p: pos(816, 175, 800), t: pos(816, 150, 672) }),
  balcon: () => ({ p: pos(760, 300, -60), t: pos(470, 60, 145) }),
  vestibulo: () => ({ p: pos(305, 170, 835), t: pos(395, 95, 748) }),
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

// Zoom con teclas +/- (modo órbita): acerca/aleja la cámara del objetivo
function zoomStep(factor) {
  const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
  let dist = offset.length() * factor;
  dist = THREE.MathUtils.clamp(dist, controls.minDistance, controls.maxDistance);
  offset.setLength(dist);
  camera.position.copy(controls.target).add(offset);
  controls.update();
}

// Pan con flechas (modo órbita): desplaza cámara y objetivo en el plano de la vista
function panBy(dRight, dUp) {
  const dist = camera.position.distanceTo(controls.target);
  const step = dist * 0.01;                 // 1% de la distancia por frame
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  camera.matrix.extractBasis(right, up, new THREE.Vector3());
  const move = new THREE.Vector3()
    .addScaledVector(right, dRight * step)
    .addScaledVector(up, dUp * step);
  camera.position.add(move);
  controls.target.add(move);
}

// --- Modo paseo (primera persona) ---------------------------------------------
function setMode(m) {
  mode = m;
  fiSetHover(null);
  fiCard.classList.add('hidden');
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
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (mode !== 'orbit') return;
  if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') zoomStep(0.85);
  else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') zoomStep(1.18);
});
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

// --- Ficha de muebles: clic → tarjeta con medidas -----------------------------
// Cajas en coordenadas del modelo [x0, x1, y0, y1, z0, z1] en cm.
// `boxes` permite varias cajas para un mismo tipo (p. ej. las 4 sillas).
const FURNITURE_ITEMS = [
  { name: 'Muebles bajos + encimera (norte)', box: [380, 630.5, 0, 90, 868, 928],
    color: '#f3f2ee', colorName: 'Blanco brillo · granito oscuro', note: 'Zona de la placa' },
  { name: 'Muebles bajos + encimera (este)', box: [570.5, 630.5, 0, 90, 928, 1142.5],
    color: '#f3f2ee', colorName: 'Blanco brillo · granito oscuro', note: 'Bajo la ventana' },
  { name: 'Placa vitrocerámica', box: [490, 550, 89, 92, 873, 923],
    color: '#15161a', colorName: 'Negro vitrocerámico', note: '4 zonas de cocción' },
  { name: 'Fregadero doble', box: [577, 617, 89, 91, 1020, 1090],
    color: '#6f7579', colorName: 'Acero inoxidable', note: '2 cubetas + grifo' },
  { name: 'Lavadora', box: [572, 630, 0, 85, 929, 987],
    color: '#f4f4f4', colorName: 'Blanco', note: 'Carga frontal, bajo encimera' },
  { name: 'Frigorífico', box: [277.5, 337.5, 0, 185, 1072.5, 1142.5],
    color: '#f3f2ee', colorName: 'Blanco', note: 'Tipo Liebherr, 70 cm de ancho' },
  { name: 'Columna horno + microondas', box: [277.5, 337.5, 0, 230, 1012.5, 1072.5],
    color: '#b9bdc1', colorName: 'Acero inoxidable encastrado', note: 'Microondas arriba · horno abajo' },
  { name: 'Muebles altos (norte)', box: [380, 630.5, 175, 230, 868, 901],
    color: '#f3f2ee', colorName: 'Blanco brillo', note: 'Con campana integrada' },
  { name: 'Muebles altos (este)', box: [597.5, 630.5, 175, 230, 901, 951],
    color: '#f3f2ee', colorName: 'Blanco brillo', note: 'Mitad norte · junto al termo' },
  { name: 'Termo eléctrico 75 L', box: [585.5, 630.5, 144, 231, 954.5, 999.5],
    color: '#f0efeb', colorName: 'Blanco', note: 'Vertical · 75 litros' },
  { name: 'Campana extractora', box: [475, 565, 149, 175, 867.5, 917.5],
    color: '#b9bdc1', colorName: 'Acero inoxidable', note: '90 cm · luces integradas' },
  { name: 'Freidora de aire', box: [386, 416, 90, 126, 880, 914],
    color: '#33363a', colorName: 'Gris antracita', note: 'Sobre la encimera' },
  { name: 'Cafetera Dolce Gusto', box: [426, 446, 90, 124, 882, 912],
    color: '#2e3237', colorName: 'Negra', note: 'Cápsulas · sobre la encimera' },
  { name: 'Tostadora', box: [452, 482, 90, 106.5, 884, 902],
    color: '#e2e5e8', colorName: 'Gris claro', note: '2 ranuras' },
  { name: 'Mesa de cocina', box: [420, 490, 0, 76, 1022.5, 1142.5],
    color: '#c8a271', colorName: 'Madera', note: '4 comensales · tablero 70 × 120' },
  { name: 'Silla de cocina', boxes: [
      [400, 440, 0, 90, 1032.5, 1072.5], [400, 440, 0, 90, 1092.5, 1132.5],
      [470, 510, 0, 90, 1032.5, 1072.5], [470, 510, 0, 90, 1092.5, 1132.5],
    ], color: '#efe9df', colorName: 'Madera clara', note: '4 unidades' },
];

// Fichas de la terraza (coordenadas [x0, x1, y0, y1, z0, z1])
const TERRACE_ITEMS = [
  { name: 'Mueble de almacenaje', box: [99.5, 139.5, 0, 189, 105, 185],
    color: '#b08a5e', colorName: 'Madera teca', note: '2 puertas · exterior' },
  { name: 'Mesa plegable', box: [845, 895, 0, 73.5, 130, 180],
    color: '#b08a5e', colorName: 'Madera teca', note: 'Redonda Ø50 · plegable' },
  { name: 'Silla plegable', boxes: [
      [810, 850, 0, 90, 135, 175], [890, 930, 0, 90, 135, 175],
    ], color: '#b08a5e', colorName: 'Madera teca', note: '2 unidades · plegables' },
  { name: 'Maceta con planta', boxes: [
      [144, 172, 0, 58, 101, 129], [636, 664, 0, 58, 101, 129], [914, 942, 0, 58, 101, 129],
    ], color: '#b06a4a', colorName: 'Terracota · planta verde', note: '3 unidades' },
  { name: 'Alfombra exterior', box: [800, 940, 0, 1, 129, 181],
    color: '#cbb89a', colorName: 'Beige', note: 'Bajo la mesa de café' },
  { name: 'Farolillo', box: [864, 876, 73.5, 86.5, 149, 161],
    color: '#ffcf80', colorName: 'Luz cálida', note: 'Sobre la mesa' },
  { name: 'Aplique de pared', box: [99.5, 109, 198, 211, 134, 156],
    color: '#ffcf80', colorName: 'Luz cálida', note: 'Muro oeste' },
];

// Fichas del dormitorio principal (coordenadas [x0, x1, y0, y1, z0, z1])
const BEDROOM_ITEMS = [
  { name: 'Cama canapé', box: [744, 944, 0, 54, 762.5, 897.5],
    color: '#c9ae8b', colorName: 'Madera clara · lino', note: '135 × 200 · canapé' },
  { name: 'Cabecero', box: [938, 944, 0, 120, 760, 900],
    color: '#d8be9c', colorName: 'Roble pálido', note: 'Panelado' },
  { name: 'Mesilla de noche', boxes: [
      [904, 944, 0, 50, 732, 772], [904, 944, 0, 50, 888, 928],
    ], color: '#d8be9c', colorName: 'Roble pálido', note: '2 unidades' },
  { name: 'Armario empotrado', box: [680, 952, 0, 253, 642, 702],
    color: '#d8be9c', colorName: 'Roble pálido', note: 'Puerta central abierta · interior visible' },
  { name: 'Armario alto', box: [574, 614, 0, 200, 740, 801],
    color: '#d8be9c', colorName: 'Roble pálido', note: 'Detrás de la puerta' },
  { name: 'Cómoda', box: [645.5, 680.5, 0, 83, 850, 950],
    color: '#d8be9c', colorName: 'Roble pálido', note: '3 cajones' },
  { name: 'Alfombra', box: [695, 945, 0, 1.5, 735, 925],
    color: '#d8c8b0', colorName: 'Beige', note: 'Bajo la cama' },
  { name: 'Radiador eléctrico', box: [720, 860, 0, 60, 948, 958],
    color: '#f4f4f4', colorName: 'Blanco', note: 'Bajo la ventana' },
  { name: 'Aplique de lectura', boxes: [
      [938, 944, 105, 131, 749, 755], [938, 944, 105, 131, 905, 911],
    ], color: '#ffd9a0', colorName: 'Luz cálida', note: '2 unidades' },
];

// Fichas del baño (coordenadas [x0, x1, y0, y1, z0, z1])
const BATHROOM_ITEMS = [
  { name: 'Plato de ducha', box: [408, 478, 0, 6, 758, 858],
    color: '#cfd2d4', colorName: 'Gres', note: 'Walk-in · 70 × 100' },
  { name: 'Mampara de ducha', box: [477, 479, 0, 200, 758, 858],
    color: '#cfe4ec', colorName: 'Cristal templado', note: 'Fija · 100 cm' },
  { name: 'Columna de ducha', box: [438, 448, 0, 98, 848, 858],
    color: '#c8ccd0', colorName: 'Cromo', note: 'Barra + rociador · muro cocina' },
  { name: 'Lavabo con mueble', box: [516, 564, 0, 80, 647.5, 712.5],
    color: '#f4f4f4', colorName: 'Blanco', note: 'Encimera y grifo incluidos' },
  { name: 'Espejo', box: [558, 562, 90, 180, 650, 710],
    color: '#e9f1f6', colorName: 'Retroiluminado', note: 'Sobre el lavabo' },
  { name: 'Inodoro', box: [543, 604, 0, 75, 815, 851],
    color: '#f4f4f4', colorName: 'Blanco', note: 'Tanque contra la columna' },
  { name: 'Mueble columna baño', box: [532, 564, 0, 200, 714, 754],
    color: '#f4f4f4', colorName: 'Blanco', note: 'Armario + 2 cajones + armario' },
  { name: 'Toallero eléctrico', box: [411, 417, 52, 140, 666, 714],
    color: '#c8ccd0', colorName: 'Cromo', note: 'Escalera · 50 × 80' },
  { name: 'Perchero', box: [409.5, 412.5, 75, 105, 653, 657],
    color: '#c8ccd0', colorName: 'Cromo', note: 'Junto a la puerta' },
];

// Fichas del vestíbulo (coordenadas [x0, x1, y0, y1, z0, z1])
const VESTIBULE_ITEMS = [
  { name: 'Mueble recibidor', box: [368, 403, 0, 87, 710, 810],
    color: '#d8be9c', colorName: 'Roble pálido', note: 'Zapatero · 2 puertas' },
  { name: 'Espejo', box: [399, 403, 105, 205, 720, 800],
    color: '#e9f1f6', colorName: 'Marco roble', note: 'Sobre el recibidor' },
  { name: 'Perchero', box: [391, 403, 150, 197, 645, 695],
    color: '#d8be9c', colorName: 'Roble pálido', note: '3 ganchos + repisa' },
  { name: 'Paragüero', box: [379, 397, 0, 76, 816, 834],
    color: '#3a3d42', colorName: 'Metal negro', note: 'Con 2 paraguas' },
  { name: 'Alfombra', box: [300, 390, 0, 1, 645, 700],
    color: '#cbb89a', colorName: 'Beige', note: 'Entrada' },
  { name: 'Aplique de pared', box: [392, 403, 208, 224, 752, 768],
    color: '#ffcf80', colorName: 'Luz cálida', note: 'Sobre el espejo' },
];

// Fichas del estudio (coordenadas [x0, x1, y0, y1, z0, z1])
const STUDY_ITEMS = [
  { name: 'Escritorio elevable', box: [100, 170, 0, 76, 210, 350],
    color: '#d8be9c', colorName: 'Roble pálido · estructura negra', note: 'Altura regulable · motorizado' },
  { name: 'Librería', boxes: [
      [100, 130, 0, 240, 355, 534], [130, 230, 0, 240, 504, 534],
    ], color: '#d8be9c', colorName: 'Roble pálido', note: 'L en 2 paredes · 8 baldas · 691 libros' },
  { name: 'Monitor', box: [117, 133, 75, 125, 248, 312],
    color: '#1b1d21', colorName: 'Negro', note: '27 pulgadas' },
  { name: 'Silla ergonómica', box: [172, 219, 0, 120, 240, 320],
    color: '#3a3f45', colorName: 'Gris antracita', note: 'Base de 5 radios · apoyabrazos' },
  { name: 'Sofá', box: [305, 375, 0, 85, 300, 440],
    color: '#b3aa9c', colorName: 'Tejido gris cálido', note: '2 plazas' },
  { name: 'Lámpara de pie', box: [333, 357, 0, 163, 243, 267],
    color: '#ffcf80', colorName: 'Luz cálida', note: 'Junto al sofá' },
];

// Fichas de la habitación de invitados (coordenadas [x0, x1, y0, y1, z0, z1])
const GUEST_ROOM_ITEMS = [
  { name: 'Cama de invitados', box: [385, 505, 0, 90, 334, 534],
    color: '#d8be9c', colorName: 'Roble claro · lino', note: '120 × 200' },
  { name: 'Armario', box: [600, 660, 0, 200, 245, 365],
    color: '#f7f4ee', colorName: 'Blanco roto', note: '2 puertas · tiradores roble' },
  { name: 'Consola', box: [385, 440, 0, 78, 240, 330],
    color: '#d8be9c', colorName: 'Roble claro', note: 'Con cajón' },
  { name: 'Espejo', box: [384, 388, 108, 172, 253, 317],
    color: '#e9f1f6', colorName: 'Marco roble', note: 'Redondo Ø60' },
  { name: 'Mesilla', box: [508, 543, 0, 78, 500, 530],
    color: '#d8be9c', colorName: 'Roble claro', note: 'Con lámpara' },
  { name: 'Alfombra', box: [410, 570, 0, 1.5, 215, 325],
    color: '#d9cdb9', colorName: 'Lino', note: '160 × 110' },
  { name: 'Cuadro', box: [440, 510, 110, 160, 531, 534],
    color: '#dfe6e2', colorName: 'Marco roble', note: 'Sobre el cabecero' },
  { name: 'Cortinas', box: [405, 515, 0, 219, 201, 209],
    color: '#ece5d8', colorName: 'Lino', note: '2 paños + estor' },
  { name: 'Lámpara colgante', box: [504, 536, 217, 253, 354, 386],
    color: '#ece5d8', colorName: 'Lino · luz cálida', note: 'Centro del cuarto' },
  { name: 'Planta', box: [623, 641, 0, 50, 213, 231],
    color: '#4e7d4f', colorName: 'Verde', note: 'Esquina noreste' },
];

// Fichas de la salita (coordenadas [x0, x1, y0, y1, z0, z1])
const SALITA_ITEMS = [
  { name: 'Sofá', box: [854.5, 944.5, 0, 80, 250, 470],
    color: '#c9bfb1', colorName: 'Beige · cojines salvia/terracota', note: '3 plazas' },
  { name: 'Mesa de centro', box: [755, 815, 0, 42, 315, 425],
    color: '#d8be9c', colorName: 'Roble pálido', note: '60 × 110' },
  { name: 'Alfombra', box: [720, 870, 0, 1.5, 280, 500],
    color: '#d9cdb9', colorName: 'Crema', note: '150 × 220' },
  { name: 'Televisor', box: [670, 676, 100, 160, 325, 425],
    color: '#15171b', colorName: 'Negro', note: '55 pulgadas' },
  { name: 'Mueble TV', box: [670, 715, 0, 45, 310, 440],
    color: '#f7f4ee', colorName: 'Blanco roto', note: '2 cajones' },
  { name: 'Mesa de labores extensible', box: [760, 900, 0, 77, 572, 632],
    color: '#d8be9c', colorName: 'Roble pálido', note: '140 → 180 cm' },
  { name: 'Máquina de coser', box: [797, 838, 77, 103, 594, 620],
    color: '#e8e4dc', colorName: 'Blanco roto · gris', note: 'Doméstica' },
  { name: 'Silla de labores', box: [790, 828, 0, 87, 545, 583],
    color: '#d8be9c', colorName: 'Roble pálido · cojín terracota', note: 'Medio metida' },
  { name: 'Cajonera', box: [860, 898, 0, 70, 576, 628],
    color: '#f7f4ee', colorName: 'Blanco roto', note: '3 cajones' },
  { name: 'Estante de pared', box: [760, 900, 148, 171, 614, 632],
    color: '#d8be9c', colorName: 'Roble pálido', note: 'Con cajas' },
  { name: 'Lámpara de pie', box: [878, 902, 0, 163, 483, 507],
    color: '#f1e7d3', colorName: 'Luz cálida', note: 'Junto al sofá' },
  { name: 'Planta', box: [921, 939, 0, 55, 219, 237],
    color: '#4e7d4f', colorName: 'Verde', note: 'Junto a la ventana' },
  { name: 'Cortinas', box: [670, 944.5, 0, 219, 201, 209],
    color: '#e9e2d6', colorName: 'Lino claro', note: '2 paños + estor' },
];

const ALL_ITEMS = [...FURNITURE_ITEMS, ...TERRACE_ITEMS, ...BEDROOM_ITEMS, ...BATHROOM_ITEMS, ...VESTIBULE_ITEMS, ...STUDY_ITEMS, ...GUEST_ROOM_ITEMS, ...SALITA_ITEMS];

const fiCard = document.getElementById('fi-card');
const fiName = document.getElementById('fi-name');
const fiBody = document.getElementById('fi-body');
const fiBox = new THREE.Box3();
const fiHelper = new THREE.Box3Helper(fiBox, 0xd8b06a);
fiHelper.material.depthTest = false;
fiHelper.material.transparent = true;
fiHelper.material.opacity = 0.95;
fiHelper.renderOrder = 999;
fiHelper.visible = false;
scene.add(fiHelper);

const fiRay = new THREE.Raycaster();
const fiNdc = new THREE.Vector2();

function fiHits(e) {
  const groups = [furnitureGroup, terraceGroup].filter((g) => g.visible);
  if (!groups.length) return [];
  fiNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  fiNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  fiRay.setFromCamera(fiNdc, camera);
  return fiRay.intersectObjects(groups, true).filter((h) => h.object.isMesh && h.object.visible);
}

// Devuelve la ficha cuya caja (la más pequeña) contiene el punto de impacto
function fiItemAt(point) {
  const mx = point.x + cx, my = point.y, mz = point.z + cz;
  let best = null, bestVol = Infinity;
  for (const it of ALL_ITEMS) {
    for (const b of (it.boxes || [it.box])) {
      if (mx < b[0] - 5 || mx > b[1] + 5 || my < b[2] - 5 || my > b[3] + 5 ||
          mz < b[4] - 5 || mz > b[5] + 5) continue;
      const vol = (b[1] - b[0]) * (b[3] - b[2]) * (b[5] - b[4]);
      if (vol < bestVol) { bestVol = vol; best = { item: it, box: b }; }
    }
  }
  return best;
}

function fiSetHover(hit) {
  if (!hit) { fiHelper.visible = false; return; }
  const b = hit.box;
  fiBox.min.set(b[0] - cx, b[2], b[4] - cz);
  fiBox.max.set(b[1] - cx, b[3], b[5] - cz);
  fiHelper.visible = true;
}

const fiFmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function fiShow(hit) {
  const b = hit.box, it = hit.item;
  fiName.textContent = it.name;
  const bp = budget[it.name];
  const price = bp && Number.isFinite(bp.price)
    ? bp.price
    : (BUDGET_PRICES[it.name] != null ? BUDGET_PRICES[it.name] : null);
  const qty = bp && Number.isFinite(bp.qty)
    ? bp.qty
    : (BUDGET_QTY[it.name] != null ? BUDGET_QTY[it.name] : 1);
  const priceLabel = qty > 1 ? 'Precio aproximado / ud.' : 'Precio aproximado';
  const priceRow = price == null
    ? `<div class="fi-row fi-price"><span>${priceLabel}</span><span class="fi-muted">No estimado</span></div>`
    : `<div class="fi-row fi-price"><span>${priceLabel}</span><span>${money(price)}</span></div>`;
  fiBody.innerHTML =
    `<div class="fi-row"><span>Ancho</span><span>${fiFmt(b[1] - b[0])} cm</span></div>` +
    `<div class="fi-row"><span>Largo / fondo</span><span>${fiFmt(b[5] - b[4])} cm</span></div>` +
    `<div class="fi-row"><span>Alto</span><span>${fiFmt(b[3] - b[2])} cm</span></div>` +
    `<div class="fi-color"><span class="fi-swatch" style="background:${it.color}"></span>${it.colorName || it.color}</div>` +
    priceRow +
    (it.note ? `<div class="fi-note">${it.note}</div>` : '');
  fiCard.classList.remove('hidden');
}

document.getElementById('fi-close').addEventListener('click', () => {
  fiCard.classList.add('hidden');
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (mode !== 'orbit' || measureMode || noteMode || (!furnitureGroup.visible && !terraceGroup.visible)) { fiSetHover(null); return; }
  const hits = fiHits(e);
  fiSetHover(hits.length ? fiItemAt(hits[0].point) : null);
});

renderer.domElement.addEventListener('pointerleave', () => fiSetHover(null));

let fiDown = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  fiDown = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  const d = fiDown; fiDown = null;
  if (!d || d.b !== 0 || e.button !== 0) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 700) return;
  if (mode !== 'orbit' || measureMode || noteMode || (!furnitureGroup.visible && !terraceGroup.visible)) return;
  const hits = fiHits(e);
  const hit = hits.length ? fiItemAt(hits[0].point) : null;
  if (hit) fiShow(hit); else fiCard.classList.add('hidden');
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

// Hora, tour, recursos y estado
document.getElementById('hour-range').addEventListener('input', (e) => applyTime(parseFloat(e.target.value)));
document.getElementById('tour-btn').addEventListener('click', () => { if (tourTimer) stopTour(); else startTour(); });
document.getElementById('shot-btn').addEventListener('click', captureView);
document.getElementById('plan-btn').addEventListener('click', capturePlan);
document.getElementById('list-btn').addEventListener('click', openList);
document.getElementById('list-close').addEventListener('click', () => document.getElementById('list-modal').classList.add('hidden'));
document.getElementById('list-csv').addEventListener('click', exportCSV);
document.querySelectorAll('#list-tabs .tab').forEach((t) => {
  t.addEventListener('click', () => {
    budgetTab = t.dataset.tab;
    renderBudget();
  });
});
document.getElementById('share-btn').addEventListener('click', shareView);
document.getElementById('reset-btn').addEventListener('click', resetView);
document.getElementById('note-btn').addEventListener('click', () => setNoteMode(!noteMode));
document.getElementById('notes-btn').addEventListener('click', openNotes);
document.getElementById('notes-close').addEventListener('click', () => document.getElementById('notes-modal').classList.add('hidden'));
document.getElementById('t-notas').addEventListener('change', (e) => { notesGroup.visible = e.target.checked; });
document.getElementById('work-btn').addEventListener('click', () => setWorkMode(!workMode));
renderer.domElement.addEventListener('pointerdown', () => { if (tourTimer) stopTour(); });
window.addEventListener('keydown', (e) => { if (tourTimer && /^(Key|Arrow)/.test(e.code)) stopTour(); });
document.getElementById('hud').addEventListener('change', scheduleSave);
controls.addEventListener('end', scheduleSave);

// Clic: colocar anotación o abrir una existente
renderer.domElement.addEventListener('click', (e) => {
  if (mode !== 'orbit' || measureMode) return;
  if (noteMode) {
    const p = pickNotePoint(e);
    if (!p) return;
    const text = window.prompt('Nota:', '');
    if (text && text.trim()) {
      notes.push({ x: p.x, y: p.y, z: p.z, text: text.trim() });
      renderNotes();
      scheduleSave();
      toast('Nota añadida');
    }
    return;
  }
  if (!notesGroup.visible || !notes.length) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const py = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(px, py), camera);
  const hits = ray.intersectObject(notesGroup, true).filter((h) => h.object.userData.noteIndex != null);
  if (hits.length) setNoteCard(hits[0].object.userData.noteIndex);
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
  if (!e.target.checked) {
    fiSetHover(null);
    fiCard.classList.add('hidden');
  }
});
document.getElementById('t-puertas').addEventListener('change', (e) => {
  doorsGroup.visible = e.target.checked;
  document.getElementById('door-state').disabled = !e.target.checked;
  document.getElementById('door-state-row').style.opacity = e.target.checked ? '1' : '0.45';
});
document.getElementById('door-state').addEventListener('change', (e) => {
  buildDoors(e.target.value);
});
document.getElementById('t-ventanas').addEventListener('change', (e) => {
  windowsGroup.visible = e.target.checked;
});
document.getElementById('t-terraza').addEventListener('change', (e) => {
  terraceGroup.visible = e.target.checked;
});
document.getElementById('t-mediciones').addEventListener('change', (e) => {
  medidasGroup.visible = e.target.checked;
});
document.getElementById('t-instalaciones').addEventListener('change', (e) => {
  installGroup.visible = e.target.checked;
});

// Pintura de paredes por estancia
const paintRoomSel = document.getElementById('paint-room');
const paintColorInput = document.getElementById('paint-color');
const paintResetBtn = document.getElementById('paint-reset');
function syncPaintInput() {
  paintColorInput.value = paintColors[paintRoomSel.value] || PAINT_BASE;
}
paintRoomSel.addEventListener('change', syncPaintInput);
paintColorInput.addEventListener('input', () => setPaintColor(paintRoomSel.value, paintColorInput.value));
if (paintResetBtn) {
  paintResetBtn.addEventListener('click', () => {
    setPaintColor(paintRoomSel.value, PAINT_BASE);
    syncPaintInput();
  });
}
syncPaintInput();
// --- Minimapa (solo escritorio) ----------------------------------------------
// En móvil no se crea el canvas, ni el contexto 2D, ni el handler de clic.
// drawMinimap queda como no-op para que el bucle principal no cambie.
let drawMinimap = () => {};

function setupMinimap() {
  const MINIMAP_ROOMS = [
    { x0: 99.5, x1: 375, z0: 202.5, z1: 534 },     // Estudio
    { x0: 385, x1: 660, z0: 202.5, z1: 534 },      // Habitación 2
    { x0: 670, x1: 944.5, z0: 202.5, z1: 632 },    // Salita
    { x0: 277.5, x1: 660, z0: 544, z1: 632 },      // Pasillo
    { x0: 277.5, x1: 403, z0: 637, z1: 858 },      // Vestíbulo
    { x0: 408, x1: 564, z0: 642, z1: 858 },        // Baño
    { x0: 574, x1: 944.5, z0: 642, z1: 957.5 },    // Dormitorio
    { x0: 277.5, x1: 630.5, z0: 868, z1: 1142.5 }, // Cocina
    { x0: 99.5, x1: 944.5, z0: 95, z1: 187.5 },    // Balcón
  ];
  const MAP_BOUNDS = { x0: 84.5, x1: 959.5, z0: 89, z1: 1157.5 };
  const minimapCanvas = document.createElement('canvas');
  minimapCanvas.id = 'minimap';
  minimapCanvas.width = 360;
  minimapCanvas.height = 360;
  minimapCanvas.title = 'Minimapa · clic para ir a una estancia';
  document.body.appendChild(minimapCanvas);
  const mctx = minimapCanvas.getContext('2d');
  const MAP_W = 180, MAP_H = 180, MAP_PAD = 8;
  const mapScale = Math.min((MAP_W - MAP_PAD * 2) / (MAP_BOUNDS.x1 - MAP_BOUNDS.x0),
                            (MAP_H - MAP_PAD * 2) / (MAP_BOUNDS.z1 - MAP_BOUNDS.z0));
  const mapOffX = MAP_PAD + ((MAP_W - MAP_PAD * 2) - (MAP_BOUNDS.x1 - MAP_BOUNDS.x0) * mapScale) / 2;
  const mapOffY = MAP_PAD + ((MAP_H - MAP_PAD * 2) - (MAP_BOUNDS.z1 - MAP_BOUNDS.z0) * mapScale) / 2;
  const mToX = (x) => mapOffX + (x - MAP_BOUNDS.x0) * mapScale;
  const mToY = (z) => mapOffY + (z - MAP_BOUNDS.z0) * mapScale;

  drawMinimap = function drawMinimap() {
    if (minimapCanvas.style.display === 'none') return;
    mctx.setTransform(2, 0, 0, 2, 0, 0);
    mctx.clearRect(0, 0, MAP_W, MAP_H);
    for (const r of MINIMAP_ROOMS) {
      mctx.fillStyle = 'rgba(255,255,255,0.07)';
      mctx.strokeStyle = 'rgba(255,255,255,0.30)';
      mctx.lineWidth = 1;
      mctx.fillRect(mToX(r.x0), mToY(r.z0), (r.x1 - r.x0) * mapScale, (r.z1 - r.z0) * mapScale);
      mctx.strokeRect(mToX(r.x0), mToY(r.z0), (r.x1 - r.x0) * mapScale, (r.z1 - r.z0) * mapScale);
    }
    const mx = camera.position.x + cx, mz = camera.position.z + cz;
    const dx = controls.target.x - camera.position.x;
    const dz = controls.target.z - camera.position.z;
    mctx.save();
    mctx.translate(mToX(mx), mToY(mz));
    mctx.rotate(Math.atan2(dz, dx));
    mctx.fillStyle = '#d8b06a';
    mctx.beginPath();
    mctx.moveTo(8, 0); mctx.lineTo(-5, 5); mctx.lineTo(-5, -5); mctx.closePath();
    mctx.fill();
    mctx.restore();
  };

  minimapCanvas.addEventListener('click', (e) => {
    const rect = minimapCanvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const py = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const wx = MAP_BOUNDS.x0 + (px - mapOffX) / mapScale;
    const wz = MAP_BOUNDS.z0 + (py - mapOffY) / mapScale;
    const room = MINIMAP_ROOMS.find((r) => wx >= r.x0 && wx <= r.x1 && wz >= r.z0 && wz <= r.z1);
    if (!room) return;
    const cxr = (room.x0 + room.x1) / 2, czr = (room.z0 + room.z1) / 2;
    if (mode === 'walk') setMode('orbit');
    flyTo(pos(cxr, 340, czr + 320), pos(cxr, 90, czr));
  });

  document.getElementById('t-minimap').addEventListener('change', (e) => {
    minimapCanvas.style.display = e.target.checked ? 'block' : 'none';
  });
}

if (!IS_MOBILE) setupMinimap();

// Colisiones en paseo
function canStand(x, z, ox, oz) {
  const mx = x + cx, mz = z + cz;
  const omx = ox + cx, omz = oz + cz;
  for (const it of ALL_ITEMS) {
    for (const b of (it.boxes || [it.box])) {
      if (b[3] < 40 || b[2] > 170) continue;
      const insideNew = mx > b[0] - 20 && mx < b[1] + 20 && mz > b[4] - 20 && mz < b[5] + 20;
      if (!insideNew) continue;
      const insideOld = omx > b[0] - 20 && omx < b[1] + 20 && omz > b[4] - 20 && omz < b[5] + 20;
      if (!insideOld) return false;
    }
  }
  return true;
}

function wallBlocked(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return false;
  const ray = new THREE.Raycaster(
    new THREE.Vector3(x0, 165, z0),
    new THREE.Vector3(dx / dist, 0, dz / dist),
    0, dist + 22
  );
  const groups = [modelGroup, doorsGroup, windowsGroup].filter((g) => g.visible);
  const hits = ray.intersectObjects(groups, true)
    .filter((h) => h.object.isMesh && h.object.visible && h.point.y > 5);
  return hits.length > 0;
}

// --- Bucle principal -------------------------------------------------------------
const clock = new THREE.Clock();
const MOVE_SPEED = 170;   // cm/s

function smoothstep(t) { return t * t * (3 - 2 * t); }

// --- Hora del día, tour, capturas, lista de mobiliario y estado --------------
let currentHour = 12;
const MODE_HOUR = { dia: 12, atardecer: 19, noche: 22 };

function smoothRange(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function hourPhase(h) {
  if (h < 8) return 'Amanecer';
  if (h < 17) return 'Día';
  if (h < 20) return 'Atardecer';
  return 'Noche';
}

function updateHourLabel() {
  const v = document.getElementById('hour-val');
  if (!v) return;
  const hh = Math.floor(currentHour), mm = Math.round((currentHour - hh) * 60);
  v.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${hourPhase(currentHour)}`;
}

function applyTime(h) {
  lightingMode = 'custom';
  currentHour = h;
  const day = smoothRange(5.5, 8, h) * (1 - smoothRange(17, 20, h));
  const az = Math.PI * (Math.min(Math.max(h, 6), 18) - 6) / 12;
  sunNE.position.set(Math.cos(az) * 900, 140 + day * 780, -420);
  sunNE.intensity = 2.6 * Math.pow(day, 0.6);
  sunSE.intensity = 0.05 + 0.35 * day;
  const sunCol = new THREE.Color('#ff8a4c').lerp(new THREE.Color('#fff2dd'), smoothRange(0.15, 0.8, day));
  sunNE.color.copy(sunCol);
  sunSE.color.copy(sunCol).lerp(new THREE.Color('#e9ecff'), 0.5);
  hemi.intensity = 0.3 + 0.55 * day;
  hemi.color.copy(new THREE.Color('#5b6f94').lerp(new THREE.Color('#fff6e8'), day)
    .lerp(new THREE.Color('#ffcf9e'), (1 - smoothRange(0.2, 0.7, day)) * 0.5));
  hemi.groundColor.copy(new THREE.Color('#232a38').lerp(new THREE.Color('#b0a899'), day));
  scene.background.copy(
    new THREE.Color('#070b12').lerp(new THREE.Color('#e9b184'), smoothRange(0, 0.35, day))
      .lerp(new THREE.Color('#e7e4dc'), smoothRange(0.35, 1, day))
  );
  ground.material.color.copy(new THREE.Color('#1a1f26').lerp(new THREE.Color('#cfc9bc'), day));
  renderer.toneMappingExposure = 1.0 + 0.1 * day;
  const fPl = 0.08 + 0.32 * (1 - day);
  const fLamp = 0.1 + 0.5 * (1 - day);
  for (const l of interiorLights) l.light.intensity = l.base * (l.plafon ? fPl : fLamp);
  const envInt = 0.05 + 0.22 * day;
  for (const m of envMaterials) m.envMapIntensity = envInt;
  const range = document.getElementById('hour-range');
  if (range) range.value = String(h);
  updateHourLabel();
  scheduleSave();
}

// --- Tour guiado --------------------------------------------------------------
const TOUR_STEPS = [
  { cam: 'salita', title: 'Salón · balcón' },
  { cam: 'cocina', title: 'Cocina' },
  { cam: 'dorm', title: 'Dormitorio principal' },
  { cam: 'estudio', title: 'Estudio' },
  { cam: 'hab2', title: 'Habitación de invitados' },
  { cam: 'bano', title: 'Baño' },
  { cam: 'vestibulo', title: 'Vestíbulo' },
  { cam: 'balcon', title: 'Balcón · terraza' },
  { cam: 'planta', title: 'Planta general' },
];
let tourIndex = -1, tourTimer = null;

function startTour() {
  if (mode === 'walk') setMode('orbit');
  tourIndex = -1;
  const cap = document.getElementById('tour-caption');
  cap.classList.remove('hidden');
  document.getElementById('tour-btn').classList.add('active');
  nextTour();
}
function nextTour() {
  tourIndex++;
  if (tourIndex >= TOUR_STEPS.length) { stopTour(); return; }
  const step = TOUR_STEPS[tourIndex];
  const preset = CAMERA_PRESETS[step.cam];
  if (preset) { const { p, t } = preset(); flyTo(p, t); }
  const cap = document.getElementById('tour-caption');
  cap.textContent = step.title;
  cap.classList.add('show');
  tourTimer = setTimeout(nextTour, 4500);
}
function stopTour() {
  clearTimeout(tourTimer);
  tourTimer = null;
  tourIndex = -1;
  const cap = document.getElementById('tour-caption');
  cap.classList.remove('show');
  cap.classList.add('hidden');
  document.getElementById('tour-btn').classList.remove('active');
}

// --- Capturas ----------------------------------------------------------------
function downloadURL(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function captureView() {
  renderer.render(scene, camera);
  downloadURL(renderer.domElement.toDataURL('image/png'), 'santutxu-vista.png');
  toast('Vista guardada como PNG');
}
function capturePlan() {
  const w = window.innerWidth, h = window.innerHeight, aspect = w / h;
  const half = 650;
  const ortho = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.1, 5000);
  ortho.position.set(0, 2000, 0);
  ortho.up.set(0, 0, -1);
  ortho.lookAt(0, 0, 0);
  const prevBg = scene.background.clone();
  scene.background.set('#f2efe9');
  renderer.render(scene, ortho);
  downloadURL(renderer.domElement.toDataURL('image/png'), 'santutxu-plano.png');
  scene.background.copy(prevBg);
  renderer.render(scene, camera);
  toast('Plano cenital guardado');
}

// --- Lista de mobiliario ------------------------------------------------------
const LIST_GROUPS = [
  ['Salita', () => SALITA_ITEMS],
  ['Cocina', () => FURNITURE_ITEMS],
  ['Dormitorio principal', () => BEDROOM_ITEMS],
  ['Baño', () => BATHROOM_ITEMS],
  ['Estudio', () => STUDY_ITEMS],
  ['Habitación de invitados', () => GUEST_ROOM_ITEMS],
  ['Vestíbulo', () => VESTIBULE_ITEMS],
  ['Terraza', () => TERRACE_ITEMS],
];

function itemDims(it) {
  const b = (it.boxes && it.boxes[0]) || it.box;
  const w = b[1] - b[0], d = b[5] - b[4], h = b[3] - b[2];
  const f = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return [f(w), f(d), f(h)];
}

// --- Presupuesto y materiales ------------------------------------------------
const BUDGET_PRICES = {
  'Muebles bajos + encimera (norte)': 1800, 'Muebles bajos + encimera (este)': 1500,
  'Placa vitrocerámica': 350, 'Fregadero doble': 200, 'Lavadora': 450,
  'Frigorífico': 700, 'Columna horno + microondas': 650, 'Muebles altos (norte)': 900,
  'Muebles altos (este)': 300, 'Campana extractora': 250, 'Termo eléctrico 75 L': 250,
  'Freidora de aire': 80,
  'Cafetera Dolce Gusto': 90, 'Tostadora': 40, 'Mesa de cocina': 300, 'Silla de cocina': 60,
  'Mueble de almacenaje': 250, 'Mesa plegable': 120, 'Silla plegable': 60,
  'Maceta con planta': 25, 'Alfombra exterior': 40, 'Farolillo': 25, 'Aplique de pared': 40,
  'Cama canapé': 600, 'Cabecero': 150, 'Mesilla de noche': 90, 'Armario empotrado': 1200,
  'Armario': 350, 'Mesilla': 70, 'Armario alto': 300, 'Cómoda': 250, 'Alfombra': 120,
  'Radiador eléctrico': 150,
  'Aplique de lectura': 30, 'Plato de ducha': 250, 'Mampara de ducha': 300,
  'Columna de ducha': 100, 'Lavabo con mueble': 250, 'Espejo': 80, 'Inodoro': 200,
  'Mueble columna baño': 250, 'Toallero eléctrico': 100, 'Perchero': 40,
  'Mueble recibidor': 300, 'Paragüero': 30, 'Escritorio elevable': 450, 'Librería': 900,
  'Monitor': 200, 'Silla ergonómica': 250, 'Sofá': 500, 'Lámpara de pie': 80,
  'Cama de invitados': 400, 'Consola': 180, 'Cuadro': 40, 'Cortinas': 150,
  'Lámpara colgante': 80, 'Planta': 25, 'Mesa de centro': 250, 'Televisor': 600,
  'Mueble TV': 200, 'Mesa de labores extensible': 300, 'Máquina de coser': 250,
  'Silla de labores': 90, 'Cajonera': 150, 'Estante de pared': 40,
};
const BUDGET_QTY = {
  'Silla de cocina': 4, 'Silla plegable': 2, 'Maceta con planta': 3,
  'Mesilla de noche': 2, 'Aplique de lectura': 2,
};
const MAT_PRICES = {
  'Pintura (L)': 8, 'Tarima (m²)': 35, 'Alicatado baño (m²)': 40,
  'Alicatado cocina (m²)': 40, 'Rodapié (m)': 6, 'Gres balcón (m²)': 30,
  'Mano de obra (est.)': 3500,
};
const MAT_UNITS = {
  'Pintura (L)': 'L', 'Tarima (m²)': 'm²', 'Alicatado baño (m²)': 'm²',
  'Alicatado cocina (m²)': 'm²', 'Rodapié (m)': 'm', 'Gres balcón (m²)': 'm²',
  'Mano de obra (est.)': 'ud',
};
const BUDGET_ROOMS = [
  { name: 'Estudio', x0: 99.5, x1: 375, z0: 202.5, z1: 534, openings: 2.87, doors: 1, floor: 'tarima' },
  { name: 'Habitación 2', x0: 385, x1: 660, z0: 202.5, z1: 534, openings: 2.87, doors: 1, floor: 'tarima' },
  { name: 'Salita', x0: 670, x1: 944.5, z0: 202.5, z1: 632, openings: 2.87, doors: 1, floor: 'tarima' },
  { name: 'Pasillo', x0: 277.5, x1: 660, z0: 544, z1: 632, openings: 0, doors: 3, floor: 'tarima' },
  { name: 'Vestíbulo', x0: 277.5, x1: 403, z0: 637, z1: 858, openings: 3.45, doors: 2, floor: 'tarima' },
  { name: 'Baño', x0: 408, x1: 564, z0: 642, z1: 858, openings: 1.52, doors: 1, floor: 'bano' },
  { name: 'Dormitorio', x0: 574, x1: 944.5, z0: 642, z1: 957.5, openings: 1.44, doors: 1, floor: 'tarima' },
  { name: 'Cocina', x0: 277.5, x1: 630.5, z0: 868, z1: 1142.5, openings: 1.32, doors: 1, floor: 'cocina' },
];

let budget = {};
let budgetTab = 'mob';

function ensureBudget() {
  for (const [, getItems] of LIST_GROUPS) {
    for (const it of getItems()) {
      if (!budget[it.name]) {
        budget[it.name] = {
          price: BUDGET_PRICES[it.name] != null ? BUDGET_PRICES[it.name] : 0,
          qty: BUDGET_QTY[it.name] != null ? BUDGET_QTY[it.name] : 1,
        };
      }
    }
  }
  for (const [name, price] of Object.entries(MAT_PRICES)) {
    const key = 'mat:' + name;
    if (!budget[key]) budget[key] = { price, qty: 1 };
  }
}

function computeMaterials() {
  let tarima = 0, paintWall = 0, skirt = 0, bano = 0, cocina = 0;
  for (const r of BUDGET_ROOMS) {
    const w = (r.x1 - r.x0) / 100, d = (r.z1 - r.z0) / 100;
    const per = 2 * (w + d), area = w * d;
    const wall = Math.max(0.5, per * 2.53 - r.openings);
    paintWall += wall;
    skirt += Math.max(0, per - r.doors * 0.8);
    if (r.floor === 'tarima') tarima += area * 1.1;
    else if (r.floor === 'bano') bano += wall + area;
    else if (r.floor === 'cocina') cocina += area + wall * 0.25;
  }
  const balcon = ((944.5 - 99.5) / 100) * ((187.5 - 95) / 100);
  return {
    'Pintura (L)': paintWall * 2 / 10,
    'Tarima (m²)': tarima,
    'Alicatado baño (m²)': bano,
    'Alicatado cocina (m²)': cocina,
    'Rodapié (m)': skirt,
    'Gres balcón (m²)': balcon,
    'Mano de obra (est.)': 1,
  };
}

function money(n) { return Math.round(n).toLocaleString('es-ES') + ' €'; }

function furnitureTotal() {
  let t = 0;
  for (const [, getItems] of LIST_GROUPS) {
    for (const it of getItems()) {
      const b = budget[it.name];
      if (b) t += b.price * b.qty;
    }
  }
  return t;
}
function materialsTotal() {
  const m = computeMaterials();
  let t = 0;
  for (const [name, qty] of Object.entries(m)) {
    const b = budget['mat:' + name];
    if (b) t += b.price * qty;
  }
  return t;
}

function renderBudget() {
  ensureBudget();
  const body = document.getElementById('list-body');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let html = '';
  if (budgetTab === 'mob') {
    html = '<table><thead><tr><th>Mueble</th><th>Medidas</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead><tbody>';
    for (const [group, getItems] of LIST_GROUPS) {
      html += `<tr class="group"><td colspan="5">${esc(group)}</td></tr>`;
      for (const it of getItems()) {
        const b = budget[it.name];
        const [w, d, h] = itemDims(it);
        html += `<tr><td>${esc(it.name)}</td><td class="num">${w}×${d}×${h}</td>` +
          `<td class="num"><input class="num-input" type="number" min="1" step="1" data-name="${esc(it.name)}" data-field="qty" value="${b.qty}"></td>` +
          `<td class="num"><input class="num-input" type="number" min="0" step="10" data-name="${esc(it.name)}" data-field="price" value="${b.price}"></td>` +
          `<td class="num">${money(b.price * b.qty)}</td></tr>`;
      }
    }
    html += '</tbody></table>';
  } else {
    const mats = computeMaterials();
    html = '<table><thead><tr><th>Material</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>';
    for (const [name, qty] of Object.entries(mats)) {
      const b = budget['mat:' + name];
      const q = Math.round(qty * 10) / 10;
      html += `<tr><td>${esc(name)}</td><td class="num">${q} ${MAT_UNITS[name] || ''}</td>` +
        `<td class="num"><input class="num-input" type="number" min="0" step="1" data-name="${esc('mat:' + name)}" data-field="price" value="${b.price}"></td>` +
        `<td class="num">${money(b.price * qty)}</td></tr>`;
    }
    html += '</tbody></table>';
  }
  body.innerHTML = html;
  body.querySelectorAll('.num-input').forEach((inp) => {
    inp.addEventListener('change', () => {
      const name = inp.dataset.name;
      const val = parseFloat(inp.value);
      if (!budget[name] || isNaN(val)) return;
      budget[name][inp.dataset.field] = val;
      renderBudget();
      scheduleSave();
    });
  });
  document.getElementById('list-total-val').textContent = money(furnitureTotal() + materialsTotal());
  document.querySelectorAll('#list-tabs .tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === budgetTab);
  });
  document.getElementById('list-modal').classList.remove('hidden');
}

function openList() {
  renderBudget();
}

function exportCSV() {
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  ensureBudget();
  const rows = [['Tipo', 'Concepto', 'Cantidad', 'Precio (EUR)', 'Total (EUR)']];
  for (const [group, getItems] of LIST_GROUPS) {
    for (const it of getItems()) {
      const b = budget[it.name];
      rows.push(['Mobiliario · ' + group, it.name, b.qty, b.price, b.price * b.qty]);
    }
  }
  const mats = computeMaterials();
  for (const [name, qty] of Object.entries(mats)) {
    const b = budget['mat:' + name];
    rows.push(['Materiales', name, Math.round(qty * 10) / 10, b.price, b.price * qty]);
  }
  rows.push(['Total', 'Presupuesto estimado', '', '', furnitureTotal() + materialsTotal()]);
  const csv = rows.map((r) => r.map(q).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  downloadURL(url, 'santutxu-presupuesto.csv');
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('CSV del presupuesto descargado');
}


// --- Anotaciones --------------------------------------------------------------
let notes = [];
let noteMode = false;

const NOTE_LABELS = [];
function renderNotes() {
  notesGroup.clear();
  NOTE_LABELS.length = 0;
  notes.forEach((n, i) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#e2574c', emissive: '#e2574c', emissiveIntensity: 0.7, roughness: 0.4 }));
    dot.position.set(n.x, n.y, n.z);
    dot.userData.noteIndex = i;
    notesGroup.add(dot);
    const short = n.text.length > 24 ? n.text.slice(0, 23) + '…' : n.text;
    const label = makeLabel(String(i + 1), short, { scale: 0.42, bg: 'rgba(200,60,50,0.92)', accent: '#ffffff' });
    label.position.set(n.x, n.y + 16, n.z);
    notesGroup.add(label);
    NOTE_LABELS.push(label);
  });
}

function setNoteMode(on) {
  noteMode = on;
  const btn = document.getElementById('note-btn');
  if (btn) btn.classList.toggle('active', on);
  renderer.domElement.style.cursor = on ? 'crosshair' : (measureMode ? 'crosshair' : 'grab');
  if (on) toast('Haz clic en la escena para colocar la nota');
}

function pickNotePoint(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const py = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(px, py), camera);
  const groups = [modelGroup, furnitureGroup, terraceGroup, windowsGroup].filter((g) => g.visible);
  const hits = ray.intersectObjects(groups, true).filter((h) => h.object.isMesh && h.object.visible);
  return hits.length ? hits[0].point : null;
}

function openNotes() {
  const body = document.getElementById('notes-body');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  if (!notes.length) {
    body.innerHTML = '<div class="fi-note">No hay anotaciones. Pulsa «Añadir nota» y haz clic en la escena.</div>';
  } else {
    body.innerHTML = notes.map((n, i) =>
      `<div class="note-row"><span class="note-num">${i + 1}</span>` +
      `<input class="note-input" data-i="${i}" value="${esc(n.text)}">` +
      `<button class="note-del" data-i="${i}">Borrar</button></div>`
    ).join('');
    body.querySelectorAll('.note-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = +inp.dataset.i;
        const v = inp.value.trim();
        if (v) { notes[i].text = v; renderNotes(); scheduleSave(); }
      });
    });
    body.querySelectorAll('.note-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        notes.splice(+btn.dataset.i, 1);
        renderNotes();
        openNotes();
        scheduleSave();
      });
    });
  }
  document.getElementById('notes-modal').classList.remove('hidden');
}

function setNoteCard(index) {
  const n = notes[index];
  if (!n) return;
  document.getElementById('fi-name').textContent = `Nota ${index + 1}`;
  document.getElementById('fi-body').innerHTML = `<div class="fi-note">${String(n.text)}</div>`;
  document.getElementById('fi-card').classList.remove('hidden');
}

// --- Modo obra (solo estructura + cotas) --------------------------------------
let workMode = false;
function setLayerChecked(id, val) {
  const el = document.getElementById(id);
  if (el && el.checked !== val) { el.checked = val; el.dispatchEvent(new Event('change')); }
}
function setWorkMode(on) {
  workMode = on;
  if (on) {
    setLayerChecked('t-mobiliario', false);
    setLayerChecked('t-terraza', false);
    setLayerChecked('t-etiquetas', true);
    setLayerChecked('t-mediciones', true);
    setLayerChecked('t-puertas', true);
    setLayerChecked('t-ventanas', true);
    setLayerChecked('t-notas', true);
    setLayerChecked('t-instalaciones', true);
  } else {
    setLayerChecked('t-mobiliario', true);
    setLayerChecked('t-terraza', true);
    setLayerChecked('t-etiquetas', false);
    setLayerChecked('t-mediciones', false);
  }
  const btn = document.getElementById('work-btn');
  if (btn) btn.classList.toggle('active', on);
  scheduleSave();
}

// --- Guardar / compartir estado -----------------------------------------------
const STATE_KEY = 'santutxu37_5e_state_v1';
let saveTimer = null;

function currentState() {
  const layers = {};
  for (const id of ['t-muros', 't-tabiques', 't-etiquetas', 't-mobiliario', 't-puertas', 't-ventanas', 't-terraza', 't-mediciones', 't-notas', 't-instalaciones', 't-minimap']) {
    const el = document.getElementById(id);
    if (el) layers[id] = el.checked;
  }
  return {
    stateVersion: 3,
    cam: camera.position.toArray().map((v) => Math.round(v * 10) / 10),
    tgt: controls.target.toArray().map((v) => Math.round(v * 10) / 10),
    layers,
    doors: doorState,
    light: lightingMode,
    hour: currentHour,
    notes: notes.map((n) => ({ x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10, z: Math.round(n.z * 10) / 10, text: n.text })),
    paint: Object.fromEntries(PAINT_ROOMS.map((r) => [r.id, paintColors[r.id]])),
    budget,
  };
}

function applyState(s) {
  if (!s) return;
  if (Array.isArray(s.cam) && Array.isArray(s.tgt)) {
    camera.position.fromArray(s.cam);
    controls.target.fromArray(s.tgt);
    controls.update();
  }
  if (s.layers) {
    for (const [id, val] of Object.entries(s.layers)) {
      const el = document.getElementById(id);
      if (el) { el.checked = !!val; el.dispatchEvent(new Event('change')); }
    }
  }
  let savedDoors = s.doors;
  if (!s.stateVersion && savedDoors === 'ajar') savedDoors = 'open';   // migración
  if (savedDoors) {
    const el = document.getElementById('door-state');
    if (el) { el.value = savedDoors; el.dispatchEvent(new Event('change')); }
  }
  if (Array.isArray(s.notes)) {
    notes = s.notes;
    renderNotes();
  }
  if (s.paint && typeof s.paint === 'object') {
    const p = { ...s.paint };
    if (p.vestibulo && !p.pasillo) p.pasillo = p.vestibulo;   // migración
    delete p.vestibulo;
    for (const [id, c] of Object.entries(p)) {
      if (typeof c === 'string') setPaintColor(id, c, false);
    }
    syncPaintInput();
  }
  if (s.budget && typeof s.budget === 'object') {
    for (const [k, v] of Object.entries(s.budget)) {
      if (v && typeof v === 'object') {
        budget[k] = { price: Number(v.price) || 0, qty: Number(v.qty) || 1 };
      }
    }
    if (!s.stateVersion || s.stateVersion < 3) {
      for (const name of ['Termo eléctrico 75 L', 'Armario', 'Mesilla']) {
        if (budget[name] && budget[name].price === 0 && BUDGET_PRICES[name] != null) {
          budget[name].price = BUDGET_PRICES[name];
        }
      }
    }
    ensureBudget();
  }
  if (s.light === 'custom' && typeof s.hour === 'number') {
    applyTime(s.hour);
  } else if (s.light && MODE_HOUR[s.light] != null) {
    applyTime(MODE_HOUR[s.light]);
  }
}

function saveState() {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(currentState())); } catch (e) { /* noop */ }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveState, 400);
}
function loadState() {
  let s = null;
  const m = location.hash.match(/^#s=(.+)$/);
  if (m) {
    try { s = JSON.parse(atob(m[1])); } catch (e) { s = null; }
  }
  if (!s) {
    try { s = JSON.parse(localStorage.getItem(STATE_KEY)); } catch (e) { s = null; }
  }
  if (s) applyState(s);
  if (m) history.replaceState(null, '', location.pathname);
}
function shareView() {
  const url = location.origin + location.pathname + '#s=' + btoa(JSON.stringify(currentState()));
  const done = () => toast('Enlace copiado al portapapeles');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done, () => prompt('Copia el enlace:', url));
  } else {
    prompt('Copia el enlace:', url);
  }
}
function resetView() {
  try { localStorage.removeItem(STATE_KEY); } catch (e) { /* noop */ }
  history.replaceState(null, '', location.pathname);
  location.reload();
}
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}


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
      scheduleSave();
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
      const ox = camera.position.x, oz = camera.position.z;
      const dx = (fx * fwd + rx * strafe) * speed * dt;
      const dz = (fz * fwd + rz * strafe) * speed * dt;
      const nx = ox + dx, nz = oz + dz;
      if (canStand(nx, nz, ox, oz) && !wallBlocked(ox, oz, nx, nz)) {
        camera.position.x = nx; camera.position.z = nz;
      } else {
        if (canStand(nx, oz, ox, oz) && !wallBlocked(ox, oz, nx, oz)) camera.position.x = nx;
        if (canStand(camera.position.x, nz, ox, oz) && !wallBlocked(ox, oz, camera.position.x, nz)) camera.position.z = nz;
      }
    }
    // límites del piso (margen interior)
    camera.position.x = Math.max(84.5 - cx + 8, Math.min(959.5 - cx - 8, camera.position.x));
    camera.position.z = Math.max(89 - cz + 8, Math.min(1157.5 - cz - 8, camera.position.z));
    camera.position.y = EYE_HEIGHT;
    camera.rotation.set(pitch, yaw, 0);
  } else if (mode === 'orbit' && controls.enabled && !tween.active) {
    // Flechas: desplazar la vista (pan) alrededor del objetivo
    let dR = 0, dU = 0;
    if (keys['ArrowLeft']) dR -= 1;
    if (keys['ArrowRight']) dR += 1;
    if (keys['ArrowUp']) dU += 1;
    if (keys['ArrowDown']) dU -= 1;
    if (dR || dU) panBy(dR, dU);
    controls.update();
  }

  drawMinimap();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
