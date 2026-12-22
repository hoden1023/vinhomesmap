import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { bindTouchMap } from './touchmap.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildWorld, setGroups, GROUP_ORDER, GROUP_COLOR } from './world.js';
import { setSunSite, SkyAndSun } from './sun.js';
import { searchable } from './finder.js';
import { FloorView } from './floorview.js';
import { PlanPicker } from './planpicker.js';
import { ZoomView } from './zoomview.js';
import { initPlanImages, setPlanSrc, planFallback, planSavedDate } from './planimg.js';
import { Finder } from './finderui.js';
import { EasyMode } from './easy.js';
import { parseUnitCode, unitCodeText, plainType, unitHint, strip } from './unitcode.js';
import { unitsOf, midFloor } from './units.js';
import { AreaScope } from './areas.js';
import { initAbout } from './about.js';
import { AMEN, amenTitle, amenDist, nearAmenities, fmtDist, walkMin, toLatLon } from './amenities.js';
import { floorElevation, compassName, facadeDirections, COMPASS, COMPASS_SHORT } from './geo.js';

const $ = (s) => document.querySelector(s);
const aboutOpen = initAbout();
const fmt = (n, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: d });
const HOME = { pos: new THREE.Vector3(-650, 780, 1250), target: new THREE.Vector3(-20, 0, -60) }; // đặt lại theo meta.home của khu

// Khu đang xem. Thứ tự ưu tiên: ?khu=… trên link → link tòa kiểu cũ (#tower=…, không ghi khu: Ocean Park 1)
// → khu người dùng chọn lần trước (lưu trong trình duyệt) → Ocean Park 1.
const AREA_KEY = 'ocp1.area', DEFAULT_AREA = 'ocp1';
function wantedArea() {
  const q = new URLSearchParams(location.search).get('khu');
  if (q && /^[a-z0-9-]+$/.test(q)) return q;
  if (new URLSearchParams(location.hash.slice(1)).has('tower')) return DEFAULT_AREA;
  try { return localStorage.getItem(AREA_KEY) || DEFAULT_AREA; } catch { return DEFAULT_AREA; }
}

init().catch((err) => {
  console.error(err);
  $('#loading').textContent = 'Không tải được dữ liệu bản đồ: ' + err.message;
});

async function init() {
  // danh mục khu (scripts/build-data.mjs ghi ra); không đọc được thì chỉ còn khu mặc định, không có nút chuyển khu
  const areas = await fetch('./data/areas.json', { cache: 'no-cache' }).then((r) => r.json()).then((l) => (Array.isArray(l) ? l : []), () => []);
  let areaKey = wantedArea();
  if (!areas.some((a) => a.key === areaKey)) areaKey = DEFAULT_AREA;
  const res = await fetch(`./data/${areas.find((a) => a.key === areaKey)?.file || areaKey}.json`, { cache: 'no-cache' }); // luôn hỏi lại máy chủ: dữ liệu dựng lại là thấy ngay, chưa đổi thì vẫn dùng bản đã lưu
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  initPlanImages(data.meta);
  setGroups(data.meta.groups);
  setSunSite(data.meta.center);
  // hai khu sát nhau (Ocean Park 2, 3) dùng chung một bản đồ: mỗi khu vẫn một nút, một địa chỉ, một góc nhìn mở đầu
  const scope = new AreaScope(data, areaKey);
  const setHome = (h) => { if (h) { HOME.pos.fromArray(h.pos); HOME.target.fromArray(h.target); } };
  setHome(scope.part()?.home || data.meta.home);
  const hasUnits = data.towers.some((t) => t.units); // khu chưa có dữ liệu căn thì ẩn phần lọc loại căn / tìm theo mã căn
  // địa chỉ luôn mang ?khu=… để tải lại, bấm Quay lại hay gửi link đi vẫn đúng khu (khu đã nhớ của người nhận không ghi đè)
  const areaQuery = (key = scope.focus) => (areas.length > 1 ? '?khu=' + key : '');
  /** Phần ?… của địa chỉ hiện tại, với khu là `key`. */
  const searchWith = (key) => { if (areas.length < 2) return location.search; const q = new URLSearchParams(location.search); q.set('khu', key); return '?' + q.toString().replace(/=(?=&|$)/g, ''); };
  if (new URLSearchParams(location.search).get('khu') !== areaKey) history.replaceState(null, '', location.pathname + searchWith(areaKey) + location.hash);
  // Link ghi khu của tòa, và x, y theo gốc toạ độ riêng của khu đó: link cũ (lúc mỗi khu còn một bản đồ) và link mới là một.
  const linkArea = (t) => t?.khu || scope.focus;
  const originOf = (key) => scope.part(key)?.origin || [0, 0];
  /** Chuyển sang khu khác: nhớ lựa chọn rồi tải lại trang với dữ liệu khu đó (giữ ?de-dung / ?nang-cao nếu link đang ép chế độ). */
  const switchArea = (key) => {
    if (key === areaKey && !scope.parts) return;
    try { localStorage.setItem(AREA_KEY, key); } catch { /* không lưu được thì thôi */ }
    if (scope.has(key)) { focusArea(key); return; } // khu nằm ngay trên bản đồ này: bay tới, không tải lại
    const q = new URLSearchParams(location.search), keep = ['de-dung', 'nang-cao'].filter((k) => q.has(k));
    keep.unshift('khu=' + key);
    $('#loading').textContent = 'Đang tải khu ' + (areas.find((a) => a.key === key)?.short || key) + '…';
    $('#loading').classList.remove('done');
    location.assign(location.pathname + (keep.length ? '?' + keep.join('&') : ''));
  };
  addEventListener('pageshow', (ev) => { if (ev.persisted) $('#loading').classList.add('done'); }); // bấm Quay lại: trang lấy từ bộ nhớ, bỏ màn “Đang tải khu…”
  const areaTitle = () => { document.title = `${scope.part()?.name || data.meta.name} – Bản đồ 3D & view theo tầng | Tìm nhà Vinhomes`; };
  areaTitle();
  // mỗi khu là một trang riêng với Google; các tham số khác (chế độ xem, tòa, tầng) không tạo trang mới. Khớp với public/sitemap.xml
  $('meta[name=description]').content = `Bản đồ 3D ${scope.part()?.name || data.meta.name} (${data.meta.place}): xem trước cảnh nhìn từ từng tầng, từng căn hộ, mặt bằng tầng, lọc theo hướng và số phòng ngủ.`;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'canonical', href: `https://timnhavinhomes.com/${areaKey === DEFAULT_AREA ? '' : `?khu=${areaKey}`}` }));
  $('#area-title').textContent = data.meta.name;
  $('#area-place').textContent = `Bản đồ 3D · ${data.meta.place}`;
  $('#ez-area').textContent = data.meta.name;
  const areaBtns = new Map();
  if (areas.length > 1) {
    const box = $('#area-switch');
    for (const a of areas) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = a.short; b.title = `${a.name} (${a.place})`;
      b.addEventListener('click', () => switchArea(a.key));
      areaBtns.set(a.key, b);
      box.append(b);
    }
    box.hidden = false;
  }
  /** Nút khu đang xem sáng đậm; khu còn lại trên cùng bản đồ sáng nhạt khi đang tìm ở cả hai khu. */
  const paintAreaBtns = () => { for (const [k, b] of areaBtns) { b.classList.toggle('on', k === scope.focus); b.classList.toggle('also', k !== scope.focus && scope.has(k) && scope.both); b.setAttribute('aria-pressed', k === scope.focus); } };
  const searchHint = () => {
    if (!hasUnits) return;
    const ex = scope.searchData.meta.unitExample;
    $('#search').placeholder = `Tìm tòa hoặc mã căn: ${ex}…`;
    $('#search').title = `Gõ tên tòa để lọc danh sách, hoặc mã căn (tòa + tầng + số căn, ví dụ ${ex}) để xem view từ đúng căn đó`;
  };
  paintAreaBtns(); searchHint();
  if (scope.parts) {
    $('#area-both').hidden = false;
    $('#area-both span').textContent = `Tìm ở cả ${data.meta.short}`;
    $('#tg-both').checked = scope.both;
    $('#tg-both').addEventListener('change', (e) => setBothAreas(e.target.checked));
  }
  { // dòng ghi nguồn: chỉ nêu những nguồn khu này thật sự dùng
    const inside = data.towers.filter(searchable), published = inside.filter((t) => t.levelsSource === 'official' || t.levelsSource === 'web').length;
    $('#attrib-more').textContent = ` · số tầng theo ${published > inside.length / 2 ? 'thông tin công bố' : published ? 'OpenStreetMap và thông tin công bố' : 'OpenStreetMap'}`
      + (inside.some((t) => t.footprintSource === 'plan') ? (data.meta.satHouses ? ' · tòa mới theo mặt bằng dự án' : ' · tòa chưa có trên OSM dựng theo mặt bằng dự án') : '')
      + (data.meta.filledRows ? ' · một phần nhà thấp tầng vẽ minh họa' : '');
    if (data.meta.satHouses) { // giấy phép CC BY yêu cầu ghi nguồn, nên hiện cả trên điện thoại
      const a = $('#attrib-sat'); a.hidden = false; a.title = 'Một phần nhà thấp tầng nhận dạng từ ảnh vệ tinh (Google Open Buildings, CC BY 4.0); chiều cao ước lượng';
    }
  }

  // ---------- Renderer / camera ----------
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.sortObjects = true;

  const labelRenderer = new CSS2DRenderer({ element: $('#labels') });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 2, 20000);
  camera.position.copy(HOME.pos);

  const controls = new MapControls(camera, canvas);
  controls.target.copy(HOME.target);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  controls.minDistance = 40; controls.maxDistance = 9000;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.zoomToCursor = true;
  controls.update();

  // Chế độ nhìn từ trên xuống (2D): camera trực giao nhìn thẳng đứng, mặc định hướng Bắc ở phía trên.
  // Ở zoom = 1 khung nhìn cao SPAN0 mét; khoá góc nghiêng = 0 nên chỉ còn dời, phóng và xoay quanh trục đứng.
  const SPAN0 = 1000, CAM2_H = 1500, RAD = Math.PI / 180;
  const cam2 = new THREE.OrthographicCamera(-SPAN0 / 2, SPAN0 / 2, SPAN0 / 2, -SPAN0 / 2, 1, 4000);
  const controls2 = new MapControls(cam2, canvas);
  controls2.enabled = false;
  controls2.enableDamping = true; controls2.dampingFactor = 0.12;
  controls2.minPolarAngle = controls2.maxPolarAngle = 0;
  controls2.minZoom = SPAN0 / 9000; controls2.maxZoom = SPAN0 / 60;
  controls2.zoomToCursor = true;
  let mode2d = false;
  // Hai ngón do touchmap.js lo (phóng, vặn để xoay, kéo lên / xuống để nghiêng); MapControls chỉ còn một ngón để dời.
  // Đặt TWO = -1 để MapControls bỏ qua hai ngón, nếu không nó sẽ vừa phóng vừa tự xoay theo trung điểm hai ngón.
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };
  controls2.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };
  const cam = () => (mode2d && !fv.active ? cam2 : camera); // camera đang dùng để vẽ
  const ctl = () => (mode2d ? controls2 : controls);
  const span2d = () => SPAN0 / cam2.zoom; // số mét theo chiều dọc màn hình đang thấy

  const sky = new SkyAndSun(scene);
  const world = buildWorld(data, scene);
  let shadowsDirty = true;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    cam2.left = (-SPAN0 / 2) * (w / h); cam2.right = (SPAN0 / 2) * (w / h);
    cam2.updateProjectionMatrix();
    applyInset();
    if (fv.active) fv.apply();
  }
  window.addEventListener('resize', resize);
  // Phần màn hình bị một khung che (chế độ dễ dùng): dời tâm khung nhìn 3D sang giữa phần còn thấy.
  const inset = { left: 0, bottom: 0 };
  function applyInset() {
    if (fv.active || (!inset.left && !inset.bottom)) camera.clearViewOffset();
    else camera.setViewOffset(window.innerWidth, window.innerHeight, -inset.left / 2, inset.bottom / 2, window.innerWidth, window.innerHeight);
  }

  // ---------- Trạng thái ----------
  let selected = null; // entry trong world.towers
  let floor = 1;
  let showLabels = true;
  let anim = null;
  let savedOrbit = null;
  let easy = null; // chế độ dễ dùng (tạo sau khi có đủ các hàm bên dưới)

  const fv = new FloorView({ camera, dom: canvas, data, minimap: $('#fv-map'), onChange: updateFvHud });

  // ---------- Danh sách tòa ----------
  const listEl = $('#tower-list');
  const listButtons = new Map();
  const grouped = new Map();
  for (const e of world.towers) (grouped.get(e.info.group) || grouped.set(e.info.group, []).get(e.info.group)).push(e);
  for (const g of GROUP_ORDER) {
    const list = grouped.get(g);
    if (!list) continue;
    const det = document.createElement('details');
    det.open = !/lân cận|ecopark/i.test(g);
    const sum = document.createElement('summary');
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.setProperty('--c', GROUP_COLOR[g]);
    const nm = document.createElement('span'); nm.textContent = g;
    const area = list[0].info.khu;
    if (area) { const tg = document.createElement('small'); tg.className = 'area-tag'; tg.textContent = scope.part(area).short; nm.append(tg); det.dataset.area = area; }
    const ct = document.createElement('span'); ct.className = 'count'; ct.textContent = `${list.length} tòa`;
    sum.append(dot, nm, ct);
    const grid = document.createElement('div');
    const wide = list.some((e) => (e.info.code || '').length > 7);
    grid.className = 'tower-grid' + (wide ? ' wide' : '');
    for (const e of list) {
      const b = document.createElement('button');
      b.textContent = e.info.code && e.info.code !== '—' ? e.info.code : e.info.name;
      const s = document.createElement('small'); s.textContent = e.info.alt || `${e.info.levels} tầng`; if (e.info.alt) b.title = `${e.info.name} · ${e.info.levels} tầng`;
      b.append(s);
      b.dataset.q = strip(`${e.info.name} ${e.info.code} ${g}`); if (e.info.khu) b.dataset.area = e.info.khu;
      b.addEventListener('click', () => select(e, { fly: true }));
      grid.append(b);
      listButtons.set(e, b);
    }
    det.append(sum, grid);
    listEl.append(det);
  }
  // Gõ mã căn (ZR2.1409, "zr2 14 09"…) vào ô tìm: hiện nút xem view căn đó ngay trên danh sách, Enter cũng mở.
  // Mã gõ chưa đúng thì hiện lời giải thích và các gợi ý bấm được (unitcode.js).
  let unitHit = null;
  const findUnit = (text) => parseUnitCode(data, text, scope);
  const openUnitHit = () => { $('#search').value = unitHit.code; showUnit(unitHit); };
  const pickUnitHint = (sg) => { const inp = $('#search'); inp.value = sg.text; inp.dispatchEvent(new Event('input')); if (sg.full && unitHit?.ok) openUnitHit(); else inp.focus(); };
  $('#search').addEventListener('keydown', (e) => { if (e.key === 'Enter' && unitHit?.ok) openUnitHit(); });
  $('#search').addEventListener('input', (ev) => {
    const typed = ev.target.value.trim().toLowerCase();
    let { area: inArea, text: q } = scope.split(typed); // "ocp3 s1": chỉ các tòa S1 của Ocean Park 3
    inArea ||= scope.only;
    unitHit = typed && hasUnits ? findUnit(typed) : null;
    // ô này trước hết để lọc tên tòa: chỉ coi là mã căn khi đọc được, hoặc khi đã gõ tới phần số tầng / số căn
    const box = $('#unit-hit'), asCode = unitHit && (unitHit.ok || (unitHit.ask ? !unitHit.partial : unitHit.tower ? !unitHit.towerOnly : !unitHit.partial && /\d{3}/.test(q)));
    box.hidden = !asCode;
    if (asCode) {
      const kids = unitHint(unitHit, pickUnitHint);
      if (unitHit.ok) { const b = document.createElement('button'); b.className = 'primary'; b.type = 'button'; b.textContent = `Xem view căn ${unitHit.code}`; b.addEventListener('click', openUnitHit); kids.unshift(b); }
      box.replaceChildren(...kids);
    }
    // danh sách bên dưới chỉ còn tòa của mã căn
    const hitT = unitHit?.tower;
    // tòa trùng mã ở hai khu, hoặc thuộc khu đang không tìm: chỉ đúng tòa đọc được, không lọc theo chữ của mã
    const exact = hitT && ((hitT.dup && q !== hitT.code.toLowerCase()) || (inArea && hitT.khu && hitT.khu !== inArea));
    const found = unitHit?.towers || (hitT && (!unitHit.towerOnly || unitHit.byAlt || exact) ? [hitT] : null);
    const only = found && new Set(found.map((t) => listButtons.get(world.byId.get(t.id))));
    if (unitHit?.tower && !only) q = unitHit.tower.code.toLowerCase();
    q = strip(q); let shown = 0;
    for (const det of listEl.children) {
      let any = false;
      for (const b of det.querySelectorAll('button')) { const ok = only ? only.has(b) : (!inArea || !b.dataset.area || b.dataset.area === inArea) && (!q || b.dataset.q.includes(q)); b.hidden = !ok; any ||= ok; shown += ok; }
      det.hidden = !any;
      if (q && any) det.open = true;
    }
    if (!shown && box.hidden && unitHit && !unitHit.ok && unitHit.msg) { box.replaceChildren(...unitHint(unitHit, pickUnitHint)); box.hidden = false; } // danh sách trống thì nói vì sao
  });
  if (scope.only) $('#search').dispatchEvent(new Event('input'));
  const narrow = window.matchMedia('(max-width: 760px)');
  if (narrow.matches) $('#sidebar').classList.add('collapsed');
  $('#sidebar-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('collapsed'));

  // ---------- Tìm theo tiêu chí ----------
  const finder = new Finder({
    data, world, root: $('#pane-find'),
    onChange: () => { lastLabel = 0; },
    onPick: showResult, scope: () => scope.only,
  });
  /** Chọn tòa và tầng của một kết quả tìm kiếm; view = vào xem cảnh ngay tại điểm đứng của kết quả. */
  function showResult(r, view) {
    if (fv.active) exitFloorView();
    select(world.byId.get(r.tower.id), { fly: !view });
    floor = r.viewFloor; renderFloor(); syncHash();
    if (view) { jumpToTower(r.tower); enterFloorView(r.deg); const p = r.stand || r.m.point; fv.standAt(p[0], p[1], r.deg); }
  }
  /** Vào xem cảnh từ đúng một căn (kết quả của parseUnitCode): đứng ở mặt ngoài của căn, nhìn thẳng ra. */
  let fvUnit = null; // căn đang đứng xem: { unit, pos } – hết hiệu lực khi dịch chỗ đứng đi nơi khác
  function showUnit(hit) {
    if (fv.active) exitFloorView();
    if (easy?.active) easy.beginView(hit.tower.id);
    select(world.byId.get(hit.tower.id), { fly: false });
    floor = hit.floor; renderFloor();
    jumpToTower(hit.tower); enterFloorView(hit.unit.brg);
    fv.standAt(hit.unit.wall[0], hit.unit.wall[1], hit.unit.brg);
    fvUnit = { unit: hit.unit, pos: [...fv.pos] };
    updateFvHud();
  }
  const setTab = (find) => {
    $('#tab-list').classList.toggle('on', !find); $('#tab-find').classList.toggle('on', find);
    $('#tab-list').setAttribute('aria-selected', !find); $('#tab-find').setAttribute('aria-selected', find);
    $('#pane-list').hidden = find; $('#pane-find').hidden = !find;
    $('#sidebar').classList.toggle('find', find);
    finder.setActive(find);
  };
  $('#tab-list').addEventListener('click', () => setTab(false));
  $('#tab-find').addEventListener('click', () => setTab(true));

  // ---------- Chọn tòa ----------
  function select(entry, { fly = false, keepFloor = false } = {}) {
    selected = entry;
    if (amenShown) hideAmen();
    world.setSelected(entry);
    world.setCompass(entry && !fv.active ? entry.info : null);
    for (const [e, b] of listButtons) b.classList.toggle('sel', e === entry);
    if (!entry) { $('#info').hidden = true; world.setFloorBand(null); markNear([]); syncHash(); return; }
    const t = entry.info;
    if (!keepFloor) floor = midFloor(t);
    floor = Math.min(floor, t.levels);
    renderInfo();
    if (t.khu && scope.both) scope.setFocus(t.khu); // đang tìm ở cả hai khu: nút khu sáng theo tòa đang chọn
    if (fly) flyToTower(t);
    if (narrow.matches) $('#sidebar').classList.add('collapsed'); // màn hình hẹp: nhường chỗ cho bảng thông tin
    syncHash();
  }

  function renderInfo() {
    const t = selected.info;
    $('#info').hidden = false;
    $('#info-dot').style.setProperty('--c', GROUP_COLOR[t.group]);
    $('#info-name').textContent = t.name;
    $('#info-group').textContent = (t.area2 ? `Thuộc ${t.area2}, sát bên` : t.group + (t.khu ? ` · ${scope.part(t.khu).short}` : '') + (t.inOCP ? '' : ` · ngoài ${data.meta.short}`)) + (t.planned ? ` · ${t.planned === true ? 'chưa mở bán' : t.planned}` : t.underConstruction ? (t.footprintSource === 'plan' ? ' · đang xây' : ' · đang xây (theo OSM)') : '');
    const SRC = { official: 'kênh của chủ đầu tư', web: 'trang dự án / môi giới', estimate: 'ước tính', osm: 'OpenStreetMap', default: 'mặc định', computed: 'tính từ số tầng' };
    const link = (ref) => { if (!ref) return null; const a = document.createElement('a'); a.href = ref.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ref.label; return a; };
    // ba con số chính ở đầu bảng; nguồn và cách tính nằm trong bảng chi tiết bên dưới
    const stat = (v, k) => { const d = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span'); b.textContent = v; sp.textContent = k; d.append(b, sp); return d; };
    $('#info-stats').replaceChildren(stat(`${t.levels}`, 'tầng nổi'), stat(`${t.heightSource === 'osm' ? '' : '≈ '}${fmt(t.height, 0)} m`, 'chiều cao'), stat(`${fmt(t.floorH, 2)} m`, 'cao mỗi tầng'));
    renderAmenNear(t);
    const dl = $('#info-facts'); dl.replaceChildren();
    const row = (k, v, sub) => {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      if (sub) { const sm = document.createElement('small'); sm.append(...[].concat(sub)); dd.append(sm); }
      dl.append(dt, dd);
    };
    row('Số tầng nổi', `${t.levels}${t.levelsRange && t.levelsSource !== 'official' ? ` (công bố ${t.levelsRange})` : ''}`,
      [`Nguồn: ${SRC[t.levelsSource] || '—'}`, ...(t.levelsRef ? [' · ', link(t.levelsRef)] : []), ...(t.osmLevels ? [` · OSM ghi ${t.osmLevels}`] : [])]);
    if (t.basements) row('Tầng hầm', `${t.basements}`);
    row('Chiều cao tầng', `${fmt(t.floorH, 2)} m`,
      [`Nguồn: ${SRC[t.floorHSource] || '—'}`, ...(t.floorHRef ? [' · ', link(t.floorHRef)] : []), ...(t.clearH ? [` · thông thủy ${fmt(t.clearH, 2)} m`] : [])]);
    row('Chiều cao tòa', `${t.heightSource === 'osm' ? '' : '≈ '}${fmt(t.height, 1)} m`,
      t.heightSource === 'osm' ? 'Nguồn: OpenStreetMap' : `= tầng 1 cao ${fmt(t.groundH, 1)} m + ${t.levels - 1} tầng × ${fmt(t.floorH, 2)} m + tum mái ${fmt(t.roofH, 1)} m`);
    // hướng các mặt đứng: bấm để vào xem view theo hướng đó
    const dirs = facadeDirections(t);
    if (dirs.length) {
      const dt = document.createElement('dt'); dt.textContent = 'Hướng các mặt';
      const dd = document.createElement('dd'); dd.className = 'dirs';
      for (const d of dirs) {
        const b = document.createElement('button');
        b.className = 'dir-chip'; b.textContent = `${d.short} ${d.deg}°`;
        b.title = `Mặt hướng ${d.name} (${d.deg}°) – chiếm ${Math.round(d.share * 100)}% chu vi. Bấm để xem view theo hướng này.`;
        b.addEventListener('click', () => { if (fv.active) fv.faceTo(d.deg); else enterFloorView(d.deg); });
        dd.append(b);
      }
      const sm = document.createElement('small');
      sm.textContent = 'Mặt dài nhất: ' + dirs.slice(0, 2).map((d) => `${d.name} (${Math.round(d.share * 100)}% chu vi)`).join(', ');
      dd.append(sm);
      dl.append(dt, dd);
    }
    row('Diện tích chiếm đất', `${t.footprintSource === 'plan' ? '≈ ' : ''}${fmt(t.area)} m²`,
      t.footprintSource === 'plan' ? ['Mặt bằng dò theo ', link(t.footprintRef), ' – vị trí xấp xỉ'] : null);
    row('Chu vi mặt bằng', `${fmt(t.perimeter)} m`);
    row('Toạ độ', `${t.lat.toFixed(5)}, ${t.lon.toFixed(5)}`);
    const notes = [];
    if (t.levelsNote) notes.push(t.levelsNote);
    if (t.floorHNote) notes.push(t.floorHNote);
    if (t.footprintSource === 'plan') notes.push('Tòa này chưa có trên OpenStreetMap: hình dạng và vị trí được dò từ ảnh mặt bằng tổng thể của dự án, sai số cỡ 10–15 m.');
    if (t.levelsSource === 'estimate' && !t.levelsNote) notes.push('Chưa tìm được số tầng công bố của tòa này.');
    if (t.heightSource !== 'osm') notes.push('Không có chiều cao tính bằng mét được công bố; chiều cao tầng 1 và tum mái là giả định.');
    $('#info-note').textContent = notes.join(' ');
    const r = $('#floor-range'); r.max = t.levels; r.value = floor;
    const osmLink = $('#link-osm');
    if (t.footprintSource === 'plan') { osmLink.href = t.footprintRef.url; osmLink.textContent = 'Mặt bằng dự án'; }
    else { osmLink.href = `https://www.openstreetmap.org/${t.id[0] === 'r' ? 'relation' : 'way'}/${t.id.slice(1)}`; osmLink.textContent = 'OpenStreetMap'; }
    $('#link-gmap').href = `https://www.google.com/maps/@${t.lat},${t.lon},18z`;
    renderFloor();
  }
  // ---------- Tiện ích ----------
  // Bảng tòa: chỗ đang mở gần nhất của mỗi loại; bấm để xem trên bản đồ.
  let nearAmen = new Set(); // các chỗ đó luôn hiện ghim khi đang chọn tòa
  function markNear(list) {
    nearAmen = new Set(list);
    for (const l of world.amenityLabels) l.element.classList.toggle('near', nearAmen.has(l.userData.amen));
    lastLabel = 0;
  }
  function renderAmenNear(t) {
    const box = $('#info-amen'), list = nearAmenities(data.amenities || [], t);
    markNear(list.map((x) => x.a));
    box.hidden = !list.length;
    $('#info-amen ul').replaceChildren(...list.map(({ a, d }) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.title = 'Bấm để xem trên bản đồ';
      const ic = document.createElement('i'), nm = document.createElement('span'), k = document.createElement('small'), ds = document.createElement('b');
      ic.textContent = AMEN[a.c].icon; k.textContent = AMEN[a.c].name; ds.textContent = fmtDist(d);
      nm.append(k, a.n);
      b.append(ic, nm, ds);
      b.addEventListener('click', () => showAmen(a, { fly: true }));
      li.append(b);
      return li;
    }));
  }
  // Thẻ của một tiện ích (bấm ghim trên bản đồ hoặc dòng trong bảng tòa)
  const amenCard = $('#amen-card');
  let amenShown = null;
  function showAmen(a, { fly = false } = {}) {
    amenShown = a;
    $('#amen-icon').textContent = AMEN[a.c].icon;
    $('#amen-name').textContent = a.n;
    $('#amen-kind').textContent = amenTitle(a) + (a.in ? '' : ` · ngoài ranh giới ${data.meta.short}`);
    $('#amen-note').textContent = a.note || '';
    $('#amen-note').hidden = !a.note;
    const from = selected?.info;
    if (from) {
      const d = amenDist(a, from.c), who = from.code && from.code !== '—' ? from.code : from.name;
      $('#amen-dist').textContent = d < 30 ? `Ngay chân tòa ${who}.` : `Cách tòa ${who} khoảng ${fmtDist(d)} theo đường chim bay, đi bộ chừng ${walkMin(d)} phút.`;
    }
    $('#amen-dist').hidden = !from;
    const [lat, lon] = toLatLon(data.meta, a.p);
    $('#amen-gmap').href = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
    amenCard.hidden = false;
    document.body.classList.add('amen-open');
    for (const l of world.amenityLabels) l.element.classList.toggle('on', l.userData.amen === a);
    if (fly && !fv.active) {
      const pt = new THREE.Vector3(a.p[0], 0, -a.p[1]);
      if (mode2d) anim = { two: { t0: controls2.target.clone(), t1: pt, z0: cam2.zoom, z1: Math.max(cam2.zoom, SPAN0 / 900) }, start: performance.now(), ms: 800 };
      else { const off = camera.position.clone().sub(controls.target); off.setLength(THREE.MathUtils.clamp(off.length(), 500, 1100)); flyTo(pt.clone().add(off), pt); }
    }
  }
  function hideAmen() {
    amenShown = null; amenCard.hidden = true;
    document.body.classList.remove('amen-open');
    for (const l of world.amenityLabels) l.element.classList.remove('on');
  }
  $('#amen-close').addEventListener('click', hideAmen);
  for (const l of world.amenityLabels) l.element.firstChild.addEventListener('click', (e) => { e.stopPropagation(); showAmen(l.userData.amen); });
  // Ẩn / hiện ghim tiện ích: ô ở bảng ánh sáng (máy tính, chế độ nâng cao) và nút trên bản đồ (chế độ dễ dùng, điện thoại); nhớ cho lần sau
  const AMEN_KEY = 'ocp1.amen';
  let showAmenLayer = true;
  function setAmenLayer(on, save = true) {
    showAmenLayer = on;
    if (!on) hideAmen();
    $('#tg-amen').checked = on;
    for (const b of document.querySelectorAll('.amen-toggle')) b.firstElementChild.textContent = on ? 'Ẩn tiện ích' : 'Hiện tiện ích';
    if (save) try { localStorage.setItem(AMEN_KEY, on ? '1' : '0'); } catch { /* không lưu được thì thôi */ }
    lastLabel = 0;
  }
  $('#tg-amen').addEventListener('change', (e) => setAmenLayer(e.target.checked));
  for (const b of document.querySelectorAll('.amen-toggle')) b.addEventListener('click', () => setAmenLayer(!showAmenLayer));
  try { if (localStorage.getItem(AMEN_KEY) === '0') setAmenLayer(false, false); } catch { /* không đọc được thì cứ hiện */ }

  // ---------- Mặt bằng tầng (ảnh công bố, tải thẳng từ trang nguồn) ----------
  const parseSpec = (spec) => {
    if (spec === '*') return null;
    const s = new Set();
    for (const part of spec.split(',')) { const [a, b] = part.split('-').map(Number); for (let i = a; i <= (b ?? a); i++) s.add(i); }
    return s;
  };
  const specLabel = (spec) => {
    const parts = spec.split(',');
    return parts.length > 4 ? `${parts[0]}, ${parts[1]}, …, ${parts.at(-1)}` : parts.map((p) => p.replace('-', '–')).join(', ');
  };
  const towerPlans = (t) => t._plans || (t._plans = (t.plans || []).map(([spec, url, src, cal]) => ({ spec, set: parseSpec(spec), url, src, cal, label: spec === '*' ? 'điển hình' : specLabel(spec) })));
  const planFor = (t, f) => { const ps = towerPlans(t); return ps.find((p) => p.set && p.set.has(f)) || ps.find((p) => !p.set) || null; };
  const planCaption = (t, p, f) => `${t.name} – ${p.set ? `mặt bằng tầng ${p.label}` : 'mặt bằng điển hình'}${f && p.set && p.set.size > 1 ? ` (đang xem tầng ${f})` : ''}`;

  const lb = { el: $('#lightbox'), img: $('#lb-img'), stage: $('#lb-stage') };
  lb.view = new ZoomView(lb.stage, lb.img, { onChange: (v) => { $('#lb-fit').disabled = v.atFit; $('#lb-out').disabled = v.atFit; $('#lb-in').disabled = v.k >= v.maxK * 0.999; } });
  const LB_ERR = $('#lb-err').textContent;
  function openLightbox({ title, url, src, page, empty = '' }) { // empty = không có ảnh, chỉ hiện dòng chữ này
    $('#lb-title').textContent = title;
    lb.el.classList.toggle('empty', !!empty); $('#lb-err').textContent = empty || LB_ERR;
    if (empty) { $('#lb-src').textContent = ''; $('#lb-err').hidden = false; lb.img.hidden = true; lb.el.hidden = false; return; }
    $('#lb-src').textContent = src ? `Nguồn: ${src}${planSavedDate() ? ` · bản lưu ${planSavedDate().split('-').reverse().join('/')}` : ''}` : '';
    $('#lb-open').href = url;
    $('#lb-page').hidden = !page; if (page) $('#lb-page').href = page;
    $('#lb-err').hidden = true; lb.img.hidden = false;
    lb.view.reset(); // ẩn ảnh tới khi tải xong và đã căn vừa trọn khung
    lb.el.hidden = false;
    setPlanSrc(lb.img, url);
    lb.view.check();
  }
  const closeLightbox = () => { lb.el.hidden = true; };
  lb.img.addEventListener('error', () => { if (planFallback(lb.img)) return; lb.img.hidden = true; $('#lb-err').hidden = false; });
  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lb-in').addEventListener('click', () => lb.view.zoomBy(1.5));
  $('#lb-out').addEventListener('click', () => lb.view.zoomBy(1 / 1.5));
  $('#lb-fit').addEventListener('click', () => lb.view.fit(true));
  const lbKey = (e) => {
    const k = e.key, step = 80;
    if (k === 'Escape') closeLightbox();
    else if (lb.el.classList.contains('empty')) return;
    else if (k === '+' || k === '=') lb.view.zoomBy(1.5);
    else if (k === '-' || k === '_') lb.view.zoomBy(1 / 1.5);
    else if (k === '0') lb.view.fit(true);
    else if (k === 'ArrowLeft') lb.view.panBy(step, 0, true);
    else if (k === 'ArrowRight') lb.view.panBy(-step, 0, true);
    else if (k === 'ArrowUp') lb.view.panBy(0, step, true);
    else if (k === 'ArrowDown') lb.view.panBy(0, -step, true);
    else return;
    e.preventDefault();
  };

  function openPlan(t, f) {
    const p = planFor(t, f);
    if (p) return openLightbox({ title: planCaption(t, p, f), url: p.url, src: p.src, page: t.plansPage });
    // tầng nguồn chưa công bố: nói rõ là chưa có và kể các tầng có, không mở ảnh khác thay vào
    const have = []; for (let n = 1; n <= t.levels; n++) if (planFor(t, n)) { const l = have.at(-1); if (l && l[1] === n - 1) l[1] = n; else have.push([n, n]); }
    openLightbox({ title: `${t.name} – tầng ${f}`, empty: 'Chưa có dữ liệu mặt bằng tầng này.' + (have.length ? ` Các tầng đã có: ${have.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ')}.` : '') });
  }
  const hasAnyPlan = (t) => towerPlans(t).length > 0 || !!data.meta.groupPlans[t.group];

  function renderPlan() {
    const t = selected.info, box = $('#plan'), plans = towerPlans(t), gp = t.inOCP ? data.meta.groupPlans[t.group] : null;
    box.hidden = !plans.length && !gp;
    if (box.hidden) return;
    const p = planFor(t, floor), thumb = $('#plan-thumb'), img = $('#plan-img'), chips = $('#plan-chips');
    $('#plan-title').textContent = plans.length ? `Mặt bằng tầng ${floor}` : 'Mặt bằng tầng';
    thumb.hidden = !p;
    if (p) {
      if (img.dataset.planUrl !== p.url) { thumb.classList.remove('err'); setPlanSrc(img, p.url); }
      img.alt = planCaption(t, p);
      $('#plan-src').textContent = `${p.set ? `Áp dụng cho tầng ${p.label}` : 'Mặt bằng điển hình của tòa'} · ${p.src}`;
    } else {
      $('#plan-src').textContent = plans.length ? 'Chưa có dữ liệu mặt bằng tầng này.'
        : gp.types.length ? 'Chưa tìm được mặt bằng riêng của tòa này. Phân khu có các kiểu tòa sau:' : 'Chưa tìm được mặt bằng tầng của tòa này.';
    }
    const chip = (text, on, fn, title) => { const b = document.createElement('button'); b.className = 'dir-chip' + (on ? ' on' : ''); b.textContent = text; if (title) b.title = title; b.addEventListener('click', fn); return b; };
    chips.replaceChildren();
    if (plans.length > 1) for (const q of plans) {
      chips.append(chip(q.set ? `T${q.label}` : 'Điển hình', q === p, () => {
        if (q.set) { floor = Math.min(t.levels, Math.min(...q.set)); renderFloor(); syncHash(); }
        else openLightbox({ title: planCaption(t, q), url: q.url, src: q.src, page: t.plansPage });
      }, q.set ? `Chuyển tới tầng ${Math.min(...q.set)} và xem mặt bằng tầng ${q.label}` : 'Mặt bằng điển hình của tòa'));
    }
    if (!plans.length && gp) for (const [label, url, src] of gp.types) chips.append(chip(label, false, () => openLightbox({ title: `${t.group} – ${label}`, url, src, page: gp.page })));
    if (gp?.site) chips.append(chip('Tổng mặt bằng phân khu', false, () => openLightbox({ title: `Tổng mặt bằng ${t.group}`, url: gp.site[0], src: gp.site[1], page: gp.page || t.plansPage })));
  }
  $('#plan-thumb').addEventListener('click', () => openPlan(selected.info, floor));
  $('#plan-img').addEventListener('error', (e) => { if (!planFallback(e.target)) $('#plan-thumb').classList.add('err'); });
  const picker = new PlanPicker({ fv, planFor, openImage: openPlan, anchor: $('#fv-plan') });
  $('#fv-plan').addEventListener('click', () => { picker.toggle(); updateFvHud(); });
  $('#enter-pick').addEventListener('click', () => { enterFloorView(); picker.show(); });

  // ---------- Chế độ dễ dùng (mặc định) / chế độ nâng cao ----------
  // Lựa chọn của người dùng được nhớ trong trình duyệt; lần đầu vào là chế độ dễ dùng.
  const MODE_KEY = 'ocp1.mode';
  let booting = true; // lúc mở trang chỉ áp chế độ, không ghi đè lựa chọn đã lưu và không sửa địa chỉ
  easy = new EasyMode({
    root: $('#easy'), mapUi: $('#ez-map'), data, world,
    getProfiles: (onProgress) => finder.ensureProfiles(onProgress),
    viewResult: (r) => showResult(r, true),
    findUnit, viewUnit: (hit) => showUnit(hit),
    hasUnits, scope, areas: { list: areas, go: switchArea, setBoth: setBothAreas },
    openPlan, hasPlan: (t) => towerPlans(t).length > 0,
    map: {
      zoom(f) { // lại gần / ra xa điểm đang ngắm
        const off = camera.position.clone().sub(controls.target);
        off.setLength(THREE.MathUtils.clamp(off.length() * f, controls.minDistance * 2, Math.max(6500, Math.min(off.length(), MAX_FAR))));
        flyTo(controls.target.clone().add(off), controls.target.clone(), 380);
      },
      rotate(deg) { rotateTo(cameraHeading() + deg, 520); },
      home(area = false) { select(null); flyHome(area ? HOME : overview(), 900); }, // area: góc nhìn của khu đang chọn; không thì toàn cảnh

      focus(t, side = null) { select(world.byId.get(t.id)); flyToTower(t, { side, far: 1 + (insetScale(25) - 1) * 0.6 }); },
      clear() { if (selected) select(null); },
      refresh() { lastLabel = 0; },
      setInset(left, bottom) { inset.left = left; inset.bottom = bottom; applyInset(); },
    },
    onToggle: (on) => {
      if (fv.active) exitFloorView();
      if (on && mode2d) to3d({ tilt: true });
      if (!booting) { // người dùng tự bấm chuyển: nhớ lại, và bỏ ?de-dung / ?nang-cao / #tower=… cũ để tải lại không bị ép ngược
        try { localStorage.setItem(MODE_KEY, on ? 'easy' : 'advanced'); } catch { /* không lưu được thì thôi */ }
        history.replaceState(null, '', location.pathname + areaQuery());
      }
      if (!on) { if (finder.active) finder.run(); else world.setFilter(null); syncHash(); }
      lastLabel = 0; shadowsDirty = true;
    },
  });
  $('#easy-open').addEventListener('click', () => easy.open());

  function renderFloor() {
    const t = selected.info;
    $('#floor-out').textContent = floor;
    $('#floor-range').value = floor;
    $('#floor-height').textContent = `· sàn cao ≈ ${fmt(floorElevation(t, floor), 1)} m`;
    $('#enter-view').textContent = `Xem view từ tầng ${floor}`;
    world.setFloorBand(fv.active ? null : t, floor);
    renderPlan();
  }
  $('#floor-range').addEventListener('input', (e) => { floor = +e.target.value; renderFloor(); syncHash(); });
  $('#info-close').addEventListener('click', () => select(null));
  $('#enter-view').addEventListener('click', () => enterFloorView());

  // ---------- Di chuyển camera ----------
  function flyTo(pos, target, ms = 900) {
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), start: performance.now(), ms };
  }
  /** Đặt ngay camera tổng quan cạnh tòa (không bay) – để khi thoát chế độ xem view thì đang ở đúng tòa đó. */
  function jumpToTower(t) {
    anim = null;
    if (mode2d) { place2d(new THREE.Vector3(t.c[0], 0, -t.c[1]), Math.max(cam2.zoom, SPAN0 / 480)); return; }
    const target = new THREE.Vector3(t.c[0], t.height * 0.45, -t.c[1]);
    controls.target.copy(target);
    camera.position.copy(target).add(new THREE.Vector3(-260, 300, 420));
    controls.update();
  }
  /** Hệ số lùi máy quay khi một khung đang che bớt màn hình: phần còn thấy hẹp hơn nên phải đứng xa hơn. */
  function insetScale(wantH = 33) {
    const t = Math.tan((camera.fov * RAD) / 2);
    const tanV = t * (1 - inset.bottom / window.innerHeight), tanH = t * camera.aspect * (1 - inset.left / window.innerWidth);
    return THREE.MathUtils.clamp(Math.max(t / tanV, Math.tan(wantH * RAD) / tanH), 1, 3.4);
  }
  /** side: hướng la bàn (độ) của mặt tòa cần thấy – máy quay đứng chếch về phía đó; bỏ trống thì giữ hướng đang nhìn. */
  function flyToTower(t, { side = null, far = 1 } = {}) {
    if (mode2d) { // 2D: dời tâm tới tòa, phóng vào nếu đang nhìn quá rộng
      anim = { two: { t0: controls2.target.clone(), t1: new THREE.Vector3(t.c[0], 0, -t.c[1]), z0: cam2.zoom, z1: Math.max(cam2.zoom, SPAN0 / 480) }, start: performance.now(), ms: 800 };
      return;
    }
    const target = new THREE.Vector3(t.c[0], t.height * 0.45, -t.c[1]);
    const off = camera.position.clone().sub(controls.target);
    off.y = 0;
    if (side != null) off.set(Math.sin((side + 25) * RAD), 0, -Math.cos((side + 25) * RAD));
    if (off.lengthSq() < 1) off.set(0, 0, 1);
    const dist = THREE.MathUtils.clamp(t.height * 2.6, 240, 620) * far;
    off.normalize().multiplyScalar(dist * 0.85);
    flyTo(target.clone().add(off).setY(t.height * 0.45 + dist * 0.6), target);
  }
  /** Góc nhìn toàn cảnh: đang tìm ở cả hai khu thì lùi ra thấy cả hai. */
  const bothHome = scope.parts && { pos: new THREE.Vector3().fromArray(data.meta.home.pos), target: new THREE.Vector3().fromArray(data.meta.home.target) };
  const MAX_FAR = 8900; // gần giới hạn lùi của controls
  const overview = () => (bothHome && scope.both ? bothHome : HOME);
  function flyHome(h, ms) { // khung che bớt bản đồ (chế độ dễ dùng) nên lùi ra xa đủ để phần còn thấy vẫn chứa trọn khu
    const off = h.pos.clone().sub(h.target).multiplyScalar(easy?.active || h === bothHome ? insetScale() : 1);
    flyTo(h.target.clone().add(off.clampLength(0, MAX_FAR)), h.target, ms);
  }
  /** Bay tới một khu trên bản đồ chung (bấm nút khu). */
  function focusArea(key) {
    if (fv.active) exitFloorView();
    select(null);
    scope.setFocus(key); // → scope.onChange đổi HOME, nút, tiêu đề, địa chỉ
    easy.areaPicked();
    if (mode2d) anim = { two: { t0: controls2.target.clone(), t1: HOME.target.clone().setY(0), z0: cam2.zoom, z1: SPAN0 / 2400 }, start: performance.now(), ms: 900 };
    else flyHome(HOME, 900);
    const first = !easy.active && [...listEl.children].find((d) => d.dataset.area === key && !d.hidden);
    if (first) listEl.scrollTop += first.getBoundingClientRect().top - listEl.getBoundingClientRect().top;
  }
  /** Tìm ở cả hai khu / chỉ ở khu đang chọn; bản đồ lùi ra hoặc tiến vào theo. */
  function setBothAreas(on) {
    if (on === scope.both) return;
    if (fv.active) exitFloorView();
    select(null);
    scope.setBoth(on);
    if (!mode2d) flyHome(overview(), 900);
  }
  scope.onChange(({ moved, search }) => {
    if (moved) { setHome(scope.part().home); areaTitle(); }
    if (moved && easy?.active) history.replaceState(null, '', location.pathname + searchWith(scope.focus) + location.hash);
    paintAreaBtns();
    $('#tg-both').checked = scope.both;
    if (search) { searchHint(); $('#search').dispatchEvent(new Event('input')); finder.scopeChanged(); }
    easy?.scopeChanged(search);
    syncHash();
  });
  // ---------- La bàn ----------
  const compass = $('#compass'), compassText = $('#compass-text');
  let lastHeading = null;
  const cameraHeading = () => {
    if (fv.active) return ((fv.yaw % 360) + 360) % 360;
    if (mode2d) return (((-controls2.getAzimuthalAngle() / RAD) % 360) + 360) % 360; // hướng nằm ở phía trên màn hình
    const d = controls.target.clone().sub(camera.position);
    return ((Math.atan2(d.x, -d.z) * 180) / Math.PI + 360) % 360;
  };
  function updateCompass() {
    const h = Math.round(cameraHeading() * 2) / 2;
    if (h === lastHeading) return;
    lastHeading = h;
    compass.style.setProperty('--rot', `${-h}deg`);
    compass.style.setProperty('--inv', `${h}deg`);
    compassText.textContent = `${mode2d && !fv.active ? 'Phía trên là' : 'Nhìn về'} ${COMPASS_SHORT[Math.round(h / 45) % 8]} · ${Math.round(h) % 360}°`;
  }
  function rotateTo(headingDeg, ms = 700) {
    const c = cam(), k = ctl(), off = c.position.clone().sub(k.target);
    const a0 = Math.atan2(off.x, off.z), a1 = (-headingDeg * Math.PI) / 180;
    let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    anim = { rot: { a0, da, r: Math.hypot(off.x, off.z), y: off.y, target: k.target.clone(), cam: c, ctl: k }, start: performance.now(), ms };
  }
  compass.addEventListener('click', () => { if (fv.active) fv.setYaw(0); else rotateTo(0); });

  $('#reset-view').addEventListener('click', () => { if (fv.active) exitFloorView(); if (mode2d) to3d({ tilt: false }); flyHome(overview(), 1100); });

  // ---------- Chuyển 3D ↔ nhìn từ trên xuống (2D) ----------
  const tiltDir = new THREE.Vector3().subVectors(HOME.pos, HOME.target).normalize(); // hướng đặt camera 3D khi rời 2D
  function setMode(on) {
    mode2d = on;
    controls.enabled = !on && !fv.active; controls2.enabled = on && !fv.active;
    document.body.classList.toggle('mode-2d', on);
    $('#view-2d').classList.toggle('on', on); $('#view-2d').setAttribute('aria-pressed', on);
    lastLabel = 0; lastHeading = null; shadowsDirty = true;
    syncHash();
  }
  function place2d(target, zoom, az = 0) {
    controls2.target.set(target.x, 0, target.z);
    cam2.position.set(target.x + Math.sin(az) * 0.01, CAM2_H, target.z + Math.cos(az) * 0.01);
    cam2.zoom = THREE.MathUtils.clamp(zoom, controls2.minZoom, controls2.maxZoom);
    cam2.updateProjectionMatrix();
    controls2.update();
  }
  function to2d({ animate = true } = {}) {
    if (fv.active) exitFloorView();
    const target = controls.target.clone().setY(0), off = camera.position.clone().sub(controls.target), dist = off.length();
    if (off.y / dist > 0.25 && off.y / dist < 0.9) tiltDir.copy(off).normalize();
    // giữ nguyên vùng đang nhìn: bề cao khung 2D = bề cao khung phối cảnh tại điểm đang ngắm
    const finish = () => { place2d(target, SPAN0 / (2 * dist * Math.tan((camera.fov * RAD) / 2))); setMode(true); };
    if (!animate) { anim = null; finish(); return; }
    flyTo(target.clone().add(new THREE.Vector3(0, dist, dist * 0.002)), target, 650); // ngả camera 3D về thẳng đứng, quay về Bắc rồi mới đổi
    anim.done = finish;
  }
  function to3d({ tilt = true } = {}) {
    if (!mode2d) return;
    if (fv.active) exitFloorView();
    const target = controls2.target.clone().setY(0), az = controls2.getAzimuthalAngle();
    const dist = THREE.MathUtils.clamp(span2d() / (2 * Math.tan((camera.fov * RAD) / 2)), controls.minDistance, controls.maxDistance);
    anim = null;
    controls.target.copy(target);
    camera.position.set(target.x + Math.sin(az) * dist * 0.002, dist, target.z + Math.cos(az) * dist * 0.002);
    setMode(false);
    controls.update();
    if (tilt) flyTo(target.clone().addScaledVector(tiltDir, dist), target, 750);
  }
  $('#view-2d').addEventListener('click', () => (mode2d ? to3d() : to2d()));

  // ---------- Chế độ view theo tầng ----------
  function enterFloorView(yawDeg) {
    if (!selected) return;
    const dirs = buildFvDirs(selected.info);
    if (yawDeg == null) {
      // mặc định: mặt tòa gần nhất với hướng camera đang nhìn
      yawDeg = cameraHeading();
      if (dirs.length) yawDeg = dirs.reduce((best, f) => (angDiff(f.deg, yawDeg) < angDiff(best.deg, yawDeg) ? f : best)).deg;
    }
    savedOrbit = { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov };
    anim = null;
    controls.enabled = controls2.enabled = false;
    document.body.classList.add('fv-on');
    $('#fv').hidden = false;
    world.setFloorBand(null);
    world.setCompass(null);
    camera.clearViewOffset();
    $('#fv-range').max = selected.info.levels;
    fv.enter(selected.info, floor, yawDeg);
    shadowsDirty = true;
  }
  function exitFloorView() {
    if (!fv.active) return;
    picker.close(true);
    setFvClean(false);
    fvUnit = null;
    fv.exit();
    document.body.classList.remove('fv-on');
    $('#fv').hidden = true;
    camera.fov = 50; camera.near = 2; camera.updateProjectionMatrix();
    applyInset();
    if (savedOrbit) { camera.position.copy(savedOrbit.pos); controls.target.copy(savedOrbit.target); }
    controls.enabled = !mode2d; controls2.enabled = mode2d; ctl().update();
    lastLabel = 0; lastHeading = null;
    world.setCompass(selected ? selected.info : null);
    renderFloor();
    // chế độ dễ dùng: bỏ link cảnh nhìn trên thanh địa chỉ, để tải lại trang không mở lại cảnh vừa thoát
    if (easy.active && location.hash) history.replaceState(null, '', location.pathname + location.search);
    syncHash();
    easy.onViewExit();
  }
  function updateFvHud() {
    const t = fv.tower;
    floor = fv.floor;
    if (fvUnit && Math.hypot(fv.pos[0] - fvUnit.pos[0], fv.pos[1] - fvUnit.pos[1]) > 1.5) fvUnit = null; // đã rời khỏi căn
    $('#fv-title').textContent = `${t.name} · Tầng ${fv.floor}/${t.levels}`;
    if (fvUnit) {
      const u = fvUnit.unit, us = unitsOf(t);
      $('#fv-unit').textContent = `Căn ${unitCodeText(t, fv.floor, u)} · ${plainType(u.type)}${u.area ? ` · ${fmt(u.area, 1)} m²` : ''}`
        + (us && !us.has(u, fv.floor) ? ` · theo bản vẽ, tầng ${fv.floor} không có căn này` : us && !us.onFloor(fv.floor) ? ` · ${us.floorNote(fv.floor)}` : '');
    } else $('#fv-unit').textContent = '';
    $('#fv-sub').textContent = `Tầm mắt ≈ ${fmt(fv.eyeHeight, 1)} m · Đứng ở mặt ${compassName(fv.anchor.nb)} (${Math.round(fv.anchor.nb) % 360}°) · Nhìn về ${compassName(fv.yaw)} (${Math.round(fv.yaw) % 360}°)${fv.locked ? ' · đang giữ chỗ đứng' : ''}`;
    const look = fv.lookingAt();
    $('#fv-look').textContent = look.length ? 'Nhìn về: ' + look.map((l) => `${l.name} (${l.dist < 1000 ? fmt(Math.round(l.dist / 10) * 10) + ' m' : fmt(l.dist / 1000, 1) + ' km'})`).join(' · ') : '';
    $('#fv-floor-out').textContent = fv.floor;
    $('#fv-range').value = fv.floor;
    $('#fv-lock').classList.toggle('on', fv.locked);
    $('#fv-plan').classList.toggle('on', picker.open);
    picker.sync();
    for (const b of $('#fv-compass').children) b.classList.toggle('on', angDiff(+b.dataset.deg, fv.yaw) < 1);
    syncHash();
  }
  // Nút hướng trong chế độ view: chỉ các hướng mặt của tòa đang xem (không đủ dữ liệu thì dùng 8 hướng la bàn)
  const compassEl = $('#fv-compass');
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
  function buildFvDirs(t) {
    const dirs = facadeDirections(t).sort((a, b) => a.deg - b.deg);
    const list = dirs.length ? dirs.map((d) => ({ deg: d.deg, text: d.name, title: `Mặt hướng ${d.name} (${d.deg}°)` }))
      : COMPASS_SHORT.map((s, i) => ({ deg: i * 45, text: s, title: `Nhìn về hướng ${COMPASS[i]}` }));
    compassEl.replaceChildren(...list.map((d) => {
      const b = document.createElement('button');
      b.textContent = d.text; b.title = d.title; b.dataset.deg = d.deg;
      b.addEventListener('click', () => fv.faceTo(d.deg));
      return b;
    }));
    return dirs;
  }
  $('#fv-up').addEventListener('click', () => fv.setFloor(fv.floor + 1));
  $('#fv-down').addEventListener('click', () => fv.setFloor(fv.floor - 1));
  $('#fv-range').addEventListener('input', (e) => fv.setFloor(+e.target.value));
  $('#fv-lock').addEventListener('click', () => fv.toggleLock());
  $('#fv-left').addEventListener('click', () => fv.move(-4));
  $('#fv-right').addEventListener('click', () => fv.move(4));
  $('#fv-exit').addEventListener('click', exitFloorView);
  /** Ẩn mọi bảng chọn, chỉ để lại cảnh nhìn, dòng tên tòa / hướng và la bàn. */
  function setFvClean(on) {
    if (on && picker.open) picker.close(true);
    document.body.classList.toggle('fv-clean', on);
    const b = $('#fv-hide');
    b.textContent = on ? 'Hiện bảng chọn' : 'Ẩn bảng chọn';
    b.setAttribute('aria-pressed', on);
    if (fv.active) updateFvHud();
  }
  $('#fv-hide').addEventListener('click', () => setFvClean(!document.body.classList.contains('fv-clean')));
  /** Thông số của đúng cảnh đang xem: tòa, tầng, hướng nhìn, chỗ đứng, độ ngẩng và độ phóng (nếu khác mặc định). */
  function viewParams() {
    const p = new URLSearchParams(), t = fv.tower;
    p.set('tower', t.code !== '—' && !t.area2 ? t.code : t.id); p.set('floor', fv.floor); p.set('dir', Math.round(fv.yaw));
    const o = originOf(linkArea(t));
    p.set('x', (fv.pos[0] - o[0]).toFixed(1)); p.set('y', (fv.pos[1] - o[1]).toFixed(1));
    if (Math.round(fv.pitch) !== -6) p.set('pitch', Math.round(fv.pitch));
    if (Math.round(fv.fov) !== 65) p.set('zoom', Math.round(fv.fov));
    if (fvUnit) p.set('unit', fvUnit.unit.code);
    return p;
  }
  let shareTimer = 0;
  async function shareView() {
    const url = location.origin + location.pathname + areaQuery(linkArea(fv.tower)) + '#' + viewParams().toString(), b = $('#fv-share');
    // điện thoại: mở bảng chia sẻ của máy (Zalo, Messenger…); máy tính: chép link vào bộ nhớ tạm
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: `${fv.tower.name} · tầng ${fv.floor}`, text: `Cảnh nhìn từ ${fv.tower.name}, tầng ${fv.floor}, hướng ${compassName(fv.yaw)}`, url }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); b.textContent = '✓ Đã chép link'; b.classList.add('on'); }
    catch { window.prompt('Chép link này để gửi cho người khác:', url); return; }
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => { b.textContent = 'Chia sẻ link'; b.classList.remove('on'); }, 2200);
  }
  $('#fv-share').addEventListener('click', shareView);
  // thanh nút dưới có thể xuống 2–3 hàng tuỳ bề rộng màn và cỡ chữ: báo chiều cao thật cho CSS để bản đồ nhỏ, la bàn né lên trên
  new ResizeObserver(() => { const h = $('.fv-bottom').offsetHeight; if (h) document.body.style.setProperty('--fv-bar', h + 'px'); }).observe($('.fv-bottom'));
  window.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input[type=search], input[type=number], input[type=text], select')) return;
    if (aboutOpen()) return; // hộp thông tin tự xử lý Esc, Tab
    if (!lb.el.hidden) { lbKey(e); return; }
    if (fv.active) {
      if (e.key === 'Escape') { if (picker.open) { picker.close(); updateFvHud(); } else if (document.body.classList.contains('fv-clean')) setFvClean(false); else exitFloorView(); }
      else if (e.key === 'ArrowUp') fv.setFloor(fv.floor + 1);
      else if (e.key === 'ArrowDown') fv.setFloor(fv.floor - 1);
      else if (e.key === 'ArrowLeft') fv.setYaw(fv.yaw - 15);
      else if (e.key === 'ArrowRight') fv.setYaw(fv.yaw + 15);
      else if (e.key.toLowerCase() === 'l') fv.toggleLock();
      else if (e.key.toLowerCase() === 'a') fv.move(e.shiftKey ? -12 : -4);
      else if (e.key.toLowerCase() === 'd') fv.move(e.shiftKey ? 12 : 4);
      else if (e.key.toLowerCase() === 'm') { if (document.body.classList.contains('fv-clean')) setFvClean(false); picker.toggle(); updateFvHud(); }
      else if (e.key.toLowerCase() === 'h') setFvClean(!document.body.classList.contains('fv-clean'));
      else return;
      e.preventDefault();
    } else if (easy.active) return;
    else if (e.key === 'Escape' && amenShown) hideAmen();
    else if (e.key === 'Escape' && selected) select(null);
    else if (e.key === '2' && !mode2d) to2d();
    else if (e.key === '3' && mode2d) to3d();
  });

  // ---------- Chọn bằng chuột ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (ev) => {
    ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, cam());
    raycaster.far = Infinity;
    const hit = raycaster.intersectObjects(world.towerMeshes, false)[0];
    return hit ? world.byId.get(hit.object.userData.tower.id) : null;
  };
  let down = null, lastHover = 0;
  bindTouchMap(canvas, { cam: () => cam(), ctl: () => ctl(), active: () => !fv.active && ctl().enabled, onStart: () => { anim = null; down = null; } });
  const touching = new Set(); // ngón tay đang chạm – chạm hai ngón thì không coi là bấm chọn tòa
  canvas.addEventListener('pointerdown', (e) => { touching.add(e.pointerId); down = touching.size > 1 ? null : { x: e.clientX, y: e.clientY }; anim = null; });
  const lift = (e) => touching.delete(e.pointerId);
  canvas.addEventListener('pointercancel', (e) => { lift(e); down = null; });
  canvas.addEventListener('pointerup', (e) => {
    lift(e);
    if (!down || fv.active) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 5 || e.button !== 0) return;
    const entry = pick(e);
    if (easy.active) { easy.pickTower(entry ? entry.info : null); return; }
    if (entry) select(entry, { fly: false }); else if (selected) select(null);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fv.active || down || performance.now() - lastHover < 70) return;
    lastHover = performance.now();
    canvas.classList.toggle('hover', !!pick(e));
  });
  canvas.addEventListener('dblclick', (e) => { if (easy.active) return; const entry = pick(e); if (entry) { select(entry, { fly: true }); } });

  // ---------- Ánh sáng / lớp ----------
  const monthSel = $('#month');
  for (let m = 1; m <= 12; m++) { const o = document.createElement('option'); o.value = m; o.textContent = `Tháng ${m}`; monthSel.append(o); }
  monthSel.value = new Date().getMonth() + 1;
  function applyTime() {
    const hour = +$('#time-range').value;
    const hh = Math.floor(hour), mm = Math.round((hour - hh) * 60);
    $('#time-out').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const { azDeg, elDeg } = sky.setTime(hour, +monthSel.value);
    $('#sun-info').textContent = elDeg > 0 ? `Mặt trời ở hướng ${compassName(azDeg)} (${Math.round(azDeg)}°), cao ${Math.round(elDeg)}°` : 'Mặt trời đã lặn';
    shadowsDirty = true;
  }
  $('#time-range').addEventListener('input', applyTime);
  monthSel.addEventListener('change', applyTime);
  $('#tg-labels').addEventListener('change', (e) => { showLabels = e.target.checked; lastLabel = 0; });
  $('#tg-trees').addEventListener('change', (e) => { world.trees.visible = e.target.checked; shadowsDirty = true; });
  $('#tg-shadows').addEventListener('change', (e) => { renderer.shadowMap.enabled = e.target.checked; sky.sun.castShadow = e.target.checked; scene.traverse((o) => o.material && [].concat(o.material).forEach((m) => (m.needsUpdate = true))); shadowsDirty = true; });
  applyTime();

  // ---------- Nhãn ----------
  let lastLabel = 0;
  const occRay = new THREE.Raycaster(), tmp = new THREE.Vector3();
  function updateLabels() {
    const cam = camera.position, flat = mode2d && !fv.active, span = span2d();
    for (const l of world.labels) {
      const u = l.userData, d = l.position.distanceTo(cam);
      let vis = showLabels;
      if (u.type === 'amen') { // ghim tiện ích: bật / tắt riêng; đang bật thì chỗ gần tòa đang chọn luôn hiện, chỗ đang mở thẻ thì lúc nào cũng hiện
        const a = u.amen, keep = !fv.active && nearAmen.has(a), small = a.c === 'minimart' || a.c === 'pool';
        vis = a === amenShown || showAmenLayer && (keep || (!a.q && (fv.active ? d < 1500 && !small : flat ? span < (small ? 1000 : 2600) : d < (small ? 700 : 2300))));
        if (vis && fv.active) { tmp.copy(l.position).sub(cam).normalize(); occRay.set(cam, tmp); occRay.far = d - 10; vis = !occRay.intersectObjects(world.towerMeshes, false).length; }
        l.element.classList.toggle('far', a !== amenShown && (fv.active ? d > 700 : flat ? span > 1300 : d > 1000));
        l.visible = vis;
        continue;
      }
      if (u.pinned && showAmenLayer) vis = false;
      if (vis && flat) { // 2D: ẩn/hiện theo độ phóng thay cho khoảng cách tới camera
        if (u.type === 'tower') vis = span < 1700 || (selected && u.tower === selected.info) || !!world.filter?.has(u.tower.id);
        else if (u.type === 'zone') vis = span >= 1300;
        else if (u.type === 'water') vis = span < (u.area > 60000 ? 9000 : 3000);
        else vis = span < 1500;
      } else if (vis && fv.active) {
        if (u.type === 'zone' || u.tower === fv.tower) vis = false;
        else vis = d < (u.type === 'tower' ? 3200 : u.type === 'water' ? 4500 : 2200);
        if (vis) {
          // ẩn nhãn bị tòa cao tầng che khuất
          tmp.copy(l.position).sub(cam).normalize();
          occRay.set(cam, tmp); occRay.far = d - 10;
          const own = u.tower ? world.byId.get(u.tower.id).mesh : null;
          vis = !occRay.intersectObjects(world.towerMeshes, false).some((h) => h.object !== own);
        }
      } else if (vis) {
        if (u.type === 'tower') vis = d < 1900 || (selected && u.tower === selected.info) || !!world.filter?.has(u.tower.id) || !!l.element.dataset.rank;
        else if (u.type === 'zone') vis = d >= 1500 && d < 9000;
        else if (u.type === 'water') vis = d < (u.area > 60000 ? 7000 : 2600);
        else vis = d < 1700;
      }
      l.visible = vis;
    }
  }

  // ---------- Liên kết chia sẻ (#tower=…&floor=…&dir=…) ----------
  let hashTimer = 0;
  function syncHash() {
    clearTimeout(hashTimer);
    if (easy?.active) return; // chế độ dễ dùng không ghi tòa / tầng lên thanh địa chỉ; muốn gửi cảnh đang xem thì dùng nút Chia sẻ link
    hashTimer = setTimeout(() => {
      let p = new URLSearchParams();
      if (fv.active) p = viewParams();
      else if (selected) { p.set('tower', selected.info.code !== '—' && !selected.info.area2 ? selected.info.code : selected.info.id); p.set('floor', floor); }
      if (mode2d) p.set('view', '2d');
      history.replaceState(null, '', location.pathname + searchWith(linkArea(fv.active ? fv.tower : selected?.info)) + (p.size ? '#' + p.toString() : ''));
    }, 250);
  }
  function applyHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const key = p.get('tower'), want2d = p.get('view') === '2d', khu = new URLSearchParams(location.search).get('khu');
    const same = key ? world.towers.filter((e) => e.info.code === key || e.info.alt === key || e.info.id === key || e.info.name === key) : [];
    // hai khu trên cùng bản đồ có tòa trùng mã (S1): lấy tòa của khu ghi trong link
    const entry = same.find((e) => e.info.khu && e.info.khu === khu) || same.find((e) => e.info.inOCP) || same[0] || null;
    if (!want2d && mode2d) to3d({ tilt: !entry });
    if (entry) {
      select(entry, { fly: false });
      floor = THREE.MathUtils.clamp(parseInt(p.get('floor')) || floor, 1, entry.info.levels);
      renderFloor();
      const keep2d = mode2d; mode2d = false; // đặt camera 3D trước, to2d() bên dưới sẽ chuyển tiếp nếu cần
      jumpToTower(entry.info);
      mode2d = keep2d;
    }
    if (want2d && (entry || !mode2d)) to2d({ animate: false });
    if (entry && p.has('dir')) {
      const dir = parseFloat(p.get('dir')) || 0, x = parseFloat(p.get('x')), y = parseFloat(p.get('y'));
      enterFloorView(dir);
      if (Number.isFinite(x) && Number.isFinite(y)) { // link từ nút Chia sẻ: đứng đúng chỗ, nhìn đúng góc của người gửi
        const o = originOf(khu);
        fv.standAt(x + o[0], y + o[1]);
        const pitch = parseFloat(p.get('pitch')), zoom = parseFloat(p.get('zoom'));
        if (Number.isFinite(pitch)) fv.pitch = THREE.MathUtils.clamp(pitch, -88, 70);
        if (Number.isFinite(zoom)) fv.fov = THREE.MathUtils.clamp(zoom, 18, 95);
        fv.setYaw(dir);
        const u = p.has('unit') && unitsOf(entry.info)?.find(p.get('unit'), fv.floor);
        if (u) { fvUnit = { unit: u, pos: [...fv.pos] }; updateFvHud(); }
      }
      // chế độ dễ dùng không tự ghi lại địa chỉ: chọn tòa có thể vừa đổi ?khu, nên ghi lại x, y theo gốc của khu đó để tải lại vẫn đúng chỗ
      if (easy?.active && scope.parts) history.replaceState(null, '', location.pathname + searchWith(linkArea(fv.tower)) + '#' + viewParams().toString());
    }
  }

  // ---------- Vòng lặp vẽ ----------
  resize();
  // Chế độ lúc mở trang, theo thứ tự ưu tiên: link ép chế độ (?de-dung, ?nang-cao) → link tòa / tầng của chế độ
  // nâng cao (#tower=… không có dir) → lựa chọn đã lưu → lần đầu vào: chế độ dễ dùng.
  // Link cảnh nhìn (#tower=…&dir=…, từ nút Chia sẻ) mở thẳng màn xem view ở chế độ của người nhận.
  const query = new URLSearchParams(location.search);
  let savedMode = null;
  try { savedMode = localStorage.getItem(MODE_KEY); } catch { /* không đọc được thì coi như lần đầu */ }
  const hashKind = () => { const p = new URLSearchParams(location.hash.slice(1)); return p.has('tower') && p.has('dir') ? 'view' : p.has('tower') || p.has('view') ? 'map' : ''; };
  /** Chế độ dễ dùng: mở cảnh nhìn trong link (nếu link hỏng thì ở lại bản đồ). */
  const easyViewFromHash = () => { const h = location.hash; if (fv.active) { exitFloorView(); history.replaceState(null, '', location.pathname + location.search + h); } easy.beginView(); applyHash(); if (!fv.active) easy.onViewExit(); };
  const wantEasy = query.has('de-dung') || (!query.has('nang-cao') && hashKind() !== 'map' && savedMode !== 'advanced');
  if (!wantEasy) applyHash();
  window.addEventListener('hashchange', () => {
    if (easy.active) { if (hashKind() === 'view') easyViewFromHash(); return; }
    if (fv.active) exitFloorView();
    applyHash();
  });
  if (wantEasy) { easy.open(); if (hashKind() === 'view') easyViewFromHash(); }
  booting = false;
  $('#loading').classList.add('done');

  function frame(now) {
    requestAnimationFrame(frame);
    if (anim) {
      const k = Math.min(1, (now - anim.start) / anim.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      if (anim.rot) {
        const { a0, da, r, y, target } = anim.rot, a = a0 + da * e;
        anim.rot.ctl.target.copy(target);
        anim.rot.cam.position.set(target.x + Math.sin(a) * r, target.y + y, target.z + Math.cos(a) * r);
      } else if (anim.two) {
        const { t0, t1, z0, z1 } = anim.two, off = cam2.position.clone().sub(controls2.target);
        controls2.target.lerpVectors(t0, t1, e);
        cam2.position.copy(controls2.target).add(off);
        cam2.zoom = z0 * Math.pow(z1 / z0, e); cam2.updateProjectionMatrix();
      } else {
        camera.position.lerpVectors(anim.p0, anim.p1, e);
        controls.target.lerpVectors(anim.t0, anim.t1, e);
      }
      if (k >= 1) { const done = anim.done; anim = null; done?.(); }
    }
    if (!fv.active) ctl().update();
    const view = cam();
    sky.dome.visible = view === camera; // nhìn thẳng xuống thì không thấy trời
    sky.dome.position.copy(view.position);
    { const far = fv.active ? 0 : camera.position.distanceTo(controls.target); scene.fog.near = Math.max(2500, far * 1.1); scene.fog.far = Math.max(13000, far * 3); } // đứng xa để thấy cả hai khu thì đẩy sương ra xa theo
    if (sky.setFocus(fv.active ? camera.position : ctl().target)) shadowsDirty = true;
    if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
    updateCompass();
    if (now - lastLabel > 140) { updateLabels(); lastLabel = now; }
    renderer.render(scene, view);
    labelRenderer.render(scene, view);
  }
  requestAnimationFrame(frame);

  // tiện cho việc gỡ lỗi trong console
  window.__ocp = { scope, focusArea, setBothAreas, overview, HOME, applyHash, findUnit, viewParams, finder, easy, data, world, camera, controls, cam2, controls2, to2d, to3d, is2d: () => mode2d, fv, picker, select, enterFloorView, exitFloorView, scene, renderer, sky };
}
