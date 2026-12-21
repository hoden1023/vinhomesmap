# Vinhomes Ocean Park 1 – bản đồ 3D & view theo tầng

Trang web dựng 3D khu Vinhomes Ocean Park 1 (Gia Lâm, Hà Nội) từ dữ liệu OpenStreetMap và cho xem thử view từ từng tầng của mỗi tòa.

```bash
npm install
npm run dev          # mở http://localhost:5173
npm run build        # bản tĩnh trong dist/
```

## Dữ liệu

- `npm run data:fetch` – tải lại OSM (Overpass) vào `data/raw/osm.json` rồi dựng lại `public/data/ocp1.json`.
- `npm run data` – chỉ dựng lại từ dữ liệu thô sẵn có.
- `data/overrides.json` – số liệu công bố của từng tòa (số tầng, nguồn, chiều cao tầng theo phân khu), được ưu tiên hơn OSM. Sửa ở đây khi có số liệu chính xác hơn.
- `data/floorplans.json` – link ảnh mặt bằng tầng công bố của từng tòa (theo tầng hoặc mặt bằng điển hình) và tổng mặt bằng phân khu. Ảnh được **tải về `public/plans/`** (139 ảnh, khoảng 63 MB) nên trang không phụ thuộc trang nguồn còn giữ ảnh hay không; link gốc chỉ còn dùng để ghi nguồn và cho nút *Mở ảnh gốc*. Nếu bản lưu của một ảnh bị thiếu, trang tự thử lại ảnh ở trang nguồn.
- `npm run plans` – tải những ảnh mặt bằng chưa có (ví dụ sau khi thêm ảnh vào `data/floorplans.json`) rồi dựng lại dữ liệu; `npm run plans:check` so bản lưu với sha256 trong `data/plans-manifest.json`; `node scripts/fetch-plans.mjs --force` tải lại tất cả – ảnh nào trang nguồn đã **đổi nội dung** thì bản cũ được giữ nguyên, bản mới lưu cạnh đó với đuôi `.new` để tự so sánh (thông số căn ảnh và `data/units.json` đang khớp với bản cũ).
- `data/extra-towers.json` – các tòa đang xây / sắp xây chưa có trên OSM (Masteri Lakeside, LUMIÈRE Orient Pearl, The Senique Hanoi). Mặt bằng dò theo pixel trên ảnh mặt bằng tổng thể của dự án, mỗi dự án có một phép neo (`plan`) vào góc lô đất trên OSM; vị trí chỉ xấp xỉ (sai số cỡ 10–15 m). Khi OSM vẽ các tòa này thì xoá khỏi tệp để tránh trùng.
- `tools/trace.html` – trang phụ trợ khi chạy `npm run dev` (`/tools/trace.html?lat=…&lon=…&z=19`): ảnh vệ tinh kèm lưới mét cục bộ và đường bao các tòa, dùng để kiểm tra vị trí mặt bằng.

Mặt bằng tòa nhà lấy từ OSM. Chưa tòa chung cư nào có chiều cao công bố bằng mét, nên chiều cao = tầng 1 cao 4,5 m + (số tầng − 1) × chiều cao tầng + 3,5 m tum mái. Chiều cao tầng: Sapphire 3,2 m, Zenpark 3,4 m (theo trang dự án); Pavilion và Masteri 3,4 m (suy từ trần thông thủy); các phân khu còn lại mặc định 3,3 m. Dữ liệu © OpenStreetMap contributors (ODbL).

Trong màn xem view, góc phải trên có hai nút:

- **Chia sẻ link** – lấy link của đúng cảnh đang xem. Máy tính: chép vào bộ nhớ tạm; điện thoại: mở bảng chia sẻ của máy (Zalo, Messenger…). Người nhận mở link là vào thẳng cảnh đó; bấm “Quay lại bản đồ” thì về chế độ của chính họ (lần đầu vào: chế độ dễ dùng).
- **Ẩn bảng chọn** (phím `H`) – ẩn mọi bảng điều khiển, chỉ để lại cảnh nhìn, dòng tên tòa / tầng / hướng, bản đồ nhỏ và la bàn ở góc phải dưới. Bấm “Hiện bảng chọn” (hoặc `H`, `Esc`) để hiện lại.

Link cảnh nhìn: `#tower=S1.05&floor=18&dir=135&x=…&y=…` (tòa, tầng, hướng nhìn theo độ tính từ Bắc, chỗ đứng theo mét; thêm `pitch`, `zoom` nếu người gửi đã ngẩng / cúi hoặc phóng to). Link cũ chỉ có `tower`, `floor`, `dir` vẫn dùng được: đứng giữa mặt tòa quay về hướng đó. Link chỉ có `tower` (không có `dir`) mở tòa đó trên bản đồ ở chế độ nâng cao.

## Nhìn từ trên xuống (2D)

Nút **Từ trên xuống** (phím `2`) ở bảng góc dưới trái đổi sang camera trực giao nhìn thẳng đứng, hướng Bắc ở phía trên – giống bản đồ 2D: kéo để dời, cuộn để phóng, chuột phải để xoay, bấm la bàn để quay lại hướng Bắc. Bấm lần nữa (phím `3`) để về 3D tại đúng chỗ đang xem; **Tổng quan** đưa về góc 3D ban đầu. Chọn tòa, xem view theo tầng và chọn căn vẫn dùng như ở 3D; thoát view thì quay lại 2D. Liên kết chia sẻ có thêm `view=2d`.

Mã nằm trong `src/main.js` (`cam2`, `controls2`, `to2d`, `to3d`): mái tòa tô theo màu phân khu, nhãn ẩn/hiện theo độ phóng thay cho khoảng cách.

## Tìm theo tiêu chí (lọc tòa – mặt tòa – tầng)

Thẻ **Tìm theo tiêu chí** ở thanh bên trái lọc các tòa chung cư trong khu theo:

- **Hướng ban công / mặt thoáng** (8 hướng), **khoảng tầng**, **phân khu**.
- **Loại căn**: Studio, 1PN, 2PN, 3PN+ (chọn nhiều loại được) – chỉ giữ những mặt tòa có căn đúng loại; kết quả ghi kèm mã căn và diện tích thông thủy.
- **Tầm nhìn**: *Nhìn ra hồ* (≥ 30% góc nhìn phía trước thấy mặt nước trong 1,2 km), *Cây xanh* (≥ 30% thấy công viên / cây trong 600 m), *Thoáng* (không có nhà chắn ngang tầm mắt trong 150 m).
- **Nắng**: tránh nắng chiều mùa hè (≤ 1 giờ nắng trực tiếp sau 14h trong tháng 6), đón nắng sáng, có nắng mùa đông – tính từ mô hình mặt trời và bóng của các tòa xung quanh.
- **Yên tĩnh**: khoảng cách tới đường lớn gần nhất (cao tốc, quốc lộ, đại lộ rộng ≥ 12 m); mặt quay lưng lại đường được tính xa hơn 1,8 lần.
- **Phong thủy (Bát trạch)**: nhập năm sinh âm lịch và giới tính → cung mệnh, 4 hướng tốt (Sinh khí, Thiên y, Diên niên, Phục vị); hướng được xét là hướng ban công / mặt thoáng.
- **Tầng hợp tuổi**: từ năm sinh âm lịch tính mệnh ngũ hành theo nạp âm (ví dụ 1994 Giáp Tuất → Sơn Đầu Hỏa); hành của tầng lấy theo chữ số cuối (1-6 Thủy, 2-7 Hỏa, 3-8 Mộc, 4-9 Kim, 5-0 Thổ). Tầng sinh mệnh và tầng cùng hành là hợp, tầng khắc mệnh là kỵ. Mỗi kết quả ghi các tầng hợp; ô “Chỉ lấy tầng hợp tuổi” (mặc định tắt) lọc bỏ các tầng còn lại; “Xem view” ưu tiên tầng hợp.

Kết quả là danh sách **mặt tòa + dải tầng** thoả tất cả tiêu chí, xếp theo điểm tầm nhìn và độ yên tĩnh. Bấm một dòng để bay tới tòa (đặt sẵn tầng đẹp nhất), bấm **Xem view** để đứng ngay ở mặt đó. Trên bản đồ, tòa không khớp bị làm mờ; mặt tòa khớp được viền vàng theo đúng dải tầng (3D) và viền mép mái (2D).

Cách tính ([src/finder.js](src/finder.js)): mỗi mặt tòa lấy tối đa 6 điểm đứng dọc mặt, mỗi điểm bắn 17 tia (±80° quanh pháp tuyến) và ghi lại các vật chắn (tòa cao tầng trong 1,5 km, nhà thấp tầng trong 800 m) cùng các đoạn mặt nước / cây xanh mà tia đi qua; chỉ số từng tầng suy ra từ độ cao mắt của tầng đó.

Giới hạn cần biết:

- Đơn vị kết quả là **mặt tòa và dải tầng**; khi bật *Loại căn* thì có thêm danh sách căn của mặt đó, nhưng chỉ số tầm nhìn / nắng vẫn tính cho cả mặt tòa chứ không riêng từng căn. Muốn xem căn cụ thể: vào *Xem view* → *Mặt bằng* rồi bấm vào căn.
- Loại căn lấy từ [data/units.json](data/units.json): 1.444 căn của 64 tòa, đọc bằng mắt từ ảnh **mặt bằng tầng điển hình** của từng tòa (loại, diện tích thông thủy, vị trí, phía căn nhìn ra) nên có thể sai lệch nhỏ. Vì vậy khi lọc theo loại căn, chỉ các tầng dùng mặt bằng điển hình đó được xét (ví dụ ZR1: tầng 10–19, 21–37; The Senique: bản vẽ chỉ có các tầng chẵn 2–18), và 3 tòa chưa có ảnh mặt bằng (hai tòa LUMIÈRE chưa mở bán và một tòa chưa rõ tên) bị bỏ qua. Ở các tòa Sapphire 2 mà bản vẽ ghi hai bộ diện tích (tầng thấp / tầng cao, lệch 0,2–0,3 m²), dữ liệu lấy bộ của dải tầng cao.
- Căn "+1" (1PN+1, 2PN+1) xếp chung với loại gốc; 3PN+ gồm cả 4PN và duplex. Căn góc được tính cho cả hai mặt tòa.
- Cây cối không được tính là vật chắn; tòa đang xây dùng chiều cao dự kiến.
- "Yên tĩnh" chỉ dựa vào khoảng cách tới đường lớn, không có số liệu đo tiếng ồn.
- Phong thủy chỉ theo Bát trạch với hướng ban công; trường phái lấy hướng cửa chính sẽ cho kết quả khác.
- Tầng hợp tuổi chỉ là một cách tính phổ biến (nạp âm + chữ số cuối của tầng), các trường phái khác cho kết quả khác. Số tầng là số thứ tự thật; tòa nào ghi 12A thay cho 13 thì số trên hợp đồng có thể lệch, chưa có dữ liệu về cách đánh số của từng tòa.

## Chế độ dễ dùng (cho người ít dùng máy tính, điện thoại)

Đây là **chế độ mặc định khi vào trang lần đầu**. Nút **Chế độ nâng cao** chuyển sang giao diện đầy đủ công cụ, nút **Chế độ dễ dùng** ở đầu thanh bên trái chuyển ngược lại. Trình duyệt nhớ lựa chọn gần nhất (`localStorage`, khoá `ocp1.mode`), lần sau vào đúng chế độ đó.

Link có thể ép chế độ, không đổi lựa chọn đã lưu: `?de-dung` mở chế độ dễ dùng, `?nang-cao` mở chế độ nâng cao, link tòa / tầng không có hướng nhìn (`#tower=…&floor=…`) luôn mở chế độ nâng cao. Link cảnh nhìn (có `dir`) mở màn xem view ở chế độ của người nhận.

- **Bản đồ 3D luôn hiện.** Bên trái (trên điện thoại: nửa dưới màn hình, thu gọn được) là một khung chữ to, nút lớn để bấm chọn: số phòng ngủ, điều mong muốn (nhìn ra hồ, cây xanh, thoáng, yên tĩnh, mát buổi chiều), tầng thấp / giữa / cao, hướng ban công (8 hướng, chọn được nhiều), năm sinh chủ nhà (không bắt buộc). Không có màn hỏi đáp nào che bản đồ.
- Mỗi lần bấm, các mặt tòa phù hợp **sáng lên trên bản đồ**, tòa còn lại mờ đi, và 6 tòa tốt nhất được **ghim số**. Số trên ghim ứng với số trên thẻ gợi ý trong khung (mỗi tòa một thẻ – mặt tốt nhất của tòa).
- Bấm vào ghim hoặc vào một tòa bất kỳ: bản đồ bay tới, đứng về phía mặt ban công được gợi ý, và khung cuộn tới thẻ của tòa đó. Tòa không nằm trong gợi ý vẫn có thẻ riêng, ghi rõ điểm chưa đạt.
- Thẻ viết bằng lời thường (“Nhìn ra hồ”, “Yên tĩnh, cách đường lớn khoảng 330 m”, “Buổi chiều mùa hè nắng chiếu vào khoảng 4 tiếng”).
- Không trả về danh sách rỗng: nếu không căn nào đạt đủ thì bỏ bớt số yêu cầu ít nhất có thể và ghi rõ yêu cầu nào chưa đạt. Loại căn không bao giờ bị bỏ; hướng ban công chỉ bị bỏ sau cùng, khi bỏ một yêu cầu khác không đủ.
- “Xem cảnh nhìn từ tầng N” vào **cùng một màn xem view với chế độ nâng cao** (đổi hướng theo từng mặt tòa, dịch chỗ đứng, sơ đồ tầng để bấm chọn căn, bản đồ nhỏ, la bàn; nút to, có chữ). Khác biệt duy nhất: chế độ dễ dùng không có bảng giờ / tháng (ánh nắng, bóng đổ) và nút “Căn chỉnh” ảnh mặt bằng.
- Trên bản đồ có 4 nút lớn: phóng to, thu nhỏ, xoay, toàn cảnh. “Chữ to hơn / nhỏ hơn” có 3 cỡ, trình duyệt nhớ cỡ đã chọn. “Chế độ nâng cao” chuyển sang giao diện đầy đủ công cụ.
- Dùng chung bộ tính với thẻ Tìm theo tiêu chí (`src/finder.js`); phần giao diện nằm ở `src/easy.js`. Khung che một phần màn hình nên tâm khung nhìn 3D được dời sang giữa phần bản đồ còn thấy (`applyInset` trong `src/main.js`).
- Giới hạn: chưa có giá bán và tình trạng còn / hết căn; các yêu cầu đã chọn chưa được lưu vào link.

## Tìm view theo mã căn

Gõ mã căn để vào thẳng cảnh nhìn từ căn đó: `ZR2.1409` = tòa ZR2, tầng 14, căn 09. Chế độ dễ dùng có ô “Đã biết mã căn?” ở đầu khung; chế độ nâng cao gõ vào ô tìm tòa (Enter hoặc bấm nút “Xem view căn …”).

- **Gõ kiểu nào cũng nhận**: hoa / thường, có hay không có dấu chấm, gạch, khoảng trắng, tên phân khu, chữ đệm – `zr2 1409`, `ZR2-14-09`, `s2171215a`, `zurich 2 1409`, `tòa ZR2 tầng 14 căn 9`. Đọc được thì ô nhập tự đổi về dạng chuẩn (`ZR2.1409`; tòa có dấu chấm trong tên thì `S2.17-1215A`).
- **Chưa đúng thì gợi ý, không chỉ báo lỗi**: mới gõ tòa + tầng → hiện mọi số căn của tầng đó để bấm; sai số căn → liệt kê các căn có thật; sai tên tòa (`ZR5.1409`) hoặc chỉ gõ tên phân khu (`zurich 1409`) → hỏi lại đúng tòa nào; tầng vượt quá số tầng → nói tòa có bao nhiêu tầng.
- Trong màn xem view, dưới tên tòa có dòng “Căn ZR2.1409 · Studio · 40,8 m²”; đổi tầng thì mã đổi theo, dịch chỗ đứng đi nơi khác thì dòng này mất. Link chia sẻ mang theo số căn (`unit=09`).
- **Giới hạn**: vị trí căn lấy từ mặt bằng tầng điển hình của tòa (`data/units.json`). Tầng dùng mặt bằng khác (tầng tiện ích, tầng thấp, penthouse) vẫn mở được nhưng có dòng cảnh báo vị trí có thể lệch. Tầng `12A` được hiểu là tầng 13, `3A` là tầng 4. Ba tòa chưa có mặt bằng thì chưa tìm theo mã căn được. Phần đọc mã nằm ở `src/unitcode.js`.

## Chọn căn trên mặt bằng tầng

Trong chế độ xem view, nút **Sơ đồ tầng · chọn căn** (phím `M`) mở sơ đồ tầng: đường viền tòa đặt chồng lên ảnh mặt bằng công bố, bấm vào một căn để đứng ở mặt ngoài của căn đó và nhìn ra (`src/planpicker.js`).

Mỗi ảnh mặt bằng vẽ một kiểu (tỉ lệ, góc xoay, lề) nên cần thông số "căn" `{ s, rot, x, y }` để khớp với đường viền tòa:

- **Cả 64 tòa có ảnh mặt bằng đã căn sẵn** (15 tòa Sapphire 2 lấy ảnh từ vinhomesland.vn, các tòa khác từ vinhomeoceanpark.com.vn và masteriseland.vn). Palma 1, Palma 2 và Masteri Lakeside L3 có hình tòa dò lại ngay trên ảnh mặt bằng tầng (`plan` riêng + `fitsFloorplan` trong `data/extra-towers.json`, thông số tính tự động khi chạy `scripts/build-data.mjs`); 61 tòa còn lại có `"cal"` ghi trong `data/floorplans.json`, căn bằng công cụ `tools/plancal.html`.
- **Độ chính xác**: đủ để bấm đúng căn / đúng mặt tòa, không phải bản đo. Vài tòa đường viền OSM đơn giản hơn bản vẽ nên lệch vài mét ở đầu hồi: S1.07, LD1, LD2, PR6. Hai tòa cần lưu ý về hướng: LD3 (hình khớp nhưng la bàn in trên ảnh chỉ ngược 180°, đang tin theo hình) và BE4 (hình chữ S đối xứng, ảnh không có la bàn, lấy hướng theo BE2/BE3).
- **Chỉnh lại**: bấm **Căn chỉnh** trong sơ đồ, kéo / cuộn / xoay cho đường viền trùng hình tòa rồi **Lưu** – thông số lưu trong `localStorage` của trình duyệt và được ưu tiên hơn thông số có sẵn. Nút **Chép thông số** cho ra JSON để đưa vào `data/floorplans.json` (thay `"cal": {...}` ở cấp tòa, hoặc làm phần tử thứ ba của từng dòng trong `plans` nếu chỉ một tờ khác đi).
- **Dữ liệu căn** (dev): `http://localhost:5173/tools/unitmark.html?t=ZR3` hiện ảnh mặt bằng kèm lưới ‰ và các căn trong `data/units.json` (chấm = vị trí căn, nhãn = mã · loại · diện tích · mặt tòa suy ra); thêm `&z=2&ox=300&oy=100` để phóng to một vùng. Sửa `data/units.json` xong chạy lại `node scripts/build-data.mjs`.
- **Căn hàng loạt** (dev): `http://localhost:5173/tools/plancal.html?t=S1.05,P2,ZR1@0&cols=3&grid=1` hiện ảnh + lưới toạ độ + đường viền đã căn (`mã@n` = tờ thứ n). Trong console: `fit(mã, [x0,y0,x1,y1], hướngBắc)` khớp đường viền vào khung bao của hình tòa trên ảnh, `tweak(mã, {dx,dy,k,rot})` tinh chỉnh, `dump()` xuất JSON.
