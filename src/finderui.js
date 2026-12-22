// Bảng "Tìm theo tiêu chí" trong thanh bên: nhập tiêu chí → danh sách mặt tòa / dải tầng phù hợp + tô sáng trên bản đồ.
import { buildProfiles, search, kua, napAm, KUA_LABELS, FLOOR_REL, SUN_OPTS, QUIET_OPTS, searchable, OPEN_CAP, COMPASS, COMPASS_SHORT } from './finder.js';
import { GROUP_ORDER, GROUP_COLOR } from './world.js';
import { UNIT_TYPES, UNIT_TYPE_TITLE } from './units.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmt1 = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const MAX_ROWS = 80;

export class Finder {
  constructor({ data, world, root, onPick, onChange, scope = () => null }) { // scope() = khoá khu đang giới hạn tìm kiếm (bản đồ chung), null = mọi khu
    Object.assign(this, { data, world, root, onPick, onChange, scope });
    this.active = false; this.profiles = null; this.results = []; this.current = null;
    const opts = (o) => Object.entries(o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    const groups = GROUP_ORDER.filter((g) => data.towers.some((t) => searchable(t) && t.group === g));
    root.innerHTML = `
      <details class="f-crit" open>
        <summary>Tiêu chí <span id="f-count"></span><button type="button" id="f-clear" hidden>Xoá hết</button></summary>
        <div class="f-field"><span class="f-lab">Hướng ban công / mặt thoáng</span><div id="f-dirs" class="f-chips"></div></div>
        <div class="f-field"><span class="f-lab">Loại căn</span><div id="f-types" class="f-chips">${UNIT_TYPES.map((u) => `<button type="button" data-type="${u}" title="${UNIT_TYPE_TITLE[u]} – theo mặt bằng tầng điển hình của từng tòa">${u === '3PN' ? '3PN+' : u}</button>`).join('')}</div></div>
        <div class="f-field f-inline"><span class="f-lab">Tầng</span><label>từ <input id="f-fmin" type="number" min="1" max="60" inputmode="numeric" placeholder="2" /></label><label>đến <input id="f-fmax" type="number" min="1" max="60" inputmode="numeric" placeholder="cao nhất" /></label></div>
        <div class="f-field"><span class="f-lab">Tầm nhìn</span><div class="f-chips">
          <button type="button" data-k="water" title="Ít nhất 30% góc nhìn phía trước thấy mặt hồ / sông (trong 1,2 km)">Nhìn ra hồ</button>
          <button type="button" data-k="green" title="Ít nhất 30% góc nhìn phía trước thấy công viên, cây xanh (trong 600 m)">Cây xanh</button>
          <button type="button" data-k="open" title="Không có tòa nào chắn ngang tầm mắt trong 150 m phía trước">Thoáng</button>
        </div></div>
        <div class="f-field f-inline"><label class="f-lab" for="f-sun">Nắng</label><select id="f-sun">${opts(SUN_OPTS)}</select></div>
        <div class="f-field f-inline"><label class="f-lab" for="f-quiet">Yên tĩnh</label><select id="f-quiet">${opts(QUIET_OPTS)}</select></div>
        <div class="f-field f-inline"><label class="f-lab" for="f-group">Phân khu</label><select id="f-group"><option value="">Tất cả</option></select></div>
        <div class="f-field"><span class="f-lab">Phong thủy theo tuổi</span>
          <div class="f-inline"><label>Năm sinh <input id="f-year" type="number" min="1900" max="2100" inputmode="numeric" placeholder="âm lịch" /></label>
          <select id="f-gender" aria-label="Giới tính"><option value="m">Nam</option><option value="f">Nữ</option></select></div>
          <p id="f-kua" class="f-note" hidden></p>
          <label class="f-check" id="f-kua-wrap" hidden><input type="checkbox" id="f-kua-only" checked /> Chỉ lấy hướng hợp tuổi</label>
          <p id="f-menh" class="f-note" hidden></p>
          <label class="f-check" id="f-menh-wrap" hidden><input type="checkbox" id="f-menh-only" /> Chỉ lấy tầng hợp tuổi</label>
        </div>
      </details>
      <p id="f-status" class="f-note"></p>
      <ol id="f-results"></ol>`;
    // khu chưa có dữ liệu căn hộ: ẩn ô lọc loại căn (lọc sẽ không ra kết quả nào)
    if (!data.towers.some((t) => t.units)) root.querySelector('#f-types').closest('.f-field').style.display = 'none';
    const $ = (s) => root.querySelector(s);
    this.$ = $;
    this.groups = groups; this._groupOptions();
    const dirBox = $('#f-dirs');
    COMPASS_SHORT.forEach((s, i) => { const b = el('button', null, s); b.type = 'button'; b.dataset.dir = i; b.title = COMPASS[i]; dirBox.append(b); });
    root.querySelectorAll('.f-chips button').forEach((b) => b.addEventListener('click', () => { b.classList.toggle('on'); this.run(); }));
    root.querySelectorAll('input, select').forEach((i) => i.addEventListener('input', () => this.run()));
    $('#f-clear').addEventListener('click', (e) => { e.preventDefault(); this.clear(); });
  }

  /** Các phân khu chọn được: chỉ của khu đang tìm. */
  _groupOptions() {
    const sel = this.$('#f-group'), was = sel.value, area = this.scope();
    const list = this.groups.filter((g) => !area || this.data.towers.some((t) => t.group === g && t.khu === area));
    sel.replaceChildren(new Option('Tất cả', ''), ...list.map((g) => new Option(g, g)));
    sel.value = list.includes(was) ? was : '';
  }
  /** Đổi khu tìm kiếm (một khu / cả hai khu). */
  scopeChanged() { this._groupOptions(); this.run(); }

  clear() {
    this.root.querySelectorAll('.f-chips button.on').forEach((b) => b.classList.remove('on'));
    this.root.querySelectorAll('input[type=number]').forEach((i) => (i.value = ''));
    this.root.querySelectorAll('select').forEach((s) => (s.selectedIndex = 0));
    this.$('#f-kua-only').checked = true; this.$('#f-menh-only').checked = false;
    this.run();
  }

  /** Hồ sơ tầm nhìn của mọi mặt tòa: chỉ tính một lần, dùng chung cho thẻ này và chế độ dễ dùng. */
  ensureProfiles(onProgress) {
    if (onProgress) (this._listeners ||= []).push(onProgress);
    return (this._building ||= buildProfiles(this.data, (k) => this._listeners?.forEach((fn) => fn(k))).then((p) => (this.profiles = p)));
  }

  /** Bật / tắt khi đổi thẻ; tắt thì bỏ tô sáng trên bản đồ. */
  async setActive(on) {
    this.active = on;
    if (!on) { this.world.setFilter(null); this.onChange?.(); return; }
    if (!this.profiles) {
      this.$('#f-status').textContent = 'Đang tính tầm nhìn cho từng mặt tòa…';
      await this.ensureProfiles((k) => { this.$('#f-status').textContent = `Đang tính tầm nhìn cho từng mặt tòa… ${Math.round(k * 100)}%`; });
    }
    if (this.active) this.run();
  }

  criteria() {
    const $ = this.$, num = (s) => { const v = parseInt($(s).value, 10); return Number.isFinite(v) ? v : null; };
    const on = (k) => !!this.root.querySelector(`.f-chips button[data-k="${k}"].on`);
    const year = num('#f-year'), k = year ? kua(year, $('#f-gender').value === 'm') : null;
    return {
      dirs: new Set([...this.root.querySelectorAll('#f-dirs button.on')].map((b) => +b.dataset.dir)),
      types: new Set([...this.root.querySelectorAll('#f-types button.on')].map((b) => b.dataset.type)),
      fMin: num('#f-fmin'), fMax: num('#f-fmax'), water: on('water'), green: on('green'), open: on('open'),
      sun: $('#f-sun').value, quiet: +$('#f-quiet').value, group: $('#f-group').value, area: this.scope(), kua: k, kuaOnly: $('#f-kua-only').checked,
      menh: year ? napAm(year) : null, menhOnly: $('#f-menh-only').checked,
    };
  }

  run() {
    if (!this.profiles || !this.active) return;
    const c = this.criteria(), $ = this.$;
    // thông tin cung mệnh
    $('#f-kua').hidden = $('#f-kua-wrap').hidden = !c.kua;
    if (c.kua) {
      $('#f-kua').textContent = `Cung ${c.kua.name} (${c.kua.group}) – hợp: ${c.kua.dirs.slice(0, 4).map((d, i) => `${COMPASS_SHORT[d]} ${KUA_LABELS[i]}`).join(', ')}.`;
      $('#f-kua').title = 'Tính theo hướng ban công / mặt thoáng của căn. Năm sinh theo âm lịch: sinh trước Tết thì lấy năm trước.';
    }
    // mệnh ngũ hành và các tầng hợp
    $('#f-menh').hidden = $('#f-menh-wrap').hidden = !c.menh;
    if (c.menh) {
      const mh = c.menh, d = (r) => mh.digits(r).join(', ');
      $('#f-menh').textContent = `Mệnh ${mh.hanh} (${mh.name}, ${mh.canChi}) – tầng hợp: số cuối ${d(0)} (${mh.sinh} sinh ${mh.hanh}) và ${d(1)} (cùng hành); kỵ số cuối ${d(4)} (${mh.khac} khắc ${mh.hanh}).`;
      $('#f-menh').title = 'Mệnh lấy theo nạp âm của năm sinh âm lịch. Hành của tầng lấy theo chữ số cuối: 1-6 Thủy, 2-7 Hỏa, 3-8 Mộc, 4-9 Kim, 5-0 Thổ. Số tầng là số thứ tự thật của tầng; tòa nào ghi 12A thay cho 13 thì số trên hợp đồng có thể khác.';
    }
    const nCrit = (c.dirs.size ? 1 : 0) + (c.types.size ? 1 : 0) + (c.fMin || c.fMax ? 1 : 0) + c.water + c.green + c.open + (c.sun ? 1 : 0) + (c.quiet ? 1 : 0) + (c.group ? 1 : 0) + (c.kua && c.kuaOnly ? 1 : 0) + (c.menh && c.menhOnly ? 1 : 0);
    $('#f-count').textContent = nCrit ? `· đang bật ${nCrit}` : '';
    $('#f-clear').hidden = !nCrit;
    this.results = search(this.data, this.profiles, c);
    const towers = new Set(this.results.map((r) => r.tower.id));
    $('#f-status').textContent = !nCrit ? `Chưa chọn tiêu chí – ${this.results.length} mặt tòa của ${towers.size} tòa, xếp theo tầm nhìn và độ yên tĩnh.`
      : this.results.length ? `${this.results.length} mặt tòa ở ${towers.size} tòa phù hợp${this.results.length > MAX_ROWS ? ` (hiện ${MAX_ROWS} kết quả đầu)` : ''}. ${c.types.size ? 'Mã căn và diện tích thông thủy lấy theo mặt bằng tầng điển hình.' : 'Kết quả theo mặt tòa và dải tầng, chưa tới từng căn.'}`
        : 'Không có mặt tòa nào thoả tất cả tiêu chí – thử bớt một tiêu chí.';
    if (c.types.size && this.results.noUnitData) $('#f-status').textContent += ` ${this.results.noUnitData} tòa chưa có mặt bằng nên không xét được loại căn.`;
    this.renderList(c);
    // bản đồ: chỉ tô khi có tiêu chí
    if (!nCrit) this.world.setFilter(null);
    else {
      const m = new Map();
      for (const r of this.results) (m.get(r.tower.id) || m.set(r.tower.id, []).get(r.tower.id)).push({ edges: r.facade.edges, f0: r.floors[0], f1: r.floors[r.floors.length - 1] });
      this.world.setFilter(m);
    }
    this.onChange?.();
  }

  renderList(c) {
    const list = this.$('#f-results');
    list.replaceChildren(...this.results.slice(0, MAX_ROWS).map((r) => {
      const t = r.tower, m = r.m, li = el('li', 'fr');
      li.tabIndex = 0; li.setAttribute('role', 'button');
      const head = el('div', 'fr-head'), dot = el('span', 'dot');
      dot.style.setProperty('--c', GROUP_COLOR[t.group] || '#888');
      const name = el('strong', null, `${t.code && t.code !== '—' ? t.code + (t.alt ? ` (${t.alt})` : '') + (t.dup ? ` ${this.data.meta.parts.find((p) => p.key === t.khu).short}` : '') : t.name} · mặt ${r.short} ${r.deg}°`);
      // nhiều dải rời nhau (ví dụ khi chỉ lấy tầng hợp tuổi) thì ghi gọn, danh sách tầng nằm ở dòng dưới
      const fl = el('span', 'fr-floors', r.ranges.length > 3 ? `${r.floors.length} tầng trong ${r.floors[0]}–${r.floors[r.floors.length - 1]}` : 'Tầng ' + r.ranges.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', '));
      head.append(dot, name, fl);
      const tags = el('div', 'fr-tags');
      const tag = (text, cls) => tags.append(el('span', cls || null, text));
      if (r.kuaRank >= 0) tag(KUA_LABELS[r.kuaRank], r.kuaRank < 4 ? 'good' : 'bad');
      if (m.water >= 0.1) tag(`Hồ ${Math.round(m.water * 100)}%`, 'water');
      if (m.green >= 0.1) tag(`Cây xanh ${Math.round(m.green * 100)}%`, 'green');
      tag(m.open >= OPEN_CAP - 1 ? `Thoáng ${OPEN_CAP} m+` : `Chắn ở ${Math.round(m.open)} m`);
      tag(`Đường lớn ${Math.round(m.roadDist / 10) * 10} m`);
      if (c.sun || m.sunSummerPM >= 2) tag(m.sunSummerPM >= 2 ? `Nắng chiều hè ${fmt1(m.sunSummerPM)} h` : c.sun === 'winter' ? `Nắng đông ${fmt1(m.sunWinter)} h` : c.sun === 'morning' ? `Nắng sáng ${fmt1(m.sunSummerAM)} h` : 'Không nắng chiều hè', m.sunSummerPM >= 2 ? 'bad' : null);
      let menhLine = null;
      if (r.goodFloors) {
        menhLine = el('div', 'fr-menh');
        if (r.goodFloors.length) menhLine.append(el('b', null, `Tầng hợp mệnh ${c.menh.hanh}:`), ' ' + r.goodFloors.join(', '));
        else menhLine.append(`Không có tầng hợp mệnh ${c.menh.hanh} trong dải này`);
        menhLine.title = r.goodFloors.map((n) => `Tầng ${n}: ${FLOOR_REL[c.menh.rank(n)].toLowerCase()}`).join(' · ');
      }
      let unitLine = null;
      if (r.units) {
        // gom theo loại chính xác (2PN, 2PN+1…): mã căn + khoảng diện tích thông thủy
        const by = new Map();
        for (const u of r.units) (by.get(u.type) || by.set(u.type, []).get(u.type)).push(u);
        unitLine = el('div', 'fr-units');
        const ord = (t) => (t.startsWith('Studio') ? '0' : t), num = (u) => parseInt(u.code, 10) || 0;
        for (const [type, us] of [...by].sort((a, b) => ord(a[0]).localeCompare(ord(b[0])))) {
          us.sort((a, b) => num(a) - num(b) || a.code.localeCompare(b.code));
          const a = us.map((u) => u.area).filter((v) => v != null), lo = Math.min(...a), hi = Math.max(...a);
          const s = el('span'); s.append(el('b', null, type), ` căn ${us.map((u) => u.code).join(', ')}${a.length ? ` · ${lo === hi ? fmt1(lo) : `${fmt1(lo)}–${fmt1(hi)}`} m²` : ''}`);
          unitLine.append(s);
        }
      }
      const view = el('button', 'fr-view', 'Xem view');
      view.type = 'button'; view.title = `Vào xem view từ tầng ${r.viewFloor}, mặt ${r.name}${r.standUnit ? `, đứng ở căn ${r.standUnit.code} (${r.standUnit.type})` : ''}`;
      view.addEventListener('click', (e) => { e.stopPropagation(); this.pick(r, li, true); });
      tags.append(view);
      li.title = `${t.name} – mặt hướng ${r.name} (${r.deg}°), số liệu ở tầng ${r.viewFloor}:\nthấy hồ ${Math.round(m.water * 100)}% góc nhìn, cây xanh ${Math.round(m.green * 100)}%, vật chắn ngang tầm mắt cách ${m.open >= OPEN_CAP - 1 ? 'hơn ' + OPEN_CAP : Math.round(m.open)} m\nđường lớn gần nhất${m.roadName ? ` (${m.roadName})` : ''} cách ${Math.round(m.roadDist)} m\nnắng trực tiếp: tháng 6 sáng ${fmt1(m.sunSummerAM)} h, chiều (sau 14h) ${fmt1(m.sunSummerPM)} h; tháng 12 ${fmt1(m.sunWinter)} h`;
      li.append(head, ...(unitLine ? [unitLine] : []), ...(menhLine ? [menhLine] : []), tags);
      li.addEventListener('click', () => this.pick(r, li, false));
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.pick(r, li, false); } });
      return li;
    }));
  }

  pick(r, li, view) {
    this.root.querySelectorAll('.fr.sel').forEach((x) => x.classList.remove('sel'));
    li.classList.add('sel');
    this.onPick(r, view);
  }
}
