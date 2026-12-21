// Căn hộ trên mặt bằng tầng điển hình (data/units.json → tower.units): loại căn, diện tích, vị trí trên ảnh.
// Từ vị trí trên ảnh + thông số chồng ảnh (cal) suy ra căn nằm ở mặt nào của tòa.
import { toRing, ccw, facadeDirections } from './geo.js';

const RAD = Math.PI / 180;
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** Nhóm loại căn dùng để lọc; căn "+1" (thêm phòng đa năng) xếp chung với loại gốc. */
export const UNIT_TYPES = ['Studio', '1PN', '2PN', '3PN'];
export const UNIT_TYPE_TITLE = { Studio: 'Studio', '1PN': '1 phòng ngủ (gồm 1PN+1)', '2PN': '2 phòng ngủ (gồm 2PN+1)', '3PN': '3 phòng ngủ trở lên, duplex, penthouse' };
export const baseType = (type) => {
  const s = type.toLowerCase();
  if (s.startsWith('studio')) return 'Studio';
  const n = parseInt(s, 10);
  return n === 1 ? '1PN' : n === 2 ? '2PN' : '3PN';
};

/** Chuỗi tầng ('*', '6-17', '21,23', '5-19,21-24') → hàm kiểm tra tầng. */
export const floorSpec = (spec) => {
  if (!spec || spec === '*') return () => true;
  const parts = spec.split(',').map((p) => p.split('-').map(Number));
  return (n) => parts.some(([a, b]) => (b == null ? n === a : n >= a && n <= b));
};

const cache = new WeakMap();
/** Danh sách căn của tòa kèm mặt tòa mà căn nhìn ra; null nếu tòa chưa có dữ liệu căn. */
export function unitsOf(t) {
  if (cache.has(t)) return cache.get(t);
  let out = null;
  const src = t.units, plan = src && t.plans?.[src.sheet], cal = plan && (plan[3] || t.planCal), dirs = facadeDirections(t);
  if (src && cal && dirs.length) {
    const ring = ccw(toRing(t.ring)), edges = [];
    for (let i = 0, n = ring.length; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
      if (len < 2) continue;
      const brg = (Math.atan2(ey / len, -ex / len) / RAD + 360) % 360;
      const d = dirs.reduce((best, c) => (angDiff(c.deg, brg) < angDiff(best.deg, brg) ? c : best));
      if (angDiff(d.deg, brg) <= 46) edges.push({ a, ex, ey, len, dir: d });
    }
    const cs = Math.cos(cal.rot * RAD), sn = Math.sin(cal.rot * RAD);
    const FACE = { U: 0, R: 90, D: 180, L: 270 };
    // hướng la bàn của một phía trên ảnh (U/R/D/L hoặc số độ tính từ phía trên ảnh) → mặt tòa gần nhất
    const dirOf = (f) => {
      const brg = (((FACE[f] ?? +f) - cal.rot) % 360 + 360) % 360, d = dirs.reduce((best, c) => (angDiff(c.deg, brg) < angDiff(best.deg, brg) ? c : best));
      return angDiff(d.deg, brg) <= 46 ? d : null;
    };
    const units = src.list.map(([code, type, area, px, py, face]) => {
      const a1 = (px / 1000 - cal.x) / cal.s, b1 = (py / 1000 - cal.y) / cal.s;
      const x = t.c[0] + a1 * cs + b1 * sn, y = t.c[1] - (-a1 * sn + b1 * cs);
      const near = new Map(); // mặt tòa → [khoảng cách, điểm gần nhất trên mặt]
      for (const e of edges) {
        const u = Math.max(0, Math.min(1, ((x - e.a[0]) * e.ex + (y - e.a[1]) * e.ey) / (e.len * e.len)));
        const qx = e.a[0] + e.ex * u, qy = e.a[1] + e.ey * u, d = Math.hypot(x - qx, y - qy), cur = near.get(e.dir);
        if (!cur || d < cur[0]) near.set(e.dir, [d, [qx, qy]]);
      }
      const faces = (/^[URDL]+$/.test(face) ? [...face] : String(face).split('/')).map(dirOf).filter((d, i, a) => d && near.has(d) && a.indexOf(d) === i);
      if (!faces.length) return null;
      const [d1, d2] = faces;
      return { code, type, base: baseType(type), area, px, py, x, y, deg: d1.deg, short: d1.short, name: d1.name, wall: near.get(d1)[1], corner: !!d2, deg2: d2 ? d2.deg : null, short2: d2 ? d2.short : null, wall2: d2 ? near.get(d2)[1] : null };
    }).filter(Boolean);
    out = { sheet: src.sheet, spec: plan[0], onFloor: floorSpec(plan[0]), units };
  }
  cache.set(t, out);
  return out;
}
