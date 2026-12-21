// Khung xem ảnh phóng to được: mở ra thấy trọn ảnh, phóng to quanh con trỏ, kéo để di chuyển.
//  - chuột: lăn để phóng to / thu nhỏ, giữ chuột kéo để di chuyển
//  - touchpad: chụm hai ngón để phóng to, trượt hai ngón để di chuyển
//  - màn cảm ứng: một ngón kéo, hai ngón chụm
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Trượt hai ngón trên touchpad (khác với lăn bánh xe chuột): touchpad báo theo điểm ảnh, có thể có cả deltaX. */
function isTrackpadScroll(e) {
  if (e.deltaMode !== 0) return false; // chuột trên Firefox báo theo dòng
  if (e.deltaX !== 0) return true;
  if (typeof e.wheelDeltaY === 'number' && e.wheelDeltaY !== 0) return e.wheelDeltaY === -3 * e.deltaY; // Chrome/Safari: bánh xe chuột báo bội số 120
  return true;
}

export class ZoomView {
  constructor(stage, img, { pad = 10, onChange = null } = {}) {
    Object.assign(this, { stage, img, pad, onChange });
    this.k = 1; this.x = 0; this.y = 0; this.fitK = 1; this.maxK = 8; this.atFit = true; this.ready = false;
    this.pts = new Map(); this.gestureK = 1;
    img.addEventListener('load', () => this._loaded());
    stage.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    stage.addEventListener('pointerdown', (e) => this._down(e));
    stage.addEventListener('pointermove', (e) => this._move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, (e) => this._up(e));
    stage.addEventListener('dblclick', (e) => { const p = this._pt(e); if (this.atFit) this.zoomAt(p.x, p.y, this.fitK * 2.5, true); else this.fit(true); });
    // Safari trên Mac báo chụm hai ngón bằng sự kiện gesture* thay vì wheel + ctrl
    stage.addEventListener('gesturestart', (e) => { e.preventDefault(); this.gestureK = this.k; });
    stage.addEventListener('gesturechange', (e) => { e.preventDefault(); const p = this._pt(e); this.zoomAt(p.x, p.y, this.gestureK * e.scale); });
    stage.addEventListener('gestureend', (e) => e.preventDefault());
    new ResizeObserver(() => { if (!this.ready) return; if (this.atFit) this.fit(); else { this._measure(); this._apply(); } }).observe(stage);
  }

  /** Gọi trước khi đổi ảnh: ẩn ảnh cho tới khi tải xong và đã căn vừa khung. */
  reset() { this.ready = false; this.pts.clear(); this.img.style.visibility = 'hidden'; this.stage.classList.remove('zoomed', 'dragging'); }
  /** Gọi sau khi đặt src và khung đã hiện: ảnh có sẵn trong bộ nhớ đệm thì căn ngay. */
  check() { if (this.img.complete && this.img.naturalWidth) this._loaded(); }
  _loaded() { if (!this.img.naturalWidth) return; this.ready = true; this.fit(); this.img.style.visibility = ''; }

  _pt(e) { const r = this.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  _measure() {
    const sw = this.stage.clientWidth, sh = this.stage.clientHeight, nw = this.img.naturalWidth, nh = this.img.naturalHeight;
    this.sw = sw; this.sh = sh; this.nw = nw; this.nh = nh;
    this.fitK = Math.max(0.01, Math.min((sw - 2 * this.pad) / nw, (sh - 2 * this.pad) / nh));
    this.maxK = Math.max(this.fitK * 8, 3);
  }
  _apply(animate = false) {
    this.k = clamp(this.k, this.fitK, this.maxK);
    const w = this.nw * this.k, h = this.nh * this.k, p = this.pad;
    // ảnh nhỏ hơn khung thì giữ ở giữa; lớn hơn thì không cho kéo hở mép
    this.x = w <= this.sw - 2 * p ? (this.sw - w) / 2 : clamp(this.x, this.sw - w - p, p);
    this.y = h <= this.sh - 2 * p ? (this.sh - h) / 2 : clamp(this.y, this.sh - h - p, p);
    this.atFit = this.k <= this.fitK * 1.001;
    this.img.style.transition = animate ? 'transform 0.2s ease-out' : 'none';
    this.img.style.transform = `translate(${this.x.toFixed(2)}px, ${this.y.toFixed(2)}px) scale(${this.k.toFixed(5)})`;
    this.stage.classList.toggle('zoomed', !this.atFit);
    if (this.onChange) this.onChange(this);
  }

  /** Thu về vừa trọn ảnh trong khung. */
  fit(animate = false) { if (!this.ready) return; this._measure(); this.k = this.fitK; this._apply(animate); }
  /** Phóng tới tỉ lệ k, giữ nguyên điểm (cx, cy) của khung dưới con trỏ. */
  zoomAt(cx, cy, k, animate = false) {
    if (!this.ready) return;
    const k1 = clamp(k, this.fitK, this.maxK), f = k1 / this.k;
    this.x = cx - (cx - this.x) * f; this.y = cy - (cy - this.y) * f; this.k = k1;
    this._apply(animate);
  }
  /** Phóng theo hệ số quanh tâm khung (nút + / − và phím tắt). */
  zoomBy(f, animate = true) { this.zoomAt(this.sw / 2, this.sh / 2, this.k * f, animate); }
  panBy(dx, dy, animate = false) { if (!this.ready) return; this.x += dx; this.y += dy; this._apply(animate); }

  _wheel(e) {
    e.preventDefault();
    if (!this.ready) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.sh : 1, dx = e.deltaX * unit, dy = e.deltaY * unit, p = this._pt(e);
    if (e.ctrlKey || e.metaKey) this.zoomAt(p.x, p.y, this.k * Math.exp(-clamp(dy, -50, 50) * 0.014)); // chụm hai ngón trên touchpad, hoặc Ctrl/⌘ + lăn
    else if (isTrackpadScroll(e)) this.panBy(-dx, -dy); // trượt hai ngón
    else this.zoomAt(p.x, p.y, this.k * Math.exp(-Math.sign(dy) * clamp(Math.abs(dy), 30, 150) * 0.0022)); // bánh xe chuột
  }

  _down(e) {
    if (!this.ready || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pts.set(e.pointerId, this._pt(e));
    try { this.stage.setPointerCapture(e.pointerId); } catch { /* con trỏ đã nhả */ }
    this.stage.classList.add('dragging');
  }
  _move(e) {
    const a = this.pts.get(e.pointerId);
    if (!a) return;
    const b = this._pt(e), n = this.pts.size;
    if (n === 1) this.panBy(b.x - a.x, b.y - a.y);
    else if (n === 2) {
      let o = null; for (const [id, q] of this.pts) if (id !== e.pointerId) o = q;
      const d0 = Math.hypot(a.x - o.x, a.y - o.y), d1 = Math.hypot(b.x - o.x, b.y - o.y);
      this.x += (b.x - a.x) / 2; this.y += (b.y - a.y) / 2;
      this.zoomAt((b.x + o.x) / 2, (b.y + o.y) / 2, d0 > 1 ? this.k * (d1 / d0) : this.k);
    }
    this.pts.set(e.pointerId, b);
  }
  _up(e) { this.pts.delete(e.pointerId); if (!this.pts.size) this.stage.classList.remove('dragging'); }
}
