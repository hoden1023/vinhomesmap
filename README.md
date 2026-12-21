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

Liên kết chia sẻ: `#tower=S1.05&floor=18&dir=135` (tòa, tầng, hướng nhìn theo độ tính từ Bắc).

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

Kết quả là danh sách **mặt tòa + dải tầng** thoả tất cả tiêu chí, xếp theo điểm tầm nhìn và độ yên tĩnh. Bấm một dòng để bay tới tòa (đặt sẵn tầng đẹp nhất), bấm **Xem view** để đứng ngay ở mặt đó. Trên bản đồ, tòa không khớp bị làm mờ; mặt tòa khớp được viền vàng theo đúng dải tầng (3D) và viền mép mái (2D).

Cách tính ([src/finder.js](src/finder.js)): mỗi mặt tòa lấy tối đa 6 điểm đứng dọc mặt, mỗi điểm bắn 17 tia (±80° quanh pháp tuyến) và ghi lại các vật chắn (tòa cao tầng trong 1,5 km, nhà thấp tầng trong 800 m) cùng các đoạn mặt nước / cây xanh mà tia đi qua; chỉ số từng tầng suy ra từ độ cao mắt của tầng đó.

Giới hạn cần biết:

- Đơn vị kết quả là **mặt tòa và dải tầng**; khi bật *Loại căn* thì có thêm danh sách căn của mặt đó, nhưng chỉ số tầm nhìn / nắng vẫn tính cho cả mặt tòa chứ không riêng từng căn. Muốn xem căn cụ thể: vào *Xem view* → *Mặt bằng* rồi bấm vào căn.
- Loại căn lấy từ [data/units.json](data/units.json): 1.444 căn của 64 tòa, đọc bằng mắt từ ảnh **mặt bằng tầng điển hình** của từng tòa (loại, diện tích thông thủy, vị trí, phía căn nhìn ra) nên có thể sai lệch nhỏ. Vì vậy khi lọc theo loại căn, chỉ các tầng dùng mặt bằng điển hình đó được xét (ví dụ ZR1: tầng 10–19, 21–37; The Senique: bản vẽ chỉ có các tầng chẵn 2–18), và 3 tòa chưa có ảnh mặt bằng (hai tòa LUMIÈRE chưa mở bán và một tòa chưa rõ tên) bị bỏ qua. Ở các tòa Sapphire 2 mà bản vẽ ghi hai bộ diện tích (tầng thấp / tầng cao, lệch 0,2–0,3 m²), dữ liệu lấy bộ của dải tầng cao.
- Căn "+1" (1PN+1, 2PN+1) xếp chung với loại gốc; 3PN+ gồm cả 4PN và duplex. Căn góc được tính cho cả hai mặt tòa.
- Cây cối không được tính là vật chắn; tòa đang xây dùng chiều cao dự kiến.
- "Yên tĩnh" chỉ dựa vào khoảng cách tới đường lớn, không có số liệu đo tiếng ồn.
- Phong thủy chỉ theo Bát trạch với hướng ban công; trường phái lấy hướng cửa chính sẽ cho kết quả khác.

## Chọn căn trên mặt bằng tầng

Trong chế độ xem view, nút **Mặt bằng** (phím `M`) mở sơ đồ tầng: đường viền tòa đặt chồng lên ảnh mặt bằng công bố, bấm vào một căn để đứng ở mặt ngoài của căn đó và nhìn ra (`src/planpicker.js`).

Mỗi ảnh mặt bằng vẽ một kiểu (tỉ lệ, góc xoay, lề) nên cần thông số "căn" `{ s, rot, x, y }` để khớp với đường viền tòa:

- **Cả 64 tòa có ảnh mặt bằng đã căn sẵn** (15 tòa Sapphire 2 lấy ảnh từ vinhomesland.vn, các tòa khác từ vinhomeoceanpark.com.vn và masteriseland.vn). Palma 1, Palma 2 và Masteri Lakeside L3 có hình tòa dò lại ngay trên ảnh mặt bằng tầng (`plan` riêng + `fitsFloorplan` trong `data/extra-towers.json`, thông số tính tự động khi chạy `scripts/build-data.mjs`); 61 tòa còn lại có `"cal"` ghi trong `data/floorplans.json`, căn bằng công cụ `tools/plancal.html`.
- **Độ chính xác**: đủ để bấm đúng căn / đúng mặt tòa, không phải bản đo. Vài tòa đường viền OSM đơn giản hơn bản vẽ nên lệch vài mét ở đầu hồi: S1.07, LD1, LD2, PR6. Hai tòa cần lưu ý về hướng: LD3 (hình khớp nhưng la bàn in trên ảnh chỉ ngược 180°, đang tin theo hình) và BE4 (hình chữ S đối xứng, ảnh không có la bàn, lấy hướng theo BE2/BE3).
- **Chỉnh lại**: bấm **Căn chỉnh** trong sơ đồ, kéo / cuộn / xoay cho đường viền trùng hình tòa rồi **Lưu** – thông số lưu trong `localStorage` của trình duyệt và được ưu tiên hơn thông số có sẵn. Nút **Chép thông số** cho ra JSON để đưa vào `data/floorplans.json` (thay `"cal": {...}` ở cấp tòa, hoặc làm phần tử thứ ba của từng dòng trong `plans` nếu chỉ một tờ khác đi).
- **Dữ liệu căn** (dev): `http://localhost:5173/tools/unitmark.html?t=ZR3` hiện ảnh mặt bằng kèm lưới ‰ và các căn trong `data/units.json` (chấm = vị trí căn, nhãn = mã · loại · diện tích · mặt tòa suy ra); thêm `&z=2&ox=300&oy=100` để phóng to một vùng. Sửa `data/units.json` xong chạy lại `node scripts/build-data.mjs`.
- **Căn hàng loạt** (dev): `http://localhost:5173/tools/plancal.html?t=S1.05,P2,ZR1@0&cols=3&grid=1` hiện ảnh + lưới toạ độ + đường viền đã căn (`mã@n` = tờ thứ n). Trong console: `fit(mã, [x0,y0,x1,y1], hướngBắc)` khớp đường viền vào khung bao của hình tòa trên ảnh, `tweak(mã, {dx,dy,k,rot})` tinh chỉnh, `dump()` xuất JSON.
