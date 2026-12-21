// Tiện ích hình học: dữ liệu ở hệ mét cục bộ (x = Đông, y = Bắc).
// Trong Three.js: X = Đông, Y = lên trên, Z = -Bắc.
import * as THREE from 'three';

export function toRing(flat) {
  const r = [];
  for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]);
  return r;
}

export function signedArea(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Vòng ngược chiều kim đồng hồ khi nhìn từ trên xuống (Bắc ở trên). */
export const ccw = (r) => (signedArea(r) < 0 ? r.slice().reverse() : r);

const _c = new THREE.Color();

/** Gom nhiều hình vào một BufferGeometry duy nhất (vị trí, pháp tuyến, màu, uv). */
export class MeshBuilder {
  constructor({ uv = false, color = true } = {}) {
    this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = [];
    this.useUv = uv; this.useColor = color;
    this.groups = [];
  }
  get vertexCount() { return this.pos.length / 3; }
  _v(x, y, h, nx, ny, nz, c, u = 0, v = 0) {
    this.pos.push(x, h, -y);
    this.nor.push(nx, ny, nz);
    if (this.useColor) this.col.push(c.r, c.g, c.b);
    if (this.useUv) this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  /** Đa giác phẳng nằm ngang ở cao độ h. */
  addPolygon(outer, holes, h, color) {
    _c.set(color);
    const contour = outer.map((p) => new THREE.Vector2(p[0], p[1]));
    const hs = (holes || []).map((r) => r.map((p) => new THREE.Vector2(p[0], p[1])));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(contour, hs); } catch { return; }
    const all = contour.concat(...hs);
    const base = this.vertexCount;
    for (const p of all) this._v(p.x, p.y, h, 0, 1, 0, _c, p.x * 0.05, p.y * 0.05);
    for (const [a, b, c] of tris) {
      const A = all[a], B = all[b], C = all[c];
      const area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
      if (area >= 0) this.idx.push(base + a, base + b, base + c);
      else this.idx.push(base + a, base + c, base + b);
    }
  }
  /** Tường thẳng đứng quanh một vòng, từ cao độ y0 đến y1. uv: {bay, floorH, v0} để lát cửa sổ. */
  addWalls(ringIn, y0, y1, color, uv) {
    _c.set(color);
    const ring = ccw(ringIn);
    for (let i = 0, n = ring.length; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      const nx = dy / len, nz = dx / len; // pháp tuyến hướng ra ngoài (đã đổi sang hệ Three)
      let u1 = 0, v0 = 0, v1 = 0;
      if (uv) {
        u1 = Math.max(1, Math.round(len / uv.bay));
        v0 = (y0 - uv.v0) / uv.floorH; v1 = (y1 - uv.v0) / uv.floorH;
      }
      const a = this._v(p[0], p[1], y0, nx, 0, nz, _c, 0, v0);
      const b = this._v(q[0], q[1], y0, nx, 0, nz, _c, u1, v0);
      const c = this._v(q[0], q[1], y1, nx, 0, nz, _c, u1, v1);
      const d = this._v(p[0], p[1], y1, nx, 0, nz, _c, 0, v1);
      this.idx.push(a, b, c, a, c, d);
    }
  }
  /** Dải băng phẳng dọc theo một đường gấp khúc (đường, kênh). */
  addRibbon(pts, width, h, color) {
    _c.set(color);
    const n = pts.length, hw = width / 2;
    if (n < 2) return;
    const base = this.vertexCount;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let d1x = p[0] - a[0], d1y = p[1] - a[1], d2x = b[0] - p[0], d2y = b[1] - p[1];
      let l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
      if (l1 < 1e-6) { d1x = d2x; d1y = d2y; l1 = l2; }
      if (l2 < 1e-6) { d2x = d1x; d2y = d1y; l2 = l1; }
      if (l1 < 1e-6) { d1x = 1; d1y = 0; l1 = 1; d2x = 1; d2y = 0; l2 = 1; }
      const n1x = -d1y / l1, n1y = d1x / l1, n2x = -d2y / l2, n2y = d2x / l2;
      let mx = n1x + n2x, my = n1y + n2y;
      const ml = Math.hypot(mx, my);
      if (ml < 1e-6) { mx = n1x; my = n1y; } else { mx /= ml; my /= ml; }
      const k = hw / Math.max(0.5, mx * n1x + my * n1y); // nối kiểu miter, giới hạn độ dài
      this._v(p[0] + mx * k, p[1] + my * k, h, 0, 1, 0, _c); // trái
      this._v(p[0] - mx * k, p[1] - my * k, h, 0, 1, 0, _c); // phải
    }
    for (let i = 0; i < n - 1; i++) {
      const L0 = base + i * 2, R0 = L0 + 1, L1 = L0 + 2, R1 = L0 + 3;
      this.idx.push(R0, R1, L1, R0, L1, L0);
    }
  }
  /** Đánh dấu bắt đầu một nhóm vật liệu mới (dùng với mảng vật liệu). */
  startGroup(materialIndex) {
    this._closeGroup();
    this._g = { start: this.idx.length, materialIndex };
  }
  _closeGroup() {
    if (this._g) { this.groups.push({ ...this._g, count: this.idx.length - this._g.start }); this._g = null; }
  }
  build() {
    this._closeGroup();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.useColor) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.useUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.vertexCount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    for (const gr of this.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Cao độ sàn của tầng n (tầng 1 = mặt đất). */
export function floorElevation(tower, n) {
  return n <= 1 ? 0 : tower.groundH + (n - 2) * tower.floorH;
}

/**
 * Điểm trên mặt ngoài của tòa nhà khi đứng ở cao độ `elev` và nhìn theo hướng `yaw`
 * (radian, tính từ Bắc theo chiều kim đồng hồ). Trả về [x, y] hệ mét cục bộ.
 */
export function facadePoint(tower, elev, yaw, offset = 0.8) {
  const dx = Math.sin(yaw), dy = Math.cos(yaw);
  const [cx, cy] = tower.c;
  let pieces = tower.pieces.filter((p) => elev >= p.minH - 0.01 && elev < p.h);
  if (!pieces.length) pieces = tower.pieces;
  let tmax = -Infinity, support = -Infinity;
  for (const piece of pieces) {
    const r = piece._ring || (piece._ring = toRing(piece.ring));
    for (let i = 0, n = r.length; i < n; i++) {
      const a = r[i], b = r[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const den = dx * ey - dy * ex;
      support = Math.max(support, (a[0] - cx) * dx + (a[1] - cy) * dy);
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - cx) * ey - (a[1] - cy) * ex) / den;
      const s = ((a[0] - cx) * dy - (a[1] - cy) * dx) / den;
      if (s >= 0 && s <= 1 && t > tmax) tmax = t;
    }
  }
  const t = (Number.isFinite(tmax) ? tmax : support) + offset;
  return [cx + dx * t, cy + dy * t];
}

// ----- Điểm đứng trên mặt tòa -----
const DEG = 180 / Math.PI;
const angDiffDeg = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** Các vòng tường ngoài (ngược chiều kim đồng hồ) của tòa ở cao độ `elev`. */
export function ringsAt(tower, elev) {
  let pieces = tower.pieces.filter((p) => elev >= p.minH - 0.01 && elev < p.h);
  if (!pieces.length) pieces = tower.pieces;
  return pieces.map((p) => p._ccw || (p._ccw = ccw(toRing(p.ring))));
}

function inRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Khoảng cách từ (px, py) theo hướng (dx, dy) tới bức tường gần nhất của chính tòa nhà (Infinity nếu thoáng). */
function rayClear(px, py, dx, dy, rings) {
  let best = Infinity;
  for (const r of rings) for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - px) * ey - (a[1] - py) * ex) / den, s = ((a[0] - px) * dy - (a[1] - py) * dx) / den;
    if (t > 1e-6 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best;
}

/** Điểm đứng trên cạnh `ei` của vòng `ri` tại tỉ lệ `f` (0..1), lùi ra ngoài tường `offset` mét. */
function anchorAt(rings, ri, ei, f, offset = 0.8) {
  const r = rings[ri], a = r[ei], b = r[(ei + 1) % r.length], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey) || 1;
  const nx = ey / len, ny = -ex / len; // pháp tuyến hướng ra ngoài
  return { ri, ei, f, len, p: [a[0] + ex * f + nx * offset, a[1] + ey * f + ny * offset], nb: (Math.atan2(nx, ny) * DEG + 360) % 360 };
}
const blockedAnchor = (an, rings) => rings.some((r, i) => i !== an.ri && inRing(an.p[0], an.p[1], r));

const FAN = [[0, 3], [-15, 2], [15, 2], [-30, 1.5], [30, 1.5], [-45, 1], [45, 1]];
/**
 * Chọn điểm đứng trên đúng mặt tòa quay về hướng `yawDeg`: xét các cạnh có pháp tuyến lệch ≤ `maxDev` độ,
 * lấy điểm có tầm nhìn (theo quạt ±45°) ít bị chính tòa nhà che nhất.
 */
export function facadeAnchor(tower, elev, yawDeg, maxDev = 60) {
  const rings = ringsAt(tower, elev);
  let best = null, bestScore = -Infinity;
  rings.forEach((r, ri) => {
    for (let ei = 0; ei < r.length; ei++) {
      const probe = anchorAt(rings, ri, ei, 0.5);
      const dev = angDiffDeg(probe.nb, yawDeg);
      if (probe.len < 2.5 || dev > maxDev) continue;
      const n = Math.max(1, Math.round(probe.len / 5));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, an = anchorAt(rings, ri, ei, f);
        if (blockedAnchor(an, rings)) continue;
        let score = 0.6 * Math.cos(dev / DEG) + 0.3 * Math.min(an.len, 40) / 40 - 0.2 * Math.abs(f - 0.5);
        for (const [da, w] of FAN) {
          const a = (yawDeg + da) / DEG;
          score += w * Math.min(rayClear(an.p[0], an.p[1], Math.sin(a), Math.cos(a), rings), 250) / 250;
        }
        if (score > bestScore) { bestScore = score; best = an; }
      }
    }
  });
  if (best) return best;
  if (maxDev < 90) return facadeAnchor(tower, elev, yawDeg, 90);
  return { ri: -1, ei: 0, f: 0, len: 0, p: facadePoint(tower, elev, yawDeg / DEG), nb: ((yawDeg % 360) + 360) % 360 };
}

/** Điểm đứng trên mặt ngoài gần điểm `p` nhất (ví dụ: điểm bấm vào một căn hộ trên mặt bằng). */
/** faceDeg (tuỳ chọn): chỉ nhận các đoạn tường quay về hướng đó (±46°) – để điểm sát góc tòa không bị bắt nhầm sang mặt bên cạnh. */
export function nearestAnchor(tower, elev, p, faceDeg = null) {
  if (faceDeg != null) return nearestAnchorOn(tower, elev, p, faceDeg) || nearestAnchorOn(tower, elev, p, null);
  return nearestAnchorOn(tower, elev, p, null);
}
function nearestAnchorOn(tower, elev, p, faceDeg) {
  const rings = ringsAt(tower, elev);
  let best = null, bd = Infinity;
  rings.forEach((r, ri) => {
    for (let ei = 0; ei < r.length; ei++) {
      const a = r[ei], b = r[(ei + 1) % r.length], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
      if (l2 < 1) continue;
      const f = Math.min(0.97, Math.max(0.03, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2));
      const d = Math.hypot(a[0] + ex * f - p[0], a[1] + ey * f - p[1]);
      if (d >= bd) continue;
      const an = anchorAt(rings, ri, ei, f);
      if (faceDeg != null && angDiffDeg(an.nb, faceDeg) > 46) continue;
      if (!blockedAnchor(an, rings)) { bd = d; best = an; }
    }
  });
  return best;
}

/** Dịch điểm đứng `dist` mét dọc theo chu vi tòa (dương = sang phải khi quay mặt ra ngoài). */
export function moveAnchor(tower, elev, an, dist) {
  const rings = ringsAt(tower, elev), r = rings[an.ri];
  if (!r) return an;
  let ei = an.ei, f = an.f, left = -dist; // vòng ngược chiều kim đồng hồ: đi xuôi vòng là sang trái
  for (let guard = 0; guard < 200 && Math.abs(left) > 1e-6; guard++) {
    const len = anchorAt(rings, an.ri, ei, 0).len, pos = f * len + left;
    if (pos > len) { left = pos - len; ei = (ei + 1) % r.length; f = 0; }
    else if (pos < 0) { left = pos; ei = (ei - 1 + r.length) % r.length; f = 1; }
    else { f = pos / len; left = 0; }
  }
  const out = anchorAt(rings, an.ri, ei, f);
  // điểm rơi vào trong khối khác của cùng tòa (tòa nhiều khối): bước tiếp cho tới khi ra ngoài
  if (blockedAnchor(out, rings) && Math.abs(dist) > 0.01 && (an._hop = (an._hop || 0) + 1) < 60) return moveAnchor(tower, elev, Object.assign(out, { _hop: an._hop }), dist);
  return out;
}

export const COMPASS = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
export const COMPASS_SHORT = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'];
/**
 * Hướng các mặt đứng của tòa: gom các cạnh mặt bằng theo 4 hướng vuông góc với trục chính của tòa.
 * Trả về [{deg, name, short, share}] xếp theo tỉ lệ chu vi giảm dần (deg tính từ Bắc, theo chiều kim đồng hồ).
 */
export function facadeDirections(tower) {
  const r = ccw(toRing(tower.ring)), edges = [];
  let c4 = 0, s4 = 0, total = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    if (len < 0.5) continue;
    const brg = Math.atan2(ey / len, -ex / len); // pháp tuyến hướng ra ngoài (ey, -ex) → góc phương vị
    edges.push({ brg, len }); total += len;
    c4 += Math.cos(4 * brg) * len; s4 += Math.sin(4 * brg) * len;
  }
  const base = Math.atan2(s4, c4) / 4, faces = [0, 1, 2, 3].map(() => ({ len: 0, sx: 0, sy: 0 }));
  for (const e of edges) {
    const k = ((Math.round((e.brg - base) / (Math.PI / 2)) % 4) + 4) % 4;
    faces[k].len += e.len; faces[k].sx += Math.sin(e.brg) * e.len; faces[k].sy += Math.cos(e.brg) * e.len;
  }
  return faces.filter((f) => f.len / total >= 0.06).map((f) => {
    const deg = Math.round(((Math.atan2(f.sx, f.sy) * 180) / Math.PI + 360) % 360) % 360, i = Math.round(deg / 45) % 8;
    return { deg, name: COMPASS[i], short: COMPASS_SHORT[i], share: f.len / total };
  }).sort((a, b) => b.share - a.share);
}

export const compassName = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
