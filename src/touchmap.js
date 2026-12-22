// Thao tác hai ngón trên bản đồ (điện thoại, máy tính bảng), giống bản đồ trên điện thoại:
// chụm / mở để phóng, vặn hai ngón để xoay, kéo hai ngón để dời; kéo hai ngón cùng lên / xuống để nghiêng (3D).
// MapControls của three.js chỉ xoay theo trung điểm hai ngón nên khi chụm để phóng bản đồ hay tự xoay / nghiêng;
// vì vậy phần hai ngón do tệp này làm, MapControls chỉ còn lo một ngón (dời bản đồ).
import * as THREE from 'three';

const RAD = Math.PI / 180;
const TWIST_START = 12 * RAD; // vặn quá ngưỡng này mới bắt đầu xoay, để khi chụm phóng to bản đồ không bị lệch hướng
const DECIDE_PX = 10; // ngón tay đi được chừng này thì quyết định là nghiêng hay phóng / dời / xoay

/**
 * @param {HTMLElement} el phần tử nhận thao tác (canvas)
 * @param {{ cam: () => THREE.Camera, ctl: () => any, active: () => boolean, onStart?: () => void }} o
 *   cam / ctl: camera và MapControls đang dùng; active: có đang cho thao tác bản đồ không; onStart: khi bắt đầu thao tác hai ngón
 */
export function bindTouchMap(el, o) {
  const pts = new Map(); // pointerId → { x, y }
  let g = null; // thao tác hai ngón đang diễn ra
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sph = new THREE.Spherical();

  const pair = () => { const [a, b] = pts.values(); return { a: { ...a }, b: { ...b } }; };
  const measure = ({ a, b }) => ({ d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 });
  // điểm trên mặt phẳng ngang (cao bằng điểm đang ngắm) nằm dưới một điểm trên màn hình
  const under = (x, y, cam, h, out) => {
    const r = el.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    plane.constant = -h;
    return ray.ray.intersectPlane(plane, out);
  };

  function begin() {
    const s = pair();
    g = { start: s, prev: measure(s), mode: null, twist: 0, rotating: false };
    o.onStart?.();
  }

  function move() {
    const s = pair(), m = measure(s), cam = o.cam(), ctl = o.ctl(), prev = g.prev;
    if (!g.mode) {
      const da = { x: s.a.x - g.start.a.x, y: s.a.y - g.start.a.y }, db = { x: s.b.x - g.start.b.x, y: s.b.y - g.start.b.y };
      const pinch = Math.abs(m.d - measure(g.start).d);
      if (Math.max(Math.hypot(da.x, da.y), Math.hypot(db.x, db.y), pinch) < DECIDE_PX) return;
      // hai ngón cùng đi lên / xuống, gần như không chụm, không đi ngang: nghiêng
      const vertical = (v) => Math.abs(v.y) > DECIDE_PX * 0.6 && Math.abs(v.y) > 1.6 * Math.abs(v.x);
      g.mode = vertical(da) && vertical(db) && Math.sign(da.y) === Math.sign(db.y) && pinch < DECIDE_PX * 1.5 && ctl.maxPolarAngle > ctl.minPolarAngle ? 'tilt' : 'map';
      g.prev = m; // tính từ đây, không giật
      return;
    }
    const target = ctl.target, off = cam.position.clone().sub(target);

    if (g.mode === 'tilt') {
      sph.setFromVector3(off);
      sph.phi = THREE.MathUtils.clamp(sph.phi - (m.my - prev.my) * (Math.PI / el.clientHeight), Math.max(ctl.minPolarAngle, 0.05), ctl.maxPolarAngle);
      sph.makeSafe();
      cam.position.copy(target).add(off.setFromSpherical(sph));
      cam.lookAt(target);
      g.prev = m;
      return;
    }

    // điểm dưới trung điểm hai ngón trước khi đổi – sau khi phóng / xoay vẫn phải nằm dưới trung điểm mới
    cam.updateMatrixWorld();
    const had = under(prev.mx, prev.my, cam, target.y, p0);
    // phóng
    if (ctl.enableZoom !== false && m.d > 0 && prev.d > 0) {
      const k = prev.d / m.d;
      if (cam.isOrthographicCamera) {
        cam.zoom = THREE.MathUtils.clamp(cam.zoom / k, ctl.minZoom, ctl.maxZoom);
        cam.updateProjectionMatrix();
      } else {
        off.setLength(THREE.MathUtils.clamp(off.length() * k, ctl.minDistance, ctl.maxDistance));
      }
    }
    // xoay quanh trục đứng theo góc vặn của hai ngón (vặn theo chiều kim đồng hồ thì bản đồ quay theo)
    let dAng = m.ang - prev.ang;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    if (ctl.enableRotate !== false) {
      g.twist += dAng;
      if (!g.rotating && Math.abs(g.twist) > TWIST_START) g.rotating = true;
      if (g.rotating) off.applyAxisAngle(up, dAng);
    }
    cam.position.copy(target).add(off);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    // dời: kéo điểm đã giữ về đúng dưới hai ngón
    if (had && ctl.enablePan !== false && under(m.mx, m.my, cam, target.y, p1)) {
      const d = p0.sub(p1);
      d.y = 0;
      target.add(d); cam.position.add(d);
      cam.lookAt(target);
    }
    g.prev = m;
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && o.active()) begin(); else g = null; // ba ngón trở lên: thôi
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (g && pts.size === 2 && o.active()) move();
  });
  const end = (e) => {
    if (!pts.delete(e.pointerId)) return;
    g = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
