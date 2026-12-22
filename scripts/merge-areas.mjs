// Ghép các khu nằm sát nhau (data/areas.json → merged) thành một bản đồ chung.
// Đầu vào là tệp đã dựng của từng khu. Khu đầu tiên giữ nguyên gốc toạ độ; các khu sau chỉ DỊCH song song (không xoay, không co giãn)
// nên hình tòa, hướng các mặt và vị trí căn trên mặt bằng giữ nguyên từng số như bản đồ riêng.

const r1 = (v) => Math.round(v * 10) / 10;
const pairs = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
const inRing = (p, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > p[1] !== f > p[1] && p[0] < ((e - a) * (p[1] - b)) / (f - b) + a) c = !c; }
  return c;
};
const distTo = (p, r) => {
  let m = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[j], dx = r[i][0] - a, dy = r[i][1] - b, k = Math.min(1, Math.max(0, ((p[0] - a) * dx + (p[1] - b) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(a + k * dx - p[0], b + k * dy - p[1]));
  }
  return m;
};
const mid = (flat) => { let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; } return [(2 * x) / flat.length, (2 * y) / flat.length]; };
const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Lưới ô vuông để tìm nhanh các vật ở gần một điểm. */
const grid = (cell) => {
  const m = new Map(), key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  return {
    add(p, o) { const k = key(...p); (m.get(k) || m.set(k, []).get(k)).push(o); },
    near(p) { const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(m.get(key(p[0] + i * cell, p[1] + j * cell)) || [])); return out; },
  };
};

/**
 * @param {string} KEY khoá bản đồ chung
 * @param {object} M   khai báo trong areas.json → merged: { parts: [khoá khu], title, short, place, home }
 * @param {{ key: string, area: object, data: object }[]} parts  từng khu: khai báo và dữ liệu đã dựng
 */
export function mergeAreas(KEY, M, parts) {
  const c0 = parts[0].data.meta.center, m0 = parts[0].data.meta;
  for (const p of parts) {
    const c = p.data.meta.center, dx = r1((c.lon - c0.lon) * m0.mPerDegLon), dy = r1((c.lat - c0.lat) * m0.mPerDegLat);
    p.origin = [dx, dy];
    p.pt = (q) => [r1(q[0] + dx), r1(q[1] + dy)];
    p.mv = (flat) => flat.map((v, i) => r1(v + (i % 2 ? dy : dx)));
    p.ring = pairs(p.mv(p.data.boundary));
  }
  // Vùng phụ trách: trong ranh giới khu nào thì theo dữ liệu của khu đó; ngoài mọi ranh giới thì theo khu gần hơn.
  const inside = (q) => parts.find((p) => inRing(q, p.ring));
  const owner = (q) => inside(q) || parts.reduce((b, p) => { const d = distTo(q, p.ring); return !b || d < b.d ? { p, d } : b; }, null).p;

  // ---- Tòa: tòa của từng khu lấy từ chính khu đó; tòa ngoài hai khu chỉ lấy một lần ----
  const towers = [], seen = new Set();
  const moveTower = (p, t) => ({ ...t, c: p.pt(t.c), ring: p.mv(t.ring), pieces: t.pieces.map((x) => ({ ...x, ring: p.mv(x.ring) })) });
  for (const p of parts) for (const t of p.data.towers) if (t.inOCP) { if (seen.has(t.id)) throw new Error(`[${KEY}] tòa ${t.id} có ở hai khu`); seen.add(t.id); towers.push({ ...moveTower(p, t), khu: p.key }); }
  for (const p of parts) for (const t of p.data.towers) if (!t.inOCP && !t.area2 && !seen.has(t.id)) { seen.add(t.id); towers.push(moveTower(p, t)); }
  // mã hoặc mã kỹ thuật dùng ở cả hai khu (S1 của Trinity Square và S1 của The Spark): đánh dấu để phần tìm mã căn hỏi lại
  const used = new Map();
  for (const t of towers) if (t.khu && t.code !== '—') for (const c of new Set([t.code, t.alt].filter(Boolean).map(strip))) (used.get(c) || used.set(c, new Set()).get(c)).add(t.khu);
  for (const t of towers) if (t.khu && [t.code, t.alt].filter(Boolean).some((c) => used.get(strip(c))?.size > 1)) t.dup = true;

  // ---- Nhà thấp tầng: hai bộ dữ liệu cùng phủ dải giáp ranh ----
  const low = [], lowGrid = grid(40), clash = (p, q, ring) => lowGrid.near(q).some((o) => o.p !== p && (Math.hypot(o.q[0] - q[0], o.q[1] - q[1]) < 4 || inRing(q, o.ring) || inRing(o.q, ring))); // chỉ so với nhà của khu kia: nhà cùng tệp vốn đã không trùng
  const spare = [];
  for (const p of parts) for (const l of p.data.low) {
    const flat = p.mv(l[0]), q = mid(flat);
    if (owner(q) !== p) { if (!inside(q)) spare.push([p, q, flat, l]); continue; }
    const ring = pairs(flat);
    if (!inside(q) && clash(p, q, ring)) continue;
    low.push([flat, ...l.slice(1)]); lowGrid.add(q, { p, q, ring });
  }
  for (const [p, q, flat, l] of spare) { // ngoài hai ranh giới: khu phụ trách không có thì lấy của khu kia
    const ring = pairs(flat);
    if (clash(p, q, ring)) continue;
    low.push([flat, ...l.slice(1)]); lowGrid.add(q, { p, q, ring });
  }

  // ---- Mặt đất, đường, kênh: cùng một nét OSM thì chỉ vẽ một lần ----
  const once = (get, same) => {
    const out = [], g = grid(20);
    for (const p of parts) for (const o of get(p.data)) {
      const f = p.mv(o.r || o.p), n = f.length, e = [f[0], f[1]];
      if (g.near(e).some((x) => x.n === n && same(x.o, o) && Math.abs(x.f[0] - f[0]) < 0.6 && Math.abs(x.f[1] - f[1]) < 0.6 && Math.abs(x.f[n - 2] - f[n - 2]) < 0.6 && Math.abs(x.f[n - 1] - f[n - 1]) < 0.6)) continue;
      out.push(o.r ? { ...o, r: f, h: (o.h || []).map(p.mv) } : { ...o, p: f });
      g.add(e, { n, f, o });
    }
    return out;
  };
  const areas = once((d) => d.areas, (a, b) => a.c === b.c), roads = once((d) => d.roads, (a, b) => a.c === b.c && a.w === b.w), streams = once((d) => d.streams, (a, b) => a.w === b.w);
  const trees = [];
  for (const p of parts) for (const q of pairs(p.data.trees)) { const m = p.pt(q); if (owner(m) === p) trees.push(...m); }

  // ---- Nhãn, tiện ích ----
  const near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;
  const labels = [];
  for (const p of parts) for (const l of p.data.labels) { const q = p.pt(l.p); if (!labels.some((x) => x.t === l.t && x.name === l.name && (l.t === 'water' || near(x.p, q, 400)))) labels.push({ ...l, p: q }); }
  const amenities = [];
  for (const p of parts) for (const a of p.data.amenities) {
    const o = { ...a, p: p.pt(a.p), ...(a.r ? { r: a.r.map(p.mv) } : {}) }, i = amenities.findIndex((x) => x.n === a.n && x.c === a.c && near(x.p, o.p, 80));
    if (i < 0) amenities.push(o); else if (!amenities[i].in && o.in) amenities[i] = o; // cùng một chỗ: lấy bản ghi của khu chứa nó
  }

  const groups = []; let rest = null;
  for (const p of parts) for (const g of p.data.meta.groups) if (g.name === 'Lân cận') rest = g; else groups.push({ ...g, area: p.key });
  if (rest) groups.push(rest);
  const order = new Map(groups.map((g, i) => [g.name, i]));
  towers.sort((a, b) => order.get(a.group) - order.get(b.group) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
  const shiftHome = (h, [dx, dy]) => ({ pos: [h.pos[0] + dx, h.pos[1], h.pos[2] - dy], target: [h.target[0] + dx, h.target[1], h.target[2] - dy] });
  const maps = new Map(parts.flatMap((p) => p.data.meta.planLocal.map.map((m) => [m[0], m])));
  return {
    meta: {
      groupPlans: Object.assign({}, ...parts.map((p) => p.data.meta.groupPlans)),
      planLocal: { map: [...maps.values()], missing: parts.flatMap((p) => p.data.meta.planLocal.missing), saved: parts.map((p) => p.data.meta.planLocal.saved).filter(Boolean).sort().pop() || null },
      key: KEY, title: `${M.title} (${M.place})`, name: M.title, short: M.short, place: M.place, unitExample: M.unitExample,
      groups, home: M.home, center: c0, mPerDegLat: m0.mPerDegLat, mPerDegLon: m0.mPerDegLon, apt: m0.apt,
      // từng khu trong bản đồ chung: origin = gốc toạ độ của bản đồ riêng (link chia sẻ ghi x, y theo gốc này)
      parts: parts.map((p) => ({ key: p.key, name: p.data.meta.name, short: p.data.meta.short, tag: p.area.tag, place: p.data.meta.place, unitExample: p.data.meta.unitExample, origin: p.origin, home: shiftHome(p.data.meta.home, p.origin) })),
      osmTimestamp: parts.map((p) => p.data.meta.osmTimestamp).sort()[0], attribution: m0.attribution,
      satHouses: parts.reduce((s, p) => s + (p.data.meta.satHouses || 0), 0) || undefined, filledRows: parts.reduce((s, p) => s + (p.data.meta.filledRows || 0), 0) || undefined,
      built: new Date().toISOString(),
    },
    boundary: parts[0].ring.flat(), boundaries: parts.map((p) => p.ring.flat()),
    towers, low, areas, roads, streams, trees, labels, amenities,
  };
}
