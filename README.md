# Vinhomes Ocean Park 1, 2, 3, Smart City & Cổ Loa – bản đồ 3D & view theo tầng

**🌐 Xem trang: [timnhavinhomes.com](https://timnhavinhomes.com)**

[![Bản đồ 3D timnhavinhomes.com](public/share-2.jpg)](https://timnhavinhomes.com)

Mở thẳng từng khu: [Ocean Park 1](https://timnhavinhomes.com/?khu=ocp1) · [Ocean Park 2](https://timnhavinhomes.com/?khu=ocp2) · [Ocean Park 3](https://timnhavinhomes.com/?khu=ocp3) · [Smart City](https://timnhavinhomes.com/?khu=smartcity) · [Cổ Loa](https://timnhavinhomes.com/?khu=coloa)

Trang web dựng 3D các khu chung cư Vinhomes Ocean Park 1 (Gia Lâm, Hà Nội), Vinhomes Smart City (Nam Từ Liêm, Hà Nội), Vinhomes Ocean Park 2 và Vinhomes Ocean Park 3 (Văn Giang, Hưng Yên), Vinhomes Cổ Loa (Đông Anh, Hà Nội) từ dữ liệu OpenStreetMap và cho xem thử view từ từng tầng của mỗi tòa.

```bash
npm install
npm run dev          # mở http://localhost:5173
npm run build        # bản tĩnh trong dist/
```

## Các khu vực

Mỗi khu là một bản đồ riêng (hệ toạ độ mét riêng quanh tâm khu, phạm vi khoảng 5 × 4 km quanh dự án), không dựng dải đất nối giữa các khu. Khai báo ở [data/areas.json](data/areas.json): phạm vi tải OSM, tâm, way ranh giới dự án, danh sách phân khu (tên, màu, quy tắc nhận tòa theo tên OSM), góc nhìn *Tổng quan*.

| Khoá | Khu | Dữ liệu thô | Số liệu riêng | Tệp trang dùng |
|---|---|---|---|---|
| `ocp1` | Vinhomes Ocean Park 1 | `data/raw/osm.json` | `data/*.json` | `public/data/ocp1.json` |
| `smartcity` | Vinhomes Smart City | `data/raw/osm-smartcity.json` | `data/smartcity/*.json` | `public/data/smartcity.json` |
| `ocp2` | Vinhomes Ocean Park 2 | `data/raw/osm-ocp2.json` | `data/ocp2/*.json` | `public/data/ocp2.json` |
| `ocp3` | Vinhomes Ocean Park 3 | `data/raw/osm-ocp3.json` | `data/ocp3/*.json` | `public/data/ocp3.json` |
| `coloa` | Vinhomes Cổ Loa (Global Gate) | `data/raw/osm-coloa.json` | `data/coloa/*.json` | `public/data/coloa.json` |

- **Chuyển khu**: các nút *Ocean Park 1 / Ocean Park 2 / Ocean Park 3 / Smart City / Cổ Loa* ở đầu khung (cả hai chế độ). Bấm là tải lại trang với dữ liệu khu đó; trình duyệt nhớ khu đã chọn (`localStorage ocp1.area`).
- **Link**: địa chỉ luôn mang khu đang xem (`?khu=ocp1`, `?khu=smartcity`, `?khu=ocp2`, `?khu=ocp3`, `?khu=coloa`, ví dụ `?khu=smartcity#tower=GS1&floor=23`) nên bấm Quay lại hay gửi link đi vẫn đúng khu. Link không ghi khu mà có `#tower=…` là link Ocean Park 1 kiểu cũ nên luôn mở Ocean Park 1, kể cả khi lần trước đang xem Smart City.
- **Smart City hiện có**: 49 tòa chung cư trong 13 phân khu (Sapphire 1–4, The Miami – tên cũ The Grand Sapphire, The Sakura, The Victoria, The Tonkin, The Canopy Residences, Imperia Smart City, Imperia The Sola Park, Masteri West Heights, Lumière Evergreen), mặt bằng tòa lấy từ OSM, xem view theo tầng, tìm theo hướng / tầng / tầm nhìn / nắng / yên tĩnh / phong thủy.
- **Số tầng Smart City**: 18 tòa lấy theo báo chí / trang dự án / bản vẽ ([data/smartcity/overrides.json](data/smartcity/overrides.json): The Victoria, The Miami, The Sola Park, The Canopy, West C, SA1), 31 tòa còn lại theo OpenStreetMap; trong đó Sapphire 1, 3, 4, S2.01–S2.03, SA2, SA3, SA5 khớp với tầng cao nhất ghi trong chú giải mặt bằng. Chưa tìm được chiều cao tầng công bố nên dùng mặc định 3,3 m. Lumi Hà Nội (9 tòa của chủ đầu tư khác ở góc tây bắc) được xếp là dự án lân cận, không đưa vào tìm kiếm.
- **Mặt bằng tầng Smart City**: đủ 49/49 tòa, 95 ảnh (83 ảnh mặt bằng tầng + 12 tổng mặt bằng phân khu) từ vinhomesland.vn, masteriseland.vn và chungcudep.net, đã tải về `public/plans/` và căn sẵn với hình tòa. Hướng Bắc đọc từ mũi tên trên từng bản vẽ rồi đối chiếu với hình tòa OSM; các tòa gần như đối xứng (xoay nửa vòng trông như nhau) được đối chiếu thêm với số căn ghi trên tổng mặt bằng phân khu.
- **Dữ liệu căn Smart City** ([data/smartcity/units.json](data/smartcity/units.json)): 1.080 căn của 49 tòa, mỗi tòa một lượt đọc và một lượt kiểm tra độc lập. Các điểm cần biết:
  - *Chưa có bản vẽ cho mọi tầng*: The Victoria V1 chỉ có tầng 2–19, V2 và V3 tầng 2–10; The Canopy TC1 tầng 11–19; Lumière A1, A2 tầng 21–39; Sola Park G5, G6 từ tầng 15 (tầng dưới là văn phòng); Imperia I4, I5 tầng 11–19 và 21–38; S2.05 tầng 3–29; GS6 không ghi tầng 20; Masteri West A, West B, The Tonkin TK1, TK2, S1.05, S4.03, SA3 không có tầng 2. Lọc theo loại căn chỉ tính các tầng có bản vẽ; tìm mã căn ở tầng khác vẫn mở được kèm lời nhắc.
  - *Căn không có ở một số tầng* (`missing` trong units.json): tầng 20 có khu lánh nạn nên thường thiếu 3–7 căn, tầng 2 của nhiều tòa chỉ có vài căn. Đọc từ bảng diện tích trên bản vẽ của 23 tòa; bộ lọc bỏ qua các căn này và ô tìm mã căn báo rõ. Các tờ không có bảng theo tầng (I1–I3, S2.05…) thì chưa biết. Masteri West Heights đánh số căn khác ở tầng 20 và các tầng trên cùng nên các tầng đó chỉ có ảnh, kèm lời nhắc.
  - *Loại căn suy từ chú giải màu hoặc số phòng vẽ* (bản vẽ không ghi chữ trên từng căn): S1.05, GS5, I1–I5, G1–G6, V1–V3. Ở S1.02, các căn 01, 08, 11 được in là “1 BR / 1 BR+1” nhưng chỉ rộng 28–32 m² và vẽ một phòng, nên ghi là Studio như các tòa cùng mẫu.
  - *Diện tích* là thông thủy; riêng I1–I5 bản vẽ chỉ in một con số, không ghi rõ thông thủy hay tim tường. West C căn 08 không có diện tích vì chữ bị cắt trên ảnh; TK2 căn 07–09 đọc từ dòng chữ bị cắt một phần, khớp với các căn đối xứng ở TK1.
  - *S1.02, S2.03, S2.05, G5, G6*: hình tòa trên OSM dày hơn bản vẽ khoảng 15–25%, nên ảnh mặt bằng được căn theo chiều dài tòa; mép trước và sau của tòa lệch vài mét so với bản vẽ.
- **Ocean Park 2 hiện có** (Vinhomes Ocean Park 2 – The Empire, Hưng Yên): 33 tòa của 5 dự án – Lumière SpringBay (4), Masteri Trinity Square (9), Masteri Grand Coast (7), Lumière Ocean Crest (4), The Parkland giai đoạn 1 (9). **Tất cả còn đang xây hoặc hoàn thiện** (kiểm tra 22/12/2026), mới SpringBay đã cất nóc.
  - *Số tầng*: 27 tầng (The Parkland 35), 2 hầm, theo trang dự án / môi giới và bản vẽ ([data/ocp2/overrides.json](data/ocp2/overrides.json), [data/ocp2/extra-towers.json](data/ocp2/extra-towers.json)). Chưa dự án nào công bố chiều cao tầng nên dùng mặc định 3,3 m.
  - *Vị trí*: SpringBay lấy hình tòa từ OSM. Trinity Square có trên OSM nhưng OSM vẽ gộp khối đế, nên phần tháp dùng hình dò từ mặt bằng tổng thể (`ring` trong overrides.json), đường viền OSM thành khối đế cao ước tính 9 m. 20 tòa còn lại chưa có trên OSM: dò trên ảnh mặt bằng tổng thể rồi khớp vào bản vẽ quy hoạch 1/500 đã duyệt (Quyết định 1440/QĐ-UBND ngày 18/10/2025), sai số cỡ 5–15 m.
  - *Tên*: các tòa của Masterise có hai mã: tên bán hàng (S3, Fira, Z1) và mã kỹ thuật dùng trong bảng hàng (C3Z1, C4Z1, C5Z1); trang hiện cả hai và tìm được theo cả hai (trường `alt`). Trinity Square: C1L1 = N1, C1L2 = N2, C1Z1 = N3; C2Z1 = C1, C2Z2 = C2, C2Z3 = C3; C3L1 = S1, C3L2 = S2, C3Z1 = S3 (in trên tổng mặt bằng). Chú ý tòa C1–C3 trùng chữ đầu với mã kỹ thuật: C3Z1 là tòa S3, không phải tòa C3. Tiền tố C4 (SpringBay) lấy từ bảng hàng, C5 (Grand Coast) in trên bản vẽ. Hai tòa Ocean Crest chưa công bố tên được gọi tạm là “OC Nam”, “OC Tây”.
  - *Mặt bằng tầng*: 30/33 tòa, 116 ảnh; 598 căn trong [data/ocp2/units.json](data/ocp2/units.json), mỗi tòa một lượt đọc và một lượt kiểm tra độc lập. Chưa có: M2, OC Nam, OC Tây; tầng 26 Feliz; tầng 27 của SpringBay, N1–N3, Grand Coast và Ocean Crest. Z3 tầng 5–7 có bố trí riêng nên chỉ có ảnh.
  - *Hướng*: mũi tên Bắc in trên bản vẽ lệch 1–11° so với hình tòa trên bản đồ; đang theo hình tòa. Với các tòa gần đối xứng (C1–C3, S3, N3, Z1–Z3, P1–P5, M1, M3), chiều nào là Bắc dựa vào mũi tên trên bản vẽ.
  - *Nhà thấp tầng*: OSM mới vẽ khoảng 400 nhà trong ranh giới, nên bù thêm khoảng 3.600 nhà nhận dạng từ ảnh vệ tinh (Google Open Buildings v3, CC BY 4.0, và Microsoft; tệp `data/raw/buildings-ocp2.json`, tải bằng `scripts/fetch-buildings.mjs`). Lúc dựng bỏ nhà trùng OSM, nhà quanh chân tòa dưới 75 m (công trường), nhà nhận dạng kém chắc chắn. Chiều cao là ước lượng, nhà mới xây có thể chưa có.
  - *Chưa dựng*: 23 tòa giai đoạn sau của The Parkland, nên view quanh đó thực tế sẽ kín hơn mô hình.
  - Chứng cứ từng mục (tòa, tiến độ, tiện ích): `data/raw/ocp2-evidence.json`.
- **Ocean Park 3 hiện có** (Vinhomes Ocean Park 3 – The Crown, tên quy hoạch là khu đô thị Đại An): 14 tòa của 2 dự án (kiểm tra 22/12/2026).
  - *Masteri Era Landmark*: 10 tòa, 28 tầng, 2 hầm, **đang xây**: The Spark S1–S3, The Vision V1, V2, V3, V3A, The Flow F1–F3 (F3 cất nóc 17/10/2026). Mã kỹ thuật dùng trong bảng hàng: C1Z1–C1Z3 = S1–S3; C2Z1–C2Z4 = V1, V2, V3, V3A; C3Z1–C3Z3 = F1–F3. Các mã này trùng chữ với Trinity Square ở Ocean Park 2 nhưng là tòa khác; trang tìm mã trong khu đang xem.
  - *The CityOn* (MIK Group): khu A gồm 4 tòa, 35 tầng, **chưa khởi công**, vẽ mờ. Mới công bố tên tòa A2, ba tòa kia gọi tạm là “CO Bắc”, “CO Nam”, “CO Đông”. 19 tòa còn lại của dự án chỉ có nét vẽ quy hoạch nên không dựng. OSM còn ghi lô này là “NOXH”; quyết định 1441/QĐ-UBND ngày 18/10/2025 đã chuyển thành nhà ở thương mại cao tầng.
  - *Vị trí*: OSM chưa có tòa nào. Hình tòa dò từ mặt bằng tổng thể, khớp vào đường trên OSM; The Spark và The Flow đã so với móng thấy trên ảnh vệ tinh (lệch khoảng 5 m), The Vision V1–V3 khoảng 10 m, The CityOn 5–15 m. Chưa có chiều cao tầng công bố nên dùng mặc định 3,3 m.
  - *Mặt bằng tầng*: 11/14 tòa, 29 ảnh và 2 tổng mặt bằng; 220 căn trong [data/ocp3/units.json](data/ocp3/units.json), mỗi tòa một lượt đọc và một lượt kiểm tra độc lập. Tầng 28 của The Spark và tầng 32–35 của A2 chia căn, đánh số khác nên chỉ có ảnh. Chưa có: tầng 28 của The Vision và The Flow, ba tòa CityOn chưa có tên.
  - *Hướng*: mũi tên Bắc trên bản vẽ Era Landmark lệch 5–6° so với hình tòa trên bản đồ; đang theo hình tòa.
  - *Nhà thấp tầng*: cả OSM lẫn dữ liệu nhà từ ảnh vệ tinh đều thiếu phần lớn nhà trong khu, nên `scripts/fill-rows.mjs` thêm khoảng 1.660 dãy nhà **minh họa** dọc các phố nội khu (`fillRows` trong areas.json), đã so với ảnh vệ tinh. Lô trống, lô đang xây khai báo ở `clear` để không đặt nhà vào đó.
  - *Chưa dựng*: The Fullton (nhà thấp tầng phía bắc sông, đang xây) và tháp văn phòng 30 tầng cạnh Vành đai 3,5 (chưa lên tầng) chỉ có nhãn.
  - Chứng cứ từng mục: `data/raw/ocp3-evidence.json`.
- **Cổ Loa hiện có** (tên thương mại Vinhomes Global Gate, 385 ha): 12 tòa 45 tầng của 5 dự án (kiểm tra 22/12/2026).
  - *Masteri Grand Avenue*: S1 (The Sunrise), S2 (The Sunset), cất nóc 16/12/2026. *LUMIÈRE Prime Hills*: Skyline (B1), Cityline (A1) và tháp văn phòng, cất nóc 16/12/2026. *LUMIÈRE Essence Peak*: Peak 1 (Y2), Peak 2 (Y3), đang xây. *The Continental*: Atlantic (Y4), Pacific (Y5), cất nóc 20/11/2026. *The Cosmopolitan*: Mayfair (M1), Monaco (M2), Madison (M3), đang xây.
  - *Hình và vị trí*: OSM có 5 tòa đầu nhưng vẽ tay, rộng hơn thật 3–7%, nên bốn tòa căn hộ dùng hình lấy từ mặt bằng tầng, giữ tâm và góc của OSM. Bảy tòa còn lại dò từ mặt bằng tổng thể, đặt vào lô đất trên OSM, sai số khoảng 5–7 m. Chưa có chiều cao tầng công bố nên dùng mặc định 3,3 m.
  - *Mặt bằng tầng*: 11/12 tòa (trừ tháp văn phòng), 60 ảnh và 5 tổng mặt bằng. Căn hộ đọc trên **mọi** tờ, mỗi tờ một lượt đọc và một lượt kiểm tra độc lập. Nhiều tòa đánh số căn khác nhau theo dải tầng (tầng 27 ở Masterise, tầng 10 ở The Continental, gần như mọi dải ở Peak 1 và Peak 2), nên units.json có thêm `more`: bố trí hoặc diện tích riêng của từng dải tầng.
  - *Chưa có bản vẽ*: tầng 41 và 43 của Cityline, tầng 44–45 của 6 tòa Masterise. Dải tầng của tờ điển hình Atlantic, Pacific là suy ra (bản vẽ không in số tầng).
  - *Mã căn*: The Continental dùng chữ đầu tòa trên bảng hàng (`A.0312`, `P.2102`, khai báo `prefix`) và ghi tầng 13, 14 là 12A, 15A (`floor15A`).
  - *Hướng*: mũi tên Bắc trên bản vẽ Masteri Grand Avenue lệch khoảng 18–20° so với hình tòa trên bản đồ, các dự án khác lệch 0–5°; đang theo hình tòa.
  - *Trung tâm Triển lãm Việt Nam*: vẽ mái vòm cao 56 m (`dome` trong overrides.json); mép mái 12 m, chiều cao Khối A và VinPalace là ước tính.
  - *Chưa dựng*: khách sạn 42 tầng và tòa văn phòng 24 tầng cạnh hồ (khởi công 26/3/2026, chưa có bản vẽ vị trí từng tòa), tòa chữ Y trên lô 1453973744 (chưa kiểm chứng được), Vincom, ga Cổ Loa, cầu Tứ Liên.
  - Chứng cứ từng mục: `data/raw/coloa-evidence.json`.
- **Ocean Park 2 và 3 chung một bản đồ** (`merged` trong areas.json, `scripts/merge-areas.mjs`): hai khu vẫn dựng riêng thành `ocp2.json`, `ocp3.json` rồi ghép thành `public/data/ocp23.json` mà trang dùng cho cả hai nút. Dựng lại một khu thì tệp ghép tự làm lại.
  - *Ghép*: gốc toạ độ là gốc của Ocean Park 2, Ocean Park 3 chỉ dịch song song nên hướng mặt, vị trí căn giữ nguyên. Nhà, đường, hồ ở dải giáp ranh chỉ vẽ một lần; trong ranh giới khu nào thì lấy theo dữ liệu của khu đó.
  - *Nút khu* ([src/areas.js](src/areas.js)): bấm Ocean Park 2 / 3 là bay tới khu đó, không tải lại. Ô “Tìm ở cả Ocean Park 2 và 3” (mặc định bật, nhớ ở `localStorage ocp1.bothAreas`) quyết định danh sách, bộ lọc và mã căn lấy cả hai hay chỉ khu đang chọn; tòa của khu kia vẫn hiện trên bản đồ. Đang tìm cả hai thì *Tổng quan / Toàn cảnh* lùi ra thấy cả hai khu, và ở chế độ dễ dùng tòa của khu đang chọn xếp trước.
  - *Trùng mã*: S1, S2, S3 và năm mã kỹ thuật (C1Z1, C2Z1…) có ở cả hai khu. Gõ `S1.1205` thì trang hỏi lại; gõ kèm tên khu (`OP3 S1.1205`, `ocean park 2 s1 1205`) hoặc tên dự án (`trinity s1 1205`, `spark 1 1205`) thì vào thẳng.
  - *Link*: `?khu=` là khu của tòa, `x`, `y` theo gốc toạ độ riêng của khu đó, nên link cũ và link mới như nhau.
  - `neighbors` trong areas.json (tòa của khu bên ở nhóm “Lân cận”) chỉ còn dùng khi dựng từng tệp riêng.
- **Thêm khu mới**: thêm một mục vào `data/areas.json`, chạy `node scripts/fetch-osm.mjs <khoá>` rồi `npm run data`. Trang tự có thêm nút chuyển khu (danh mục ở `public/data/areas.json` do bước dựng ghi ra).

## Dữ liệu

Các lệnh dưới đây chạy cho mọi khu; thêm khoá khu để chỉ chạy một khu (`node scripts/fetch-osm.mjs smartcity`, `node scripts/build-data.mjs ocp1`). Phần mô tả tệp số liệu là của Ocean Park 1; các khu kia dùng các tệp cùng tên trong `data/smartcity/`, `data/ocp2/`, `data/ocp3/` (tệp nào chưa có coi như rỗng).

- `npm run data:fetch` – tải lại OSM (Overpass) vào tệp thô của từng khu rồi dựng lại `public/data/<khoá>.json`. Máy chủ Overpass công cộng hay báo bận; lệnh tự thử lại 3 lượt trên 3 máy chủ.
- `npm run data` – chỉ dựng lại từ dữ liệu thô sẵn có.
- `data/overrides.json` – số liệu công bố của từng tòa (số tầng, nguồn, chiều cao tầng theo phân khu), được ưu tiên hơn OSM. Sửa ở đây khi có số liệu chính xác hơn.
- `data/floorplans.json` – link ảnh mặt bằng tầng công bố của từng tòa (theo tầng hoặc mặt bằng điển hình) và tổng mặt bằng phân khu. Ảnh được **tải về `public/plans/`** (350 ảnh của cả ba khu, khoảng 153 MB) nên trang không phụ thuộc trang nguồn còn giữ ảnh hay không; link gốc chỉ còn dùng để ghi nguồn và cho nút *Mở ảnh gốc*. Nếu bản lưu của một ảnh bị thiếu, trang tự thử lại ảnh ở trang nguồn.
- `npm run plans` – tải những ảnh mặt bằng chưa có (ví dụ sau khi thêm ảnh vào `data/floorplans.json`) rồi dựng lại dữ liệu; `npm run plans:check` so bản lưu với sha256 trong `data/plans-manifest.json`; `node scripts/fetch-plans.mjs --force` tải lại tất cả – ảnh nào trang nguồn đã **đổi nội dung** thì bản cũ được giữ nguyên, bản mới lưu cạnh đó với đuôi `.new` để tự so sánh (thông số căn ảnh và `data/units.json` đang khớp với bản cũ).
- `data/extra-towers.json` – các tòa đang xây / sắp xây chưa có trên OSM (Masteri Lakeside, LUMIÈRE Orient Pearl, The Senique Hanoi). Mặt bằng dò theo pixel trên ảnh mặt bằng tổng thể của dự án, mỗi dự án có một phép neo (`plan`) vào góc lô đất trên OSM; vị trí chỉ xấp xỉ (sai số cỡ 10–15 m). Khi OSM vẽ các tòa này thì xoá khỏi tệp để tránh trùng.
- `tools/trace.html` – trang phụ trợ khi chạy `npm run dev` (`/tools/trace.html?lat=…&lon=…&z=19`): ảnh vệ tinh kèm lưới mét cục bộ và đường bao các tòa, dùng để kiểm tra vị trí mặt bằng.

Mặt bằng tòa nhà lấy từ OSM. Chưa tòa chung cư nào có chiều cao công bố bằng mét, nên chiều cao = tầng 1 cao 4,5 m + (số tầng − 1) × chiều cao tầng + 3,5 m tum mái. Chiều cao tầng: Sapphire 3,2 m, Zenpark 3,4 m (theo trang dự án); Pavilion và Masteri 3,4 m (suy từ trần thông thủy); các phân khu còn lại mặc định 3,3 m. Dữ liệu © OpenStreetMap contributors (ODbL).

Trong màn xem view, góc phải trên có hai nút:

- **Chia sẻ link** – lấy link của đúng cảnh đang xem. Máy tính: chép vào bộ nhớ tạm; điện thoại: mở bảng chia sẻ của máy (Zalo, Messenger…). Người nhận mở link là vào thẳng cảnh đó; bấm “Quay lại bản đồ” thì về chế độ của chính họ (lần đầu vào: chế độ dễ dùng).
- **Ẩn bảng chọn** (phím `H`) – ẩn mọi bảng điều khiển, chỉ để lại cảnh nhìn, dòng tên tòa / tầng / hướng, bản đồ nhỏ và la bàn ở góc phải dưới. Bấm “Hiện bảng chọn” (hoặc `H`, `Esc`) để hiện lại.

Link cảnh nhìn: `#tower=S1.05&floor=18&dir=135&x=…&y=…` (tòa, tầng, hướng nhìn theo độ tính từ Bắc, chỗ đứng theo mét; thêm `pitch`, `zoom` nếu người gửi đã ngẩng / cúi hoặc phóng to). Link cũ chỉ có `tower`, `floor`, `dir` vẫn dùng được: đứng giữa mặt tòa quay về hướng đó. Link chỉ có `tower` (không có `dir`) mở tòa đó trên bản đồ ở chế độ nâng cao.

## Tiện ích (bệnh viện, trường học, siêu thị, công viên, nhà để xe)

- Danh sách soạn tay, mỗi khu một tệp: `data/amenities.json` (Ocean Park 1), `data/smartcity/amenities.json`, `data/ocp2/amenities.json`, `data/ocp3/amenities.json` và `data/coloa/amenities.json`. Cách ghi từng mục nằm ở `_comment` đầu tệp; mỗi mục có `src` là nguồn. Sửa xong chạy `npm run data`.
- Hình khu đất lấy từ OSM, lưu ở `data/raw/poi-<khu>.json`; tải lại riêng phần này bằng `node scripts/fetch-osm.mjs --poi`. Danh sách cửa hàng AEON MaxValu lưu ở `data/raw/aeon-maxvalu.txt`.
- Bản đồ: ghim màu theo loại, bấm để xem thẻ; bật / tắt bằng ô "Tiện ích" (nâng cao, máy tính) hoặc nút "Ẩn tiện ích" (dễ dùng, điện thoại), trình duyệt nhớ lựa chọn (`ocp1.amen`). Siêu thị nhỏ và bể bơi chỉ hiện khi phóng gần. Công viên chưa có tên trên OSM không ghim sẵn, chỉ dùng để tính công viên gần nhất.
- Bảng tòa liệt kê chỗ đang mở gần nhất của mỗi loại, thẻ ở chế độ dễ dùng có dòng "Gần tòa". Chỗ đang xây, dự kiến hoặc chưa rõ đã mở chưa thì có ghim mờ nhưng không tính là gần nhất.
- Khoảng cách là đường chim bay từ giữa tòa tới mép khu đất; phút đi bộ ước lượng = khoảng cách × 1,3 ÷ 75 m/phút.
- Nhà để xe nhiều tầng (`parking`): không ghi số chỗ đỗ và giá vé vì chỉ có nguồn quảng cáo hoặc đã cũ. Vị trí Vinhomes GreenHub theo video môi giới, chưa có nguồn chính thức.
- Chứng cứ của từng mục (nguồn, ngày, kết quả kiểm tra chéo ngày 22/12/2026) lưu ở `data/raw/amenities-evidence.json`; danh sách cửa hàng của AEON MaxValu và WinMart ở `data/raw/stores-official.json`. Mục nào chưa đủ chứng cứ thì để `status: unknown`.
- `byId` trong `data/overrides.json` sửa tên, số tầng cho công trình không có mã tòa (theo mã OSM).
- Chưa có: phòng khám, nhà thuốc và nhóm trẻ tư nhân nhỏ (chỉ có nguồn cũ hoặc không rõ vị trí). Ocean Park 1 chưa có bệnh viện nào đang mở trong khu.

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

Kết quả là danh sách **mặt tòa + dải tầng** thoả tất cả tiêu chí, xếp theo điểm tầm nhìn và độ yên tĩnh. Bấm một dòng để bay tới tòa (đặt sẵn tầng giữa của dải tầng đạt), bấm **Xem view** để đứng ngay ở mặt đó. Trên bản đồ, tòa không khớp bị làm mờ; mặt tòa khớp được viền vàng theo đúng dải tầng (3D) và viền mép mái (2D).

Cách tính ([src/finder.js](src/finder.js)): mỗi mặt tòa lấy tối đa 6 điểm đứng dọc mặt, mỗi điểm bắn 17 tia (±80° quanh pháp tuyến) và ghi lại các vật chắn (tòa cao tầng trong 1,5 km, nhà thấp tầng trong 800 m) cùng các đoạn mặt nước / cây xanh mà tia đi qua; chỉ số từng tầng suy ra từ độ cao mắt của tầng đó.

Giới hạn cần biết:

- Đơn vị kết quả là **mặt tòa và dải tầng**; khi bật *Loại căn* thì có thêm danh sách căn của mặt đó, nhưng chỉ số tầm nhìn / nắng vẫn tính cho cả mặt tòa chứ không riêng từng căn. Muốn xem căn cụ thể: vào *Xem view* → *Mặt bằng* rồi bấm vào căn.
- Loại căn lấy từ [data/units.json](data/units.json): 1.444 căn của 64 tòa, đọc bằng mắt từ ảnh **mặt bằng tầng điển hình** của từng tòa (loại, diện tích thông thủy, vị trí, phía căn nhìn ra) nên có thể sai lệch nhỏ. Vì vậy khi lọc theo loại căn, chỉ các tầng dùng mặt bằng điển hình đó được xét (ví dụ ZR1: tầng 10–19, 21–37; The Senique: bản vẽ chỉ có các tầng chẵn 2–18), và 3 tòa chưa có ảnh mặt bằng (hai tòa LUMIÈRE chưa mở bán và một tòa chưa rõ tên) bị bỏ qua. Ở các tòa Sapphire 1 và 2 mà bản vẽ ghi hai bộ diện tích (tầng thấp / tầng cao, lệch 0,2–0,3 m²), dữ liệu lấy bộ của dải tầng cao.
  - Đã đối chiếu lại toàn bộ 64 tòa với ảnh gốc: sửa 1 mã căn, 2 loại căn, 62 diện tích (hầu hết lệch 0,2–0,5 m²), 71 phía nhìn (phần lớn là đổi mặt chính của căn góc theo phía phòng khách), 80 vị trí và tỉ lệ ảnh của 22 tòa.
  - Mỗi ảnh chỉ áp cho đúng các tầng in trên bản vẽ; tầng khác hiện “Chưa có dữ liệu mặt bằng tầng này”. Ít tầng nhất là PR6 (9–11, 36, 38) và PR3 (8–11, 13–14, 16–18, 21).
  - *Hình tòa trên OpenStreetMap khác bản vẽ*: PR6 (khối giữa vẽ hẹp hơn thật nên căn 10, 11, 14, 15 nằm ngoài hình tòa), LD1, LD3, BE1, S1.05, S1.06, S1.07. Ảnh được căn theo chiều dài tòa; chỗ đứng khi xem view có thể lệch vài mét, riêng hai đầu khối giữa của PR6 tới khoảng 17 m. Hướng nhìn không bị ảnh hưởng.
  - La bàn in trên bản vẽ LD3 bị ngược 180° so với key plan và tổng mặt bằng; dữ liệu dùng hướng theo bản đồ.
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
- **Hợp tuổi**: nhập năm sinh là hiện bốn hướng hợp tuổi (Bát trạch) và bốn số cuối tầng hợp tuổi (nạp âm), mặc định chọn hết; bấm từng mục để tắt / chọn lại, hoặc “Tắt hết / Chọn hết”. Đổi năm sinh thì chọn lại từ đầu.
- “Xem cảnh nhìn từ tầng N” vào **cùng một màn xem view với chế độ nâng cao** (đổi hướng theo từng mặt tòa, dịch chỗ đứng, sơ đồ tầng để bấm chọn căn, bản đồ nhỏ, la bàn; nút to, có chữ). Khác biệt duy nhất: chế độ dễ dùng không có bảng giờ / tháng (ánh nắng, bóng đổ) và nút “Căn chỉnh” ảnh mặt bằng.
- Trên bản đồ có 4 nút lớn: phóng to, thu nhỏ, xoay, toàn cảnh. “Chữ to hơn / nhỏ hơn” có 3 cỡ, trình duyệt nhớ cỡ đã chọn. “Chế độ nâng cao” chuyển sang giao diện đầy đủ công cụ.
- Dùng chung bộ tính với thẻ Tìm theo tiêu chí (`src/finder.js`); phần giao diện nằm ở `src/easy.js`. Khung che một phần màn hình nên tâm khung nhìn 3D được dời sang giữa phần bản đồ còn thấy (`applyInset` trong `src/main.js`).
- Giới hạn: chưa có giá bán và tình trạng còn / hết căn; các yêu cầu đã chọn chưa được lưu vào link.

## Nút thông tin (liên hệ, ủng hộ)

Nút ⓘ ở góc trên bên phải của trang chính (cả hai chế độ; ẩn khi đang xem view). Email, tài khoản nằm ở `OWNER` đầu tệp `src/about.js`; ảnh QR ở `public/about/qr-tpbank.svg` (để hiện) và `.png` (để lưu về máy), vẽ lại từ nội dung mã VietQR gốc. Đổi ảnh QR thì quét thử lại để chắc chắn đúng số tài khoản.

## Biểu tượng, thẻ chia sẻ và Google

- Biểu tượng: `public/favicon.svg` là bản gốc; `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` xuất từ đó.
- Ảnh hiện khi gửi link qua Zalo, Facebook: `public/share-2.jpg` (1200 × 630), chụp từ trang dev `tools/share.html` bằng Chrome không giao diện (`--headless=new --window-size=1200,630 --force-device-scale-factor=2 --virtual-time-budget=20000 --screenshot=…`) rồi thu về 1200 × 630. `share.jpg` là ảnh cũ, giữ lại cho các link đã gửi trước đây. Tiêu đề, mô tả nằm ở đầu `index.html`. Các mạng này lưu lại bản cũ khá lâu; đổi ảnh thì nên đổi cả tên tệp.
- `public/robots.txt`, `public/sitemap.xml`: thêm khu mới thì thêm một dòng `?khu=…` vào sitemap.

## Tìm view theo mã căn

Gõ mã căn để vào thẳng cảnh nhìn từ căn đó: `ZR2.1409` = tòa ZR2, tầng 14, căn 09. Chế độ dễ dùng có ô “Đã biết mã căn?” ở đầu khung; chế độ nâng cao gõ vào ô tìm tòa (Enter hoặc bấm nút “Xem view căn …”).

- **Gõ kiểu nào cũng nhận**: hoa / thường, có hay không có dấu chấm, gạch, khoảng trắng, tên phân khu, chữ đệm – `zr2 1409`, `ZR2-14-09`, `s2171215a`, `zurich 2 1409`, `tòa ZR2 tầng 14 căn 9`. Đọc được thì ô nhập tự đổi về dạng chuẩn (`ZR2.1409`; tòa có dấu chấm trong tên thì `S2.17-1215A`).
- **Chưa đúng thì gợi ý, không chỉ báo lỗi**: mới gõ tòa + tầng → hiện mọi số căn của tầng đó để bấm; sai số căn → liệt kê các căn có thật; sai tên tòa (`ZR5.1409`) hoặc chỉ gõ tên phân khu (`zurich 1409`) → hỏi lại đúng tòa nào; tầng vượt quá số tầng → nói tòa có bao nhiêu tầng.
- Trong màn xem view, dưới tên tòa có dòng “Căn ZR2.1409 · Studio · 40,8 m²”; đổi tầng thì mã đổi theo, dịch chỗ đứng đi nơi khác thì dòng này mất. Link chia sẻ mang theo số căn (`unit=09`).
- **Giới hạn**: vị trí căn lấy từ mặt bằng tầng điển hình của tòa (`data/units.json`). Tầng dùng mặt bằng khác (tầng tiện ích, tầng thấp, penthouse) vẫn mở được nhưng có dòng cảnh báo vị trí có thể lệch. Tầng `12A` được hiểu là tầng 13, `3A` là tầng 4. Ba tòa của Ocean Park 1 chưa có mặt bằng thì chưa tìm theo mã căn được. Phần đọc mã nằm ở `src/unitcode.js`.

## Chọn căn trên mặt bằng tầng

Trong chế độ xem view, nút **Sơ đồ tầng · chọn căn** (phím `M`) mở sơ đồ tầng: đường viền tòa đặt chồng lên ảnh mặt bằng công bố, bấm vào một căn để đứng ở mặt ngoài của căn đó và nhìn ra (`src/planpicker.js`).

Mỗi ảnh mặt bằng vẽ một kiểu (tỉ lệ, góc xoay, lề) nên cần thông số "căn" `{ s, rot, x, y }` để khớp với đường viền tòa:

- **Cả 64 tòa có ảnh mặt bằng của Ocean Park 1 đã căn sẵn** (15 tòa Sapphire 2 lấy ảnh từ vinhomesland.vn, các tòa khác từ vinhomeoceanpark.com.vn và masteriseland.vn). Palma 1, Palma 2 và Masteri Lakeside L3 có hình tòa dò lại ngay trên ảnh mặt bằng tầng (`plan` riêng + `fitsFloorplan` trong `data/extra-towers.json`, thông số tính tự động khi chạy `scripts/build-data.mjs`); 61 tòa còn lại có `"cal"` ghi trong `data/floorplans.json`, căn bằng công cụ `tools/plancal.html`.
- **Độ chính xác**: đủ để bấm đúng căn / đúng mặt tòa, không phải bản đo. Vài tòa đường viền OSM đơn giản hơn bản vẽ nên lệch vài mét ở đầu hồi: S1.07, LD1, LD2, PR6. Hai tòa cần lưu ý về hướng: LD3 (hình khớp nhưng la bàn in trên ảnh chỉ ngược 180°, đang tin theo hình) và BE4 (hình chữ S đối xứng, ảnh không có la bàn, lấy hướng theo BE2/BE3).
- **Chỉnh lại**: bấm **Căn chỉnh** trong sơ đồ, kéo / cuộn / xoay cho đường viền trùng hình tòa rồi **Lưu** – thông số lưu trong `localStorage` của trình duyệt và được ưu tiên hơn thông số có sẵn. Nút **Chép thông số** cho ra JSON để đưa vào `data/floorplans.json` (thay `"cal": {...}` ở cấp tòa, hoặc làm phần tử thứ ba của từng dòng trong `plans` nếu chỉ một tờ khác đi).
- **Dữ liệu căn** (dev): `http://localhost:5173/tools/unitmark.html?t=ZR3` hiện ảnh mặt bằng kèm lưới ‰ và các căn trong `data/units.json` (chấm = vị trí căn, nhãn = mã · loại · diện tích · mặt tòa suy ra); thêm `&z=2&ox=300&oy=100` để phóng to một vùng. Sửa `data/units.json` xong chạy lại `node scripts/build-data.mjs`.
- **Căn hàng loạt** (dev): `http://localhost:5173/tools/plancal.html?t=S1.05,P2,ZR1@0&cols=3&grid=1` hiện ảnh + lưới toạ độ + đường viền đã căn (`mã@n` = tờ thứ n). Trong console: `fit(mã, [x0,y0,x1,y1], hướngBắc)` khớp đường viền vào khung bao của hình tòa trên ảnh, `tweak(mã, {dx,dy,k,rot})` tinh chỉnh, `dump()` xuất JSON.

## Giấy phép

Mã nguồn theo giấy phép [MIT](LICENSE). Dữ liệu bản đồ theo ODbL (© OpenStreetMap contributors) và CC BY 4.0 (Google Open Buildings). Ảnh mặt bằng tầng và thông tin cá nhân của chủ trang **không** thuộc giấy phép này. Chi tiết: [LICENSE-DATA.md](LICENSE-DATA.md).
