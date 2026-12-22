// Căn hộ trên mặt bằng tầng điển hình (data/units.json → tower.units): loại căn, diện tích, vị trí trên ảnh.
// Từ vị trí trên ảnh + thông số chồng ảnh (cal) suy ra căn nằm ở mặt nào của tòa.
import { toRing, ccw, facadeDirections, compassName } from './geo.js';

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
  const src = t.units, plan = src && t.plans?.[src.sheet], calOf = (sheet) => t.plans?.[sheet]?.[3] || t.planCal, dirs = facadeDirections(t);
  if (src && plan && calOf(src.sheet) && dirs.length) {
    const ring = ccw(toRing(t.ring)), edges = [];
    for (let i = 0, n = ring.length; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
      if (len < 2) continue;
      const brg = (Math.atan2(ey / len, -ex / len) / RAD + 360) % 360;
      const d = dirs.reduce((best, c) => (angDiff(c.deg, brg) < angDiff(best.deg, brg) ? c : best));
      if (angDiff(d.deg, brg) <= 46) edges.push({ a, ex, ey, len, brg, dir: d });
    }
    const FACE = { U: 0, R: 90, D: 180, L: 270 };
    /** Danh sách căn đọc trên một tờ mặt bằng → căn kèm vị trí thật và mặt tòa. */
    const place = (list, cal) => {
      const cs = Math.cos(cal.rot * RAD), sn = Math.sin(cal.rot * RAD);
      // hướng la bàn thật của một phía trên ảnh (U/R/D/L hoặc số độ tính từ phía trên ảnh), và mặt tòa (nhóm hướng) gần nó nhất
      const brgOf = (f) => (((FACE[f] ?? +f) - cal.rot) % 360 + 360) % 360;
      const dirOf = (brg) => { const d = dirs.reduce((best, c) => (angDiff(c.deg, brg) < angDiff(best.deg, brg) ? c : best)); return angDiff(d.deg, brg) <= 46 ? d : null; };
      return list.map(([code, type, area, px, py, face]) => {
        const a1 = (px / 1000 - cal.x) / cal.s, b1 = (py / 1000 - cal.y) / cal.s;
        const x = t.c[0] + a1 * cs + b1 * sn, y = t.c[1] - (-a1 * sn + b1 * cs);
        const brgs = (/^[URDL]+$/.test(face) ? [...face] : String(face).split('/')).map(brgOf);
        const nearestOn = (list) => {
          let best = null;
          for (const e of list) {
            const u = Math.max(0, Math.min(1, ((x - e.a[0]) * e.ex + (y - e.a[1]) * e.ey) / (e.len * e.len)));
            const q = [e.a[0] + e.ex * u, e.a[1] + e.ey * u], d = Math.hypot(x - q[0], y - q[1]);
            if (!best || d < best.d) best = { d, q, dir: e.dir, brg: e.brg };
          }
          return best;
        };
        // đoạn tường gần căn nhất trên một mặt; căn góc của tòa gập góc thì ưu tiên đoạn quay đúng phía đó, không lấy đoạn vát thuộc mặt kia của căn
        const wallOn = (brg) => {
          const dir = dirOf(brg), own = edges.filter((e) => e.dir === dir), any = nearestOn(own);
          const mine = brgs.length > 1 ? nearestOn(own.filter((e) => angDiff(e.brg, brg) <= 25 && brgs.every((o) => angDiff(e.brg, brg) <= angDiff(e.brg, o)))) : null;
          return mine && mine.d <= any.d + 8 ? mine : any;
        };
        const [w1, far2] = brgs.map(wallOn).filter((w, i, a) => w && a.findIndex((o) => o && o.dir === w.dir) === i);
        if (!w1) return null;
        // mặt thứ hai mà bức tường gần nhất cách căn quá xa so với cỡ căn: phía đó chỉ là khe hẹp hoặc bị căn khác chắn, không phải mặt thoáng
        const w2 = far2 && far2.d > Math.max(13, 1.5 * Math.sqrt((area || 60) * 1.1)) ? null : far2;
        // deg = mặt tòa (để so với bộ lọc hướng), brg + name = hướng thật của đoạn tường
        const name = angDiff(w1.brg, w1.dir.deg) > 5 ? compassName(w1.brg) : w1.dir.name;
        return { code, type, base: baseType(type), area, px, py, x, y, deg: w1.dir.deg, brg: w1.brg, short: w1.dir.short, name, wall: w1.q, corner: !!w2, deg2: w2 ? w2.dir.deg : null, short2: w2 ? w2.dir.short : null, wall2: w2 ? w2.q : null };
      }).filter(Boolean);
    };
    const main = place(src.list, calOf(src.sheet));
    const spec = src.floors || plan[0]; // floors: tòa có nhiều tờ mặt bằng cùng bố trí căn cho từng dải tầng
    // tầng không dùng bố trí căn này: hoặc đã biết là khác (có tờ mặt bằng riêng), hoặc nguồn chưa công bố mặt bằng của tầng đó
    const own = t.plans.filter((p) => p[0] && p[0] !== '*').map((p) => floorSpec(p[0]));
    const floorNote = (n) => own.some((has) => has(n)) ? `tầng ${n} dùng mặt bằng khác tầng điển hình, số căn và vị trí căn có thể khác`
      : `chưa có dữ liệu mặt bằng tầng ${n}, vị trí căn lấy theo mặt bằng tầng ${spec.replace(/-/g, '–').replace(/,/g, ', ')}`;
    // bố trí ghi '*' (mọi tầng) nhưng tòa có tờ riêng cho vài tầng: các tầng đó không theo bố trí này
    const inSpec = floorSpec(spec), other = spec === '*' ? t.plans.filter((p, i) => i !== src.sheet && p[0] && p[0] !== '*').map((p) => floorSpec(p[0])) : [];
    // căn không có ở một số tầng (tầng 20 nhường chỗ cho khu lánh nạn, tầng 2 thường chỉ có vài căn)
    const gone = Object.fromEntries(Object.entries(src.missing || {}).map(([n, codes]) => [n, new Set(codes.split(','))]));
    // more: các dải tầng khác tờ điển hình. Có `list` = chia căn hoặc đánh số khác hẳn; có `area` = cùng căn, chỉ diện tích lệch.
    const more = (src.more || []).map((m) => ({
      inSpec: floorSpec(m.floors),
      units: new Set(m.list ? place(m.list, calOf(m.sheet)) : main.map((u) => (m.area[u.code] ? { ...u, area: m.area[u.code] } : u))),
    }));
    const mainSet = new Set(main), layoutOn = (n) => more.find((m) => m.inSpec(n)), units = [...new Set([...main, ...more.flatMap((m) => [...m.units])])];
    const has = (u, n) => (layoutOn(n)?.units || mainSet).has(u) && !gone[n]?.has(u.code);
    /** Căn mang số `code` ở tầng n (tòa đánh số khác nhau theo tầng thì cùng một số là căn khác); không có ở tầng đó thì null. */
    const find = (code, n) => units.find((u) => u.code === code && has(u, n)) || null;
    out = { sheet: src.sheet, spec, has, find, varied: more.length > 0, onFloor: (n) => !!layoutOn(n) || (inSpec(n) && !other.some((has) => has(n))), floorNote, units };
  }
  cache.set(t, out);
  return out;
}

/** Tầng mở mặc định khi xem một tòa: tầng giữa của `floors` (mặc định cả tòa). Nếu ngay gần đó (±3 tầng) có tầng dùng mặt bằng
 *  điển hình, hoặc ít nhất có bản vẽ, thì lấy tầng đó – ví dụ tránh tầng 20 lánh nạn của tòa 38 tầng. */
export function midFloor(t, floors = Array.from({ length: Math.max(1, t.levels - 1) }, (_, i) => Math.min(t.levels, i + 2))) {
  const mid = floors[(floors.length - 1) >> 1], us = unitsOf(t), specs = (t.plans || []).map((p) => floorSpec(p[0]));
  const near = floors.filter((n) => Math.abs(n - mid) <= 3).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
  return near.find((n) => us?.onFloor(n)) ?? near.find((n) => specs.some((has) => has(n))) ?? mid;
}
