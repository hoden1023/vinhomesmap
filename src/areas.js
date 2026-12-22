// Khu trên trang. Mỗi khu có một nút; hai khu sát nhau có thể dùng chung một bản đồ (meta.parts, scripts/merge-areas.mjs).
// Với bản đồ chung: bấm nút khu chỉ bay tới khu đó, và ô "tìm ở cả hai khu" quyết định danh sách, bộ lọc, mã căn lấy một hay cả hai khu.

const BOTH_KEY = 'ocp1.bothAreas';
/** Tên khu người dùng hay gõ: "ocp2", "op 2", "ocean park 2", "OCP3". Không nhận khi số còn nối tiếp ("ocean park 21"). */
const AREA_WORD = /(^|[^\p{L}\d])(?:(?:ở|tại|tai|thuộc|thuoc|khu(?:\s+đô\s+thị|\s+do\s+thi)?)\s+)*(?:vinhomes\s*)?(?:oc?p|ocean\s*park)[\s.-]*(\d)(?!\d)/iu;

export class AreaScope {
  constructor(data, key) {
    this.data = data; this.parts = data.meta.parts || null;
    this.focus = this.parts?.some((p) => p.key === key) ? key : this.parts?.[0].key ?? key;
    this.both = true; this.listeners = [];
    try { this.both = localStorage.getItem(BOTH_KEY) !== '0'; } catch { /* không đọc được thì tìm cả hai khu */ }
    // dữ liệu của riêng từng khu, để đọc mã căn trong một khu
    this.sub = new Map((this.parts || []).map((p) => [p.key, { meta: { ...data.meta, name: p.name, short: p.short, unitExample: p.unitExample }, towers: data.towers.filter((t) => t.khu === p.key) }]));
  }
  part(key = this.focus) { return this.parts?.find((p) => p.key === key) || null; }
  has(key) { return !!this.part(key); }
  /** Khu đang giới hạn tìm kiếm; null = không giới hạn. */
  get only() { return this.parts && !this.both ? this.focus : null; }
  get searchData() { return this.only ? this.sub.get(this.only) : this.data; }
  onChange(fn) { this.listeners.push(fn); }
  _set(focus, both) {
    const was = this.only, moved = focus !== this.focus;
    this.focus = focus; this.both = both;
    if (moved || was !== this.only) for (const fn of this.listeners) fn({ moved, search: was !== this.only });
  }
  setFocus(key) { if (this.has(key) && key !== this.focus) this._set(key, this.both); }
  setBoth(on) {
    if (on === this.both) return;
    try { localStorage.setItem(BOTH_KEY, on ? '1' : '0'); } catch { /* không lưu được thì thôi */ }
    this._set(this.focus, on);
  }
  /** Tách tên khu ra khỏi chữ người dùng gõ: "S1 1205 ocp3" → { area: 'ocp3', text: 'S1 1205' }. */
  split(text) {
    const m = this.parts && text.match(AREA_WORD), p = m && this.parts.find((x) => x.tag.slice(-1) === m[2]);
    return p ? { area: p.key, text: (text.slice(0, m.index) + m[1] + ' ' + text.slice(m.index + m[0].length)).trim() } : { area: null, text };
  }
}
