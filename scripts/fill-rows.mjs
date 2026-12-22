// Dãy nhà liền kề minh họa dọc các phố nội khu mà cả OpenStreetMap lẫn nhà nhận dạng từ ảnh vệ tinh đều chưa có
// (khu nào có `fillRows` trong data/areas.json). Đi dọc từng phố, đặt từng đoạn nhà hai bên đường, bỏ đoạn nào
// chạm đường khác, công trình đã có, hồ, công viên, trường học, đất đang xây. Kết quả chỉ là hình khối ước lượng để view không trống sai.
const OFFSET = { residential: 6.5, living_street: 6.5, unclassified: 6.5, tertiary: 10, secondary: 12 }; // tim đường → mặt nhà (m)
const CLEAR = { residential: 5.5, living_street: 5.5, unclassified: 5.5, tertiary: 8, secondary: 10, primary: 14, service: 3.5, trunk: 16, motorway: 18 }; // khoảng cách tối thiểu tới tim đường khác
const DEPTH = 11, SEG = 24, MINSEG = 11, CELL = 40;

export function fillRows({ roads, boundary, blocked, pointInRing }) {
  const inB = (p) => pointInRing(p, boundary);
  // lưới các đoạn đường và các vùng cấm để tra nhanh
  const segs = new Map(), key = (x, y) => `${x},${y}`;
  const each = (b, pad, f) => { for (let x = Math.floor((b[0] - pad) / CELL); x <= Math.floor((b[2] + pad) / CELL); x++) for (let y = Math.floor((b[1] - pad) / CELL); y <= Math.floor((b[3] + pad) / CELL); y++) f(key(x, y)); };
  const put = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], s = { a, b, clear: CLEAR[r.kind] ?? 4 };
    each([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], 20, (k) => put(segs, k, s));
  }
  const rings = new Map();
  const bbox = (r) => r.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  const block = (ring) => { const o = { ring, b: bbox(ring) }; each(o.b, 0, (k) => put(rings, k, o)); };
  blocked.forEach(block);
  const dist = (p, s) => { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - s.a[0] - t * dx, p[1] - s.a[1] - t * dy); };
  const at = (map, p) => map.get(key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL))) || [];
  const free = (p) => inB(p) && !at(segs, p).some((s) => dist(p, s) < s.clear) && !at(rings, p).some((o) => pointInRing(p, o.ring));
  const out = [];
  for (const r of roads) {
    const off = OFFSET[r.kind];
    if (!off) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 6) continue;
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      for (const side of [1, -1]) {
        const v = [-u[1] * side, u[0] * side], P = (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d];
        // từng lát 3 m dọc phố: lát nào trống cả mặt trước, giữa, sau thì dùng được
        const n = Math.floor(L / 3), ok = Array.from({ length: n }, (_, k) => [0.3, DEPTH / 2, DEPTH - 0.3].every((d) => [0.2, 1.5, 2.8].every((s) => free(P(k * 3 + s, off + d)))));
        for (let k = 0; k < n;) {
          if (!ok[k]) { k++; continue; }
          let e = k; while (e < n && ok[e] && (e - k + 1) * 3 <= SEG) e++;
          const s0 = k * 3, s1 = e * 3;
          if (s1 - s0 >= MINSEG || (L < 26 && s1 - s0 >= 6)) {
            const ring = [P(s0 + 0.2, off), P(s1 - 0.2, off), P(s1 - 0.2, off + DEPTH), P(s0 + 0.2, off + DEPTH)];
            out.push(ring); block(ring);
          }
          k = e;
        }
      }
    }
  }
  return out;
}
