import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildWorld, GROUP_ORDER, GROUP_COLOR } from './world.js';
import { SkyAndSun } from './sun.js';
import { FloorView } from './floorview.js';
import { PlanPicker } from './planpicker.js';
import { initPlanImages, setPlanSrc, planFallback, planSavedDate } from './planimg.js';
import { Finder } from './finderui.js';
import { floorElevation, compassName, facadeDirections, COMPASS, COMPASS_SHORT } from './geo.js';

const $ = (s) => document.querySelector(s);
const fmt = (n, d = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: d });
const HOME = { pos: new THREE.Vector3(-650, 780, 1250), target: new THREE.Vector3(-20, 0, -60) };

init().catch((err) => {
  console.error(err);
  $('#loading').textContent = 'Không tải được dữ liệu bản đồ: ' + err.message;
});

async function init() {
  const res = await fetch('./data/ocp1.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  initPlanImages(data.meta);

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
    if (fv.active) fv.apply();
  }
  window.addEventListener('resize', resize);

  // ---------- Trạng thái ----------
  let selected = null; // entry trong world.towers
  let floor = 1;
  let showLabels = true;
  let anim = null;
  let savedOrbit = null;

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
    det.open = !/Lân cận|Ecopark/.test(g);
    const sum = document.createElement('summary');
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.setProperty('--c', GROUP_COLOR[g]);
    const nm = document.createElement('span'); nm.textContent = g;
    const ct = document.createElement('span'); ct.className = 'count'; ct.textContent = `${list.length} tòa`;
    sum.append(dot, nm, ct);
    const grid = document.createElement('div');
    const wide = list.some((e) => (e.info.code || '').length > 7);
    grid.className = 'tower-grid' + (wide ? ' wide' : '');
    for (const e of list) {
      const b = document.createElement('button');
      b.textContent = e.info.code && e.info.code !== '—' ? e.info.code : e.info.name;
      const s = document.createElement('small'); s.textContent = `${e.info.levels} tầng`;
      b.append(s);
      b.dataset.q = `${e.info.name} ${e.info.code} ${g}`.toLowerCase();
      b.addEventListener('click', () => select(e, { fly: true }));
      grid.append(b);
      listButtons.set(e, b);
    }
    det.append(sum, grid);
    listEl.append(det);
  }
  $('#search').addEventListener('input', (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    for (const det of listEl.children) {
      let any = false;
      for (const b of det.querySelectorAll('button')) { const ok = !q || b.dataset.q.includes(q); b.hidden = !ok; any ||= ok; }
      det.hidden = !any;
      if (q && any) det.open = true;
    }
  });
  const narrow = window.matchMedia('(max-width: 760px)');
  if (narrow.matches) $('#sidebar').classList.add('collapsed');
  $('#sidebar-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('collapsed'));

  // ---------- Tìm theo tiêu chí ----------
  const finder = new Finder({
    data, world, root: $('#pane-find'),
    onChange: () => { lastLabel = 0; },
    onPick: (r, view) => {
      if (fv.active) exitFloorView();
      select(world.byId.get(r.tower.id), { fly: !view });
      floor = r.bestFloor; renderFloor(); syncHash();
      if (view) { jumpToTower(r.tower); enterFloorView(r.deg); const p = r.stand || r.m.point; fv.standAt(p[0], p[1], r.deg); }
    },
  });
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
    world.setSelected(entry);
    world.setCompass(entry && !fv.active ? entry.info : null);
    for (const [e, b] of listButtons) b.classList.toggle('sel', e === entry);
    if (!entry) { $('#info').hidden = true; world.setFloorBand(null); syncHash(); return; }
    const t = entry.info;
    if (!keepFloor) floor = Math.min(t.levels, Math.max(1, Math.round(t.levels * 0.6)));
    floor = Math.min(floor, t.levels);
    renderInfo();
    if (fly) flyToTower(t);
    if (narrow.matches) $('#sidebar').classList.add('collapsed'); // màn hình hẹp: nhường chỗ cho bảng thông tin
    syncHash();
  }

  function renderInfo() {
    const t = selected.info;
    $('#info').hidden = false;
    $('#info-dot').style.setProperty('--c', GROUP_COLOR[t.group]);
    $('#info-name').textContent = t.name;
    $('#info-group').textContent = t.group + (t.inOCP ? '' : ' · ngoài Ocean Park 1') + (t.planned ? ' · chưa mở bán' : t.underConstruction ? (t.footprintSource === 'plan' ? ' · đang xây' : ' · đang xây (theo OSM)') : '');
    const SRC = { official: 'kênh của chủ đầu tư', web: 'trang dự án / môi giới', estimate: 'ước tính', osm: 'OpenStreetMap', default: 'mặc định', computed: 'tính từ số tầng' };
    const link = (ref) => { if (!ref) return null; const a = document.createElement('a'); a.href = ref.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ref.label; return a; };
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

  const lb = { el: $('#lightbox'), img: $('#lb-img'), stage: $('#lb-stage'), s: 1, x: 0, y: 0, drag: null };
  const lbApply = () => { lb.img.style.transform = `translate(${lb.x}px, ${lb.y}px) scale(${lb.s})`; };
  function openLightbox({ title, url, src, page }) {
    $('#lb-title').textContent = title;
    $('#lb-src').textContent = src ? `Nguồn: ${src}${planSavedDate() ? ` · bản lưu ${planSavedDate().split('-').reverse().join('/')}` : ''}` : '';
    $('#lb-open').href = url;
    $('#lb-page').hidden = !page; if (page) $('#lb-page').href = page;
    $('#lb-err').hidden = true; lb.img.hidden = false;
    lb.s = 1; lb.x = lb.y = 0; lbApply();
    setPlanSrc(lb.img, url);
    lb.el.hidden = false;
  }
  const closeLightbox = () => { lb.el.hidden = true; };
  lb.img.addEventListener('error', () => { if (planFallback(lb.img)) return; lb.img.hidden = true; $('#lb-err').hidden = false; });
  $('#lb-close').addEventListener('click', closeLightbox);
  lb.el.addEventListener('click', (e) => { if (e.target === lb.el) closeLightbox(); });
  lb.stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = lb.stage.getBoundingClientRect(), cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2;
    const s1 = THREE.MathUtils.clamp(lb.s * Math.exp(-e.deltaY * 0.001), 1, 8), k = s1 / lb.s;
    lb.x = cx - (cx - lb.x) * k; lb.y = cy - (cy - lb.y) * k; lb.s = s1;
    if (s1 === 1) lb.x = lb.y = 0;
    lbApply();
  }, { passive: false });
  lb.stage.addEventListener('pointerdown', (e) => { lb.drag = { x: e.clientX - lb.x, y: e.clientY - lb.y }; lb.stage.setPointerCapture(e.pointerId); });
  lb.stage.addEventListener('pointermove', (e) => { if (!lb.drag) return; lb.x = e.clientX - lb.drag.x; lb.y = e.clientY - lb.drag.y; lbApply(); });
  lb.stage.addEventListener('pointerup', () => { lb.drag = null; });
  lb.stage.addEventListener('dblclick', () => { lb.s = 1; lb.x = lb.y = 0; lbApply(); });

  function openPlan(t, f) {
    const p = planFor(t, f);
    if (p) return openLightbox({ title: planCaption(t, p, f), url: p.url, src: p.src, page: t.plansPage });
    const gp = data.meta.groupPlans[t.group];
    if (gp?.site) openLightbox({ title: `Tổng mặt bằng ${t.group}`, url: gp.site[0], src: gp.site[1], page: gp.page || t.plansPage });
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
      $('#plan-src').textContent = plans.length ? 'Nguồn chưa công bố mặt bằng riêng cho tầng này.'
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
  const picker = new PlanPicker({ fv, planFor, openImage: openPlan });
  $('#fv-plan').addEventListener('click', () => { picker.toggle(); updateFvHud(); });
  $('#enter-pick').addEventListener('click', () => { enterFloorView(); picker.show(); });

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
  function flyToTower(t) {
    if (mode2d) { // 2D: dời tâm tới tòa, phóng vào nếu đang nhìn quá rộng
      anim = { two: { t0: controls2.target.clone(), t1: new THREE.Vector3(t.c[0], 0, -t.c[1]), z0: cam2.zoom, z1: Math.max(cam2.zoom, SPAN0 / 480) }, start: performance.now(), ms: 800 };
      return;
    }
    const target = new THREE.Vector3(t.c[0], t.height * 0.45, -t.c[1]);
    const off = camera.position.clone().sub(controls.target);
    off.y = 0;
    if (off.lengthSq() < 1) off.set(0, 0, 1);
    const dist = THREE.MathUtils.clamp(t.height * 2.6, 240, 620);
    off.normalize().multiplyScalar(dist * 0.85);
    flyTo(target.clone().add(off).setY(t.height * 0.45 + dist * 0.6), target);
  }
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

  $('#reset-view').addEventListener('click', () => { if (fv.active) exitFloorView(); if (mode2d) to3d({ tilt: false }); flyTo(HOME.pos, HOME.target, 1100); });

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
    $('#fv-range').max = selected.info.levels;
    fv.enter(selected.info, floor, yawDeg);
    shadowsDirty = true;
  }
  function exitFloorView() {
    if (!fv.active) return;
    picker.close();
    fv.exit();
    document.body.classList.remove('fv-on');
    $('#fv').hidden = true;
    camera.fov = 50; camera.near = 2; camera.updateProjectionMatrix();
    if (savedOrbit) { camera.position.copy(savedOrbit.pos); controls.target.copy(savedOrbit.target); }
    controls.enabled = !mode2d; controls2.enabled = mode2d; ctl().update();
    lastLabel = 0; lastHeading = null;
    world.setCompass(selected ? selected.info : null);
    renderFloor();
    syncHash();
  }
  function updateFvHud() {
    const t = fv.tower;
    floor = fv.floor;
    $('#fv-title').textContent = `${t.name} · Tầng ${fv.floor}/${t.levels}`;
    $('#fv-sub').textContent = `Tầm mắt ≈ ${fmt(fv.eyeHeight, 1)} m · Đứng ở mặt ${compassName(fv.anchor.nb)} (${Math.round(fv.anchor.nb) % 360}°) · Nhìn về ${compassName(fv.yaw)} (${Math.round(fv.yaw) % 360}°)${fv.locked ? ' · đã khoá vị trí' : ''}`;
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
    const list = dirs.length ? dirs.map((d) => ({ deg: d.deg, text: `${d.short} ${d.deg}°`, title: `Mặt hướng ${d.name} (${d.deg}°)` }))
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
  window.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input[type=search], input[type=number], select')) return;
    if (!lb.el.hidden) { if (e.key === 'Escape') { closeLightbox(); e.preventDefault(); } return; }
    if (fv.active) {
      if (e.key === 'Escape') { if (picker.open) { picker.close(); updateFvHud(); } else exitFloorView(); }
      else if (e.key === 'ArrowUp') fv.setFloor(fv.floor + 1);
      else if (e.key === 'ArrowDown') fv.setFloor(fv.floor - 1);
      else if (e.key === 'ArrowLeft') fv.setYaw(fv.yaw - 15);
      else if (e.key === 'ArrowRight') fv.setYaw(fv.yaw + 15);
      else if (e.key.toLowerCase() === 'l') fv.toggleLock();
      else if (e.key.toLowerCase() === 'a') fv.move(e.shiftKey ? -12 : -4);
      else if (e.key.toLowerCase() === 'd') fv.move(e.shiftKey ? 12 : 4);
      else if (e.key.toLowerCase() === 'm') { picker.toggle(); updateFvHud(); }
      else return;
      e.preventDefault();
    } else if (e.key === 'Escape' && selected) select(null);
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
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; anim = null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || fv.active) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 5 || e.button !== 0) return;
    const entry = pick(e);
    if (entry) select(entry, { fly: false }); else if (selected) select(null);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fv.active || down || performance.now() - lastHover < 70) return;
    lastHover = performance.now();
    canvas.classList.toggle('hover', !!pick(e));
  });
  canvas.addEventListener('dblclick', (e) => { const entry = pick(e); if (entry) { select(entry, { fly: true }); } });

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
        if (u.type === 'tower') vis = d < 1900 || (selected && u.tower === selected.info) || !!world.filter?.has(u.tower.id);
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
    hashTimer = setTimeout(() => {
      const p = new URLSearchParams();
      if (selected) { p.set('tower', selected.info.code !== '—' ? selected.info.code : selected.info.id); p.set('floor', floor); }
      if (fv.active) p.set('dir', Math.round(fv.yaw));
      if (mode2d) p.set('view', '2d');
      history.replaceState(null, '', p.size ? '#' + p.toString() : location.pathname + location.search);
    }, 250);
  }
  function applyHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const key = p.get('tower'), want2d = p.get('view') === '2d';
    const entry = key ? world.towers.find((e) => e.info.code === key || e.info.id === key || e.info.name === key) : null;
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
    if (entry && p.has('dir')) enterFloorView(parseFloat(p.get('dir')) || 0);
  }

  // ---------- Vòng lặp vẽ ----------
  resize();
  applyHash();
  window.addEventListener('hashchange', () => { if (fv.active) exitFloorView(); applyHash(); });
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
    if (sky.setFocus(fv.active ? camera.position : ctl().target)) shadowsDirty = true;
    if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
    updateCompass();
    if (now - lastLabel > 140) { updateLabels(); lastLabel = now; }
    renderer.render(scene, view);
    labelRenderer.render(scene, view);
  }
  requestAnimationFrame(frame);

  // tiện cho việc gỡ lỗi trong console
  window.__ocp = { finder, data, world, camera, controls, cam2, controls2, to2d, to3d, is2d: () => mode2d, fv, picker, select, enterFloorView, exitFloorView, scene, renderer, sky };
}
