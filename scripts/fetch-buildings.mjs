// Tải nhà thấp tầng nhận dạng từ ảnh vệ tinh (Google Open Buildings / Microsoft, bản gộp của VIDA trên Source Cooperative)
// cho các khu mà OpenStreetMap còn vẽ thiếu nhà: khu nào có `buildings` trong data/areas.json thì tải về tệp đó.
// Dùng: npm i --no-save flatgeobuf && node scripts/fetch-buildings.mjs [khoá khu…]
// Giấy phép dữ liệu: CC BY 4.0 / ODbL (Google Open Buildings), ODbL (Microsoft). Chỉ đọc đúng phần trong khung `buildings.bbox`, không tải cả nước.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AREAS = JSON.parse(readFileSync(resolve(ROOT, 'data/areas.json'), 'utf8')).areas;
const URL_ = 'https://data.source.coop/vida/google-microsoft-osm-open-buildings/flatgeobuf/by_country/country_iso=VNM/VNM.fgb';
const { deserialize } = await import('flatgeobuf/lib/mjs/geojson.js').catch(() => { console.error('Thiếu thư viện đọc: chạy `npm i --no-save flatgeobuf` trước.'); process.exit(1); });
const fetch0 = globalThis.fetch;
globalThis.fetch = (u, o = {}) => { const h = new Headers(o.headers || {}); h.set('User-Agent', 'osm-3d-viewer/0.1'); return fetch0(u, { ...o, headers: h }); };
const debug = console.debug; console.debug = () => {};

const want = process.argv.slice(2);
for (const [key, area] of Object.entries(AREAS)) {
  if (!area.buildings || (want.length && !want.includes(key))) continue;
  const [minY, minX, maxY, maxX] = area.buildings.bbox.split(',').map(Number), items = [];
  const log = console.log; console.log = () => {}; // thư viện in rất nhiều dòng dò tìm
  for await (const f of deserialize(URL_, { rect: { minX, minY, maxX, maxY } })) {
    if (f.properties.bf_source === 'osm') continue; // phần OSM đã có ở tệp `raw`, mới hơn
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) items.push([f.properties.bf_source[0], +(f.properties.confidence ?? 0).toFixed(2), p[0].slice(0, -1).map(([x, y]) => [+y.toFixed(6), +x.toFixed(6)])]);
  }
  console.log = log; console.debug = debug;
  items.sort((a, b) => a[2][0][0] - b[2][0][0] || a[2][0][1] - b[2][0][1]);
  writeFileSync(resolve(ROOT, area.buildings.file), `{"_comment":"Nhà nhận dạng từ ảnh vệ tinh: [nguồn g=Google / m=Microsoft, độ tin cậy, [[lat, lon], …]]. Google Open Buildings v3 (CC BY 4.0 / ODbL) và Microsoft Building Footprints (ODbL), bản gộp của VIDA.","source":${JSON.stringify(URL_)},"items":[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]}\n`);
  console.log(`[${key}] ${items.length} nhà → ${area.buildings.file}`);
}
