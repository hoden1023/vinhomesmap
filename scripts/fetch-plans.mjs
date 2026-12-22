// Tải ảnh mặt bằng của mọi khu trong data/areas.json (floorplans.json + ảnh tổng mặt bằng trong extra-towers.json
// ở thư mục `dataDir` của từng khu) về public/plans/
// để trang không phụ thuộc vào việc trang nguồn còn giữ ảnh hay không.
//   node scripts/fetch-plans.mjs            tải những ảnh chưa có
//   node scripts/fetch-plans.mjs --check    chỉ so lại bản đã lưu với manifest (không tải)
//   node scripts/fetch-plans.mjs --force    tải lại tất cả; ảnh nào nguồn đã ĐỔI NỘI DUNG thì KHÔNG ghi đè,
//                                           bản mới lưu cạnh bản cũ với đuôi .new để tự so sánh
// Ghi data/plans-manifest.json: đường dẫn lưu, dung lượng, sha256, ngày tải của từng ảnh.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AREAS = JSON.parse(readFileSync(resolve(ROOT, 'data/areas.json'), 'utf8')).areas;
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback);
const MAN_PATH = resolve(ROOT, 'data/plans-manifest.json');
const OUT = resolve(ROOT, 'public');
const args = new Set(process.argv.slice(2));
const UA = 'osm-3d-viewer/0.1';

/** URL ảnh gốc → đường dẫn lưu (tương đối so với public/): plans/<nguồn>/<đường dẫn sau base>. */
function localPath(url, sources = SOURCES) {
  for (const [key, s] of Object.entries(sources)) if (url.startsWith(s.base)) return `plans/${key}/${decodeURIComponent(url.slice(s.base.length))}${s.ext || ''}`;
  const u = new URL(url);
  return `plans/${u.hostname}${decodeURIComponent(u.pathname)}`;
}

// Gom ảnh của mọi khu. Khoá nguồn (voc, ml, …) cũng là tên thư mục lưu nên hai khu dùng chung một khoá phải chung `base`.
const SOURCES = {};
const urls = new Set();
for (const [key, area] of Object.entries(AREAS)) {
  const FP = readJson(resolve(ROOT, area.dataDir, 'floorplans.json'), { sources: {}, towers: {}, groups: {} });
  const EXTRA = readJson(resolve(ROOT, area.dataDir, 'extra-towers.json'), {});
  for (const [k, src] of Object.entries(FP.sources)) {
    if (SOURCES[k] && SOURCES[k].base !== src.base) { console.error(`Nguồn "${k}" của khu ${key} trùng khoá nhưng khác base với khu khác – đổi khoá.`); process.exit(1); }
    SOURCES[k] = src;
  }
  const fpUrl = (ref) => { const i = ref.indexOf(':'), s = FP.sources[ref.slice(0, i)]; if (!s) throw new Error(`[${key}] không có nguồn "${ref.slice(0, i)}" (${ref})`); return s.base + ref.slice(i + 1); };
  for (const g of Object.values(FP.groups)) { if (g.site) urls.add(fpUrl(g.site)); for (const t of g.types || []) urls.add(fpUrl(t[1])); }
  for (const t of Object.values(FP.towers)) for (const p of t.plans) urls.add(fpUrl(p[1]));
  JSON.stringify(EXTRA, (k, v) => { if (k === 'planImage' && typeof v === 'string') urls.add(v); return v; });
}

const kind = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'jpeg' : b.subarray(0, 4).toString('latin1') === '\x89PNG' ? 'png'
  : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : b.subarray(0, 3).toString('latin1') === 'GIF' ? 'gif' : null);
const sha = (b) => createHash('sha256').update(b).digest('hex');

const man = existsSync(MAN_PATH) ? JSON.parse(readFileSync(MAN_PATH, 'utf8')) : { _comment: '', files: {} };
man._comment = 'Bản lưu ảnh mặt bằng trong public/plans/ (tạo bởi scripts/fetch-plans.mjs). Khoá = URL ảnh gốc; file = đường dẫn dưới public/.';

if (args.has('--check')) {
  let bad = 0;
  for (const url of urls) {
    const m = man.files[url], f = m && resolve(OUT, m.file);
    if (!m || !existsSync(f)) { console.log('THIẾU  ', url); bad++; continue; }
    if (sha(readFileSync(f)) !== m.sha256) { console.log('KHÁC sha256', m.file); bad++; }
  }
  console.log(`${urls.size} ảnh, ${bad} vấn đề`);
  process.exit(bad ? 1 : 0);
}

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/*' }, referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!kind(buf)) throw new Error(`không phải ảnh (${res.headers.get('content-type')}, ${buf.length} byte)`);
      return buf;
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

const todo = [...urls].filter((u) => args.has('--force') || !man.files[u] || !existsSync(resolve(OUT, man.files[u].file)));
console.log(`${urls.size} ảnh trong dữ liệu, cần tải ${todo.length}`);
let done = 0, bytes = 0; const failed = [], changed = [];
async function worker() {
  for (;;) {
    const url = todo.shift();
    if (!url) return;
    const file = localPath(url), dest = resolve(OUT, file);
    try {
      const buf = await get(url), h = sha(buf), old = man.files[url];
      mkdirSync(dirname(dest), { recursive: true });
      if (old && existsSync(dest) && old.sha256 !== h) { writeFileSync(dest + '.new', buf); changed.push(file); } // nguồn đã đổi ảnh: giữ bản cũ
      else {
        writeFileSync(dest, buf);
        man.files[url] = { file, bytes: buf.length, sha256: h, fetched: old?.sha256 === h ? old.fetched : new Date().toISOString().slice(0, 10) };
      }
      done++; bytes += buf.length;
    } catch (e) { failed.push([url, e.message]); }
    await new Promise((r) => setTimeout(r, 250)); // nhẹ tay với máy chủ nguồn
  }
}
await Promise.all([worker(), worker(), worker()]);

const sorted = Object.fromEntries(Object.entries(man.files).filter(([u]) => urls.has(u)).sort(([a], [b]) => a.localeCompare(b)));
const stale = Object.keys(man.files).filter((u) => !urls.has(u));
man.files = sorted;
writeFileSync(MAN_PATH, JSON.stringify(man, null, 1) + '\n');
const total = Object.values(man.files).reduce((s, m) => s + (existsSync(resolve(OUT, m.file)) ? statSync(resolve(OUT, m.file)).size : 0), 0);
console.log(`đã tải ${done} ảnh (${(bytes / 1048576).toFixed(1)} MB); đang lưu ${Object.keys(man.files).length}/${urls.size} ảnh, ${(total / 1048576).toFixed(1)} MB trong public/plans/`);
if (changed.length) console.log(`NGUỒN ĐÃ ĐỔI ${changed.length} ảnh – bản mới lưu dạng .new, bản cũ giữ nguyên:\n  ` + changed.join('\n  '));
if (stale.length) console.log(`${stale.length} ảnh không còn dùng trong dữ liệu (file vẫn để nguyên trên đĩa)`);
if (failed.length) { console.log(`KHÔNG TẢI ĐƯỢC ${failed.length} ảnh:`); for (const [u, m] of failed) console.log('  ', u, '→', m); process.exitCode = 1; }
