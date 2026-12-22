// Sơ đồ tầng trong chế độ xem view: đường viền tòa đặt chồng lên ảnh mặt bằng công bố.
// Bấm vào một căn (hay mép tòa) để đứng ở mặt ngoài của căn đó và nhìn ra.
// Ảnh mặt bằng mỗi nơi vẽ một kiểu (tỉ lệ, góc xoay, lề), nên mỗi ảnh cần một bộ thông số "căn":
//   { s: tỉ lệ (bề ngang ảnh / mét), rot: góc xoay (độ, hướng Bắc của ảnh lệch khỏi phía trên theo chiều kim đồng hồ),
//     x, y: vị trí tâm tòa trong ảnh (theo bề ngang ảnh) }
// Thông số lấy từ data/floorplans.json (đã căn sẵn) hoặc từ lần căn tay lưu trong localStorage.
import { ringsAt } from './geo.js';
import { setPlanSrc, planFallback } from './planimg.js';

const RAD = Math.PI / 180, W = 1000, LS_KEY = 'ocp1.planCal';
const $ = (s) => document.querySelector(s);
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

export class PlanPicker {
  /** anchor: nút bật/tắt bảng – bảng phóng ra từ nút và thu về nút đó. */
  constructor({ fv, planFor, openImage, anchor = null }) {
    Object.assign(this, { fv, planFor, openImage, anchor });
    this._closing = false; this._anim = null;
    this.el = $('#picker'); this.stage = $('#pk-stage'); this.world = $('#pk-world'); this.img = $('#pk-img'); this.svg = $('#pk-svg');
    this.view = { k: 1, x: 0, y: 0 }; this.H = W; this.cal = null; this.calSource = 'none'; this.align = false; this.key = null; this.plan = null; this.tower = null;
    try { this.store = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch { this.store = {}; }
    this.gOutline = svgEl('g');
    this.cone = svgEl('path', { class: 'pk-cone' });
    this.dot = svgEl('circle', { class: 'pk-dot' });
    this.north = svgEl('g', { class: 'pk-north' });
    const nt = svgEl('text', { y: -30 }); nt.textContent = 'B';
    this.north.append(svgEl('circle', { r: 30 }), svgEl('path', { d: 'M0-24 8 8 0 3-8 8Z' }), nt);
    this.svg.append(this.gOutline, this.cone, this.dot, this.north);
    this.img.addEventListener('load', () => {
      if (!this.img.naturalWidth) return;
      this.H = (W * this.img.naturalHeight) / this.img.naturalWidth;
      if (this.calSource === 'auto') this.cal = this._autoCal(true);
      this._layout(true);
    });
    this.img.addEventListener('error', () => { if (planFallback(this.img)) return; this.img.hidden = true; this.H = W; this.cal = this._autoCal(false); this.calSource = 'none'; this._layout(true); });
    this._bind();
    // khung tiêu đề cao thấp tùy độ dài tên và lời nhắc: bảng luôn bắt đầu ngay dưới nó
    const head = document.querySelector('.fv-top');
    if (head) new ResizeObserver(() => { if (head.offsetHeight) this.el.style.setProperty('--pk-top', `${Math.max(112, head.offsetTop + head.offsetHeight + 8)}px`); }).observe(head);
  }

  get open() { return !this.el.hidden && !this._closing; }
  show() {
    const fresh = this.el.hidden || this._closing;
    this._stopFly(); this.el.hidden = false; this.key = null; this.sync();
    if (fresh) this._fly(true);
    this._markAnchor();
  }
  /** instant: đóng ngay, không chạy hiệu ứng (khi thoát chế độ xem view). */
  close(instant = false) {
    if (this.el.hidden) return;
    this._setAlign(false);
    if (instant) { this._stopFly(); this.el.hidden = true; this._markAnchor(); return; }
    if (this._closing) return;
    this._closing = true; this.el.classList.add('closing'); this._markAnchor();
    this._fly(false, () => {
      this._stopFly(); this.el.hidden = true;
      const a = this.anchor;
      if (a) { a.classList.remove('ping'); void a.offsetWidth; a.classList.add('ping'); a.addEventListener('animationend', () => a.classList.remove('ping'), { once: true }); }
    });
  }
  toggle() { if (this.open) this.close(); else this.show(); }

  _markAnchor() { if (this.anchor) this.anchor.classList.toggle('on', this.open); } // nút sáng khi bảng đang mở, kể cả khi đóng bằng ✕
  _stopFly() {
    const an = this._anim; this._anim = null; clearTimeout(this._flyTimer);
    if (an) an.cancel();
    this._closing = false; this.el.classList.remove('closing');
  }
  /** Phóng bảng ra từ nút (opening) hoặc thu bảng về nút; done gọi khi chạy xong (hoặc ngay nếu không chạy được hiệu ứng). */
  _fly(opening, done) {
    const a = this.anchor, el = this.el;
    const pr = el.getBoundingClientRect(), br = a ? a.getBoundingClientRect() : null;
    if (!br || !br.width || !pr.width || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (done) done(); return; }
    const k = Math.max(0.06, Math.min(br.width / pr.width, br.height / pr.height) * 1.6);
    const dx = br.left + br.width / 2 - (pr.left + pr.width / 2), dy = br.top + br.height / 2 - (pr.top + pr.height / 2);
    const small = { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${k.toFixed(3)})`, opacity: 0.15 }, full = { transform: 'translate(0, 0) scale(1)', opacity: 1 };
    const dur = opening ? 280 : 220;
    const an = el.animate(opening ? [small, full] : [full, small], { duration: dur, easing: opening ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.5, 0, 0.9, 0.4)', fill: opening ? 'none' : 'forwards' });
    this._anim = an;
    // mở: hết giờ mà hiệu ứng chưa xong (thẻ đang ẩn) thì huỷ để bảng hiện đủ cỡ ngay
    const end = () => { if (this._anim !== an) return; clearTimeout(this._flyTimer); if (done) done(); else { this._anim = null; if (an.playState !== 'finished') an.cancel(); } };
    an.addEventListener('finish', end);
    this._flyTimer = setTimeout(end, dur + 150); // phòng khi trình duyệt không bắn sự kiện finish (thẻ đang ẩn)
  }

  /** Gọi mỗi khi chế độ xem view đổi tầng / chỗ đứng / góc nhìn. */
  sync() {
    if (!this.open || !this.fv.active) return;
    const t = this.fv.tower, plan = this.planFor(t, this.fv.floor), key = `${t.id}|${plan ? plan.url : ''}`;
    if (key !== this.key) { this.key = key; this.tower = t; this.plan = plan; this._load(); }
    $('#pk-title').textContent = `Tầng ${this.fv.floor} · ${plan ? (plan.set ? `mặt bằng tầng ${plan.label}` : 'mặt bằng điển hình') : 'chưa có dữ liệu mặt bằng tầng này'}`;
    this._draw();
  }

  _load() {
    const t = this.tower, p = this.plan;
    this._setAlign(false);
    $('#pk-align').hidden = !p; $('#pk-zoom').hidden = !p;
    if (p) {
      this.img.hidden = false;
      if (this.img.dataset.planUrl !== p.url || !this.img.getAttribute('src')) { this.H = W * 0.7; setPlanSrc(this.img, p.url); }
      else if (this.img.naturalWidth) this.H = (W * this.img.naturalHeight) / this.img.naturalWidth;
    } else { this.img.hidden = true; this.img.removeAttribute('src'); delete this.img.dataset.planUrl; this.H = W; }
    const saved = p && (this.store[p.url] || p.cal || this.store['t:' + t.id] || t.planCal);
    if (saved) { this.cal = { ...saved }; this.calSource = 'saved'; }
    else { this.cal = this._autoCal(!!p); this.calSource = p ? 'auto' : 'none'; }
    this._layout(true);
  }

  /** Thông số phỏng đoán: không có ảnh thì Bắc ở trên; có ảnh thì xoay cho mặt dài nhất nằm ngang (thường gặp trong bản vẽ). */
  _autoCal(hasImage) {
    const t = this.tower, rings = ringsAt(t, this.fv.eyeHeight);
    let rot = 0;
    if (hasImage) {
      let best = 0;
      for (const r of rings) for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > best) { best = len; rot = 90 - (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD); }
      }
      rot = ((rot + 540) % 360) - 180;
    }
    const cal = { s: 1 / W, rot, x: 0, y: 0 };
    this.cal = cal;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of rings) for (const p of r) { const [u, v] = this._toWorld(p[0], p[1]); x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }
    const k = (hasImage ? 0.5 : 0.78) * Math.min(W / (x1 - x0), this.H / (y1 - y0));
    cal.s = k / W;
    cal.x = (W / 2 - ((x0 + x1) / 2) * k) / W; cal.y = (this.H / 2 - ((y0 + y1) / 2) * k) / W;
    return cal;
  }

  _toWorld(lx, ly) {
    const c = this.tower.c, { s, rot, x, y } = this.cal, cs = Math.cos(rot * RAD), sn = Math.sin(rot * RAD), a = lx - c[0], b = -(ly - c[1]);
    return [(x + s * (a * cs - b * sn)) * W, (y + s * (a * sn + b * cs)) * W];
  }
  _toLocal(wx, wy) {
    const c = this.tower.c, { s, rot, x, y } = this.cal, cs = Math.cos(rot * RAD), sn = Math.sin(rot * RAD), a1 = (wx / W - x) / s, b1 = (wy / W - y) / s;
    return [c[0] + a1 * cs + b1 * sn, c[1] - (-a1 * sn + b1 * cs)];
  }

  _layout(fit) {
    this.world.style.width = `${W}px`; this.world.style.height = `${this.H}px`;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${this.H}`);
    if (fit) {
      const sw = this.stage.clientWidth || 400, sh = this.stage.clientHeight || 300;
      let x0 = 0, y0 = 0, x1 = W, y1 = this.H;
      if (this.calSource !== 'auto' && this.tower && this.cal) {
        // đã căn (hoặc không có ảnh): phóng vào quanh tòa, chừa lề cho nhãn căn hộ
        x0 = y0 = Infinity; x1 = y1 = -Infinity;
        for (const r of ringsAt(this.tower, this.fv.eyeHeight)) for (const p of r) {
          const [u, v] = this._toWorld(p[0], p[1]);
          x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v);
        }
        const m = 0.22 * Math.max(x1 - x0, y1 - y0);
        x0 -= m; y0 -= m; x1 += m; y1 += m;
      }
      const k = Math.min(sw / (x1 - x0), sh / (y1 - y0));
      this.view = { k, x: (sw - (x0 + x1) * k) / 2, y: (sh - (y0 + y1) * k) / 2 };
    }
    this._applyView();
    this._draw();
  }
  _applyView() {
    const v = this.view;
    this.world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
    // la bàn của bản vẽ luôn nằm ở góc trên phải khung nhìn
    if (this.cal) this.north.setAttribute('transform', `translate(${((this.stage.clientWidth || 400) - 40 - v.x) / v.k} ${(44 - v.y) / v.k}) scale(${0.8 / v.k}) rotate(${this.cal.rot})`);
  }

  _draw() {
    if (!this.open || !this.tower || !this.fv.active || !this.cal) return;
    const fv = this.fv, k = this.view.k, rings = ringsAt(this.tower, fv.eyeHeight);
    this.gOutline.replaceChildren(...rings.map((r) => svgEl('polygon', { class: 'pk-outline', points: r.map((p) => this._toWorld(p[0], p[1]).map((v) => v.toFixed(1)).join(',')).join(' ') })));
    const [px, py] = this._toWorld(fv.pos[0], fv.pos[1]);
    this.dot.setAttribute('cx', px); this.dot.setAttribute('cy', py); this.dot.setAttribute('r', 7 / k);
    const mid = (fv.yaw + this.cal.rot) * RAD, h = (Math.min(fv.hfov, 150) / 2) * RAD, R = Math.max(0.16 * W, 90 / k);
    const pt = (a) => `${(px + Math.sin(a) * R).toFixed(1)} ${(py - Math.cos(a) * R).toFixed(1)}`;
    this.cone.setAttribute('d', `M${px.toFixed(1)} ${py.toFixed(1)} L${pt(mid - h)} A${R} ${R} 0 0 1 ${pt(mid + h)}Z`);
    this._applyView();
    this.el.classList.toggle('align', this.align);
    const note = this.align ? 'Kéo để dời đường viền, cuộn để co giãn, thanh trượt để xoay cho tới khi đường viền trùng với hình tòa trong ảnh (giữ Shift để kéo / phóng ảnh). Mũi tên B phải cùng hướng với mũi tên chỉ Bắc của bản vẽ.'
      : this.calSource === 'auto' ? 'Đường viền tòa chưa được căn với ảnh này nên vị trí căn hộ chưa đúng – bấm “Căn chỉnh” (khoảng 10 giây), sau đó mới chọn căn.'
      : this.calSource === 'none' ? 'Đây là hình bao của tòa. Bấm vào mép tòa để chọn chỗ đứng.'
      : 'Bấm vào một căn để đứng ở mặt ngoài của căn đó và nhìn ra. Kéo để dời, cuộn để phóng to.';
    $('#pk-note').textContent = note;
    $('#pk-note').classList.toggle('warn', !this.align && this.calSource === 'auto');
  }

  _setAlign(on) {
    this.align = on;
    $('#pk-tools').hidden = !on;
    $('#pk-align').classList.toggle('on', on);
    if (on && this.cal) { $('#pk-rot').value = this.cal.rot; $('#pk-rot-out').textContent = `${(+this.cal.rot).toFixed(1)}°`; }
    this._draw();
  }
  _setRot(deg) {
    this.cal.rot = ((deg + 540) % 360) - 180;
    $('#pk-rot').value = this.cal.rot; $('#pk-rot-out').textContent = `${this.cal.rot.toFixed(1)}°`;
    this._draw();
  }
  _save() {
    const c = this.cal, cal = { s: +c.s.toFixed(6), rot: +c.rot.toFixed(1), x: +c.x.toFixed(4), y: +c.y.toFixed(4) };
    this.store[this.plan.url] = cal; this.store['t:' + this.tower.id] = cal;
    try { localStorage.setItem(LS_KEY, JSON.stringify(this.store)); } catch { /* bộ nhớ trình duyệt đầy / bị chặn */ }
    this.cal = { ...cal }; this.calSource = 'saved';
    return cal;
  }

  _bind() {
    const st = this.stage;
    let drag = null;
    st.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, moved: 0, mode: this.align && !e.shiftKey ? 'cal' : 'view' };
      st.setPointerCapture(e.pointerId);
    });
    st.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (drag.mode === 'cal') { this.cal.x += dx / (this.view.k * W); this.cal.y += dy / (this.view.k * W); this._draw(); }
      else { this.view.x += dx; this.view.y += dy; this._applyView(); }
    });
    st.addEventListener('pointerup', (e) => {
      const d = drag; drag = null;
      if (!d || d.moved > 5 || this.align || !this.tower) return;
      const r = st.getBoundingClientRect(), v = this.view;
      const [lx, ly] = this._toLocal((e.clientX - r.left - v.x) / v.k, (e.clientY - r.top - v.y) / v.k);
      this.fv.standAt(lx, ly);
    });
    st.addEventListener('pointercancel', () => { drag = null; });
    st.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * 0.0015);
      if (this.align && !e.shiftKey) { this.cal.s *= f; this._draw(); return; }
      const r = st.getBoundingClientRect(), v = this.view, cx = e.clientX - r.left, cy = e.clientY - r.top;
      const k1 = Math.min(12, Math.max(0.15, v.k * f)), q = k1 / v.k;
      v.x = cx - (cx - v.x) * q; v.y = cy - (cy - v.y) * q; v.k = k1;
      this._applyView(); this._draw();
    }, { passive: false });
    $('#pk-close').addEventListener('click', () => this.close());
    $('#pk-zoom').addEventListener('click', () => this.openImage(this.tower, this.fv.floor));
    st.addEventListener('dblclick', () => this._layout(true));
    $('#pk-align').addEventListener('click', () => this._setAlign(!this.align));
    $('#pk-rot').addEventListener('input', (e) => this._setRot(+e.target.value));
    $('#pk-r90').addEventListener('click', () => this._setRot(this.cal.rot + 90));
    $('#pk-reset').addEventListener('click', () => { this.cal = this._autoCal(true); this.calSource = 'auto'; this._setAlign(true); });
    $('#pk-done').addEventListener('click', () => { this._save(); this._setAlign(false); });
    $('#pk-copy').addEventListener('click', async () => {
      const text = JSON.stringify({ tower: this.tower.code, image: this.plan.url.split('/').pop(), cal: this._save() });
      try { await navigator.clipboard.writeText(text); $('#pk-copy').textContent = 'Đã chép'; } catch { window.prompt('Thông số căn mặt bằng:', text); }
      setTimeout(() => { $('#pk-copy').textContent = 'Chép thông số'; }, 1500);
    });
  }
}
