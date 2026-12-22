// Chuyển dữ liệu OpenStreetMap thô của từng khu (data/areas.json) thành dữ liệu 3D gọn nhẹ
// theo hệ toạ độ mét cục bộ (x = Đông, y = Bắc) cho trang web: public/data/<khoá khu>.json
// Dùng: node scripts/build-data.mjs [khoá khu…]   (không ghi khoá = dựng mọi khu)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillRows } from './fill-rows.mjs';
import { mergeAreas } from './merge-areas.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { areas: AREAS, merged: MERGED = {} } = JSON.parse(readFileSync(resolve(ROOT, 'data/areas.json'), 'utf8'));
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback);
const APT = { floorH: 3.3, groundH: 4.5, roofH: 3.5 }; // chung cư: tầng điển hình / tầng 1 / tum mái

const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(AREAS);
for (const key of keys) {
  if (!AREAS[key]) { console.error(`Không có khu "${key}" trong data/areas.json`); process.exitCode = 1; continue; }
  if (!existsSync(resolve(ROOT, AREAS[key].raw))) { console.error(`[${key}] chưa có ${AREAS[key].raw} – chạy \`node scripts/fetch-osm.mjs ${key}\` trước`); process.exitCode = 1; continue; }
  console.log(`\n===== ${key}: ${AREAS[key].title} =====`);
  buildArea(key, AREAS[key]);
}
// bản đồ chung của các khu sát nhau: ghép lại mỗi khi một khu thành phần vừa dựng
const mergedOf = {}; // khoá khu → khoá bản đồ chung
for (const [key, m] of Object.entries(MERGED)) {
  const files = m.parts.map((k) => resolve(ROOT, `public/data/${k}.json`));
  if (!files.every(existsSync)) { console.warn(`[${key}] chưa đủ dữ liệu của ${m.parts.join(', ')} nên chưa ghép được`); continue; }
  for (const k of m.parts) mergedOf[k] = key;
  if (!m.parts.some((k) => keys.includes(k)) && existsSync(resolve(ROOT, `public/data/${key}.json`))) continue;
  const out = mergeAreas(key, m, m.parts.map((k, i) => ({ key: k, area: AREAS[k], data: JSON.parse(readFileSync(files[i], 'utf8')) })));
  writeFileSync(resolve(ROOT, `public/data/${key}.json`), JSON.stringify(out));
  console.log(`\n===== ${key}: ${m.title} (ghép ${m.parts.join(' + ')}) =====\ntowers ${out.towers.length} (trong khu: ${out.towers.filter((t) => t.inOCP).length}), thấp tầng ${out.low.length}, vùng ${out.areas.length}, đường ${out.roads.length}, kênh ${out.streams.length}, cây ${out.trees.length / 2}, nhãn ${out.labels.length}, tiện ích ${out.amenities.length}, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
}
// danh mục khu cho nút chuyển khu trên trang: chỉ gồm những khu đã dựng xong
const built = Object.entries(AREAS).filter(([k]) => existsSync(resolve(ROOT, `public/data/${k}.json`)));
writeFileSync(resolve(ROOT, 'public/data/areas.json'), JSON.stringify(built.map(([key, a]) => ({ key, name: a.title, short: a.short, place: a.place, ...(mergedOf[key] ? { file: mergedOf[key] } : {}) }))));
console.log('\n→ public/data/areas.json:', built.map(([k]) => k).join(', '));

function buildArea(KEY, AREA) {
const dataFile = (name) => resolve(ROOT, AREA.dataDir, name);
const osm = JSON.parse(readFileSync(resolve(ROOT, AREA.raw), 'utf8'));
const OV = readJson(dataFile('overrides.json'), { sources: {}, groups: {}, towers: {} });
const EXTRA = readJson(dataFile('extra-towers.json'), { projects: [] });
const FP = readJson(dataFile('floorplans.json'), { sources: {}, towers: {}, groups: {} });
const UNITS = readJson(dataFile('units.json'), { towers: {} }).towers;
const AMEN = readJson(dataFile('amenities.json'), { items: [] }).items; // tiện ích: bệnh viện, trường, siêu thị, công viên…
const fpUrl = (ref) => { const i = ref.indexOf(':'), s = FP.sources[ref.slice(0, i)]; return [s.base + ref.slice(i + 1), s.label]; };
const srcRef = (key) => (key && OV.sources[key] ? OV.sources[key] : null);

// ---- Tham số mô hình ----
const CENTER = AREA.center;
const OCP_WAY_ID = AREA.boundaryWay; // landuse=residential bao quanh dự án

const M_LAT = 110574;
const M_LON = 111320 * Math.cos((CENTER.lat * Math.PI) / 180);
const r1 = (v) => Math.round(v * 10) / 10;
const proj = (lat, lon) => [r1((lon - CENTER.lon) * M_LON), r1((lat - CENTER.lat) * M_LAT)];

// ---- Chỉ mục ----
const nodes = new Map();
const ways = new Map();
const relations = [];
for (const e of osm.elements) {
  if (e.type === 'node') nodes.set(e.id, proj(e.lat, e.lon));
  else if (e.type === 'way') ways.set(e.id, e);
  else relations.push(e);
}
const wayPts = (w) => w.nodes.map((n) => nodes.get(n)).filter(Boolean);
const isClosed = (w) => w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];

// ---- Hình học ----
function ringArea(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
function cleanRing(pts) {
  const r = [];
  for (const p of pts) {
    const q = r[r.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) r.push(p);
  }
  if (r.length > 1) {
    const a = r[0], b = r[r.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 0.05) r.pop();
  }
  return r;
}
function centroid(r) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % n];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-6) return r[0];
  return [cx / (3 * a), cy / (3 * a)];
}
function pointInRing(p, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const perimeter = (r) => r.reduce((s, p, i) => s + Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1]), 0);
const flat = (r) => r.flat();
function bboxOf(r) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

// Ghép các way thành viên của multipolygon thành vòng kín
function assembleRings(memberWays) {
  const segs = memberWays.map((w) => w.nodes.slice()).filter((s) => s.length > 1);
  const rings = [];
  while (segs.length) {
    let cur = segs.pop();
    let guard = 0;
    while (cur[0] !== cur[cur.length - 1] && guard++ < 10000) {
      const tail = cur[cur.length - 1];
      const i = segs.findIndex((s) => s[0] === tail || s[s.length - 1] === tail);
      if (i < 0) break;
      let s = segs.splice(i, 1)[0];
      if (s[0] !== tail) s = s.reverse();
      cur = cur.concat(s.slice(1));
    }
    if (cur.length > 3 && cur[0] === cur[cur.length - 1]) {
      const ring = cleanRing(cur.map((n) => nodes.get(n)).filter(Boolean));
      if (ring.length >= 3) rings.push(ring);
    }
  }
  return rings;
}

// Trả về danh sách đa giác {tags, id, outer, holes} của mọi way kín / multipolygon khớp bộ lọc
function collectPolygons(filter) {
  const out = [];
  const usedInRel = new Set();
  for (const rel of relations) {
    const t = rel.tags || {};
    if (t.type !== 'multipolygon' || !filter(t)) continue;
    const outerW = [], innerW = [];
    for (const m of rel.members) {
      if (m.type !== 'way' || !ways.has(m.ref)) continue;
      (m.role === 'inner' ? innerW : outerW).push(ways.get(m.ref));
      if (m.role !== 'inner') usedInRel.add(m.ref);
    }
    const outers = assembleRings(outerW);
    const inners = assembleRings(innerW);
    for (const outer of outers) {
      const holes = inners.filter((h) => pointInRing(h[0], outer));
      out.push({ id: 'r' + rel.id, tags: t, outer, holes });
    }
  }
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !filter(t) || !isClosed(w)) continue;
    const outer = cleanRing(wayPts(w));
    if (outer.length < 3) continue;
    out.push({ id: 'w' + w.id, tags: t, outer, holes: [] });
  }
  return out;
}

const num = (v) => {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
// số giả ngẫu nhiên ổn định theo id
const hash01 = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
};

// ---- Ranh giới Vinhomes Ocean Park ----
const ocpRing = cleanRing(wayPts(ways.get(OCP_WAY_ID)));
const inOCP = (p) => pointInRing(p, ocpRing);

// ---- Công trình ----
const allB = collectPolygons((t) => t.building != null || t['building:part'] != null);
const parts = allB.filter((b) => b.tags['building:part'] && !b.tags.building);
const outlines = allB.filter((b) => b.tags.building);
for (const b of allB) { b.c = centroid(b.outer); b.bbox = bboxOf(b.outer); }

// gán part vào outline chứa nó
for (const o of outlines) o.parts = [];
for (const p of parts) {
  const host = outlines.find((o) => p.c[0] >= o.bbox[0] && p.c[0] <= o.bbox[2] && p.c[1] >= o.bbox[1] && p.c[1] <= o.bbox[3] && pointInRing(p.c, o.outer));
  if (host) host.parts.push(p); else p.orphan = true;
}

// Phân khu của một tòa theo tên OSM (data/areas.json → groups). Trả về { group, code, name }.
const GROUP_RULES = AREA.groups.filter((g) => g.match || g.kind).map((g) => ({ ...g, re: g.match ? new RegExp(g.match) : null }));
const fill = (tpl, m) => tpl.replace(/\$(\d)/g, (_, i) => m[+i] ?? '');
function classify(name, isInOCP, kind) {
  const n = name || '';
  {
    for (const g of GROUP_RULES) {
      if (g.outside ? isInOCP : !isInOCP && AREA.matchInsideOnly) continue;
      const m = g.re ? g.re.exec(n) : null;
      if (!m && !(g.kind && g.kind === kind)) continue;
      const code = m && (g.code || g.label) ? fill(g.code || '$1', m) : codeOf(name);
      return { group: g.name, code, name: m && g.label ? fill(g.label, m) : name };
    }
  }
  return { group: isInOCP ? AREA.otherInside : 'Lân cận', code: codeOf(name), name };
}
function codeOf(name) {
  const last = (name || '').split(' ').pop();
  return /^[A-Z]{1,2}\d*(\.\d+)?[A-Z]?$/.test(last) ? last : name;
}

const LOW_DEFAULT = { house: 10, terrace: 13, detached: 10, school: 13, university: 14, kindergarten: 9, industrial: 9, warehouse: 9, greenhouse: 4, roof: 4, carport: 3, hospital: 18, commercial: 10, retail: 9, temple: 7, dormitory: 16, office: 20, gatehouse: 3.5, grandstand: 8, construction: 12 };

const UNNAMED = { hospital: 'Bệnh viện', office: 'Tòa văn phòng', hotel: 'Khách sạn', parking: 'Nhà để xe', commercial: 'Tòa thương mại', retail: 'Trung tâm thương mại' };
const towers = [];
// Tòa cao tầng của khu sát bên (AREA.neighbors), lấy từ tệp đã dựng của khu đó để view hai khu nhìn thấy nhau đúng hình.
// Chỉ lấy tòa thuộc chính khu đó (inOCP) nên hai khu trỏ vào nhau cũng không lặp vòng. Dựng lại khu này sau khi sửa khu kia.
const neighbors = new Map(), nbPodium = new Set();
for (const k of AREA.neighbors || []) {
  const nb = readJson(resolve(ROOT, `public/data/${k}.json`), null);
  if (!nb) { console.warn(`chưa có public/data/${k}.json – chưa thêm được các tòa của khu sát bên`); continue; }
  const [s, w, n, e] = AREA.bbox.split(',').map(Number), m = nb.meta;
  const move = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(...proj(m.center.lat + r[i + 1] / m.mPerDegLat, m.center.lon + r[i] / m.mPerDegLon)); return o; };
  const byId = readJson(resolve(ROOT, AREAS[k].dataDir, 'overrides.json'), {}).byId || {};
  for (const t of nb.towers) {
    if (!t.inOCP || t.lat < s || t.lat > n || t.lon < w || t.lon > e) continue;
    const { plans, planCal, plansPage, units, alt, ...rest } = t;
    neighbors.set(t.id, { ...rest, group: 'Lân cận', inOCP: false, area2: nb.meta.short, c: move(t.c), ring: move(t.ring), pieces: t.pieces.map((p) => ({ ...p, ring: move(p.ring) })) });
    if (byId[t.id]?.ring) nbPodium.add(t.id);
  }
}
const low = []; // [flatRing, height, minHeight, kind]
const PODIUM_H = 9; // khối đế 2 tầng cửa hàng, chiều cao ước tính
const isTowerCandidate = (b, levels, height) => {
  const k = b.tags.building;
  if (k === 'apartments' || k === 'office') return true;
  if (k === 'construction' && b.tags.name) return true;
  if (OV.byId?.[b.id]?.code) return true; // tòa đang xây chưa có tên trên OSM, đã nhận ra và đặt mã trong overrides.json
  if ((levels ?? 0) >= 9 || (height ?? 0) >= 30) return true;
  if (b.parts.some((p) => (num(p.tags['building:levels']) ?? 0) >= 9 || (num(p.tags.height) ?? 0) >= 30)) return true;
  return false;
};

function lowHeight(tags, id, c) {
  const h = num(tags.height);
  if (h) return h;
  const lv = num(tags['building:levels']);
  if (lv) return lv * 3.4 + 1;
  const k = tags.building || 'yes';
  if (LOW_DEFAULT[k] != null) return LOW_DEFAULT[k] * (0.9 + 0.2 * hash01(id));
  // 'yes' không rõ loại: trong Ocean Park chủ yếu biệt thự/shophouse 3–5 tầng
  return (inOCP(c) ? 13 : 8) * (0.8 + 0.4 * hash01(id));
}

for (const b of outlines) {
  const t = b.tags;
  if (t.location === 'underground') continue;
  if (neighbors.has(b.id)) { if (nbPodium.has(b.id)) low.push([flat(b.outer), PODIUM_H, 0, 0]); continue; }
  let levels = num(t['building:levels']);
  let height = num(t.height);
  const fix = OV.byId?.[b.id]; // sửa riêng cho công trình không có mã tòa
  const within = !fix?.outside && inOCP(b.c);
  const cls = classify(t.name || null, within, t.building);
  if (fix?.ring) {
    // OSM vẽ gộp cả khối đế: khối đế thành công trình thấp, tòa dùng đường viền riêng của phần tháp
    if (fix.podium !== false) low.push([flat(b.outer), PODIUM_H, 0, within ? 1 : 0]);
    b.outer = cleanRing(fix.ring.map(([lat, lon]) => proj(lat, lon))); b.c = centroid(b.outer); b.bbox = bboxOf(b.outer);
  }
  const name = fix?.name || cls.name || null;
  const area = Math.abs(ringArea(b.outer));
  if (isTowerCandidate(b, levels, height) && area > 120) {
    let source = levels ? 'osm' : null;
    const osmLevels = levels;
    const group = fix?.group || cls.group, code = fix?.code || cls.code || '—';
    // số liệu công bố (data/overrides.json) được ưu tiên hơn OSM
    const ov = fix || (within ? OV.towers?.[code] : null);
    const gov = within ? OV.groups?.[group] : null;
    if (ov?.levels) { levels = ov.levels; source = ov.source; }
    let pieces;
    let floorH = gov?.floorH ?? APT.floorH, groundH = APT.groundH;
    let floorHSource = gov?.floorH ? gov.floorHSource : 'default';
    let heightSource = 'computed';
    if (b.parts.length) {
      // có khối chi tiết (building:part): dùng các khối thay cho đường bao
      pieces = b.parts.map((p) => {
        const pl = num(p.tags['building:levels']);
        const ph = num(p.tags.height) ?? (pl ? pl * 4 : 12);
        return { ring: flat(p.outer), h: r1(ph), minH: r1(num(p.tags.min_height) ?? 0), levels: pl };
      });
      height = Math.max(...pieces.map((p) => p.h));
      // số tầng & chiều cao tầng lấy theo khối cao nhất có ghi số tầng
      const ref = pieces.filter((p) => p.levels).reduce((a, p) => (!a || p.levels > a.levels ? p : a), null);
      if (ref && (!levels || ref.levels > levels)) { levels = ref.levels; source = 'osm'; }
      if (!levels) { levels = Math.round(height / 4); source = 'estimate'; }
      floorH = Math.round(((ref ? ref.h / ref.levels : height / levels)) * 100) / 100; groundH = floorH;
      floorHSource = 'osm'; heightSource = b.parts.some((p) => num(p.tags.height)) ? 'osm' : 'computed';
    } else {
      if (!levels && height) { levels = Math.max(1, Math.round(height / 3.4)); source = 'osm'; }
      if (!levels) { levels = t.building === 'apartments' || t.building === 'construction' ? 25 : 12; source = 'estimate'; }
      if (height) { floorH = Math.round((height / levels) * 100) / 100; groundH = floorH; floorHSource = 'osm'; heightSource = 'osm'; }
      else height = groundH + (levels - 1) * floorH + APT.roofH;
      pieces = [{ ring: flat(b.outer), h: r1(height), minH: 0 }];
    }
    const lon = b.c[0] / M_LON + CENTER.lon, lat = b.c[1] / M_LAT + CENTER.lat;
    towers.push({
      id: b.id, name: name || `${UNNAMED[t.building] || 'Chung cư'} (chưa có tên trên OSM)`, code, ...(fix?.alt && { alt: fix.alt }), group, kind: t.building,
      inOCP: within, levels, levelsSource: source, levelsRef: srcRef(ov?.ref), levelsRange: ov?.range || null, levelsNote: ov?.note || null,
      osmLevels: osmLevels && osmLevels !== levels ? osmLevels : null,
      height: r1(height), heightSource, floorH, floorHSource, floorHRef: srcRef(gov?.floorHRef), floorHNote: gov?.floorHNote || null,
      clearH: gov?.clearH ?? null, basements: gov?.basements ?? null, groundH, roofH: heightSource === 'computed' ? APT.roofH : 0,
      underConstruction: t.building === 'construction',
      area: Math.round(area), perimeter: Math.round(perimeter(b.outer)),
      c: [r1(b.c[0]), r1(b.c[1])], lat: +lat.toFixed(6), lon: +lon.toFixed(6),
      ring: flat(b.outer), pieces,
      website: t.website || null,
      footprintSource: 'osm',
    });
    continue;
  }
  if (b.parts.length) {
    for (const p of b.parts) low.push([flat(p.outer), r1(lowHeight({ ...p.tags, building: t.building }, p.id, p.c)), r1(num(p.tags.min_height) ?? 0), within ? 1 : 0]);
    continue;
  }
  if (fix?.dome) { // mái vòm: xếp nhiều lớp thu nhỏ dần về tâm theo chỏm cầu
    const { h, eave, steps = 20 } = fix.dome;
    for (let i = 0; i <= steps; i++) {
      const y = i / steps, k = i === steps ? 0.12 : Math.sqrt(1 - y * y), top = eave + (h - eave) * (i === steps ? 1 : (i + 1) / (steps + 1));
      low.push([flat(b.outer.map(([px, py]) => [r1(b.c[0] + (px - b.c[0]) * k), r1(b.c[1] + (py - b.c[1]) * k)])), r1(top), i ? r1(eave + (h - eave) * (i / (steps + 1))) : 0, within ? 1 : 0, 1]);
    }
    continue;
  }
  low.push([flat(b.outer), r1(fix?.height ?? lowHeight(t, b.id, b.c)), 0, within ? 1 : 0, ...(fix?.height ? [1] : [])]); // số 1 cuối = mái trắng
}
for (const p of parts.filter((p) => p.orphan)) low.push([flat(p.outer), r1(lowHeight(p.tags, p.id, p.c)), r1(num(p.tags.min_height) ?? 0), inOCP(p.c) ? 1 : 0]);

// ---- Tòa đang xây / sắp xây chưa có trên OSM (data/extra-towers.json) ----
const RAD = Math.PI / 180;
const extraRings = [];
for (const t of neighbors.values()) {
  towers.push(t);
  if (t.id[0] === 'x') { const ring = []; for (let i = 0; i < t.ring.length; i += 2) ring.push([t.ring[i], t.ring[i + 1]]); extraRings.push({ ring, bbox: bboxOf(ring) }); }
}
for (const pj of EXTRA.projects) {
  const gov = OV.groups[pj.group];
  for (const tw of pj.towers) {
    // tòa có `plan` riêng: vòng mặt bằng dò theo ảnh mặt bằng tầng của chính tòa đó (đơn vị 1/1000 bề ngang ảnh)
    // không có `plan` nào: `ring` là các đỉnh [vĩ độ, kinh độ]
    const cal = tw.plan || pj.plan;
    const { origin, px0, scale, bearing } = cal || { bearing: 0, scale: 1 };
    const u = [Math.sin(bearing * RAD), Math.cos(bearing * RAD)];
    const v = [Math.sin((bearing + 90) * RAD), Math.cos((bearing + 90) * RAD)];
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale];
    const ring = cleanRing(tw.ring.map(([px, py]) => {
      if (!cal) return proj(px, py).map(r1);
      const a = (px - px0[0]) * sx, b = (py - px0[1]) * sy;
      return [r1(origin[0] + a * u[0] + b * v[0]), r1(origin[1] + a * u[1] + b * v[1])];
    }));
    const c = centroid(ring), area = Math.abs(ringArea(ring));
    const floorH = gov?.floorH ?? APT.floorH, groundH = APT.groundH;
    const height = groundH + (tw.levels - 1) * floorH + APT.roofH;
    extraRings.push({ ring, bbox: bboxOf(ring) });
    towers.push({
      id: 'x-' + (pj.group + '-' + tw.code).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-'),
      name: tw.name, code: tw.code, ...(tw.alt && { alt: tw.alt }), ...(tw.aka && { aka: tw.aka }), ...(tw.prefix && { prefix: tw.prefix }), ...(tw.floor15A && { floor15A: tw.floor15A }), group: pj.group, kind: 'construction',
      inOCP: true, levels: tw.levels, levelsSource: tw.source, levelsRef: pj.levelsRef, levelsRange: null, levelsNote: tw.note || null, osmLevels: null,
      height: r1(height), heightSource: 'computed', floorH, floorHSource: gov?.floorH ? gov.floorHSource : 'default', floorHRef: srcRef(gov?.floorHRef), floorHNote: gov?.floorHNote || null,
      clearH: gov?.clearH ?? null, basements: gov?.basements ?? null, groundH, roofH: APT.roofH,
      underConstruction: true, planned: tw.planned || false,
      area: Math.round(area), perimeter: Math.round(perimeter(ring)),
      c: [r1(c[0]), r1(c[1])], lat: +(c[1] / M_LAT + CENTER.lat).toFixed(6), lon: +(c[0] / M_LON + CENTER.lon).toFixed(6),
      ring: flat(ring), pieces: [{ ring: flat(ring), h: r1(height), minH: 0 }],
      website: null, footprintSource: 'plan', footprintRef: pj.planRef,
    });
    if (tw.fitsFloorplan && tw.plan) {
      // thông số chồng ảnh mặt bằng tầng lên đường viền tòa (xem src/planpicker.js)
      const dx = c[0] - origin[0], dy = c[1] - origin[1];
      towers[towers.length - 1].planCal = {
        s: +(1 / (sx * 1000)).toFixed(6), rot: 90 - bearing,
        x: +((dx * u[0] + dy * u[1]) / sx / 1000 + px0[0] / 1000).toFixed(4), y: +((dx * v[0] + dy * v[1]) / sy / 1000 + px0[1] / 1000).toFixed(4),
      };
    }
  }
}
// bỏ nhà thấp tầng trên OSM (nhà mẫu, lán trại) nằm đè lên mặt bằng tòa mới
const inExtra = (flatRing) => {
  let x = 0, y = 0; const n = flatRing.length / 2;
  for (let i = 0; i < flatRing.length; i += 2) { x += flatRing[i]; y += flatRing[i + 1]; }
  const p = [x / n, y / n];
  return extraRings.some((e) => p[0] >= e.bbox[0] && p[0] <= e.bbox[2] && p[1] >= e.bbox[1] && p[1] <= e.bbox[3] && pointInRing(p, e.ring));
};
for (let i = low.length - 1; i >= 0; i--) if (inExtra(low[i][0])) low.splice(i, 1);

// Lô đất trống hoặc đang xây (AREA.clear: mã way OSM hoặc danh sách [vĩ độ, kinh độ]): không đặt nhà vệ tinh và nhà minh họa vào đây
const clear = (AREA.clear || []).map((r) => cleanRing(typeof r === 'number' ? wayPts(ways.get(r)) : r.map(([lat, lon]) => proj(lat, lon))));

// ---- Nhà nhận dạng từ ảnh vệ tinh, bù cho chỗ OSM chưa vẽ (AREA.buildings, scripts/fetch-buildings.mjs) ----
let satHouses = 0;
if (AREA.buildings) {
  const CELL = 60, grid = new Map(), key = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  const put = (o) => { for (let x = Math.floor(o.bbox[0] / CELL); x <= Math.floor(o.bbox[2] / CELL); x++) for (let y = Math.floor(o.bbox[1] / CELL); y <= Math.floor(o.bbox[3] / CELL); y++) { const k = `${x},${y}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); } };
  for (const b of [...allB.map((b) => ({ ring: b.outer, bbox: b.bbox })), ...low.map((l) => { const ring = []; for (let i = 0; i < l[0].length; i += 2) ring.push([l[0][i], l[0][i + 1]]); return { ring, bbox: bboxOf(ring) }; })]) put(b);
  const nearTower = (p) => towers.some((t) => (t.inOCP || neighbors.has(t.id)) && Math.hypot(p[0] - t.c[0], p[1] - t.c[1]) < 75); // công trường và khối đế quanh tòa
  const water = [...ways.values()].filter((w) => w.tags?.natural === 'water').map((w) => { const ring = cleanRing(wayPts(w)); return { ring, bbox: bboxOf(ring) }; });
  const hit = (p, o) => p[0] >= o.bbox[0] && p[0] <= o.bbox[2] && p[1] >= o.bbox[1] && p[1] <= o.bbox[3] && pointInRing(p, o.ring);
  for (const [, conf, pts] of JSON.parse(readFileSync(resolve(ROOT, AREA.buildings.file), 'utf8')).items) {
    const ring = cleanRing(pts.map(([lat, lon]) => proj(lat, lon)));
    if (ring.length < 3 || conf < 0.7 && conf > 0) continue;
    const c = centroid(ring), area = Math.abs(ringArea(ring)), bbox = bboxOf(ring);
    if (area < 25 || nearTower(c) || clear.some((r) => pointInRing(c, r)) || water.some((w) => hit(c, w))) continue;
    const probes = [c, ...ring], near = new Set();
    for (const p of probes) for (const o of grid.get(key(p[0], p[1])) || []) near.add(o);
    if ([...near].some((o) => probes.some((p) => hit(p, o)) || o.ring.some((p) => hit(p, { ring, bbox })))) continue;
    const inside = inOCP(c), id = Math.round(c[0] * 7 + c[1] * 131);
    low.push([flat(ring.map(([x, y]) => [r1(x), r1(y)])), r1((inside && area >= 40 ? 13 : 7) * (0.85 + 0.3 * hash01(`g${id}`))), 0, inside ? 1 : 0]);
    put({ ring, bbox }); satHouses++;
  }
}

// ---- Dãy nhà minh họa cho phố nội khu còn trống (AREA.fillRows, scripts/fill-rows.mjs) ----
let filledRows = 0;
if (AREA.fillRows) {
  const roads = [...ways.values()].filter((w) => w.tags?.highway && !/^(footway|path|steps|cycleway|corridor|elevator|track|construction|proposed)$/.test(w.tags.highway) && w.tags.tunnel !== 'yes').map((w) => ({ kind: w.tags.highway.replace(/_link$/, ''), pts: wayPts(w) }));
  const unflat = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
  const keepClear = (t) => !t.building && (t.natural === 'water' || t.natural === 'sand' || t.natural === 'beach' || t.landuse === 'basin' || t.landuse === 'construction' || t.landuse === 'grass' || t.landuse === 'cemetery' || t.landuse === 'forest' || t.leisure || ['school', 'kindergarten', 'hospital', 'parking'].includes(t.amenity) || t.place === 'square');
  const blocked = [...low.map((l) => unflat(l[0])), ...towers.map((t) => unflat(t.ring)), ...extraRings.map((e) => e.ring),
    ...[...ways.values()].filter((w) => w.tags && isClosed(w) && w.id !== OCP_WAY_ID && keepClear(w.tags)).map((w) => cleanRing(wayPts(w))),
    ...relations.filter((r) => r.tags && keepClear(r.tags)).flatMap((r) => r.members.filter((m) => m.type === 'way' && m.role !== 'inner' && ways.has(m.ref) && isClosed(ways.get(m.ref))).map((m) => cleanRing(wayPts(ways.get(m.ref))))),
    ...clear];
  for (const ring of fillRows({ roads, boundary: ocpRing, blocked, pointInRing })) {
    const c = centroid(ring);
    low.push([flat(ring.map(([x, y]) => [r1(x), r1(y)])), r1(14.5 * (0.93 + 0.14 * hash01(`r${Math.round(c[0])},${Math.round(c[1])}`))), 0, 1]); filledRows++;
  }
  console.log(`dãy nhà minh họa: ${filledRows}`);
}

// ---- Mặt bằng tầng công bố (data/floorplans.json) ----
let nPlans = 0;
for (const t of towers) {
  const fp = t.inOCP && FP.towers[t.code];
  if (!fp) continue;
  t.plans = fp.plans.map(([spec, ref, cal]) => (cal ? [spec, ...fpUrl(ref), cal] : [spec, ...fpUrl(ref)]));
  if (fp.cal) t.planCal = fp.cal;
  t.plansPage = fp.page || null;
  const un = UNITS[t.code];
  if (un) t.units = { sheet: un.sheet, list: un.units, ...(un.floors ? { floors: un.floors } : {}), ...(un.missing ? { missing: un.missing } : {}), ...(un.more ? { more: un.more.map(({ units, ...m }) => ({ ...m, ...(units ? { list: units } : {}) })) } : {}) }; // floors: các tầng cùng bố trí căn khi tòa có nhiều tờ cho từng dải tầng
  nPlans++;
}
const groupPlans = {};
for (const [g, v] of Object.entries(FP.groups)) {
  groupPlans[g] = { site: v.site ? fpUrl(v.site) : null, page: v.page || null, types: (v.types || []).map(([label, ref]) => [label, ...fpUrl(ref)]) };
}
// Bản lưu ảnh mặt bằng (scripts/fetch-plans.mjs → public/plans/ + data/plans-manifest.json): trang dùng bản lưu, URL gốc chỉ để ghi nguồn
const MAN_PATH = resolve(ROOT, 'data/plans-manifest.json');
const MAN = existsSync(MAN_PATH) ? JSON.parse(readFileSync(MAN_PATH, 'utf8')).files : {};
const planUrls = new Set();
for (const t of towers) for (const p of t.plans || []) planUrls.add(p[1]);
for (const g of Object.values(groupPlans)) { if (g.site) planUrls.add(g.site[0]); for (const ty of g.types) planUrls.add(ty[1]); }
const hasLocal = (u) => !!MAN[u] && existsSync(resolve(ROOT, 'public', MAN[u].file));
const planLocal = {
  map: Object.entries(FP.sources).map(([key, src]) => [src.base, `plans/${key}/`, ...(src.ext ? [src.ext] : [])]),
  missing: [...planUrls].filter((u) => !hasLocal(u)),
  saved: [...planUrls].filter(hasLocal).map((u) => MAN[u].fetched).sort().pop() || null,
};
console.log(`mặt bằng tầng: ${nPlans} tòa; ảnh đã lưu ${planUrls.size - planLocal.missing.length}/${planUrls.size}${planLocal.missing.length ? ' – chạy `npm run plans` để tải phần thiếu' : ''}`);

// ---- Mặt đất: nước, cây xanh, phân vùng ----
const AREA_CLASS = (t) => {
  if (t.building || t['building:part']) return null;
  if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin') return 'water';
  if (t.leisure === 'swimming_pool') return 'pool';
  if (t.leisure === 'pitch' || t.leisure === 'track') return 'pitch';
  if (t.natural === 'sand' || t.natural === 'beach') return 'sand';
  if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'playground' || t.leisure === 'golf_course') return 'park';
  if (['grass', 'meadow', 'village_green', 'recreation_ground', 'flowerbed', 'cemetery'].includes(t.landuse) || t.natural === 'grassland' || t.natural === 'scrub') return 'grass';
  if (['forest', 'orchard', 'plant_nursery'].includes(t.landuse) || t.natural === 'wood') return 'wood';
  if (['farmland', 'allotments', 'greenhouse_horticulture'].includes(t.landuse)) return 'farm';
  if (t.landuse === 'residential') return 'residential';
  if (['industrial', 'commercial', 'retail', 'military', 'railway', 'landfill'].includes(t.landuse)) return 'industrial';
  if (t.landuse === 'construction') return 'construction';
  return null;
};
const areas = [];
const labels = [];
const groupNames = new Set(AREA.groups.map((g) => g.name)); // phân khu đã có nhãn riêng theo cụm tòa (src/world.js)
const seenLabel = new Set();
for (const p of collectPolygons((t) => AREA_CLASS(t) != null)) {
  const cls = AREA_CLASS(p.tags);
  const a = Math.abs(ringArea(p.outer));
  if (a < 8) continue;
  areas.push({ c: cls, r: flat(p.outer), h: p.holes.map(flat), a: Math.round(a) });
  const name = AREA.labelNames?.[p.id] ?? p.tags.name; // labelNames: sửa nhãn OSM đặt sai chỗ (chuỗi rỗng = không hiện)
  if (!name || seenLabel.has(name)) continue;
  const c = centroid(p.outer);
  if (cls === 'water' && a > 8000) { labels.push({ t: 'water', name, p: [r1(c[0]), r1(c[1])], a: Math.round(a) }); seenLabel.add(name); }
  else if (cls === 'residential' && inOCP(c) && p.id !== 'w' + OCP_WAY_ID && !(AREA.skipGroupZones && groupNames.has(name))) { labels.push({ t: 'zone', name: (name.endsWith(AREA.zoneSuffix) ? name.slice(0, -AREA.zoneSuffix.length) : name), p: [r1(c[0]), r1(c[1])], a: Math.round(a) }); seenLabel.add(name); }
  else if (cls === 'park' && a > 6000 && inOCP(c)) { labels.push({ t: 'park', name, p: [r1(c[0]), r1(c[1])], a: Math.round(a) }); seenLabel.add(name); }
}
// tên các phân khu thấp tầng (areas.json → zones), khi OSM chưa vẽ ranh giới từng phân khu
for (const z of AREA.zones || []) labels.push({ t: 'zone', name: z.name, p: proj(z.lat, z.lon), a: 200000 });
for (const z of AREA.places || []) labels.push({ t: 'poi', name: z.name, p: proj(z.lat, z.lon), a: 5000 });
// công trình thấp tầng có tên trong Ocean Park (TTTM, trường học…)
for (const b of outlines) {
  const n = b.tags.name;
  if (!n || !inOCP(b.c) || towers.some((t) => t.id === b.id) || seenLabel.has(n)) continue;
  if (Math.abs(ringArea(b.outer)) < 1500) continue;
  labels.push({ t: 'poi', name: n, p: [r1(b.c[0]), r1(b.c[1])], a: Math.round(Math.abs(ringArea(b.outer))) });
  seenLabel.add(n);
}

// ---- Tiện ích (bệnh viện, trường học, siêu thị, công viên…) ----
// Danh sách soạn tay ở <dataDir>/amenities.json; hình khu đất lấy từ OSM (data/raw/poi-<khoá>.json) để tính khoảng cách tới mép khu đất.
const AMEN_CATS = ['hospital', 'clinic', 'university', 'school', 'kindergarten', 'mall', 'supermarket', 'minimart', 'park', 'pool', 'parking'];
const amenities = [];
{
  const poi = new Map(readJson(resolve(ROOT, `data/raw/poi-${KEY}.json`), { elements: [] }).elements.map((e) => [e.type[0] + e.id, e]));
  const line = (g) => g.map((q) => proj(q.lat, q.lon));
  // → { p: điểm đặt ghim, r: các đường bao (nếu là khu đất) }
  const shape = (ref) => {
    const e = poi.get(ref);
    if (e?.type === 'node') return { p: proj(e.lat, e.lon) };
    let rings;
    if (e?.type === 'way') rings = [line(e.geometry)];
    else if (e?.type === 'relation') rings = e.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => line(m.geometry));
    else if (ref[0] === 'w' && ways.has(+ref.slice(1))) rings = [wayPts(ways.get(+ref.slice(1)))];
    else return null;
    const main = rings.length === 1 ? cleanRing(rings[0]) : null;
    let p;
    if (main) {
      p = centroid(main);
      // khu đất ôm quanh hồ hay hình chữ L: trọng tâm rơi ra ngoài thì lấy đỉnh gần nhất
      if (!pointInRing(p, main)) p = main.reduce((b, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? q : b));
    } else {
      const all = rings.flat(), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
      p = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    }
    return { p: p.map(r1), r: rings.map(flat) };
  };
  const used = new Set();
  for (const a of AMEN) {
    const bad = (why) => { throw new Error(`[${KEY}] amenities.json: "${a.name}" ${why}`); };
    if (!AMEN_CATS.includes(a.cat)) bad(`có loại lạ "${a.cat}"`);
    let s;
    if (a.osm) { s = shape(a.osm) || bad(`không tìm thấy ${a.osm} trong dữ liệu OSM đã lưu`); used.add(a.osm); }
    else if (a.tower) { const t = towers.find((x) => x.code === a.tower) || bad(`không tìm thấy tòa ${a.tower}`); s = { p: t.c.map(r1) }; }
    else if (a.lat > 0 && a.lon > 0) s = { p: proj(a.lat, a.lon) };
    else bad('thiếu vị trí');
    amenities.push({ n: a.name, c: a.cat, ...s, s: a.status, note: a.note, in: inOCP(s.p) || undefined });
  }
  // tòa bệnh viện chưa có tên trên OSM nhưng nằm trong khu đất bệnh viện đã biết: lấy tên của bệnh viện
  for (const t of towers) {
    if (t.kind !== 'hospital' || !t.name.includes('chưa có tên')) continue;
    const h = amenities.find((a) => a.c === 'hospital' && !a.s && a.r?.length === 1 && pointInRing(t.c, a.r[0].reduce((o, v, i, l) => (i % 2 ? o : [...o, [v, l[i + 1]]]), [])));
    if (h) t.name = h.n;
  }
  // công viên nội khu chưa có tên trên OSM: chỉ dùng để tính "công viên gần nhất", không ghim sẵn trên bản đồ (q)
  for (const [ref, e] of poi) {
    if (e.type !== 'way' || e.tags.leisure !== 'park' || e.tags.name || used.has(ref)) continue;
    const s = shape(ref);
    if (inOCP(s.p) && Math.abs(ringArea(cleanRing(line(e.geometry)))) >= 3000) amenities.push({ n: 'Công viên nội khu', c: 'park', ...s, note: 'Chưa có tên trên OpenStreetMap.', in: true, q: true });
  }
  // ghim thay cho nhãn OSM của cùng chỗ đó
  const pinned = new Set(AMEN.flatMap((a) => [a.name, ...(a.osmNames || [])]).map((n) => n.toLowerCase()));
  for (let i = labels.length - 1; i >= 0; i--) if (['park', 'poi'].includes(labels[i].t) && pinned.has(labels[i].name.toLowerCase())) labels.splice(i, 1);
}

// ---- Đường & kênh ----
const ROAD_W = { motorway: 15, trunk: 14, primary: 14, secondary: 12, tertiary: 9, unclassified: 6.5, residential: 6.5, living_street: 5, service: 4, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 6, tertiary_link: 6, pedestrian: 4, footway: 1.8, path: 1.6, steps: 1.8, cycleway: 2, track: 3, construction: 8 };
const ROAD_CLASS = (h) => (['footway', 'path', 'steps', 'cycleway', 'pedestrian'].includes(h) ? 'foot' : ['motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link'].includes(h) ? 'major' : h === 'track' || h === 'construction' ? 'dirt' : 'road');
const roads = [];
const streams = [];
const treeRows = [];
for (const w of ways.values()) {
  const t = w.tags;
  if (!t) continue;
  if (t.highway && ROAD_W[t.highway] != null && t.tunnel !== 'yes' && t.area !== 'yes') {
    let width = num(t.width) ?? (num(t.lanes) ? num(t.lanes) * 3.5 + 1 : ROAD_W[t.highway]);
    width = Math.min(Math.max(width, 1.2), 30);
    const pts = wayPts(w);
    if (pts.length > 1) roads.push({ c: ROAD_CLASS(t.highway), w: r1(width), p: flat(pts), n: t.name || undefined });
  } else if (t.waterway && ['river', 'canal', 'stream', 'ditch', 'drain'].includes(t.waterway) && t.tunnel !== 'yes' && t.tunnel !== 'culvert') {
    const pts = wayPts(w);
    const width = { river: 14, canal: 8, stream: 4, ditch: 2, drain: 2 }[t.waterway];
    if (pts.length > 1) streams.push({ w: width, p: flat(pts) });
  } else if (t.natural === 'tree_row') {
    const pts = wayPts(w);
    if (pts.length > 1) treeRows.push(pts);
  }
}

// ---- Cây: theo hàng cây + rải trong công viên/vườn thuộc Ocean Park ----
const trees = [];
for (const row of treeRows) {
  for (let i = 0; i < row.length - 1; i++) {
    const [x1, y1] = row[i], [x2, y2] = row[i + 1];
    const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.round(d / 9));
    for (let k = 0; k < n; k++) trees.push(r1(x1 + ((x2 - x1) * k) / n), r1(y1 + ((y2 - y1) * k) / n));
  }
}
const allBuildingBoxes = allB.map((b) => b);
function nearBuilding(p) {
  for (const b of allBuildingBoxes) {
    if (p[0] < b.bbox[0] - 2 || p[0] > b.bbox[2] + 2 || p[1] < b.bbox[1] - 2 || p[1] > b.bbox[3] + 2) continue;
    if (pointInRing(p, b.outer)) return true;
  }
  return false;
}
const hardAreas = areas.filter((a) => ['water', 'pool', 'pitch'].includes(a.c)).map((a) => {
  const ring = []; for (let i = 0; i < a.r.length; i += 2) ring.push([a.r[i], a.r[i + 1]]);
  return { ring, bbox: bboxOf(ring) };
});
function inHard(p) {
  for (const a of hardAreas) {
    if (p[0] < a.bbox[0] || p[0] > a.bbox[2] || p[1] < a.bbox[1] || p[1] > a.bbox[3]) continue;
    if (pointInRing(p, a.ring)) return true;
  }
  return false;
}
let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
for (const a of areas) {
  if (!['park', 'wood', 'grass'].includes(a.c)) continue;
  const ring = []; for (let i = 0; i < a.r.length; i += 2) ring.push([a.r[i], a.r[i + 1]]);
  const c = centroid(ring);
  const near = Math.hypot(c[0], c[1]) < 2200; // chỉ rải cây gần khu trung tâm
  if (!near) continue;
  const density = a.c === 'wood' ? 1 / 120 : a.c === 'park' ? 1 / 350 : 1 / 900;
  const bb = bboxOf(ring);
  const n = Math.min(600, Math.round(a.a * density));
  let tries = 0, placed = 0;
  while (placed < n && tries++ < n * 6) {
    const p = [bb[0] + rnd() * (bb[2] - bb[0]), bb[1] + rnd() * (bb[3] - bb[1])];
    if (!pointInRing(p, ring) || nearBuilding(p) || inHard(p) || extraRings.some((e) => pointInRing(p, e.ring))) continue;
    trees.push(r1(p[0]), r1(p[1])); placed++;
  }
}

// ---- Xuất ----
towers.sort((a, b) => a.group.localeCompare(b.group, 'vi') || a.name.localeCompare(b.name, 'vi', { numeric: true }));
const out = {
  meta: {
    groupPlans, planLocal,
    key: KEY, title: `${AREA.title} (${AREA.place})`, name: AREA.title, short: AREA.short, place: AREA.place, unitExample: AREA.unitExample,
    groups: AREA.groups.map((g) => ({ name: g.name, color: g.color })), otherInside: AREA.otherInside, home: AREA.home,
    center: CENTER, mPerDegLat: M_LAT, mPerDegLon: M_LON,
    apt: APT,
    osmTimestamp: osm.osm3s?.timestamp_osm_base,
    attribution: '© OpenStreetMap contributors (ODbL)', ...(satHouses ? { satHouses } : {}), ...(filledRows ? { filledRows } : {}),
    built: new Date().toISOString(),
  },
  boundary: flat(ocpRing),
  towers, low, areas, roads, streams, trees, labels, amenities,
};
const dest = resolve(ROOT, `public/data/${KEY}.json`);
mkdirSync(dirname(dest), { recursive: true });
writeFileSync(dest, JSON.stringify(out));

const kb = (JSON.stringify(out).length / 1024).toFixed(0);
console.log(`→ ${dest} (${kb} KB)`);
console.log(`towers ${towers.length} (trong OCP: ${towers.filter((t) => t.inOCP).length}), thấp tầng ${low.length}, vùng ${areas.length}, đường ${roads.length}, kênh ${streams.length}, cây ${trees.length / 2}, nhãn ${labels.length}, tiện ích ${amenities.length}`);
const byGroup = {};
for (const t of towers) (byGroup[t.group] ??= []).push(`${t.code}:${t.levels}${{ official: '✓', web: '~', estimate: '?', osm: '' }[t.levelsSource]}${t.osmLevels ? `(osm ${t.osmLevels})` : ''} ${t.height}m`);
for (const [g, l] of Object.entries(byGroup)) console.log(`  ${g}: ${l.join(' ')}`);
console.log('nhãn:', labels.map((l) => `${l.t}:${l.name}`).join(' | '));
}
