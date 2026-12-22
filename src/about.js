// Nút ⓘ ở góc trên bên phải của trang chính: liên hệ, đặt quảng cáo và mã QR ủng hộ.
// Muốn đổi email, tài khoản hay ảnh QR thì chỉ cần sửa OWNER (ảnh nằm trong public/about/).
const OWNER = {
  email: 'tuananhnguyen.bka@gmail.com',
  bank: 'TPBank', account: '00553284001', holder: 'NGUYEN TUAN ANH',
  qr: './about/qr-tpbank.svg', qrFile: './about/qr-tpbank.png', // svg để hiện cho nét, png để người dùng lưu vào máy
};
const SITE = 'timnhavinhomes.com';
const mailto = (subject) => `mailto:${OWNER.email}?subject=${encodeURIComponent(subject)}`;

const HTML = `
  <button type="button" id="about-close" class="icon-btn" title="Đóng (Esc)" aria-label="Đóng">✕</button>
  <div class="ab-body scroll-y">
    <h2 id="about-title">Thông tin trang</h2>
    <p>Bản đồ 3D giúp xem trước cảnh nhìn từ từng tầng, từng căn hộ. Đây là trang cá nhân, không phải trang chính thức của Vinhomes; số liệu chỉ để tham khảo.</p>
    <section>
      <h3>Liên hệ</h3>
      <p>Bạn muốn liên hệ, góp ý hoặc đặt quảng cáo? Hãy gửi email tới <a href="${mailto(`Liên hệ từ ${SITE}`)}" title="Bấm để gửi email">${OWNER.email}</a></p>
    </section>
    <section>
      <h3>Ủng hộ trang</h3>
      <p>Nếu thấy trang hữu ích, bạn có thể ủng hộ để duy trì máy chủ. Cảm ơn bạn!</p>
      <div class="ab-donate">
        <img id="about-qr" alt="Mã QR chuyển khoản ${OWNER.bank} ${OWNER.account} ${OWNER.holder}" width="196" height="196" />
        <div>
          <dl><dt>Ngân hàng</dt><dd>${OWNER.bank}</dd><dt>Số tài khoản</dt><dd>${OWNER.account}</dd><dt>Chủ tài khoản</dt><dd>${OWNER.holder}</dd></dl>
          <div class="ab-row"><button type="button" data-copy="${OWNER.account}">Chép số tài khoản</button><a class="ab-btn" href="${OWNER.qrFile}" download="qr-ung-ho-tpbank.png">Lưu ảnh QR</a></div>
        </div>
      </div>
    </section>
  </div>`;

/** Gắn nút và hộp thông tin vào trang. Trả về hàm cho biết hộp có đang mở không (để phím tắt của bản đồ không chạy theo). */
export function initAbout() {
  const btn = document.querySelector('#about-open'), dlg = document.querySelector('#about');
  dlg.innerHTML = HTML;
  btn.addEventListener('click', () => {
    dlg.querySelector('#about-qr').src = OWNER.qr; // chỉ tải ảnh khi mở
    dlg.showModal();
    dlg.querySelector('.ab-body').scrollTop = 0;
  });
  dlg.querySelector('#about-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // bấm ra ngoài hộp
  for (const b of dlg.querySelectorAll('[data-copy]')) {
    const label = b.textContent; let timer = 0;
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); } catch { window.prompt('Chép dòng này:', b.dataset.copy); return; }
      b.textContent = '✓ Đã chép'; b.classList.add('on');
      clearTimeout(timer); timer = setTimeout(() => { b.textContent = label; b.classList.remove('on'); }, 2000);
    });
  }
  return () => dlg.open;
}
