// "Chế độ dễ dùng": bản đồ 3D luôn hiện; bên cạnh là một khung chữ to, nút lớn để bấm chọn điều mong muốn.
// Tòa phù hợp sáng lên và được đánh số ngay trên bản đồ, số ứng với thẻ gợi ý trong khung; bấm vào tòa
// (hoặc vào thẻ) để xem, rồi vào xem cảnh nhìn từ căn đó.
// Dùng lại đúng bộ tính của thẻ "Tìm theo tiêu chí" (finder.js); khác ở cách trình bày, và ở chỗ không bao giờ
// trả về danh sách rỗng: thiếu kết quả thì bỏ bớt yêu cầu và nói rõ đã bỏ yêu cầu nào.
import { AMEN, nearAmenities, fmtDist } from './amenities.js';
import { search, kua, napAm, searchable, KUA_LABELS, OPEN_CAP } from './finder.js';
import { GROUP_COLOR } from './world.js';
import { unitHint, unitExample } from './unitcode.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
const fmt1 = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const round10 = (n) => Math.max(10, Math.round(n / 10) * 10);
const PAGE = 6; // số thẻ gợi ý (và số ghim trên bản đồ) mỗi lần hiện
const SCALES = [1, 1.15, 1.3];
const SCALE_KEY = 'ocp1.easyScale';
const NARROW = '(max-width: 760px)';

const TYPES = [
  { v: 'Studio', t: 'Studio', d: 'Một phòng chung, hợp cho 1–2 người', name: 'Studio' },
  { v: '1PN', t: '1 phòng', d: '1 phòng ngủ', name: '1 phòng ngủ' },
  { v: '2PN', t: '2 phòng', d: '2 phòng ngủ', name: '2 phòng ngủ' },
  { v: '3PN', t: '3 phòng+', d: '3 phòng ngủ trở lên', name: '3 phòng ngủ trở lên' },
];
const WISHES = [
  { v: 'water', ico: '🌊', t: 'Nhìn ra hồ', d: 'Đứng ở ban công thấy mặt hồ', miss: 'nhìn ra hồ' },
  { v: 'green', ico: '🌳', t: 'Cây xanh', d: 'Trước mặt là công viên, vườn cây', miss: 'nhiều cây xanh' },
  { v: 'open', ico: '🌤️', t: 'Thoáng', d: 'Không có tòa nhà nào sát trước mặt', miss: 'thoáng, không bị chắn' },
  { v: 'quiet', ico: '🤫', t: 'Yên tĩnh', d: 'Xa đường lớn, ít tiếng xe', miss: 'yên tĩnh' },
  { v: 'cool', ico: '⛱️', t: 'Mát buổi chiều', d: 'Buổi chiều mùa hè nắng không chiếu vào nhà', miss: 'tránh nắng chiều' },
];
const FLOORS = [
  { v: 'low', t: 'Thấp', s: 'tầng 2–8', d: 'Lên xuống nhanh, gần sân vườn', name: 'tầng thấp', min: 2, max: 8 },
  { v: 'mid', t: 'Giữa', s: 'tầng 9–20', d: 'Tầng 9 đến 20', name: 'tầng giữa', min: 9, max: 20 },
  { v: 'high', t: 'Cao', s: 'từ tầng 21', d: 'Nhìn xa, thoáng gió, ít ồn', name: 'tầng cao', min: 21, max: null },
];
// hướng ban công; v = cung 45° tính từ Bắc theo chiều kim đồng hồ, trùng với facade.sector của finder.js
const DIR_NAMES = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
const DIRS = DIR_NAMES.map((t, v) => ({ v, t, d: `Ban công quay về hướng ${t}` }));
// ý nghĩa thường gắn với bốn hướng tốt (Sinh khí, Thiên y, Diên niên, Phục vị)
const KUA_MEAN = ['tài lộc', 'sức khỏe', 'hòa thuận', 'bình yên'];
const sectorOf = (deg) => Math.round(deg / 45) % 8;

/** '2PN+1' → '2 phòng ngủ + 1 phòng nhỏ'. */
const plainType = (type) => type.replace(/(\d)PN/, '$1 phòng ngủ').replace('+1', ' + 1 phòng nhỏ');
const towerTitle = (t) => (t.code && t.code !== '—' ? `Tòa ${t.code}${t.alt ? ` (${t.alt})` : ''}` : t.name);

export class EasyMode {
  /**
   * @param {object} o
   * @param {HTMLElement} o.root    khung yêu cầu + gợi ý (bên trái; trên điện thoại là nửa dưới màn hình)
   * @param {HTMLElement} o.mapUi   các nút lớn nằm trên bản đồ
   * @param {object} o.world        cảnh 3D: tô sáng tòa, nhãn tòa
   * @param {object} o.map          điều khiển bản đồ: zoom(f), rotate(deg), home(), focus(tower, sideDeg), clear(), refresh(), setInset(left, bottom)
   * @param {(onProgress: (k: number) => void) => Promise<Map>} o.getProfiles
   * @param {(r: object) => void} o.viewResult  vào xem cảnh ở kết quả r
   * @param {boolean} o.hasUnits  khu có dữ liệu căn hộ (data/units.json) hay chưa
   * @param {{ list: object[], go: (key: string) => void, setBoth: (on: boolean) => void }} o.areas  các khu đô thị và hàm chuyển khu
   * @param {object} o.scope  khu đang xem, khu đang giới hạn tìm kiếm (areas.js)
   * @param {(text: string) => object} o.findUnit  đọc mã căn (unitcode.js)
   * @param {(hit: object) => void} o.viewUnit  vào xem cảnh từ căn vừa đọc được
   * @param {(tower: object, floor: number) => void} o.openPlan
   * @param {(tower: object) => boolean} o.hasPlan
   * @param {(active: boolean) => void} o.onToggle
   */
  constructor(o) {
    Object.assign(this, o);
    this.active = false; this.viewing = false; this.profiles = null; this.built = false;
    this.ans = this._blank(); this.found = null; this.shown = PAGE; this.selId = null; this.extra = null;
    this.main = this.root.querySelector('#ez-main');
    const q = (s) => this.root.querySelector(s), m = (s) => this.mapUi.querySelector(s);
    q('#ez-full').addEventListener('click', () => this.close());
    q('#ez-smaller').addEventListener('click', () => this.setScale(this.scaleIdx - 1));
    q('#ez-bigger').addEventListener('click', () => this.setScale(this.scaleIdx + 1));
    this.foldBtn = q('#ez-fold');
    this.foldBtn.addEventListener('click', () => this.fold(!this.root.classList.contains('folded')));
    m('#ezm-in').addEventListener('click', () => this.map.zoom(0.65));
    m('#ezm-out').addEventListener('click', () => this.map.zoom(1 / 0.65));
    m('#ezm-rot').addEventListener('click', () => this.map.rotate(45));
    m('#ezm-home').addEventListener('click', () => this.map.home());
    // ghim số trên bản đồ: bấm được như bấm vào chính tòa đó
    for (const e of this.world.towers) e.label.element.firstChild.addEventListener('click', () => { if (this.active && !this.viewing && e.label.element.dataset.rank) this.pickTower(e.info); });
    window.addEventListener('resize', () => this.layout());
    let saved = 0;
    try { saved = +localStorage.getItem(SCALE_KEY) || 0; } catch { /* không có localStorage thì dùng cỡ mặc định */ }
    this.setScale(saved, false);
  }
  _blank() { return { type: '', wishes: new Set(), floor: '', dirs: new Set(), year: '', male: true, offDirs: new Set(), offDigits: new Set() }; }

  open() {
    if (this.active) return;
    this.active = true; this.viewing = false;
    document.body.classList.add('easy');
    this.root.hidden = false; this.mapUi.hidden = false;
    this.onToggle?.(true);
    if (!this.built) { this._build(); this.built = true; }
    if (!this.profiles) this.getProfiles((k) => this._progress(k)).then((p) => { this.profiles = p; if (this.active) this._update(); });
    this.layout();
    this.map.home(true);
    this._update();
  }
  /** Đổi khu trên bản đồ chung; search = danh sách tòa được xét cũng đổi. */
  scopeChanged(search) {
    if (!this.built) return;
    this._areaPaint();
    if (search) { this._codeShow?.(); this._update(); }
  }
  close() {
    if (!this.active) return;
    this.active = false; this.viewing = false;
    document.body.classList.remove('easy');
    this.root.hidden = true; this.mapUi.hidden = true;
    this._ranks([]);
    this.map.setInset(0, 0);
    this.onToggle?.(false);
  }

  setScale(i, save = true) {
    this.scaleIdx = Math.max(0, Math.min(SCALES.length - 1, i));
    document.body.style.setProperty('--ez', SCALES[this.scaleIdx]);
    this.root.querySelector('#ez-smaller').disabled = this.scaleIdx === 0;
    this.root.querySelector('#ez-bigger').disabled = this.scaleIdx === SCALES.length - 1;
    if (save) try { localStorage.setItem(SCALE_KEY, this.scaleIdx); } catch { /* bỏ qua */ }
    this.layout();
  }
  /** Điện thoại: thu khung xuống còn một dải để xem bản đồ rộng hơn. */
  fold(on) {
    this.root.classList.toggle('folded', on);
    this.foldBtn.textContent = on ? '▴ Mở bảng chọn' : '▾ Thu gọn';
    this.foldBtn.setAttribute('aria-expanded', !on);
    this.layout();
  }
  /** Báo cho bản đồ biết phần nào đang bị khung che, để tòa được chọn nằm giữa phần còn nhìn thấy. */
  layout() {
    if (!this.active) return;
    if (this.viewing) { this.map.setInset(0, 0); return; }
    const r = this.root.getBoundingClientRect(), narrow = window.matchMedia(NARROW).matches;
    const left = narrow ? 0 : Math.round(r.width), bottom = narrow ? Math.round(r.height) : 0;
    document.body.style.setProperty('--ez-left', left + 'px');
    document.body.style.setProperty('--ez-bottom', bottom + 'px');
    this.map.setInset(left, bottom);
  }

  // ---------- Khung chọn yêu cầu ----------
  _build() {
    const box = el('section', 'ez-filters');
    box.append(el('p', 'ez-intro', 'Bấm chọn điều mong muốn. Những tòa phù hợp sẽ sáng lên và có số trên bản đồ.'));
    this.chips = [];
    const group = (label, items, isOn, toggle, cls = '') => {
      const g = el('div', 'ez-group'), row = el('div', 'ez-chips ' + cls);
      g.append(el('span', 'ez-lab', label), row);
      for (const o of items) {
        const b = btn('ez-chip'); b.title = o.d;
        if (o.ico) { const i = el('span', 'ez-emo', o.ico); i.setAttribute('aria-hidden', 'true'); b.append(i); }
        b.append(el('b', null, o.t));
        if (o.s) b.append(el('small', null, o.s));
        b.addEventListener('click', () => { toggle(o.v); this._update(); });
        this.chips.push([b, () => isOn(o.v)]);
        row.append(b);
      }
      box.append(g);
    };
    const a = () => this.ans;
    this.areaBtns = new Map();
    if (this.areas.list.length > 1) { // chọn khu đô thị: bấm khu khác là tải bản đồ khu đó
      const g = el('div', 'ez-group ez-area'), row = el('div', `ez-chips ${this.areas.list.length === 3 ? 'three' : 'two'}`);
      for (const ar of this.areas.list) {
        const b = btn('ez-chip', ar.short);
        b.title = `${ar.name} (${ar.place})`;
        b.addEventListener('click', () => this.areas.go(ar.key));
        this.areaBtns.set(ar.key, b);
        row.append(b);
      }
      g.append(el('span', 'ez-lab', 'Khu đô thị'), row);
      if (this.scope.parts) { // hai khu trên cùng một bản đồ: tìm cả hai hay chỉ khu đang chọn
        this.bothBtn = btn('ez-chip ez-both');
        this.bothBtn.addEventListener('click', () => this.areas.setBoth(!this.scope.both));
        g.append(this.bothBtn);
      }
      if (!this.hasUnits) g.append(el('p', 'ez-help', 'Khu này chưa có dữ liệu mặt bằng căn hộ nên chưa lọc theo số phòng ngủ và chưa tìm theo mã căn được. Hướng, tầng, tầm nhìn, nắng, độ yên tĩnh vẫn dùng bình thường.'));
      box.append(g);
    }
    if (this.hasUnits) { // đã biết mã căn: vào thẳng cảnh nhìn của căn đó. Gõ kiểu nào cũng nhận; chưa đúng thì có gợi ý để bấm.
      const g = el('div', 'ez-group ez-code'), row = el('div', 'ez-age');
      const input = el('input'); input.type = 'text'; input.autocomplete = 'off'; input.autocapitalize = 'characters'; input.spellcheck = false; input.maxLength = 80;
      input.setAttribute('aria-label', 'Mã căn hộ'); this.codeInput = input;
      const go = btn('ez-chip ez-go', 'Xem');
      const hint = el('div', 'uc-box ez-hint'); hint.hidden = true; hint.setAttribute('aria-live', 'polite'); this.codeHint = hint;
      const open = (hit) => { input.value = hit.code; hint.hidden = true; this.viewUnit(hit); };
      const show = (strict) => { // strict = người dùng đã bấm Xem / Enter: mã gõ dở cũng báo rõ
        const text = input.value.trim(), hit = text ? this.findUnit(text) : null;
        hint.hidden = !hit || (!strict && !hit.ok && !hit.msg);
        hint.classList.toggle('err', !!hit && strict && !hit.ok);
        if (hit) hint.replaceChildren(...unitHint(hit, pick));
        return hit;
      };
      this._codeShow = () => { if (input.value.trim() && !hint.hidden) show(false); }; // đổi khu: đọc lại mã đang gõ
      const pick = (sg) => { input.value = sg.text; const hit = show(false); if (sg.full && hit?.ok) open(hit); else input.focus(); };
      const submit = () => { const hit = show(true); if (hit?.ok) open(hit); };
      go.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      input.addEventListener('input', () => show(false));
      row.append(input, go);
      g.append(el('span', 'ez-lab', 'Đã biết mã căn? Nhập để xem ngay'), row, hint, this.codeHelp = el('p', 'ez-help'));
      box.append(g);
    }
    if (this.hasUnits) group('Số phòng ngủ', TYPES, (v) => a().type === v, (v) => { a().type = a().type === v ? '' : v; }, 'four');
    group('Mong muốn (chọn được nhiều)', WISHES, (v) => a().wishes.has(v), (v) => { if (!a().wishes.delete(v)) a().wishes.add(v); });
    group('Tầng', FLOORS, (v) => a().floor === v, (v) => { a().floor = a().floor === v ? '' : v; }, 'three');
    group('Hướng ban công (chọn được nhiều)', DIRS, (v) => a().dirs.has(v), (v) => { if (!a().dirs.delete(v)) a().dirs.add(v); }, 'four dirs');
    // hợp tuổi
    const g = el('div', 'ez-group'), row = el('div', 'ez-age');
    g.append(el('span', 'ez-lab', 'Xem hợp tuổi (không bắt buộc)'), row);
    const input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.maxLength = 4; input.placeholder = 'Năm sinh'; input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Năm sinh âm lịch của chủ nhà'); this.yearInput = input;
    const seg = el('div', 'ez-seg');
    for (const [male, text] of [[true, 'Nam'], [false, 'Nữ']]) {
      const b = btn('ez-chip', text);
      b.addEventListener('click', () => { if (this.ans.male !== male) this.ans.offDirs.clear(); this.ans.male = male; this._update(); });
      this.chips.push([b, () => this.ans.male === male]);
      seg.append(b);
    }
    row.append(input, seg);
    this.yearErr = el('p', 'ez-err'); this.yearErr.hidden = true; this.yearErr.setAttribute('role', 'alert');
    this.ageBox = el('div', 'ez-agebox'); this.ageBox.hidden = true; this.ageKey = ''; this.ageChips = [];
    g.append(this.yearErr, this.ageBox, el('p', 'ez-help', 'Năm sinh âm lịch của chủ nhà, ví dụ 1965. Sinh trước Tết thì lấy năm trước.'));
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); if (this.ans.year !== input.value) { this.ans.offDirs.clear(); this.ans.offDigits.clear(); } this.ans.year = input.value; this._update(); });
    box.append(g);
    this.clearBtn = btn('ez-btn ez-clear', 'Xoá hết yêu cầu');
    this.clearBtn.addEventListener('click', () => { this.ans = this._blank(); input.value = ''; if (this.codeInput) { this.codeInput.value = ''; this.codeHint.hidden = true; } this._update(); });
    box.append(this.clearBtn);
    this.resBox = el('section', 'ez-res');
    this.main.replaceChildren(box, this.resBox);
    this._areaPaint();
  }
  /** Nút khu đang xem, nút "tìm cả hai khu" và ví dụ mã căn. */
  _areaPaint() {
    const s = this.scope;
    for (const [k, b] of this.areaBtns) { b.classList.toggle('on', k === s.focus); b.classList.toggle('also', k !== s.focus && s.has(k) && s.both); b.setAttribute('aria-pressed', k === s.focus); }
    if (this.bothBtn) {
      this.bothBtn.classList.toggle('on', s.both); this.bothBtn.setAttribute('aria-pressed', s.both);
      this.bothBtn.textContent = s.both ? `✓ Đang tìm ở cả ${this.data.meta.short}` : `Chỉ tìm ở ${s.part().short}. Bấm để tìm cả hai khu`;
    }
    if (this.codeInput) { this.codeInput.placeholder = `Ví dụ: ${s.searchData.meta.unitExample}`; this.codeHelp.textContent = unitExample(s.searchData); }
  }

  /** Năm sinh đã nhập đủ và hợp lệ, hoặc null. */
  _year() { const y = +this.ans.year; return this.ans.year.length === 4 && y >= 1920 && y <= new Date().getFullYear() ? y : null; }
  _has() { const a = this.ans, g = this._age(); return !!(a.type || a.wishes.size || a.floor || a.dirs.size || g?.dirs.size || g?.digits.size); }
  /** Cung, mệnh theo năm sinh, kèm các hướng và số cuối tầng hợp tuổi còn đang chọn; null khi chưa có năm sinh hợp lệ. */
  _age() {
    const y = this._year(), a = this.ans;
    if (!y) return null;
    const k = kua(y, a.male), m = napAm(y);
    const allDirs = k.dirs.slice(0, 4), allDigits = [...m.digits(0), ...m.digits(1)];
    return { k, m, allDirs, allDigits, dirs: new Set(allDirs.filter((d) => !a.offDirs.has(d))), digits: new Set(allDigits.filter((d) => !a.offDigits.has(d))) };
  }
  /** Khung dưới ô năm sinh: hướng và tầng hợp tuổi, mỗi mục là một nút chọn / tắt. */
  _ageUpdate() {
    const g = this._age(), key = g ? `${this.ans.year}${this.ans.male}` : '';
    this.ageBox.hidden = !g;
    if (key !== this.ageKey) {
      this.ageKey = key; this.ageChips = []; this.ageBox.replaceChildren();
      if (g) {
        const top = Math.max(...this.data.towers.filter(searchable).map((t) => t.levels));
        const row = (label, items, off) => {
          const head = el('div', 'ez-agehead'), all = btn('ez-link'), chips = el('div', 'ez-chips');
          head.append(el('span', 'ez-lab', label), all);
          all.addEventListener('click', () => { if (items.some((o) => !off().has(o.v))) for (const o of items) off().add(o.v); else off().clear(); this._update(); });
          this.ageChips.push(() => { all.textContent = items.some((o) => !off().has(o.v)) ? 'Tắt hết' : 'Chọn hết'; });
          for (const o of items) {
            const b = btn('ez-chip'); b.title = 'Bấm để chọn hoặc tắt';
            b.append(el('b', null, o.t), el('small', null, o.s));
            b.addEventListener('click', () => { if (!off().delete(o.v)) off().add(o.v); this._update(); });
            this.ageChips.push(() => { const v = !off().has(o.v); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
            chips.append(b);
          }
          this.ageBox.append(head, chips);
        };
        this.ageBox.append(el('p', 'ez-agesum', `Tuổi ${g.m.canChi}, mệnh ${g.m.hanh}, cung ${g.k.name}. Các mục đang sáng được dùng để tìm, bấm vào để tắt hoặc chọn lại.`));
        row('Hướng ban công hợp tuổi', g.allDirs.map((d, i) => ({ v: d, t: DIR_NAMES[d], s: `${KUA_LABELS[i]} – ${KUA_MEAN[i]}` })), () => this.ans.offDirs);
        row('Tầng hợp tuổi', g.allDigits.map((d) => {
          const list = []; for (let n = d; n <= top; n += 10) if (n >= 2) list.push(n);
          return { v: d, t: `Số cuối ${d}`, s: `tầng ${list.join(', ')}` };
        }), () => this.ans.offDigits);
      }
    }
    for (const f of this.ageChips) f();
  }

  /** Yêu cầu đổi: tính lại, vẽ lại danh sách và tô lại bản đồ. */
  _update() {
    if (!this.built) return;
    for (const [b, on] of this.chips) { const v = on(); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); }
    this._ageUpdate();
    const bad = this.ans.year.length === 4 && !this._year();
    this.yearErr.hidden = !bad;
    if (bad) this.yearErr.textContent = 'Năm sinh chưa đúng. Xin nhập 4 chữ số, ví dụ 1965.';
    this.clearBtn.hidden = !this._has() && !this.ans.year;
    this.shown = PAGE; this.selId = null; this.extra = null;
    if (this.active && !this.viewing) this.map.clear();
    this.found = this.profiles ? this._search() : null;
    // tòa chưa mở bán xếp cuối: vẫn xem được nhưng chưa mua được
    this.sortedFor = this.scope.focus;
    if (this.found) this.found.list = this._perTower(this.found.res).sort((p, q) => !!p.tower.planned - !!q.tower.planned || this._far(p.tower) - this._far(q.tower));
    this._render();
    this._paint();
  }

  /** Tìm ở cả hai khu: tòa của khu đang xem xếp trước, để các số gợi ý đầu tiên nằm ngay trước mắt trên bản đồ. */
  _far(t) { return this.scope.parts && this.scope.both && t.khu && t.khu !== this.scope.focus ? 1 : 0; }
  /** Người dùng bấm nút khu trên bản đồ chung: xếp lại gợi ý theo khu đó. */
  areaPicked() { if (this.active && this.built) this._update(); }

  // ---------- Tìm ----------
  _criteria(keep) {
    const a = this.ans, g = this._age(), band = FLOORS.find((f) => f.v === a.floor);
    return {
      dirs: new Set(keep.has('dirs') ? a.dirs : []), types: new Set(a.type ? [a.type] : []), group: '', area: this.scope.only,
      fMin: keep.has('floor') && band ? band.min : null, fMax: keep.has('floor') && band ? band.max : null,
      water: keep.has('water'), green: keep.has('green'), open: keep.has('open'),
      sun: keep.has('cool') ? 'noWest' : '', quiet: keep.has('quiet') ? 120 : 0,
      kua: g?.k ?? null, kuaDirs: keep.has('kua') ? g.dirs : null, menh: g?.m ?? null, digits: keep.has('menh') ? g.digits : null,
    };
  }
  /** Tìm với đủ yêu cầu; không ra thì bỏ dần số yêu cầu ít nhất có thể. Cùng số yêu cầu phải bỏ thì ưu tiên giữ
   *  hướng ban công (người mua thường chắc về hướng hơn các mong muốn khác), rồi chọn cách cho nhiều lựa chọn nhất. */
  _search() {
    const a = this.ans, g = this._age(), wishes = [...a.wishes];
    if (a.floor) wishes.push('floor');
    if (g?.dirs.size) wishes.push('kua');
    if (g?.digits.size) wishes.push('menh');
    if (a.dirs.size) wishes.push('dirs');
    const n = wishes.length;
    for (let drop = 0; drop <= n; drop++) {
      let best = null;
      for (let mask = 0; mask < 1 << n; mask++) {
        let bits = 0; for (let i = 0; i < n; i++) if (mask >> i & 1) bits++;
        if (bits !== drop) continue;
        const keep = new Set(wishes.filter((_, i) => !(mask >> i & 1))), c = this._criteria(keep), res = search(this.data, this.profiles, c);
        if (!res.length) continue;
        const keepDirs = keep.has('dirs');
        if (!best || (keepDirs !== best.keepDirs ? keepDirs : res.length > best.res.length)) best = { res, c, keepDirs, dropped: wishes.filter((w) => !keep.has(w)) };
      }
      if (best) return best;
    }
    return { res: [], c: this._criteria(new Set()), dropped: wishes };
  }
  /** Mỗi tòa một thẻ – mặt tốt nhất của tòa – để số trên bản đồ và số trên thẻ khớp một – một. */
  _perTower(res) { const seen = new Set(); return res.filter((r) => !seen.has(r.tower.id) && seen.add(r.tower.id)); }
  /** Mặt tốt nhất của một tòa bất kỳ (khi người dùng bấm vào tòa không nằm trong gợi ý). */
  _bestOf(t) {
    if (!searchable(t)) return { tower: t, msg: `Đây không phải tòa chung cư trong khu ${this.data.meta.short} nên chưa có thông tin căn hộ.` };
    // thử lần lượt: đủ loại căn + hướng → bỏ hướng → bỏ loại căn → bỏ cả hai; nói rõ đã bỏ gì
    const a = this.ans, typeName = a.type && TYPES.find((x) => x.v === a.type).name, dirName = [...a.dirs].sort().map((v) => DIR_NAMES[v]).join(', ');
    let c, res = [], note = '';
    for (const [keepType, keepDirs] of [[true, true], [true, false], [false, true], [false, false]]) {
      if ((!keepType && !a.type) || (!keepDirs && !a.dirs.size)) continue; // trùng với lần thử trước
      c = this._criteria(new Set(keepDirs ? ['dirs'] : []));
      if (!keepType) c.types = new Set();
      c.area = null; // tòa vừa bấm có thể thuộc khu bên cạnh
      res = search(this.data, this.profiles, c).filter((r) => r.tower === t);
      if (!res.length) continue;
      const notes = [];
      if (!keepType) notes.push(`Chưa thấy căn ${typeName} ở tòa này (hoặc tòa chưa có mặt bằng để biết).`);
      if (!keepDirs) notes.push(a.type && keepType ? `Ở tòa này không có căn ${typeName} quay hướng ${dirName}.` : `Tòa này không có mặt ban công hướng ${dirName}.`);
      note = notes.join(' ');
      break;
    }
    return res.length ? { tower: t, r: res[0], c, note } : { tower: t, msg: 'Chưa có đủ dữ liệu về tòa này.' };
  }

  // ---------- Danh sách gợi ý ----------
  _progress(k) { const p = this.resBox?.querySelector('.ez-wait b'); if (p) p.textContent = `${Math.round(k * 100)}%`; }

  _render() {
    const box = this.resBox, f = this.found;
    if (!f) {
      const w = el('div', 'ez-wait'); w.append(el('span', 'ez-spin'), el('p', null, 'Đang xem xét từng tòa…'), el('b', null, ''));
      box.replaceChildren(w);
      return;
    }
    const has = this._has(), kids = [];
    kids.push(el('h2', null, !f.list.length ? 'Chưa tìm được tòa phù hợp' : !has ? 'Gợi ý nổi bật' : `Có ${f.list.length} tòa ${f.dropped.length ? 'gần đúng' : 'phù hợp'}`));
    if (f.list.length) kids.push(el('p', 'ez-sum', (has ? '' : 'Chưa chọn yêu cầu nào: đây là các tòa có tầm nhìn đẹp và yên tĩnh nhất. ') + 'Số ở mỗi thẻ ứng với số trên bản đồ.' + (this.scope.parts && this.scope.both ? ` Tòa ở ${this.scope.part(this.sortedFor).short} xếp trước, sau đó tới khu bên cạnh.` : '')));
    if (f.dropped.length && f.list.length) {
      const miss = f.dropped.map((d) => (d === 'floor' ? FLOORS.find((x) => x.v === this.ans.floor).name : d === 'kua' ? 'hướng hợp tuổi' : d === 'menh' ? 'tầng hợp tuổi' : d === 'dirs' ? 'hướng ban công đã chọn' : WISHES.find((w) => w.v === d).miss));
      kids.push(el('p', 'ez-warn', `Không có căn nào đạt đủ mọi yêu cầu. Các tòa dưới đây gần đúng nhất, chưa đạt: ${miss.join(', ')}.`));
    }
    if (!f.list.length) kids.push(el('p', 'ez-warn', 'Chưa có dữ liệu mặt bằng cho loại căn này. Xin chọn loại căn khác.'));
    if (this.extra) kids.push(this._extraCard(this.extra));
    const list = el('ol', 'ez-cards');
    f.list.slice(0, this.shown).forEach((r, i) => list.append(this._card(r, i + 1, f.c)));
    kids.push(list);
    if (this.shown < f.list.length) {
      const more = btn('ez-btn ez-more', `Xem thêm ${Math.min(PAGE, f.list.length - this.shown)} tòa`);
      more.addEventListener('click', () => { this.shown += PAGE; this._render(); this._paint(); });
      kids.push(more);
    }
    const notes = ['Gợi ý được tính từ bản đồ và mặt bằng tầng đã công bố. Trang chưa có giá bán và chưa biết căn nào còn, căn nào đã có chủ.'];
    if (this.ans.type && f.res.noUnitData) notes.push(`${f.res.noUnitData} tòa chưa có mặt bằng nên chưa xét được loại căn.`);
    if (f.c.kua) notes.push('Hướng hợp tuổi tính theo Bát trạch, tầng hợp tuổi theo ngũ hành của năm sinh, chỉ để tham khảo.');
    kids.push(el('p', 'ez-foot', notes.join(' ')));
    box.replaceChildren(...kids);
  }

  /** Các điều đáng biết về một kết quả, bằng lời thường: ok = điểm tốt, warn = điểm cần cân nhắc. */
  _facts(r, c) {
    const m = r.m, want = this.ans.wishes, out = [], add = (kind, text) => out.push({ kind, text });
    if (this.ans.dirs.size && !this.ans.dirs.has(sectorOf(r.deg))) add('warn', `Ban công hướng ${r.name}, không đúng hướng đã chọn`);
    if (c.kua) add(r.kuaRank < 4 ? 'ok' : 'warn', r.kuaRank < 4 ? `Hướng hợp tuổi (${KUA_LABELS[r.kuaRank]})` : `Hướng chưa hợp tuổi (${KUA_LABELS[r.kuaRank]})`);
    if (m.water >= 0.3) add('ok', 'Nhìn ra hồ'); else if (m.water >= 0.1) add('ok', 'Thấy một phần mặt hồ'); else if (want.has('water')) add('warn', 'Không nhìn thấy hồ');
    if (m.green >= 0.3) add('ok', 'Nhìn ra công viên, cây xanh'); else if (want.has('green')) add('warn', 'Ít cây xanh trước mặt');
    if (m.open >= OPEN_CAP - 1) add('ok', 'Phía trước rất thoáng, không có nhà nào chắn');
    else if (m.open >= 150) add('ok', `Phía trước thoáng, nhà đối diện cách khoảng ${round10(m.open)} m`);
    else add(want.has('open') ? 'warn' : 'info', `Nhà đối diện cách khoảng ${round10(m.open)} m`);
    if (m.quiet >= 120) add('ok', `Yên tĩnh, cách đường lớn khoảng ${round10(m.roadDist)} m`);
    else add(want.has('quiet') ? 'warn' : 'info', `Cách đường lớn khoảng ${round10(m.roadDist)} m`);
    if (m.sunSummerPM >= 2) add('warn', `Buổi chiều mùa hè nắng chiếu vào khoảng ${Math.round(m.sunSummerPM)} tiếng`);
    else if (m.sunSummerPM <= 1) add('ok', 'Buổi chiều mùa hè không bị nắng chiếu vào');
    if (c.digits) add('ok', 'Các tầng ghi ở trên đều hợp tuổi');
    else if (r.goodFloors?.length) add('ok', `Tầng hợp tuổi: ${r.goodFloors.slice(0, 10).join(', ')}${r.goodFloors.length > 10 ? '…' : ''}`);
    else if (r.goodFloors) add('warn', 'Không có tầng hợp tuổi trong các tầng này');
    return out;
  }

  _head(t, no) {
    const head = el('div', 'ez-card-head');
    const dot = el('span', 'dot'); dot.style.setProperty('--c', GROUP_COLOR[t.group] || '#888');
    const grp = el('span', 'ez-grp'); grp.append(dot, t.group + (t.khu ? ` · ${this.scope.part(t.khu).short}` : '') + (t.planned ? ` · ${t.planned === true ? 'chưa mở bán' : t.planned}` : t.underConstruction ? ' · đang xây' : ''));
    head.append(el('span', 'ez-no', no), el('h3', null, towerTitle(t)), grp);
    return head;
  }
  _card(r, no, c, lead = null) {
    const t = r.tower, li = el('li', 'ez-card' + (this.selId === t.id ? ' sel' : ''));
    li.dataset.id = t.id;
    li.append(this._head(t, no));
    if (lead) li.append(el('p', 'ez-lead', lead));
    const lo = r.floors[0], hi = r.floors[r.floors.length - 1];
    const where = el('p', 'ez-where'); where.append(el('b', null, lo === hi ? `Tầng ${lo}` : c.digits ? `Tầng ${r.floors.join(', ')}` : `Tầng ${lo} đến ${hi}`), ` · ban công hướng ${r.name}`);
    li.append(where);
    const near = nearAmenities(this.data.amenities || [], t, true);
    if (near.length) { // tiện ích gần nhất mỗi nhóm, đường chim bay
      const p = el('p', 'ez-near'); p.append(el('b', null, 'Gần tòa:'));
      for (const { a, d } of near) { const sp = el('span', null, `${AMEN[a.c].icon} ${AMEN[a.c].name.toLowerCase()} ${fmtDist(d)}`); sp.title = a.n; p.append(sp); }
      li.append(p);
    }
    if (r.units) {
      const by = new Map();
      for (const u of r.units) (by.get(u.type) || by.set(u.type, []).get(u.type)).push(u);
      const num = (u) => parseInt(u.code, 10) || 0;
      for (const [type, us] of by) {
        us.sort((a, b) => num(a) - num(b) || a.code.localeCompare(b.code));
        const a = us.map((u) => u.area).filter((v) => v != null), amin = Math.min(...a), amax = Math.max(...a);
        const p = el('p', 'ez-unit'); p.append(el('b', null, plainType(type)), ` · căn số ${us.map((u) => u.code).join(', ')}${a.length ? ` · rộng ${amin === amax ? fmt1(amin) : `${fmt1(amin)} đến ${fmt1(amax)}`} m²` : ''}`);
        li.append(p);
      }
    }
    const ul = el('ul', 'ez-facts');
    for (const x of this._facts(r, c)) { const it = el('li', x.kind); it.append(el('i', null, x.kind === 'ok' ? '✓' : x.kind === 'warn' ? '!' : '•'), el('span', null, x.text)); ul.append(it); }
    li.append(ul);
    const acts = el('div', 'ez-acts');
    const view = btn('ez-btn primary', `Xem cảnh nhìn từ tầng ${r.viewFloor}`);
    view.addEventListener('click', (e) => { e.stopPropagation(); this.enterView(r); });
    acts.append(view);
    if (this.hasPlan(t)) { const plan = btn('ez-btn', 'Sơ đồ tầng'); plan.addEventListener('click', (e) => { e.stopPropagation(); this.openPlan(t, r.viewFloor); }); acts.append(plan); }
    const where2 = btn('ez-btn', 'Chỉ trên bản đồ');
    where2.addEventListener('click', (e) => { e.stopPropagation(); this._select(t, true, r.deg); });
    acts.append(where2);
    li.append(acts);
    li.addEventListener('click', () => this._select(t, false, r.deg));
    return li;
  }
  /** Thẻ cho tòa vừa bấm trên bản đồ mà không nằm trong danh sách gợi ý. */
  _extraCard(x) {
    const wrap = el('ol', 'ez-cards ez-extra');
    if (x.r) {
      const lead = 'Tòa vừa bấm trên bản đồ' + (this._has() ? ', không nằm trong các gợi ý. ' : '. ') + (x.note || '');
      wrap.append(this._card(x.r, '📍', x.c, lead.trim()));
    } else {
      const li = el('li', 'ez-card sel'); li.dataset.id = x.tower.id;
      li.append(this._head(x.tower, '📍'), el('p', 'ez-lead', x.msg));
      wrap.append(li);
    }
    return wrap;
  }

  // ---------- Bản đồ ----------
  /** Tô sáng mọi mặt tòa phù hợp (chỉ khi có yêu cầu) và ghim số cho các thẻ đang hiện. */
  _paint() {
    if (!this.active) return;
    const f = this.found;
    if (!f || !this._has()) this.world.setFilter(null);
    else {
      const m = new Map();
      for (const r of f.res) (m.get(r.tower.id) || m.set(r.tower.id, []).get(r.tower.id)).push({ edges: r.facade.edges, f0: r.floors[0], f1: r.floors[r.floors.length - 1] });
      this.world.setFilter(m);
    }
    this._ranks(f ? f.list.slice(0, this.shown) : []);
  }
  _ranks(list) {
    const rank = new Map(list.map((r, i) => [r.tower.id, i + 1]));
    for (const e of this.world.towers) {
      const n = rank.get(e.info.id), lab = e.label.element;
      if (n) { lab.dataset.rank = n; lab.firstChild.dataset.rank = n; } else { delete lab.dataset.rank; delete lab.firstChild.dataset.rank; }
    }
    this.map.refresh();
  }

  /** Người dùng bấm vào một tòa (hoặc ghim số) trên bản đồ; t = null khi bấm ra ngoài. */
  pickTower(t) {
    if (!t) { if (this.selId) { this.selId = null; this.extra = null; this.map.clear(); this._render(); } return; }
    if (!this.found) return;
    const idx = this.found.list.findIndex((r) => r.tower === t);
    if (idx >= 0) { this.extra = null; if (idx >= this.shown) this.shown = Math.ceil((idx + 1) / PAGE) * PAGE; } else this.extra = this._bestOf(t);
    this.selId = t.id;
    this._render(); this._paint();
    if (this.root.classList.contains('folded')) this.fold(false);
    this.map.focus(t, idx >= 0 ? this.found.list[idx].deg : this.extra.r?.deg);
    this.resBox.querySelector(`.ez-card[data-id="${CSS.escape(t.id)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  /** Chọn một thẻ: bay tới tòa đó trên bản đồ. */
  _select(t, showMap, deg = null) {
    this.selId = t.id;
    for (const c of this.resBox.querySelectorAll('.ez-card')) c.classList.toggle('sel', c.dataset.id === t.id);
    this.map.focus(t, deg);
    if (showMap && window.matchMedia(NARROW).matches) this.fold(true); // điện thoại: nhường chỗ cho bản đồ
  }

  // ---------- Xem cảnh ----------
  enterView(r) {
    this.beginView(r.tower.id);
    this.viewResult(r);
  }
  /** Nhường màn hình cho màn xem cảnh (cũng dùng khi mở một link cảnh nhìn được chia sẻ). */
  beginView(id = null) {
    this.selId = id; this.viewing = true;
    this.root.hidden = true; this.mapUi.hidden = true;
    this.layout();
  }
  /** Gọi sau khi đã thoát chế độ xem cảnh: trở về bản đồ và danh sách gợi ý. */
  onViewExit() {
    if (!this.active || !this.viewing) return;
    this.viewing = false;
    this.root.hidden = false; this.mapUi.hidden = false;
    for (const c of this.resBox.querySelectorAll('.ez-card')) c.classList.toggle('sel', c.dataset.id === this.selId);
    this.layout();
  }
}
