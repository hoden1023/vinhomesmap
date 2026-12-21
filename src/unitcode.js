// Đọc mã căn hộ kiểu "ZR2.1409" (tòa ZR2, tầng 14, căn 09) → tòa, tầng và căn trên mặt bằng.
// Mã căn = tên tòa + số tầng (1–2 chữ số, có thể kèm A: 12A = tầng 13) + số căn (1–2 chữ số, có thể kèm A: 05A, 12A).
// Người dùng gõ kiểu nào cũng nhận: "zr2 1409", "ZR2-14-09", "s2171215a", "zurich 2 1409", "tòa ZR2 tầng 14 căn 9";
// đọc được thì trả về mã đã chuẩn hoá ("ZR2.1409"). Chưa đọc được thì trả lời bằng lời thường kèm các gợi ý bấm được:
// tòa gần đúng, các căn có thật ở tầng đó, hoặc vài mã mẫu.
import { unitsOf } from './units.js';

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
/** Bỏ dấu, bỏ các chữ đệm ("tòa", "tầng", "căn"…) và mọi ký tự phân cách; chỉ còn chữ hoa + số. */
const tokens = (s) => strip(s).replace(/(?<![a-z])(toa nha|toa|tang|lau|can ho|can|phong|so|block|floor|unit)(?![a-z])/g, ' ').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
const norm = (s) => tokens(s).join('');
const pad2 = (n) => String(n).padStart(2, '0');
const byCode = (a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b);
const MAX_SUGG = 6, MAX_GROUP = 18;
const EXAMPLE = 'Mã căn gồm tên tòa, số tầng và số căn. Ví dụ ZR2.1409 là tòa ZR2, tầng 14, căn 09.';

/** '2PN+1' → '2 phòng ngủ + 1 phòng nhỏ'. */
export const plainType = (type) => type.replace(/(\d)PN/, '$1 phòng ngủ').replace('+1', ' + 1 phòng nhỏ');
/** Mã căn đầy đủ để hiển thị: tòa ZR2, tầng 14, căn 09 → 'ZR2.1409'. */
export const unitCodeText = (tower, floor, unit) => `${tower.code}${/[.\s]/.test(tower.code) ? '-' : '.'}${pad2(floor)}${unit.code ?? unit}`; // S2.17-1215A

const cache = new WeakMap();
/** Bảng tra tên tòa: alias = các cách gọi một tòa (tên dài trước; strict = tên gọi bằng chữ, phải kết thúc đúng chỗ người dùng
 *  ngắt chữ, để "zurich 1409" không bị hiểu thành "Zurich 1" + "409"), codes = chỉ mã tòa, groups = tên phân khu → các tòa. */
function index(data) {
  if (cache.has(data)) return cache.get(data);
  const map = new Map(), dup = new Set(), codes = [], groups = new Map(), strict = new Set();
  const add = (key, t, isName = false) => { if (!key || dup.has(key)) return; if (map.has(key) && map.get(key) !== t) { map.delete(key); dup.add(key); } else { map.set(key, t); if (isName) strict.add(key); } };
  const addGroup = (key, t) => { if (key.length >= 4) (groups.get(key) || groups.set(key, []).get(key)).push(t); };
  for (const t of data.towers) {
    if (!t.inOCP || !t.code || t.code === '—' || !unitsOf(t)) continue;
    add(norm(t.code), t); codes.push([norm(t.code), t]); // ZR2, S217 (S2.17), PALMA1
    add(norm(t.name), t, true);
    const words = (t.group || '').split(/\s+/), last = norm(words[words.length - 1] || '');
    const m = t.code.match(/^[A-Za-z]+(\d+)$/); // ZR2 → "Zurich 2", "The Zurich 2"
    if (m && t.group) { add(last + m[1], t, true); add(norm(t.group) + m[1], t, true); }
    if (t.group) { addGroup(norm(t.group), t); if (/^[A-Z]+$/.test(last)) addGroup(last, t); } // "Zurich" → ZR1, ZR2, ZR3
  }
  for (const [c] of codes) strict.delete(c);
  const out = { alias: [...map].sort((a, b) => b[0].length - a[0].length).map(([key, t]) => [key, t, strict.has(key)]), codes, groups: [...groups].sort((a, b) => b[0].length - a[0].length) };
  cache.set(data, out);
  return out;
}

/** Mọi cách tách "tầng + căn" của phần đuôi mã, ví dụ "1409" → tầng 14 căn 09; "149" → tầng 14 căn 09 hoặc tầng 1 căn 49. */
function splits(rest) {
  const out = [];
  for (const fl of [2, 1]) {
    const m = rest.match(new RegExp(`^(\\d{${fl}})(A?)(\\d{1,2})(A?)$`));
    if (m) out.push({ floorText: m[1].replace(/^0/, '') + m[2], floor: +m[1] + (m[2] ? 1 : 0), unit: m[3].padStart(2, '0') + m[4], exact: m[3].length === 2 }); // 12A = tầng 13
  }
  return out;
}
const unitChips = (t, us, floor) => us.units.map((u) => u.code).sort(byCode).map((c) => ({ label: c, text: unitCodeText(t, floor, c), full: true }));
/** Một tầng có mặt bằng điển hình của tòa, để làm mã mẫu. */
const sampleFloor = (t, us) => [10, 12, 15, 8, 6, 5, 3, 2].find((f) => f <= t.levels && us.onFloor(f)) || Math.min(10, t.levels);
const samples = (t, us, n = 3) => { const f = sampleFloor(t, us); return us.units.map((u) => u.code).sort(byCode).slice(0, n).map((c) => ({ label: unitCodeText(t, f, c), text: unitCodeText(t, f, c), full: true })); };

/** Đọc phần đuôi (tầng + căn) cho một tòa đã biết. */
function readRest(t, rest) {
  const us = unitsOf(t), fail = (f) => ({ ok: false, tower: t, sugg: [], ...f });
  if (!rest) return fail({ partial: true, towerOnly: true, msg: `Đã nhận ra tòa ${t.code}. Xin gõ thêm số tầng và số căn, ví dụ:`, sugg: samples(t, us) });
  const floorOnly = rest.match(/^(\d{1,2})(A?)$/);
  if (floorOnly) {
    const floor = +floorOnly[1] + (floorOnly[2] ? 1 : 0);
    if (floor >= 1 && floor <= t.levels) return fail({ partial: true, msg: `Tòa ${t.code}, tầng ${floor}. Chọn số căn:`, sugg: unitChips(t, us, floor) });
    return fail({ msg: `Tòa ${t.code} có ${t.levels} tầng, không có tầng ${floorOnly[1]}${floorOnly[2]}. Ví dụ mã đúng:`, sugg: samples(t, us) });
  }
  const sp = splits(rest);
  const valid = sp.map((s) => ({ ...s, u: us.units.find((u) => u.code === s.unit) })).filter((s) => s.u && s.floor >= 1 && s.floor <= t.levels)
    .sort((a, b) => (b.exact - a.exact) || (us.onFloor(b.floor) - us.onFloor(a.floor)));
  if (valid.length) {
    const [best, ...others] = valid;
    return {
      ok: true, tower: t, floor: best.floor, unit: best.u, code: unitCodeText(t, best.floor, best.u), typical: us.onFloor(best.floor), spec: us.spec,
      alts: others.map((s) => ({ label: unitCodeText(t, s.floor, s.u), text: unitCodeText(t, s.floor, s.u), full: true })), // cách hiểu khác của cùng dãy số
    };
  }
  const inRange = sp.find((s) => s.floor >= 1 && s.floor <= t.levels);
  if (inRange) return fail({ msg: `Tòa ${t.code} không có căn số ${inRange.unit}. Các căn ở tầng ${inRange.floor}:`, sugg: unitChips(t, us, inRange.floor) });
  if (sp.length) {
    const u = us.units.find((x) => x.code === sp[0].unit);
    return fail({ msg: `Tòa ${t.code} có ${t.levels} tầng, không có tầng ${sp[0].floorText}.` + (u ? ' Căn này ở tầng cao nhất:' : ' Ví dụ mã đúng:'), sugg: u ? [{ label: unitCodeText(t, t.levels, u), text: unitCodeText(t, t.levels, u), full: true }] : samples(t, us) });
  }
  return fail({ partial: rest.length < 3, msg: `Chưa đọc được số tầng và số căn sau tên tòa ${t.code}. Ví dụ mã đúng:`, sugg: samples(t, us) });
}

/**
 * @returns {{ ok: true, tower, floor: number, unit, code: string, typical: boolean, spec: string, alts: object[] }
 *          | { ok: false, tower?: object, partial?: boolean, msg: string, sugg: { label: string, text: string, full: boolean }[] }}
 *  partial = mới gõ dở (chưa nên coi là lỗi). sugg = gợi ý bấm được: text là nội dung đưa vào ô nhập,
 *  full = đã là mã căn đầy đủ (bấm là xem được ngay).
 */
export function parseUnitCode(data, text) {
  const tk = tokens(text || ''), q = tk.join(''), ix = index(data);
  const ends = new Set(); let pos = 0; for (const w of tk) ends.add(pos += w.length); // các chỗ người dùng ngắt chữ
  if (!q) return { ok: false, partial: true, msg: '', sugg: [] };
  // 1) tên tòa khớp hẳn
  let fail = null;
  for (const [alias, t, strictEnd] of ix.alias) {
    if (!q.startsWith(alias) || (strictEnd && !ends.has(alias.length))) continue;
    const r = readRest(t, q.slice(alias.length));
    if (r.ok) return r;
    fail ||= r;
  }
  if (fail) return fail;
  // 2) chỉ gõ tên phân khu ("zurich 1409"): hỏi lại là tòa nào
  const forTowers = (towers, rests, max = MAX_SUGG) => {
    const out = [];
    for (const t of towers) {
      const hit = rests.map((rest) => readRest(t, rest)).find((r) => r.ok);
      out.push(hit ? { label: hit.code, text: hit.code, full: true } : { label: `Tòa ${t.code}`, text: `${t.code}.`, full: false });
    }
    return out.sort((a, b) => b.full - a.full).slice(0, max);
  };
  for (const [key, towers] of ix.groups) {
    if (!q.startsWith(key)) continue;
    return { ok: false, partial: q.length === key.length, msg: `${towers[0].group} có ${towers.length} tòa. Chọn đúng tòa:`, sugg: forTowers(towers, [q.slice(key.length)], MAX_GROUP) };
  }
  if (/^[A-Z]{3,}$/.test(q)) { // đang gõ dở tên phân khu ("master", "sapph")
    const towers = [...new Set(ix.groups.filter(([key]) => key.startsWith(q)).flatMap(([, ts]) => ts))];
    if (towers.length) return { ok: false, partial: true, msg: `Có ${towers.length} tòa tên gần giống. Chọn đúng tòa:`, sugg: forTowers(towers, [], MAX_GROUP) };
  }
  // 3) gõ nhầm tên tòa ("ZR5.1409", "S2.7 1409"): gợi ý các tòa có mã gần giống nhất
  const lcp = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
  const best = Math.max(0, ...ix.codes.map(([c]) => lcp(q, c)));
  const letters = (x) => x.match(/^[A-Z]*/)[0];
  const near = best >= 1 ? ix.codes.filter(([c]) => lcp(q, c) === best && letters(c) === letters(q)).map(([, t]) => t) : [];
  if (near.length) {
    const rests = [0, 1, 2, 3].map((k) => q.slice(best + k)).filter(Boolean);
    return { ok: false, partial: q.length <= 2, msg: `Chưa có tòa nào tên như trong “${text.trim()}”. Có phải bạn muốn tìm:`, sugg: forTowers(near, rests) };
  }
  return { ok: false, partial: q.length < 3, msg: `Chưa nhận ra tên tòa trong “${text.trim()}”. ${EXAMPLE}`, sugg: [] };
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const chips = (list, onPick) => {
  const row = el('div', 'uc-chips');
  for (const s of list) { const b = el('button', 'uc-chip' + (s.full ? '' : ' tower'), s.label); b.type = 'button'; b.addEventListener('click', () => onPick(s)); row.append(b); }
  return row;
};
/** Mô tả một căn bằng lời: "The Zurich ZR2 · tầng 14 · căn 09 · Studio · 32,5 m² · ban công hướng Đông Nam". */
export const unitSummary = (hit) => {
  const u = hit.unit, area = u.area ? ` · ${u.area.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m²` : '';
  return `${hit.tower.name} · tầng ${hit.floor} · căn ${u.code} · ${plainType(u.type)}${area} · ban công hướng ${u.name}`;
};
/** Dựng phần phản hồi dưới ô nhập mã căn: đọc được thì tóm tắt căn, chưa được thì lời giải thích + gợi ý bấm được.
 *  onPick(s) được gọi khi bấm một gợi ý ({ text, full }). */
export function unitHint(hit, onPick) {
  const out = [];
  if (hit.ok) {
    const p = el('p', 'uc-ok'); p.append(el('b', null, `✓ ${hit.code}`), ` · ${unitSummary(hit)}`);
    out.push(p);
    if (!hit.typical) out.push(el('p', 'uc-warn', `Lưu ý: tầng ${hit.floor} của tòa này dùng mặt bằng khác tầng điển hình, nên vị trí căn ${hit.unit.code} có thể không đúng.`));
    if (hit.alts.length) out.push(el('p', 'uc-msg', 'Hoặc ý bạn là:'), chips(hit.alts, onPick));
  } else if (hit.msg) {
    out.push(el('p', 'uc-msg', hit.msg));
    if (hit.sugg.length) out.push(chips(hit.sugg, onPick));
  }
  return out;
}
