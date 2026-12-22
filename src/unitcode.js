// Đọc mã căn hộ kiểu "ZR2.1409" (tòa ZR2, tầng 14, căn 09) → tòa, tầng và căn trên mặt bằng.
// Mã căn = tên tòa + số tầng (1–2 chữ số, có thể kèm A: 12A = tầng 13) + số căn (1–2 chữ số, có thể kèm A hoặc B: 05A, 12B).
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
const MAX_SUGG = 6, MAX_GROUP = 30;

/** '2PN+1' → '2 phòng ngủ + 1 phòng nhỏ'. */
export const plainType = (type) => type.replace(/(\d)PN/, '$1 phòng ngủ').replace('+1', ' + 1 phòng nhỏ');
/** 'S3 (C3Z1)': tên tòa kèm mã kỹ thuật (mã in trên hợp đồng, bảng hàng) nếu tòa có hai mã. */
const towerText = (t) => t.code + (t.alt ? ` (${t.alt})` : '');
/** Mã căn đầy đủ để hiển thị: tòa ZR2, tầng 14, căn 09 → 'ZR2.1409'. */
export const unitCodeText = (tower, floor, unit) => `${tower.code}${/[.\s]/.test(tower.code) ? '-' : '.'}${pad2(floor)}${unit.code ?? unit}`; // S2.17-1215A

const cache = new WeakMap();
/** Câu giải thích cách ghi mã căn, theo ví dụ của từng khu (meta.unitExample, khai báo trong data/areas.json). */
export const unitExample = (data) => {
  const code = data.meta.unitExample, m = code?.match(/^(.+)[.-](\d{2})(\d{2}A?)$/);
  if (!m) return 'Mã căn gồm tên tòa, số tầng và số căn.'; // khu chưa khai báo ví dụ
  const [, tower, floor, unit] = m;
  return `Mã căn gồm tên tòa, số tầng và số căn. Ví dụ ${code} là tòa ${tower}, tầng ${floor}, căn ${unit}.`;
};
/** Bảng tra tên tòa: alias = các cách gọi một tòa (tên dài trước; strict = tên gọi bằng chữ, phải kết thúc đúng chỗ người dùng
 *  ngắt chữ, để "zurich 1409" không bị hiểu thành "Zurich 1" + "409"), codes = chỉ mã tòa, groups = tên phân khu → các tòa. */
function index(data) {
  if (cache.has(data)) return cache.get(data);
  const map = new Map(), dup = new Set(), codes = [], groups = new Map(), strict = new Set();
  const add = (key, t, isName = false) => { if (!key || dup.has(key)) return; if (map.has(key) && map.get(key) !== t) { map.delete(key); dup.add(key); } else { map.set(key, t); if (isName) strict.add(key); } };
  const addGroup = (key, t) => { if (key.length < 4) return; const l = groups.get(key) || groups.set(key, []).get(key); if (!l.includes(t)) l.push(t); };
  for (const t of data.towers) {
    if (!t.inOCP || !t.code || t.code === '—' || !unitsOf(t)) continue;
    add(norm(t.code), t); codes.push([norm(t.code), t]); if (t.alt) { add(norm(t.alt), t); codes.push([norm(t.alt), t]); } // ZR2, S217 (S2.17), PALMA1
    add(norm(t.name), t, true);
    const trade = t.name.match(/\(([^)]+)\)$/); // tên thương mại: "Lumière Evergreen A1 (The Aqua)" → "The Aqua", "Aqua"
    if (trade) { add(norm(trade[1]), t, true); add(norm(trade[1].replace(/^The /, '')), t, true); }
    const words = (t.group || '').split(/\s+/), last = norm(words[words.length - 1] || '');
    const m = t.code.match(/^[A-Za-z]+(\d+)$/); // ZR2 → "Zurich 2", "The Zurich 2"
    // phần tên đứng trước mã tòa: "The Sola Park G1" → "The Sola Park", "Sola Park"
    const label = t.name.replace(/ \([^)]*\)$/, ''), brand = label.endsWith(' ' + t.code) ? label.slice(0, -t.code.length).trim() : '';
    // tên thương mại có số riêng, khác mã: "The Spark 1" (mã S1), "The Vision 3A" (V3A) → "Spark 1", "Spark"
    const own = !brand && t.alt && label.match(/^(?:The )?([^\d]+) (\d+A?)$/);
    if (own) { add(norm(own[1] + own[2]), t, true); add(norm('The' + own[1] + own[2]), t, true); addGroup(norm(own[1]), t); addGroup(norm('The' + own[1]), t); }
    for (const w of new Set([norm(brand), norm(brand.replace(/^The /, ''))])) if (/^[A-Z]+$/.test(w)) { addGroup(w, t); if (m) add(w + m[1], t, true); }
    if (m && t.group) { add(last + m[1], t, true); add(norm(t.group) + m[1], t, true); }
    const word = t.code.match(/^([A-Za-z]{4,}) [A-Z]$/); if (word) addGroup(norm(word[1]), t); // "West" → West A, West B…
    if (new RegExp(`\\bThe ${t.code}$`).test(t.name)) add(norm(`The ${t.code}`), t, true); // "The Rise 1"
    if (words.length === 3 && !/^the$/i.test(words[0])) addGroup(norm(words.slice(1).join(' ')), t); // "Masteri Grand Coast" → "Grand Coast"
    if (t.group) { addGroup(norm(t.group), t); const first = norm(words[/^the$/i.test(words[0]) ? 1 : 0] || ''); for (const w of new Set([last, first])) if (/^[A-Z]+$/.test(w)) addGroup(w, t); } // "Zurich" → ZR1, ZR2, ZR3; "Masteri", "Canopy"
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
    const m = rest.match(new RegExp(`^(\\d{${fl}})(A?)(\\d{1,2})([AB]?)$`));
    if (m) out.push({ floorText: m[1].replace(/^0/, '') + m[2], floor: +m[1] + (m[2] ? 1 : 0), unit: m[3].padStart(2, '0') + m[4], exact: m[3].length === 2 }); // 12A = tầng 13
  }
  return out;
}
const unitChips = (t, us, floor) => us.units.filter((u) => us.has(u, floor)).map((u) => u.code).sort(byCode).map((c) => ({ label: c, text: unitCodeText(t, floor, c), full: true }));
/** Một tầng có mặt bằng điển hình của tòa, để làm mã mẫu. */
const sampleFloor = (t, us) => [10, 12, 15, 8, 6, 5, 3, 2, ...Array.from({ length: t.levels }, (_, i) => i + 1)].find((f) => f <= t.levels && us.onFloor(f)) || Math.min(10, t.levels);
const samples = (t, us, n = 3) => { const f = sampleFloor(t, us); return us.units.map((u) => u.code).sort(byCode).slice(0, n).map((c) => ({ label: unitCodeText(t, f, c), text: unitCodeText(t, f, c), full: true })); };

/** Đọc phần đuôi (tầng + căn) cho một tòa đã biết. */
function readRest(t, rest) {
  const us = unitsOf(t), fail = (f) => ({ ok: false, tower: t, sugg: [], ...f });
  if (!rest) return fail({ partial: true, towerOnly: true, msg: `Đã nhận ra tòa ${towerText(t)}. Xin gõ thêm số tầng và số căn, ví dụ:`, sugg: samples(t, us) });
  const floorOnly = rest.match(/^(\d{1,2})(A?)$/);
  if (floorOnly) {
    const floor = +floorOnly[1] + (floorOnly[2] ? 1 : 0);
    if (floor >= 1 && floor <= t.levels) return fail({ partial: true, msg: `Tòa ${towerText(t)}, tầng ${floor}. Chọn số căn:`, sugg: unitChips(t, us, floor) });
    return fail({ msg: `Tòa ${towerText(t)} có ${t.levels} tầng, không có tầng ${floorOnly[1]}${floorOnly[2]}. Ví dụ mã đúng:`, sugg: samples(t, us) });
  }
  const sp = splits(rest);
  const valid = sp.map((s) => ({ ...s, u: us.units.find((u) => u.code === s.unit) })).filter((s) => s.u && us.has(s.u, s.floor) && s.floor >= 1 && s.floor <= t.levels)
    .sort((a, b) => (b.exact - a.exact) || (us.onFloor(b.floor) - us.onFloor(a.floor)));
  if (valid.length) {
    const [best, ...others] = valid;
    return {
      ok: true, tower: t, floor: best.floor, unit: best.u, code: unitCodeText(t, best.floor, best.u), typical: us.onFloor(best.floor), spec: us.spec,
      alts: others.map((s) => ({ label: unitCodeText(t, s.floor, s.u), text: unitCodeText(t, s.floor, s.u), full: true })), // cách hiểu khác của cùng dãy số
    };
  }
  const inRange = sp.find((s) => s.floor >= 1 && s.floor <= t.levels);
  if (inRange && us.units.some((u) => u.code === inRange.unit)) return fail({ msg: `Theo bản vẽ, tầng ${inRange.floor} của tòa ${towerText(t)} không có căn ${inRange.unit} (chỗ này không phải căn hộ). Các căn ở tầng ${inRange.floor}:`, sugg: unitChips(t, us, inRange.floor) });
  if (inRange) return fail({ msg: `Tòa ${towerText(t)} không có căn số ${inRange.unit}. Các căn ở tầng ${inRange.floor}:`, sugg: unitChips(t, us, inRange.floor) });
  if (sp.length) {
    const u = us.units.find((x) => x.code === sp[0].unit);
    return fail({ msg: `Tòa ${towerText(t)} có ${t.levels} tầng, không có tầng ${sp[0].floorText}.` + (u ? ' Căn này ở tầng cao nhất:' : ' Ví dụ mã đúng:'), sugg: u ? [{ label: unitCodeText(t, t.levels, u), text: unitCodeText(t, t.levels, u), full: true }] : samples(t, us) });
  }
  return fail({ partial: rest.length < 3, msg: `Chưa đọc được số tầng và số căn sau tên tòa ${towerText(t)}. Ví dụ mã đúng:`, sugg: samples(t, us) });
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
  // Trinity Square có tòa tên C1, C2, C3, trùng với chữ đầu của mã kỹ thuật (C3Z1 = tòa S3, không phải tòa C3):
  // sau C1–C3 mà là chữ L hay Z thì người dùng đang gõ mã kỹ thuật.
  const isAlt = ix.codes.some(([c]) => /^[A-Z]\d[A-Z]/.test(c) && c.slice(0, 3) === q.slice(0, 3));
  let fail = null;
  for (const [alias, t, strictEnd] of ix.alias) {
    if (!q.startsWith(alias) || (strictEnd && !ends.has(alias.length)) || (isAlt && alias.length < 3)) continue;
    const r = readRest(t, q.slice(alias.length));
    if (t.alt && alias === norm(t.alt)) r.byAlt = true;
    if (r.ok) return r;
    fail ||= r;
  }
  if (fail) return fail;
  // 2) chỉ gõ tên phân khu ("zurich 1409"): hỏi lại là tòa nào
  const forTowers = (towers, rests, max = MAX_SUGG) => {
    const out = [];
    for (const t of towers) {
      const hit = rests.map((rest) => readRest(t, rest)).find((r) => r.ok);
      out.push(hit ? { label: hit.code, text: hit.code, full: true } : { label: `Tòa ${towerText(t)}`, text: `${t.code}.`, full: false });
    }
    return out.sort((a, b) => b.full - a.full).slice(0, max);
  };
  // ưu tiên tên kết thúc đúng chỗ ngắt chữ: "sapphire 1409" là Sapphire + 1409, không phải "Sapphire 1" + "409"
  const byName = ix.groups.filter(([key]) => q.startsWith(key)).sort((a, b) => ends.has(b[0].length) - ends.has(a[0].length));
  // tên phân khu rồi mới tới mã tòa: "Lumière Evergreen A1 2001", "Miami GS1 2001"
  for (const [key, towers] of byName) {
    const rest = q.slice(key.length), named = ix.codes.filter(([c, t]) => rest.startsWith(c) && towers.includes(t)).sort((a, b) => b[0].length - a[0].length);
    const tries = named.map(([c, t]) => readRest(t, rest.slice(c.length)));
    if (tries.length) return tries.find((r) => r.ok) || tries[0];
  }
  for (const [key, towers] of byName.slice(0, 1)) {
    return { ok: false, partial: q.length === key.length, msg: `${new Set(towers.map((t) => t.group)).size > 1 || data.towers.some((t) => t.group === towers[0].group && unitsOf(t) && !towers.includes(t)) ? `Có ${towers.length} tòa tên gần giống.` : `${towers[0].group} có ${towers.length} tòa.`} Chọn đúng tòa:`, sugg: forTowers(towers, [q.slice(key.length)], MAX_GROUP) };
  }
  if (/^[A-Z]{3,}$/.test(q)) { // đang gõ dở tên phân khu ("master", "sapph")
    const towers = [...new Set(ix.groups.filter(([key]) => key.startsWith(q)).flatMap(([, ts]) => ts))];
    if (towers.length) return { ok: false, partial: true, msg: `Có ${towers.length} tòa tên gần giống. Chọn đúng tòa:`, sugg: forTowers(towers, [], MAX_GROUP) };
  }
  // tòa có trên bản đồ nhưng chưa có mặt bằng: nói rõ, đừng báo là không có tòa đó
  const bare = data.towers.filter((t) => t.inOCP && t.code && t.code !== '—' && !unitsOf(t)).map((t) => [norm(t.code), t]).filter(([c]) => c && q.startsWith(c) && !/^\d{5,}|^[A-Z]/.test(q.slice(c.length))).sort((a, b) => b[0].length - a[0].length)[0];
  if (bare) return { ok: false, partial: false, msg: `Tòa ${bare[1].code} có trên bản đồ nhưng chưa có mặt bằng, nên chưa tìm theo mã căn được. Bạn vẫn bấm vào tòa để xem cảnh theo tầng.`, sugg: [] };
  // 3) gõ nhầm tên tòa ("ZR5.1409", "S2.7 1409"): gợi ý các tòa có mã gần giống nhất
  const lcp = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
  const best = Math.max(0, ...ix.codes.map(([c]) => lcp(q, c)));
  const letters = (x) => x.match(/^[A-Z]*/)[0];
  const near = best >= 1 ? [...new Set(ix.codes.filter(([c]) => lcp(q, c) === best && letters(c) === letters(q)).map(([, t]) => t))] : [];
  if (near.length) {
    const rests = [0, 1, 2, 3].map((k) => q.slice(best + k)).filter(Boolean);
    if (isAlt && q.length <= 3) return { ok: false, partial: true, msg: 'Chọn đúng tòa:', sugg: forTowers(near, []) }; // đang gõ dở "C3Z"
    return { ok: false, partial: q.length <= 2, msg: `Chưa có tòa nào tên như trong “${text.trim()}”. Có phải bạn muốn tìm:`, sugg: forTowers(near, rests) };
  }
  return { ok: false, partial: q.length < 3, msg: `Chưa nhận ra tên tòa trong “${text.trim()}” ở ${data.meta.short}. ${unitExample(data)}`, sugg: [] };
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
    if (!hit.typical) out.push(el('p', 'uc-warn', `Lưu ý: ${unitsOf(hit.tower).floorNote(hit.floor)}.`));
    if (hit.alts.length) out.push(el('p', 'uc-msg', 'Hoặc ý bạn là:'), chips(hit.alts, onPick));
  } else if (hit.msg) {
    out.push(el('p', 'uc-msg', hit.msg));
    if (hit.sugg.length) out.push(chips(hit.sugg, onPick));
  }
  return out;
}
