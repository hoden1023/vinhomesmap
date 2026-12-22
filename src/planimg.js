// Ảnh mặt bằng: dùng bản đã lưu trong public/plans/ (scripts/fetch-plans.mjs); chỉ khi bản lưu không tải được mới thử ảnh ở trang nguồn.
// Trong dữ liệu, mỗi ảnh vẫn được nhận diện bằng URL gốc (để ghi nguồn và làm khoá lưu thông số căn ảnh).
let local = null;

/** meta.planLocal = { map: [[base URL gốc, thư mục lưu, đuôi tệp thêm vào nếu URL không có], …], missing: [URL chưa có bản lưu], saved: ngày tải gần nhất } */
export function initPlanImages(meta) { local = meta?.planLocal || null; }
export const planSavedDate = () => local?.saved || null;

/** URL gốc → đường dẫn bản lưu (hoặc chính URL gốc nếu chưa lưu). root = '/' khi gọi từ trang trong thư mục con (tools/). */
export function planImage(url, root = '') {
  if (!local || !url || local.missing.includes(url)) return url;
  for (const [base, dir, ext = ''] of local.map) if (url.startsWith(base)) return root + dir + url.slice(base.length) + ext;
  return url;
}

/** Gán ảnh cho <img>; trả về false nếu ảnh đó đang hiện sẵn. */
export function setPlanSrc(img, url, root = '') {
  if (img.dataset.planUrl === url && img.getAttribute('src')) return false;
  const src = planImage(url, root);
  img.dataset.planUrl = url;
  img.dataset.planFallback = src !== url ? url : '';
  img.src = src;
  return true;
}

/** Gọi trong sự kiện error của <img>: thử ảnh ở trang nguồn một lần; true = đang thử lại, chưa coi là lỗi. */
export function planFallback(img) {
  const url = img.dataset.planFallback;
  if (!url) return false;
  img.dataset.planFallback = '';
  img.src = url;
  return true;
}
