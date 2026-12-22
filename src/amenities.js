// Tiện ích trong khu: bệnh viện, trường học, siêu thị, công viên…
// Danh sách soạn ở <dataDir>/amenities.json; scripts/build-data.mjs đổi thành
// { n: tên, c: loại, p: [x, y], r: đường bao khu đất, s: trạng thái (trống = đang mở), note, in: trong khu, q: không ghim sẵn }.

export const AMEN = {
  hospital: { icon: '🏥', name: 'Bệnh viện' },
  clinic: { icon: '🩺', name: 'Phòng khám' },
  university: { icon: '🎓', name: 'Đại học' },
  school: { icon: '🏫', name: 'Trường học' },
  kindergarten: { icon: '🧸', name: 'Trường mầm non' },
  mall: { icon: '🛍️', name: 'Trung tâm thương mại' },
  supermarket: { icon: '🛒', name: 'Siêu thị' },
  minimart: { icon: '🏪', name: 'Siêu thị nhỏ' },
  park: { icon: '🌳', name: 'Công viên' },
  pool: { icon: '🏊', name: 'Bể bơi' },
  parking: { icon: '🅿️', name: 'Nhà để xe' },
};
export const STATUS = { construction: 'đang xây', planned: 'dự kiến, chưa xây', unknown: 'chưa xác nhận đang mở' };
/** Các loại liệt kê trong bảng tòa, theo thứ tự này. */
const NEAR = ['hospital', 'clinic', 'kindergarten', 'school', 'minimart', 'supermarket', 'mall', 'park', 'parking'];
/** Bản gọn cho thẻ ở chế độ dễ dùng: mỗi nhóm một chỗ gần nhất. */
const NEAR_SHORT = [['hospital', 'clinic'], ['kindergarten', 'school'], ['minimart', 'supermarket', 'mall'], ['park']];

export const amenTitle = (a) => AMEN[a.c].name + (a.s ? ` · ${STATUS[a.s]}` : '');

/** Khoảng cách (m, đường chim bay) từ điểm p tới tiện ích: tới mép khu đất nếu biết hình, đang ở trong khu đất thì bằng 0. */
export function amenDist(a, p) {
  if (!a.r) return Math.hypot(a.p[0] - p[0], a.p[1] - p[1]);
  let best = Infinity, inside = false;
  for (const l of a.r) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const x = l[i], y = l[i + 1], dx = l[i + 2] - x, dy = l[i + 3] - y;
      const k = Math.min(1, Math.max(0, ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x + k * dx - p[0], y + k * dy - p[1]));
      if ((y > p[1]) !== (y + dy > p[1]) && p[0] < x + (dx * (p[1] - y)) / dy) inside = !inside;
    }
  }
  return inside ? 0 : best;
}
/** "ngay chân tòa", "350 m", "1,2 km" */
export const fmtDist = (m) => (m < 30 ? 'ngay chân tòa' : m < 995 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
/** Phút đi bộ ước lượng: đường đi thật dài hơn đường chim bay khoảng 30%, đi 75 m mỗi phút. */
export const walkMin = (m) => Math.max(1, Math.round((m * 1.3) / 75));

const nearestOf = (list, cats, p) => {
  let best = null;
  for (const a of list) {
    if (a.s || !cats.includes(a.c)) continue; // chỗ chưa mở không tính là "gần nhất"
    const d = amenDist(a, p);
    if (!best || d < best.d) best = { a, d };
  }
  return best;
};
/** Chỗ đang mở gần tòa nhất của mỗi loại → [{ a, d }]. Tòa ngoài dự án: rỗng, vì danh sách chỉ đủ trong khu. */
export const nearAmenities = (list, t, short = false) =>
  (t.inOCP ? (short ? NEAR_SHORT : NEAR.map((c) => [c])).map((cats) => nearestOf(list, cats, t.c)).filter((x) => x && x.a.n !== t.name) : []); // không tự liệt kê chính mình

/** Toạ độ mét của bản đồ → [vĩ độ, kinh độ] */
export const toLatLon = (meta, p) => [meta.center.lat + p[1] / meta.mPerDegLat, meta.center.lon + p[0] / meta.mPerDegLon];
