// Tìm nhà theo tiêu chí: tính chỉ số cho từng MẶT TÒA ở từng TẦNG (hướng, tầm nhìn, hồ / cây xanh,
// nắng, khoảng cách tới đường lớn, hướng hợp tuổi) rồi lọc. Chưa có ranh giới từng căn nên đơn vị
// kết quả là "tòa – mặt tòa – dải tầng".
import { toRing, ccw, floorElevation, facadeDirections, COMPASS, COMPASS_SHORT } from './geo.js';
import { sunPosition } from './sun.js';
import { unitsOf, midFloor } from './units.js';

const RAD = Math.PI / 180;
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const RAYS = []; for (let a = -80; a <= 80; a += 10) RAYS.push(a); // quạt tia quanh pháp tuyến mặt tòa
const VIEW_HALF = 40; // nửa góc quạt dùng cho tầm nhìn (độ)
const MAXD = 1500; // m – xa hơn coi như thoáng
const EYE = 1.6;
export const OPEN_CAP = 600;

// ---------- Hình học ----------
const inRing = (x, y, r) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
const bboxOf = (r) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of r) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } return [x0, y0, x1, y1]; };
/** Tia (p, d) có đi qua hộp bao trong khoảng [0, max] không. */
function rayHitsBox(px, py, dx, dy, b, max) {
  let t0 = 0, t1 = max;
  for (const [o, d, lo, hi] of [[px, dx, b[0], b[2]], [py, dy, b[1], b[3]]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return false; continue; }
    let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return false;
  }
  return true;
}
/** Các khoảng cách tia cắt cạnh của một vòng. */
function rayCross(px, py, dx, dy, r, out) {
  for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - px) * ey - (a[1] - py) * ex) / den, s = ((a[0] - px) * dy - (a[1] - py) * dx) / den;
    if (t > 0.3 && s >= 0 && s < 1) out.push(t);
  }
}

// ---------- Chuẩn bị dữ liệu nền ----------
function prepare(data) {
  const pieces = [];
  for (const t of data.towers) for (const p of t.pieces) {
    const ring = toRing(p.ring), b = bboxOf(ring), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    pieces.push({ ring, h: p.h, cx, cy, rad: Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 });
  }
  // nhà thấp tầng: chỉ cần hộp bao + chiều cao, dùng làm vật cản cho các tầng thấp
  const low = data.low.map(([flat, h]) => { const ring = toRing(flat), b = bboxOf(ring); return { ring, h, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, rad: Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 }; });
  const poly = (a) => { const outer = toRing(a.r); return { rings: [outer, ...(a.h || []).map(toRing)], box: bboxOf(outer) }; };
  const water = data.areas.filter((a) => a.c === 'water' && a.a >= 2500).map(poly);
  const green = data.areas.filter((a) => ((a.c === 'park' || a.c === 'wood') && a.a >= 1500) || (a.c === 'grass' && a.a >= 3000)).map(poly);
  const roads = data.roads.filter((r) => r.c === 'major' || r.w >= 12).map((r) => { const pts = toRing(r.p); return { pts, box: bboxOf(pts), name: r.n || '' }; });
  return { pieces, low, water, green, roads };
}

/** Các đoạn [d0, d1] mà tia nằm trong một trong các đa giác (đã gộp). */
function intervals(px, py, dx, dy, polys) {
  const out = [];
  for (const pg of polys) {
    if (!rayHitsBox(px, py, dx, dy, pg.box, MAXD)) continue;
    const ts = [];
    for (const r of pg.rings) rayCross(px, py, dx, dy, r, ts);
    let inside = inRing(px, py, pg.rings[0]) && !pg.rings.slice(1).some((h) => inRing(px, py, h));
    if (!ts.length && !inside) continue;
    ts.sort((a, b) => a - b);
    let prev = 0;
    for (const t of ts) { if (inside && t > prev + 1) out.push([prev, Math.min(t, MAXD)]); inside = !inside; prev = t; if (t > MAXD) break; }
    if (inside && prev < MAXD) out.push([prev, MAXD]);
  }
  if (out.length < 2) return out;
  out.sort((a, b) => a[0] - b[0]);
  const merged = [out[0]];
  for (const iv of out.slice(1)) { const last = merged[merged.length - 1]; if (iv[0] <= last[1] + 2) last[1] = Math.max(last[1], iv[1]); else merged.push(iv); }
  return merged.slice(0, 6);
}

const LOW_MAX = 800; // m – nhà thấp tầng xa hơn không đáng kể
function castRay(px, py, deg, bg, near) {
  const dx = Math.sin(deg * RAD), dy = Math.cos(deg * RAD), obs = [];
  const add = (list, max) => {
    for (const pc of list) {
      const vx = pc.cx - px, vy = pc.cy - py, along = vx * dx + vy * dy;
      if (along < -pc.rad || along > max + pc.rad || Math.abs(vx * dy - vy * dx) > pc.rad) continue;
      const ts = []; rayCross(px, py, dx, dy, pc.ring, ts);
      if (ts.length) obs.push([Math.min(...ts), pc.h]);
    }
  };
  add(bg.pieces, MAXD); add(near, LOW_MAX);
  obs.sort((a, b) => a[0] - b[0]);
  return { obs, water: intervals(px, py, dx, dy, bg.water), green: intervals(px, py, dx, dy, bg.green) };
}

function nearestRoad(px, py, roads) {
  let best = { d: 2000, brg: 0, name: '' };
  for (const r of roads) {
    if (px < r.box[0] - best.d || px > r.box[2] + best.d || py < r.box[1] - best.d || py > r.box[3] + best.d) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
      const f = Math.min(1, Math.max(0, ((px - a[0]) * ex + (py - a[1]) * ey) / l2)), qx = a[0] + ex * f, qy = a[1] + ey * f, d = Math.hypot(qx - px, qy - py);
      if (d < best.d) best = { d, brg: (Math.atan2(qx - px, qy - py) / RAD + 360) % 360, name: r.name };
    }
  }
  return best;
}

// ---------- Hồ sơ từng mặt tòa ----------
function towerFacades(t, bg) {
  const dirs = facadeDirections(t);
  if (!dirs.length) return [];
  const ring = ccw(toRing(t.ring)), others = t.pieces.map((p) => toRing(p.ring));
  const facades = dirs.map((d) => ({ ...d, sector: Math.round(d.deg / 45) % 8, edges: [], points: [] }));
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    if (len < 0.5) continue;
    const nx = ey / len, ny = -ex / len, brg = (Math.atan2(nx, ny) / RAD + 360) % 360;
    const f = facades.reduce((best, c) => (angDiff(c.deg, brg) < angDiff(best.deg, brg) ? c : best));
    if (angDiff(f.deg, brg) > 46) continue;
    f.edges.push({ a, b, nx, ny, len });
  }
  for (const f of facades) {
    const cand = [];
    for (const e of f.edges) {
      if (e.len < 4) continue;
      const n = Math.max(1, Math.round(e.len / 14));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, x = e.a[0] + (e.b[0] - e.a[0]) * u + e.nx, y = e.a[1] + (e.b[1] - e.a[1]) * u + e.ny;
        if (!others.some((r) => inRing(x, y, r))) cand.push([x, y]);
      }
    }
    const step = Math.max(1, cand.length / 6);
    for (let k = 0; k < cand.length && f.points.length < 6; k += step) {
      const p = cand[Math.floor(k)], road = nearestRoad(p[0], p[1], bg.roads);
      const fx = Math.sin(f.deg * RAD), fy = Math.cos(f.deg * RAD);
      const near = bg.low.filter((b) => { const vx = b.cx - p[0], vy = b.cy - p[1]; return vx * fx + vy * fy > -b.rad && vx * vx + vy * vy < (LOW_MAX + b.rad) ** 2; });
      f.points.push({ p, rays: RAYS.map((rel) => castRay(p[0], p[1], f.deg + rel, bg, near)), road, roadFacing: angDiff(road.brg, f.deg) < 90 });
    }
    f.floors = new Map(); // tầng → chỉ số (tính khi cần)
  }
  return facades.filter((f) => f.points.length);
}

/** Tòa được đưa vào tìm kiếm: chung cư (đã xây hoặc đang xây) trong Ocean Park. */
export const searchable = (t) => t.inOCP && (t.kind === 'apartments' || t.kind === 'construction');

/** Tính hồ sơ cho mọi tòa chung cư trong Ocean Park, chia nhỏ để không làm đứng trang. */
export async function buildProfiles(data, onProgress) {
  const bg = prepare(data), towers = data.towers.filter(searchable), out = new Map();
  let last = performance.now();
  for (let i = 0; i < towers.length; i++) {
    out.set(towers[i].id, towerFacades(towers[i], bg));
    if (performance.now() - last > 24) { onProgress?.((i + 1) / towers.length); await new Promise((r) => setTimeout(r)); last = performance.now(); }
  }
  return out;
}

// ---------- Chỉ số theo tầng ----------
const SUN = [6, 12].map((month) => {
  const day = Math.round((month - 1) * 30.4 + 15), list = [];
  for (let h = 5.5; h <= 18.5; h += 0.5) { const { az, el } = sunPosition(day, h); if (el > 3 * RAD) list.push({ h, az: ((az / RAD) % 360 + 360) % 360, tan: Math.tan(el) }); }
  return list;
});
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);

/** Từ độ cao mắt e, có nhìn thấy mặt đất ở khoảng cách d không (bị vật cản [dist, cao] che?). */
const seesGround = (obs, e, d) => { for (const [od, oh] of obs) { if (od >= d) break; if (oh > e * (1 - od / d)) return false; } return true; };
// minLen: bỏ qua dải nước / cây quá hẹp theo hướng nhìn (kênh, dải phân cách) – gần như không thấy được
const seesAny = (ray, key, e, maxDist, minLen) => ray[key].some(([d0, d1]) => d0 < maxDist && Math.min(d1, maxDist) - d0 >= minLen && (seesGround(ray.obs, e, Math.min(d1, maxDist)) || seesGround(ray.obs, e, (d0 + Math.min(d1, maxDist)) / 2) || seesGround(ray.obs, e, d0 + 3)));

export function metrics(tower, facade, floor) {
  let m = facade.floors.get(floor);
  if (m) return m;
  const e = floorElevation(tower, floor) + EYE;
  const open = [], water = [], green = [], sunW = [], sunSA = [], sunSP = [], road = [];
  for (const pt of facade.points) {
    const dists = []; let w = 0, g = 0, nv = 0;
    pt.rays.forEach((ray, i) => {
      if (Math.abs(RAYS[i]) > VIEW_HALF) return;
      nv++;
      const hit = ray.obs.find((o) => o[1] > e);
      dists.push(Math.min(hit ? hit[0] : MAXD, OPEN_CAP));
      if (seesAny(ray, 'water', e, 1200, 60)) w++;
      if (seesAny(ray, 'green', e, 600, 30)) g++;
    });
    open.push(median(dists)); water.push(w / nv); green.push(g / nv);
    // nắng chiếu trực tiếp lên mặt tòa: tháng 6 (sáng / chiều) và tháng 12
    const lit = (s) => {
      const rel = (((s.az - facade.deg) % 360) + 540) % 360 - 180;
      if (Math.abs(rel) > 84) return false;
      const ray = pt.rays[Math.round((Math.max(-80, Math.min(80, rel)) + 80) / 10)];
      return !ray.obs.some(([d, h]) => h - e > d * s.tan);
    };
    let sa = 0, sp = 0, sw = 0;
    for (const s of SUN[0]) if (lit(s)) { if (s.h < 12) sa += 0.5; else if (s.h >= 14) sp += 0.5; }
    for (const s of SUN[1]) if (lit(s)) sw += 0.5;
    sunSA.push(sa); sunSP.push(sp); sunW.push(sw);
    road.push(pt.road.d * (pt.roadFacing ? 1 : 1.8));
  }
  // điểm đứng đại diện: chỗ thoáng nhất, ưu tiên thấy hồ
  let bi = 0; open.forEach((v, i) => { if (v + water[i] * 400 > open[bi] + water[bi] * 400) bi = i; });
  m = { open: mean(open), water: mean(water), green: mean(green), sunSummerAM: mean(sunSA), sunSummerPM: mean(sunSP), sunWinter: mean(sunW), quiet: mean(road), roadDist: Math.min(...facade.points.map((p) => p.road.d)), roadName: facade.points[0].road.name, point: facade.points[bi].p };
  facade.floors.set(floor, m);
  return m;
}

// ---------- Phong thủy Bát trạch ----------
const KUA_NAME = { 1: 'Khảm', 2: 'Khôn', 3: 'Chấn', 4: 'Tốn', 6: 'Càn', 7: 'Đoài', 8: 'Cấn', 9: 'Ly' };
// chỉ số hướng: 0 B, 1 ĐB, 2 Đ, 3 ĐN, 4 N, 5 TN, 6 T, 7 TB – thứ tự: Sinh khí, Thiên y, Diên niên, Phục vị, Họa hại, Lục sát, Ngũ quỷ, Tuyệt mệnh
const KUA_DIRS = { 1: [3, 2, 4, 0, 6, 7, 1, 5], 2: [1, 6, 7, 5, 2, 4, 3, 0], 3: [4, 0, 3, 2, 5, 1, 7, 6], 4: [0, 4, 2, 3, 7, 6, 5, 1], 6: [6, 1, 5, 7, 3, 0, 2, 4], 7: [7, 5, 1, 6, 0, 3, 4, 2], 8: [5, 7, 6, 1, 4, 2, 0, 3], 9: [2, 3, 0, 4, 1, 5, 6, 7] };
export const KUA_LABELS = ['Sinh khí', 'Thiên y', 'Diên niên', 'Phục vị', 'Họa hại', 'Lục sát', 'Ngũ quỷ', 'Tuyệt mệnh'];
/** Cung mệnh theo năm sinh âm lịch và giới tính. Trả về null nếu năm không hợp lệ. */
export function kua(year, male) {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  let a = year; while (a > 9) a = String(a).split('').reduce((s, c) => s + +c, 0);
  let k = male ? 11 - a : 4 + a; if (k > 9) k -= 9;
  if (k === 5) k = male ? 2 : 8;
  const dirs = KUA_DIRS[k];
  return { k, name: KUA_NAME[k], group: [1, 3, 4, 9].includes(k) ? 'Đông tứ mệnh' : 'Tây tứ mệnh', dirs, rank: (sector) => dirs.indexOf(sector) };
}

// ---------- Tầng hợp tuổi: ngũ hành nạp âm của năm sinh so với hành của số tầng ----------
const HANH = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy']; // hành i sinh hành i+1, khắc hành i+2
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
// Lục thập hoa giáp: 30 cặp năm, bắt đầu từ Giáp Tý – Ất Sửu (1984–1985); chữ cuối là hành
const NAP_AM = ['Hải Trung Kim', 'Lư Trung Hỏa', 'Đại Lâm Mộc', 'Lộ Bàng Thổ', 'Kiếm Phong Kim', 'Sơn Đầu Hỏa', 'Giản Hạ Thủy', 'Thành Đầu Thổ', 'Bạch Lạp Kim', 'Dương Liễu Mộc',
  'Tuyền Trung Thủy', 'Ốc Thượng Thổ', 'Tích Lịch Hỏa', 'Tùng Bách Mộc', 'Trường Lưu Thủy', 'Sa Trung Kim', 'Sơn Hạ Hỏa', 'Bình Địa Mộc', 'Bích Thượng Thổ', 'Kim Bạch Kim',
  'Phú Đăng Hỏa', 'Thiên Hà Thủy', 'Đại Trạch Thổ', 'Thoa Xuyến Kim', 'Tang Đố Mộc', 'Đại Khê Thủy', 'Sa Trung Thổ', 'Thiên Thượng Hỏa', 'Thạch Lựu Mộc', 'Đại Hải Thủy'];
// hành của tầng theo chữ số cuối (Hà Đồ): 1-6 Thủy, 2-7 Hỏa, 3-8 Mộc, 4-9 Kim, 5-0 Thổ
const DIGIT_HANH = [2, 4, 1, 0, 3, 2, 4, 1, 0, 3];
// xếp hạng quan hệ tầng – mệnh, 0 tốt nhất; "hợp" là hạng 0 và 1
export const FLOOR_REL = ['Tầng sinh mệnh', 'Cùng hành', 'Mệnh khắc tầng', 'Mệnh sinh tầng', 'Tầng khắc mệnh'];
const REL_BY_STEP = [1, 3, 2, 4, 0]; // (hành tầng − hành mệnh) mod 5 → hạng
/** Mệnh ngũ hành (nạp âm) theo năm sinh âm lịch, kèm cách xét từng tầng. Trả về null nếu năm không hợp lệ. */
export function napAm(year) {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  const i = (((year - 1984) % 60) + 60) % 60, name = NAP_AM[i >> 1], h = HANH.indexOf(name.split(' ').pop());
  const rank = (floor) => REL_BY_STEP[(DIGIT_HANH[floor % 10] - h + 5) % 5];
  return {
    name, hanh: HANH[h], canChi: `${CAN[i % 10]} ${CHI[i % 12]}`, rank, good: (floor) => rank(floor) <= 1,
    digits: (r) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].filter((d) => rank(d) === r), // các chữ số cuối của tầng ứng với hạng r
    sinh: HANH[(h + 4) % 5], khac: HANH[(h + 3) % 5], // hành sinh ra mệnh, hành khắc mệnh
  };
}

// ---------- Lọc ----------
export const SUN_OPTS = { '': 'Không quan tâm', noWest: 'Tránh nắng chiều mùa hè', morning: 'Đón nắng sáng', winter: 'Có nắng mùa đông' };
export const QUIET_OPTS = { 0: 'Không quan tâm', 120: 'Xa đường lớn (từ 120 m)', 250: 'Rất xa đường lớn (từ 250 m)' };

const floorOk = (m, c) =>
  (!c.water || m.water >= 0.3) && (!c.green || m.green >= 0.3) && (!c.open || m.open >= 150)
  && (c.sun !== 'noWest' || m.sunSummerPM <= 1) && (c.sun !== 'morning' || m.sunSummerAM >= 2) && (c.sun !== 'winter' || m.sunWinter >= 3)
  && m.quiet >= (c.quiet || 0);

export function search(data, profiles, c) {
  const results = [];
  const types = c.types && c.types.size ? c.types : null;
  results.noUnitData = 0; // số tòa bị bỏ qua vì chưa có dữ liệu căn (chỉ khi lọc theo loại căn)
  for (const t of data.towers) {
    const facades = profiles.get(t.id);
    if (!facades || (c.group && t.group !== c.group) || (c.area && t.khu !== c.area)) continue;
    const f0 = Math.max(2, c.fMin || 2), f1 = Math.min(t.levels, c.fMax || 999);
    if (f0 > f1) continue;
    const us = types ? unitsOf(t) : null;
    if (types && !us) { results.noUnitData++; continue; }
    for (const f of facades) {
      if (c.dirs.size && !c.dirs.has(f.sector)) continue;
      const rank = c.kua ? c.kua.rank(f.sector) : -1;
      if (c.kua && c.kuaOnly && rank > 3) continue;
      if (c.kuaDirs && !c.kuaDirs.has(f.sector)) continue; // chế độ dễ dùng: chỉ các hướng hợp tuổi còn đang chọn
      // loại căn: mặt này phải có căn đúng loại (căn góc tính cho cả hai mặt), và chỉ xét các tầng dùng mặt bằng điển hình
      const units = types ? us.units.filter((u) => (u.deg === f.deg || u.deg2 === f.deg) && types.has(u.base)) : null;
      if (types && !units.length) continue;
      const ok = [];
      const at = new Map(); // tầng đạt → { chỉ số, điểm }
      for (let n = f0; n <= f1; n++) {
        if (types && !(us.onFloor(n) && units.some((u) => us.has(u, n)))) continue;
        const fr = c.menh ? c.menh.rank(n) : -1; // quan hệ tầng – mệnh
        if (c.menh && c.menhOnly && fr > 1) continue;
        if (c.digits && !c.digits.has(n % 10)) continue; // chế độ dễ dùng: chỉ các số cuối tầng hợp tuổi còn đang chọn
        const m = metrics(t, f, n);
        if (!floorOk(m, c)) continue;
        ok.push(n);
        // tiêu chí đang bật được tính nặng hơn khi xếp hạng
        const s = (c.water ? 0.5 : 0.2) * m.water + (c.green ? 0.4 : 0.1) * m.green + (c.open ? 0.4 : 0.2) * (m.open / OPEN_CAP)
          + (c.quiet ? 0.5 : 0.15) * Math.min(m.quiet, 600) / 600 + (rank >= 0 && rank < 4 ? 0.15 * (1 - rank / 6) : 0) + 0.03 * (n / 40)
          + (fr === 0 ? 0.12 : fr === 1 ? 0.08 : fr === 4 ? -0.12 : 0); // "Xem view" ưu tiên tầng hợp mệnh, tránh tầng khắc
        at.set(n, { m, s });
      }
      if (!ok.length) continue;
      // tầng mở xem và lấy số liệu: tầng giữa của các tầng đạt (không tự nhảy lên tầng cao nhất); có lọc mệnh thì ưu tiên tầng hợp
      const good = c.menh ? ok.filter((n) => c.menh.rank(n) <= 1) : [], viewFloor = midFloor(t, good.length ? good : ok), best = at.get(viewFloor).m;
      const ranges = [];
      for (const n of ok) { const last = ranges[ranges.length - 1]; if (last && last[1] === n - 1) last[1] = n; else ranges.push([n, n]); }
      const r = { tower: t, facade: f, deg: f.deg, short: f.short, name: f.name, ranges, floors: ok, viewFloor, m: best, score: at.get(viewFloor).s, kuaRank: rank, goodFloors: c.menh ? ok.filter(c.menh.good) : null };
      if (units) {
        // điểm đứng khi "Xem view": căn đúng loại nằm gần điểm lấy số liệu nhất
        const wallOf = (u) => (u.deg === f.deg ? u.wall : u.wall2), d2 = (u) => (wallOf(u)[0] - best.point[0]) ** 2 + (wallOf(u)[1] - best.point[1]) ** 2;
        const near = units.filter((u) => us.has(u, viewFloor)).reduce((a, b) => (d2(b) < d2(a) ? b : a));
        r.units = units.filter((u) => (us.varied ? us.has(u, viewFloor) : ok.some((n) => us.has(u, n)))); // tòa đánh số khác nhau theo tầng: kể các căn ở tầng mở xem
        r.standUnit = near; r.stand = wallOf(near);
      }
      results.push(r);
    }
  }
  return results.sort((a, b) => b.score - a.score);
}

export { COMPASS, COMPASS_SHORT };
