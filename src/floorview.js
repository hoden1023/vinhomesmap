// Chế độ "xem view từ tầng": đặt camera sát mặt ngoài tòa nhà ở cao độ của tầng được chọn.
import { facadeAnchor, moveAnchor, nearestAnchor, floorElevation } from './geo.js';
import { GROUP_COLOR } from './world.js';

const RAD = Math.PI / 180;
const EYE = 1.6; // tầm mắt người đứng (m)
const MAP_RANGE = 450; // bán kính bản đồ nhỏ (m)
const REANCHOR = 70; // xoay lệch quá góc này so với mặt đang đứng thì chuyển sang mặt khác (độ)
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

export class FloorView {
  constructor({ camera, dom, data, minimap, onChange }) {
    Object.assign(this, { camera, dom, data, minimap, onChange });
    this.active = false;
    this.yaw = 0; this.pitch = -6; this.fov = 65; this.floor = 1;
    this.locked = false; this.anchor = null;
    this.pos = [0, 0];
    this._static = document.createElement('canvas');
    this._bindPointer();

    // các mốc để mô tả "đang nhìn về đâu"
    const groups = {};
    for (const t of data.towers) (groups[t.group] ??= []).push(t);
    this.landmarks = data.labels.filter((l) => !groups[l.name] && (l.t !== 'poi' || l.a > 4000)).map((l) => ({ name: l.name, p: l.p }));
    for (const [name, list] of Object.entries(groups)) {
      if (/Khác|Lân cận/.test(name)) continue;
      this.landmarks.push({ name, group: name, p: [list.reduce((s, t) => s + t.c[0], 0) / list.length, list.reduce((s, t) => s + t.c[1], 0) / list.length] });
    }
  }

  enter(tower, floor, yawDeg) {
    this.active = true;
    this.tower = tower;
    this.floor = Math.min(Math.max(1, floor), tower.levels);
    this.yaw = ((yawDeg % 360) + 360) % 360;
    this.pitch = -6; this.fov = 65; this.locked = false; this.anchor = null; this.pinned = false;
    this._drawStatic();
    this.apply();
  }
  exit() { this.active = false; this.tower = null; this.anchor = null; }

  setFloor(n) {
    this.floor = Math.min(Math.max(1, Math.round(n)), this.tower.levels);
    // tòa nhiều khối: mặt bằng đổi theo cao độ nên tìm lại điểm đứng trên cùng mặt
    if (this.anchor && this.tower.pieces.length > 1) this.anchor = facadeAnchor(this.tower, this.eyeHeight, this.anchor.nb);
    this.apply();
  }
  /** Chỉ xoay góc nhìn, giữ chỗ đứng (trừ khi xoay lệch hẳn khỏi mặt đang đứng). */
  setYaw(deg) { this.yaw = ((deg % 360) + 360) % 360; this.apply(); }
  /** Chuyển sang đứng ở mặt tòa quay về hướng `deg` và nhìn thẳng ra. */
  faceTo(deg) { this.yaw = ((deg % 360) + 360) % 360; if (!this.locked) { this.anchor = null; this.pinned = false; } this.apply(); }
  /** Đứng ở mặt ngoài gần điểm (x, y) nhất – dùng khi chọn một căn trên mặt bằng – và nhìn thẳng ra. */
  standAt(x, y, faceDeg = null) {
    const an = nearestAnchor(this.tower, this.eyeHeight, [x, y], faceDeg);
    if (!an) return;
    this.anchor = an; this.pinned = true; this.yaw = an.nb; this.pitch = -6;
    this.apply();
  }
  /** Dịch chỗ đứng dọc theo mặt tòa (mét, dương = sang phải); qua góc tòa thì xoay theo mặt mới. */
  move(dist) {
    if (!this.anchor || this.anchor.ri < 0) return;
    const before = this.anchor.nb;
    this.anchor = moveAnchor(this.tower, this.eyeHeight, this.anchor, dist);
    this.pinned = true; // đã tự chọn chỗ đứng: xoay góc nhìn không làm đổi chỗ nữa
    let turn = this.anchor.nb - before; turn = ((turn + 540) % 360) - 180;
    this.yaw = (((this.yaw + turn) % 360) + 360) % 360;
    this.apply();
  }
  toggleLock() { this.locked = !this.locked; this.apply(); }

  get eyeHeight() { return floorElevation(this.tower, this.floor) + EYE; }
  get hfov() { return 2 * Math.atan(Math.tan((this.fov * RAD) / 2) * this.camera.aspect) / RAD; }

  apply() {
    if (!this.active) return;
    const elev = this.eyeHeight;
    if (!this.anchor || (!this.locked && !this.pinned && angDiff(this.yaw, this.anchor.nb) > REANCHOR)) this.anchor = facadeAnchor(this.tower, elev, this.yaw);
    this.pos = this.anchor.p;
    const yr = this.yaw * RAD, pr = this.pitch * RAD, cam = this.camera;
    cam.position.set(this.pos[0], elev, -this.pos[1]);
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x + Math.sin(yr) * Math.cos(pr), elev + Math.sin(pr), cam.position.z - Math.cos(yr) * Math.cos(pr));
    cam.fov = this.fov; cam.near = 0.3;
    cam.updateProjectionMatrix();
    this._drawMinimap();
    this.onChange?.(this);
  }

  /** Các mốc nằm trong góc nhìn hiện tại, gần trước. */
  lookingAt(max = 4) {
    const half = this.hfov / 2, out = [];
    for (const lm of this.landmarks) {
      if (lm.group && lm.group === this.tower.group) continue;
      const dx = lm.p[0] - this.pos[0], dy = lm.p[1] - this.pos[1];
      const dist = Math.hypot(dx, dy);
      if (dist < 80 || dist > 6000) continue;
      let diff = Math.atan2(dx, dy) / RAD - this.yaw;
      diff = ((diff + 540) % 360) - 180;
      if (Math.abs(diff) <= half * 0.9) out.push({ name: lm.name, dist });
    }
    return out.sort((a, b) => a.dist - b.dist).slice(0, max);
  }

  _bindPointer() {
    // Một ngón (hoặc chuột): kéo để quay nhìn quanh. Hai ngón: chụm / mở để thu / phóng (đổi góc nhìn).
    // Mỗi ngón giữ vị trí riêng, nếu không hai ngón sẽ lấy vị trí của nhau làm mốc và cảnh bị giật.
    const el = this.dom, pts = new Map();
    let pinch = 0;
    const gap = () => { const [a, b] = pts.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
    el.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch { /* ngón đã nhấc */ }
      pinch = pts.size === 2 ? gap() : 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!this.active || !p) return;
      if (pts.size === 1) {
        const k = (this.fov / el.clientHeight) * 1.1; // độ / pixel
        this.yaw = (((this.yaw - (e.clientX - p.x) * k) % 360) + 360) % 360;
        this.pitch = Math.min(70, Math.max(-88, this.pitch + (e.clientY - p.y) * k));
      }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const d = gap();
        if (pinch > 0 && d > 0) this.fov = Math.min(95, Math.max(18, this.fov * (pinch / d)));
        pinch = d;
      }
      if (pts.size <= 2) this.apply();
    });
    const end = (e) => { pts.delete(e.pointerId); pinch = pts.size === 2 ? gap() : 0; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.fov = Math.min(95, Math.max(18, this.fov * (e.deltaY > 0 ? 1.06 : 0.94)));
      this.apply();
    }, { passive: false });
  }

  // ----- Bản đồ nhỏ -----
  _mapSize() {
    const css = this.minimap.clientWidth || 220, dpr = Math.min(2, window.devicePixelRatio || 1);
    return { px: Math.round(css * dpr), dpr };
  }
  _drawStatic() {
    const { px } = this._mapSize();
    const c = this._static; c.width = c.height = px;
    this.minimap.width = this.minimap.height = px;
    const g = c.getContext('2d'), [cx, cy] = this.tower.c, half = px / 2, k = half / MAP_RANGE;
    const X = (x) => half + (x - cx) * k, Y = (y) => half - (y - cy) * k;
    const near = (x, y, pad = 0) => Math.abs(x - cx) < MAP_RANGE + pad && Math.abs(y - cy) < MAP_RANGE + pad;
    const path = (flat) => { g.beginPath(); for (let i = 0; i < flat.length; i += 2) (i ? g.lineTo(X(flat[i]), Y(flat[i + 1])) : g.moveTo(X(flat[i]), Y(flat[i + 1]))); };
    g.fillStyle = '#ece8dd'; g.fillRect(0, 0, px, px);
    const fill = { water: '#9cc9e3', park: '#b5d99c', grass: '#c4dfab', wood: '#a3cf8e', pool: '#6fd3e3', pitch: '#8cc79d', sand: '#eddfb6' };
    for (const a of [...this.data.areas].sort((p, q) => q.a - p.a)) {
      if (!fill[a.c]) continue;
      let hit = false;
      for (let i = 0; i < a.r.length && !hit; i += 2) hit = near(a.r[i], a.r[i + 1]);
      // vùng rất lớn có thể bao trùm bản đồ dù không có đỉnh nào nằm trong
      if (!hit && a.a < MAP_RANGE * MAP_RANGE) continue;
      path(a.r); g.closePath(); g.fillStyle = fill[a.c]; g.fill();
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of this.data.roads) {
      if (r.c === 'foot' || r.c === 'dirt' || !near(r.p[0], r.p[1], 300)) continue;
      path(r.p); g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, r.w * k); g.stroke();
    }
    g.fillStyle = '#cfc8ba';
    for (const [flat] of this.data.low) { if (!near(flat[0], flat[1], 40)) continue; path(flat); g.closePath(); g.fill(); }
    for (const t of this.data.towers) {
      if (!near(t.c[0], t.c[1], 80)) continue;
      path(t.ring); g.closePath();
      g.fillStyle = t === this.tower ? '#0b7285' : GROUP_COLOR[t.group] || '#888';
      g.globalAlpha = t === this.tower ? 1 : 0.75; g.fill(); g.globalAlpha = 1;
    }
  }
  _drawMinimap() {
    const cv = this.minimap, g = cv.getContext('2d'), px = cv.width, half = px / 2, k = half / MAP_RANGE;
    const [cx, cy] = this.tower.c;
    g.clearRect(0, 0, px, px);
    g.drawImage(this._static, 0, 0);
    const x = half + (this.pos[0] - cx) * k, y = half - (this.pos[1] - cy) * k;
    const a = this.yaw * RAD, h = (this.hfov / 2) * RAD, L = half * 1.5;
    const grad = g.createRadialGradient(x, y, 0, x, y, L);
    grad.addColorStop(0, 'rgba(255,190,30,.75)'); grad.addColorStop(1, 'rgba(255,190,30,0)');
    g.beginPath(); g.moveTo(x, y);
    g.arc(x, y, L, a - h - Math.PI / 2, a + h - Math.PI / 2); g.closePath();
    g.fillStyle = grad; g.fill();
    g.beginPath(); g.arc(x, y, px * 0.022, 0, Math.PI * 2);
    g.fillStyle = '#e8590c'; g.fill(); g.lineWidth = px * 0.008; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#343a40'; g.font = `600 ${px * 0.065}px system-ui`; g.textAlign = 'center';
    g.fillText('B', half, px * 0.085);
    g.beginPath(); g.moveTo(half, px * 0.1); g.lineTo(half - px * 0.02, px * 0.135); g.lineTo(half + px * 0.02, px * 0.135); g.closePath(); g.fill();
  }
}
