// Tải lại dữ liệu OpenStreetMap quanh một khu (data/areas.json) qua Overpass API → tệp `raw` của khu đó.
// Dùng: node scripts/fetch-osm.mjs [--poi] [khoá khu…]   (không ghi khoá = tải mọi khu; --poi = chỉ tải tiện ích)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AREAS = JSON.parse(readFileSync(resolve(ROOT, 'data/areas.json'), 'utf8')).areas;
const query = (bbox, boundary) => `[out:json][timeout:120][bbox:${bbox}];(way(${boundary});way["building"];relation["building"];way["building:part"];relation["building:part"];way["highway"];way["natural"];relation["natural"="water"];way["waterway"];way["leisure"];relation["leisure"];way["landuse"];relation["landuse"];node["place"];way["name"~"Vinhomes|Ocean Park|Smart City"];relation["name"~"Vinhomes|Ocean Park|Smart City"];);out body;>;out skel qt;`;
// Tiện ích (bệnh viện, trường, siêu thị, công viên…) kèm hình dạng khu đất → data/raw/poi-<khoá khu>.json. Tải riêng: thêm --poi
const poiQuery = (bbox) => `[out:json][timeout:90][bbox:${bbox}];(nwr["amenity"~"^(hospital|clinic|doctors|school|kindergarten|university|college|marketplace)$"];nwr["shop"~"^(supermarket|mall|convenience|department_store)$"];nwr["leisure"~"^(park|garden|sports_centre|sports_hall|stadium)$"];);out body geom;`;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

async function fetchArea(key, poi) {
  const area = AREAS[key];
  if (!area) { console.error(`Không có khu "${key}" trong data/areas.json`); return false; }
  // mỗi máy chủ thử 3 lượt, lượt sau chờ lâu hơn (máy chủ công cộng hay báo bận trong vài chục giây)
  for (const [url, wait] of [0, 20, 45].flatMap((w) => SERVERS.map((u) => [u, w]))) {
    if (wait) await new Promise((r) => setTimeout(r, wait * 1000));
    try {
      console.log(`[${key}] đang tải ${poi ? 'tiện ích' : 'bản đồ'} từ`, url);
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: (poi ? poiQuery : query)(area.bbox, area.boundaryWay) }), headers: { 'User-Agent': 'osm-3d-viewer/0.1' } });
      const text = await res.text();
      // máy chủ bận / quá hạn mức trả về trang HTML thay cho JSON: nêu lý do rồi thử máy chủ khác
      if (text[0] !== '{') throw new Error(`HTTP ${res.status}: ` + text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160));
      const json = JSON.parse(text);
      if (!json.elements?.length) throw new Error('không có dữ liệu');
      const dest = resolve(ROOT, poi ? `data/raw/poi-${key}.json` : area.raw);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, text);
      console.log(`[${key}] xong: ${json.elements.length} phần tử, dữ liệu OSM tính đến ${json.osm3s?.timestamp_osm_base}`);
      return true;
    } catch (e) {
      console.warn('  thất bại:', e.message);
    }
  }
  console.error(`[${key}] không tải được từ máy chủ Overpass nào, thử lại sau.`);
  return false;
}
// --poi: chỉ tải lại phần tiện ích; không ghi = tải cả bản đồ lẫn tiện ích
const args = process.argv.slice(2), onlyPoi = args.includes('--poi'), picked = args.filter((a) => !a.startsWith('--'));
const keys = picked.length ? picked : Object.keys(AREAS);
let ok = true;
for (const key of keys) {
  if (!onlyPoi) ok = (await fetchArea(key, false)) && ok;
  ok = (await fetchArea(key, true)) && ok;
}
process.exit(ok ? 0 : 1);
