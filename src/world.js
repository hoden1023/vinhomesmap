// Dựng toàn bộ cảnh 3D từ dữ liệu: mặt đất, đường, nước, nhà thấp tầng, tòa cao tầng, cây, nhãn.
import * as THREE from 'three';
import { AMEN } from './amenities.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { MeshBuilder, toRing, floorElevation, COMPASS, COMPASS_SHORT } from './geo.js';

// Phân khu của khu đang xem (thứ tự hiển thị và màu) – nạp từ meta.groups của tệp dữ liệu, xem data/areas.json.
export const GROUP_ORDER = [];
export const GROUP_COLOR = {};
export function setGroups(groups) {
  GROUP_ORDER.length = 0;
  for (const k of Object.keys(GROUP_COLOR)) delete GROUP_COLOR[k];
  for (const g of groups) { GROUP_ORDER.push(g.name); GROUP_COLOR[g.name] = g.color; }
}

const AREA_STYLE = {
  residential: { color: '#e3ded2', order: 1 }, industrial: { color: '#d2d0cb', order: 1 }, construction: { color: '#d9cdb5', order: 1 },
  farm: { color: '#cbd6a4', order: 1 },
  grass: { color: '#b9d59c', order: 2 }, park: { color: '#a6cf8b', order: 2 }, wood: { color: '#8fc07b', order: 2 }, sand: { color: '#ecdcae', order: 2 },
  water: { color: '#7db7d8', order: 3 },
  pitch: { color: '#74b98a', order: 5 }, pool: { color: '#58cfe2', order: 5 },
};
const ROAD_STYLE = { dirt: { color: '#cdbf9f', order: 6 }, foot: { color: '#ddd6c6', order: 6 }, road: { color: '#a9abb0', order: 7 }, major: { color: '#96989e', order: 8 } };

const hash01 = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function facadeTexture(kind) {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  if (kind === 'glass') {
    const grad = g.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, '#8fb9dc'); grad.addColorStop(1, '#5f8fb8');
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    g.fillStyle = '#dfe9f2'; g.fillRect(0, S - 14, S, 14); g.fillRect(0, 0, 8, S); g.fillRect(S / 2 - 3, 0, 6, S);
  } else {
    g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, S, S); // tường
    g.fillStyle = '#e2dcd0'; g.fillRect(0, S - 20, S, 20); // dải sàn / lan can
    const grad = g.createLinearGradient(0, 56, 0, S - 70);
    grad.addColorStop(0, '#8ea9c2'); grad.addColorStop(1, '#6a86a1');
    g.fillStyle = grad; g.fillRect(52, 56, S - 104, S - 56 - 72); // kính
    g.fillStyle = '#f1ede4'; g.fillRect(S / 2 - 4, 56, 8, S - 56 - 72); // đố cửa
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(52, 56, S - 104, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function flatMaterial(order, extra = {}) {
  return new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false, depthTest: false, ...extra, userData: { order } });
}

function makeLabel(text, cls, sub) {
  const el = document.createElement('div');
  el.className = `lbl ${cls}`;
  const s = document.createElement('span');
  s.textContent = text;
  el.append(s);
  if (sub) { const m = document.createElement('small'); m.textContent = sub; el.append(m); }
  const o = new CSS2DObject(el);
  o.center.set(0.5, 1);
  return o;
}

export function buildWorld(data, scene) {
  const world = { towers: [], towerMeshes: [], labels: [], byId: new Map() };

  // ---------- Mặt đất ----------
  const base = new THREE.Mesh(
    new THREE.CircleGeometry(16000, 64).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: '#d7d2c3', depthWrite: false, depthTest: false }),
  );
  base.renderOrder = 0; base.receiveShadow = true;
  scene.add(base);

  const layerBuilders = new Map(); // order -> MeshBuilder
  const layer = (order) => layerBuilders.get(order) || (layerBuilders.set(order, new MeshBuilder()), layerBuilders.get(order));
  // vẽ vùng lớn trước để vùng nhỏ nằm trên
  for (const a of [...data.areas].sort((p, q) => q.a - p.a)) {
    const st = AREA_STYLE[a.c];
    if (!st) continue;
    layer(st.order).addPolygon(toRing(a.r), a.h.map(toRing), 0, st.color);
  }
  for (const s of data.streams) layer(4).addRibbon(toRing(s.p), s.w, 0, AREA_STYLE.water.color);
  for (const r of data.roads) {
    const st = ROAD_STYLE[r.c];
    layer(st.order).addRibbon(toRing(r.p), r.w, 0, st.color);
  }
  for (const [order, b] of [...layerBuilders].sort((p, q) => p[0] - q[0])) {
    const m = new THREE.Mesh(b.build(), flatMaterial(order));
    m.renderOrder = order; m.receiveShadow = true; m.frustumCulled = false;
    scene.add(m);
  }

  // ranh giới khu đô thị (bản đồ chung của hai khu sát nhau có hai đường)
  world.boundary = new THREE.Group();
  for (const flat of data.boundaries || [data.boundary]) {
    const ring = toRing(flat), pts = ring.concat([ring[0]]).map((p) => new THREE.Vector3(p[0], 0.5, -p[1]));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#0b7285', dashSize: 18, gapSize: 12, depthTest: false, depthWrite: false }));
    line.computeLineDistances(); line.renderOrder = 9;
    world.boundary.add(line);
  }
  scene.add(world.boundary);

  // ---------- Nhà thấp tầng (gộp một lưới) ----------
  const lowB = new MeshBuilder();
  const WALL_IN = ['#efe8da', '#f3eee4', '#e9e1d2', '#f5f1ea'], ROOF_IN = ['#b5694c', '#a85f48', '#6f7985', '#c07a5a', '#8b8f96'];
  const WALL_OUT = ['#e6dfd0', '#ddd6c8', '#ece6da', '#d9d4ca', '#e2d8c4'], ROOF_OUT = ['#b8705a', '#a9aaad', '#c3b59b', '#8fa3b5', '#a8644e', '#bdbdbd'];
  const WHITE = ['#e6eaec'], WHITE_ROOF = ['#f3f5f6']; // công trình lớn mái trắng (nhà triển lãm)
  data.low.forEach(([flat, h, minH, inOcp, white], i) => {
    const ring = toRing(flat);
    const r1 = hash01(i), r2 = hash01(i + 0.5);
    const walls = white ? WHITE : inOcp ? WALL_IN : WALL_OUT, roofs = white ? WHITE_ROOF : inOcp ? ROOF_IN : ROOF_OUT;
    lowB.addWalls(ring, minH, h, walls[Math.floor(r1 * walls.length)]);
    lowB.addPolygon(ring, null, h, roofs[Math.floor(r2 * roofs.length)]);
  });
  const lowMesh = new THREE.Mesh(lowB.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  lowMesh.castShadow = lowMesh.receiveShadow = true; lowMesh.renderOrder = 20;
  scene.add(lowMesh);
  world.lowMesh = lowMesh;

  // ---------- Tòa cao tầng ----------
  const texApt = facadeTexture('apt'), texGlass = facadeTexture('glass');
  const towerGroup = new THREE.Group();
  towerGroup.renderOrder = 20;
  for (const t of data.towers) {
    const glass = t.kind === 'office';
    const b = new MeshBuilder({ uv: true, color: false });
    const uv = { bay: glass ? 3 : 3.6, floorH: t.floorH, v0: t.groundH - t.floorH };
    b.startGroup(0);
    for (const p of t.pieces) b.addWalls(toRing(p.ring), p.minH, p.h, '#fff', uv);
    b.startGroup(1);
    for (const p of t.pieces) b.addPolygon(toRing(p.ring), null, p.h, '#fff');
    const accent = new THREE.Color(GROUP_COLOR[t.group] || '#888');
    const wallMat = new THREE.MeshStandardMaterial({
      map: glass ? texGlass : texApt, roughness: glass ? 0.35 : 0.85, metalness: glass ? 0.2 : 0,
      color: t.underConstruction ? '#cfc9bd' : '#ffffff',
      transparent: !!t.planned, opacity: t.planned ? 0.6 : 1,
    });
    const roofMat = new THREE.MeshLambertMaterial({ color: accent.clone().lerp(new THREE.Color('#d9d9d9'), 0.35) });
    const mesh = new THREE.Mesh(b.build(), [wallMat, roofMat]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.tower = t;
    towerGroup.add(mesh);

    const label = makeLabel(t.code && t.code !== '—' ? t.code : t.name, 'tower', t.alt); // alt = mã kỹ thuật của tòa, vd S3 còn gọi là C3Z1
    label.element.style.setProperty('--c', GROUP_COLOR[t.group] || '#888');
    label.position.set(t.c[0], t.height + 6, -t.c[1]);
    label.userData = { type: 'tower', tower: t, pinned: !!data.amenities?.some((a) => a.n === t.name) }; // pinned: đã có ghim tiện ích cùng tên
    scene.add(label);
    world.labels.push(label);

    const entry = { info: t, mesh, label, wallMat, roofMat, baseWall: wallMat.color.clone(), baseRoof: roofMat.color.clone() };
    world.towers.push(entry);
    world.towerMeshes.push(mesh);
    world.byId.set(t.id, entry);
  }
  scene.add(towerGroup);

  // ---------- Cây ----------
  const nTrees = data.trees.length / 2;
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }), nTrees);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < nTrees; i++) {
    const r = hash01(i * 3.1), hgt = 5 + r * 5, w = 2.2 + hash01(i * 7.7) * 2.2;
    ps.set(data.trees[i * 2], hgt * 0.62, -data.trees[i * 2 + 1]);
    sc.set(w, hgt * 0.5, w);
    canopy.setMatrixAt(i, m4.compose(ps, q, sc));
    canopy.setColorAt(i, col.setHSL(0.27 + hash01(i * 1.3) * 0.08, 0.42, 0.33 + hash01(i * 5.9) * 0.1));
  }
  canopy.castShadow = true; canopy.renderOrder = 20;
  scene.add(canopy);
  world.trees = canopy;

  // ---------- Nhãn phân khu / hồ / điểm đáng chú ý ----------
  const groups = {};
  for (const t of data.towers) if (t.inOCP) (groups[t.group] ??= []).push(t);
  for (const [name, list] of Object.entries(groups)) {
    if (name.startsWith('Khác') || list.length < 2) continue;
    const cx = list.reduce((s, t) => s + t.c[0], 0) / list.length, cy = list.reduce((s, t) => s + t.c[1], 0) / list.length;
    const top = Math.max(...list.map((t) => t.height));
    const l = makeLabel(name, 'zone', `${list.length} tòa`);
    l.element.style.setProperty('--c', GROUP_COLOR[name] || '#555');
    l.position.set(cx, top + 45, -cy);
    l.userData = { type: 'zone', p: [cx, cy] };
    scene.add(l); world.labels.push(l);
  }
  for (const lb of data.labels) {
    if (lb.t === 'zone' && groups[lb.name]) continue;
    const l = makeLabel(lb.name, lb.t);
    if (lb.t === 'zone') l.element.style.setProperty('--c', '#5f6b76');
    l.position.set(lb.p[0], lb.t === 'water' ? 2 : 24, -lb.p[1]);
    l.userData = { type: lb.t, p: lb.p, area: lb.a };
    scene.add(l); world.labels.push(l);
  }
  // ---------- Ghim tiện ích (bệnh viện, trường, siêu thị, công viên…) ----------
  world.amenityLabels = [];
  for (const a of data.amenities || []) {
    const el = document.createElement('div');
    el.className = `lbl amen ${a.c}${a.s ? ' later' : ''}`;
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'amen-pin';
    pin.setAttribute('aria-label', `${AMEN[a.c].name}: ${a.n}`);
    const ic = document.createElement('i'); ic.textContent = AMEN[a.c].icon;
    const nm = document.createElement('span'); nm.textContent = a.n;
    pin.append(ic, nm);
    el.append(pin);
    const l = new CSS2DObject(el);
    // cửa hàng ở chân đế: treo ghim xuống dưới điểm đặt, để khi nhìn từ trên xuống không bị nhãn của tòa che
    const atTower = data.towers.some((t) => Math.hypot(t.c[0] - a.p[0], t.c[1] - a.p[1]) < 25);
    // nhà để xe trùng chỗ với bể bơi / phòng khám nằm trong nó: cũng treo xuống dưới, để hai ghim không đè nhau
    const shared = a.c === 'parking' && data.amenities.some((b) => b !== a && !b.q && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) < 12);
    l.center.set(0.5, atTower || shared ? -0.15 : 1);
    l.position.set(a.p[0], 10, -a.p[1]);
    l.userData = { type: 'amen', amen: a, p: a.p };
    scene.add(l); world.labels.push(l); world.amenityLabels.push(l);
  }

  // ---------- Dải đánh dấu tầng đang chọn ----------
  const bandMat = new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  const band = new THREE.Mesh(new THREE.BufferGeometry(), bandMat);
  band.visible = false; band.renderOrder = 30;
  scene.add(band);
  world.setFloorBand = (tower, floor) => {
    band.geometry.dispose();
    if (!tower) { band.visible = false; return; }
    const y0 = floorElevation(tower, floor), y1 = Math.min(y0 + (floor <= 1 ? tower.groundH : tower.floorH), tower.height);
    const b = new MeshBuilder({ color: false });
    let pieces = tower.pieces.filter((p) => y0 >= p.minH - 0.01 && y0 < p.h);
    if (!pieces.length) pieces = tower.pieces;
    for (const p of pieces) b.addWalls(toRing(p.ring), y0, y1, '#fff');
    band.geometry = b.build();
    band.visible = true;
  };

  // ---------- Vòng chỉ hướng quanh tòa đang chọn ----------
  const rose = new THREE.Group();
  rose.visible = false;
  const flatMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const ringGeo = new THREE.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2);
  const ringMesh = new THREE.Mesh(ringGeo, flatMat('#ffffff', 0.9));
  ringMesh.renderOrder = 18; rose.add(ringMesh);
  const tickB = new MeshBuilder({ color: false }), northB = new MeshBuilder({ color: false });
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, s = Math.sin(a), c = Math.cos(a), major = i % 4 === 0, r0 = i % 2 ? 0.95 : major ? 0.86 : 0.91, w = major ? 0.012 : 0.007;
    // hệ dữ liệu: x = Đông, y = Bắc; pháp tuyến của tia là (c, -s)
    (i === 0 ? northB : tickB).addPolygon([[s * r0 - c * w, c * r0 + s * w], [s * r0 + c * w, c * r0 - s * w], [s + c * w, c - s * w], [s - c * w, c + s * w]], null, 0, '#fff');
  }
  northB.addPolygon([[-0.045, 1.0], [0.045, 1.0], [0, 1.09]], null, 0, '#fff');
  const tickMesh = new THREE.Mesh(tickB.build(), flatMat('#ffffff', 0.9)), northMesh = new THREE.Mesh(northB.build(), flatMat('#e03131', 1));
  tickMesh.renderOrder = northMesh.renderOrder = 19; rose.add(tickMesh, northMesh);
  COMPASS_SHORT.forEach((s, i) => {
    const l = makeLabel(s, 'dir' + (i === 0 ? ' north' : i % 2 ? ' minor' : ''));
    l.center.set(0.5, 0.5);
    l.element.title = COMPASS[i];
    const a = (i * Math.PI) / 4;
    l.position.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
    rose.add(l);
  });
  scene.add(rose);
  world.setCompass = (tower) => {
    rose.visible = !!tower;
    if (!tower) return;
    const ring = toRing(tower.ring);
    const R = Math.max(45, ...ring.map((p) => Math.hypot(p[0] - tower.c[0], p[1] - tower.c[1]))) + 26;
    rose.position.set(tower.c[0], 0.8, -tower.c[1]);
    rose.scale.set(R, 1, R);
  };

  // ---------- Kết quả lọc: làm mờ tòa không khớp, viền vàng các mặt tòa / dải tầng khớp ----------
  const hl = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffb703', transparent: true, opacity: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  hl.visible = false; hl.renderOrder = 29;
  scene.add(hl);
  const DIM_WALL = new THREE.Color('#878d94'), DIM_ROOF = new THREE.Color('#b4b8bd');
  /** matches: null (bỏ lọc) hoặc Map(id tòa → [{ edges, f0, f1 }]) với edges lấy từ hồ sơ mặt tòa. */
  world.setFilter = (matches) => {
    world.filter = matches;
    for (const e of world.towers) {
      const dim = !!matches && !matches.has(e.info.id);
      e.wallMat.color.copy(dim ? DIM_WALL : e.baseWall);
      e.roofMat.color.copy(dim ? e.baseRoof.clone().lerp(DIM_ROOF, 0.85) : e.baseRoof);
      e.label.element.classList.toggle('dim', dim);
      e.label.element.classList.toggle('hit', !!matches && !dim);
    }
    hl.geometry.dispose();
    if (!matches || !matches.size) { hl.visible = false; return; }
    const b = new MeshBuilder({ color: false });
    const quad = (p, q, r, s) => { const i = p(), j = q(), k = r(), l = s(); b.idx.push(i, j, k, i, k, l); };
    for (const [id, list] of matches) {
      const t = world.byId.get(id).info, top = t.height + 0.5;
      for (const { edges, f0, f1 } of list) {
        const y0 = floorElevation(t, f0), y1 = Math.min(t.height, floorElevation(t, f1) + t.floorH);
        for (const e of edges) {
          const at = (pt, out, h) => () => b._v(pt[0] + e.nx * out, pt[1] + e.ny * out, h, 0, 1, 0);
          quad(at(e.a, 0.4, y0), at(e.b, 0.4, y0), at(e.b, 0.4, y1), at(e.a, 0.4, y1)); // dải tầng trên mặt tường
          quad(at(e.a, 0, top), at(e.b, 0, top), at(e.b, 4.5, top), at(e.a, 4.5, top)); // gờ ngang mái: thấy được khi nhìn từ trên xuống
        }
      }
    }
    hl.geometry = b.build();
    hl.visible = true;
  };

  world.setSelected = (entry) => {
    for (const e of world.towers) {
      const on = e === entry;
      e.wallMat.emissive.set(on ? '#0b7285' : '#000000');
      e.wallMat.emissiveIntensity = on ? 0.35 : 0;
      e.roofMat.emissive.set(on ? '#0b7285' : '#000000'); // mái: để thấy tòa đang chọn khi nhìn từ trên xuống
      e.roofMat.emissiveIntensity = on ? 0.55 : 0;
      e.label.element.classList.toggle('sel', on);
    }
  };

  return world;
}
