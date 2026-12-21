// Tải lại dữ liệu OpenStreetMap quanh Vinhomes Ocean Park 1 qua Overpass API → data/raw/osm.json
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BBOX = '20.972,105.918,21.014,105.972'; // nam, tây, bắc, đông
const QUERY = `[out:json][timeout:120][bbox:${BBOX}];(way["building"];relation["building"];way["building:part"];relation["building:part"];way["highway"];way["natural"];relation["natural"="water"];way["waterway"];way["leisure"];relation["leisure"];way["landuse"];relation["landuse"];node["place"];way["name"~"Vinhomes|Ocean Park"];relation["name"~"Vinhomes|Ocean Park"];);out body;>;out skel qt;`;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

for (const url of SERVERS) {
  try {
    console.log('Đang tải từ', url);
    const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers: { 'User-Agent': 'osm-3d-viewer/0.1' } });
    const text = await res.text();
    const json = JSON.parse(text); // lỗi nếu máy chủ trả về trang báo bận
    if (!json.elements?.length) throw new Error('không có dữ liệu');
    const dest = resolve(ROOT, 'data/raw/osm.json');
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, text);
    console.log(`Xong: ${json.elements.length} phần tử, dữ liệu OSM tính đến ${json.osm3s?.timestamp_osm_base}`);
    process.exit(0);
  } catch (e) {
    console.warn('  thất bại:', e.message);
  }
}
console.error('Không tải được từ máy chủ Overpass nào, thử lại sau.');
process.exit(1);
