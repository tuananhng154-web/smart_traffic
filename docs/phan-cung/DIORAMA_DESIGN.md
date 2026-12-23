# BẢN VẼ THIẾT KẾ SA BÀN 1/4 NGÃ TƯ (CHỮ L) — 50 × 50 cm
**Dự án:** Hệ thống Giao thông Thông minh IoT — Nhóm 02  
**Bố cục:** **1/4 Ngã tư (dạng chữ L)** gồm **2 nhánh đường dài `35 cm`** + **1 ô Ngã tư `15 × 15 cm`** + **1 góc vỉa hè trung tâm `35 × 35 cm`**  
**Phần cứng tích hợp:** ESP32-C3 Dual USB • 2x `RFID RC522` • 3x `IR` • 1x `HC-SR04` (`3.3V`) • 2 Module đèn • 2 LED 7 thanh `5161AS` • `3x 74HC595` • `Buzzer` *(toàn mạch chạy đồng bộ `3V3`!)*

---

## 1. Tại sao bố cục 1/4 ngã tư (`50 × 50 cm`) là thiết kế tối ưu nhất?

> **Cập nhật 23/12/2026:** vị trí lắp cảm biến thực tế đã chỉnh về **`IR #1 = 15 cm`**, **`IR #2 = 23 cm`**, **`HC-SR04 Làn B = 30 cm`** (bản vẽ cắt bìa bên dưới là thiết kế gốc `35 cm`).

* **Độ dài đường chờ tối đa (`35 cm` mỗi nhánh):** Xếp thoải mái **3–4 chiếc ô tô đồ chơi** nối đuôi nhau trên cả Làn A và Làn B. Vị trí cảm biến hiện khớp với firmware (`LANE_LENGTH_CM = 30`, `IR #1 = 15 cm`, `IR #2 = 23 cm`).
* **Góc vỉa hè trung tâm cực rộng (`35 × 35 cm`):** Toàn bộ **3 mắt IR**, **2 trụ đèn + 2 LED 7 thanh** đều bám sát 2 cạnh trong của góc này → đi dây ngắn tối đa, **giấu sạch 100% mạch điện** ngay trong gầm rỗng `7 cm` bên dưới!
* **Góc nhìn demo trực diện 100%:** Đặt ô Ngã tư `15 × 15 cm` ở góc **TRÊN-PHẢI**, người xem/giảng viên đứng ở phía trước nhìn thấy trọn vẹn cả 2 nhánh đường, 2 trụ đèn, 2 LED 7 thanh, vạch dừng và toàn bộ cảm biến mà không có vật nào che khuất.

---

## 2. Bản vẽ mặt bằng tổng thể (Nhìn từ trên xuống — Tọa độ chuẩn `cm`)

Hệ tọa độ đo bằng thước kẻ: **`X = 0 → 50 cm`** *(từ mép TRÁI sang PHẢI)*, **`Y = 0 → 50 cm`** *(từ mép TRÊN xuống DƯỚI)*.

```text
   X=0     X=6            X=20           X=35     X=42.5    X=50
    ◄─────────────── 35 cm ───────────────►◄──── 15 cm ────►
Y=0 ┌─────────────────────────────────────┬────────────────┐ ▲
    │  (Mép trên để THOÁNG, KHÔNG dựng    │  (Để THOÁNG    │ │
    │   tường cao để IR & US không nhiễu) │   mép trên!)   │ │
    │  [RFID #1]   LÀN A (Trục chính)     ║ [RFID #2]      │ 15 cm
    │  (chôn gầm)  ──►  ──►  ──►  ──►     ║ (chôn sau      │ │
    │   X=5cm                             ║  vạch 2-3cm)   │ │
Y=15├─────[IR#2]──────────[IR#1]──────────╬════════════════┤ ▼ (Vạch dừng B)
    │      X=6             X=20     [🚦A] ║  ▲   LÀN B     │ ▲
    │    (cách 29cm)     (cách 15cm) [7A] ║  │  (rộng 15cm)│ │
    │                                [IR#3]  │             │ │
    │                                [🚦B]║  │             │ │
    │   GÓC VỈA HÈ TRUNG TÂM         [7B] ║  │             │ │
    │        (35 × 35 cm)                 ║  │   Xếp 3-4   │ │
    │   ┌───────────────────────┐         ║  │   xe đồ     │ 35 cm
    │   │  ★ NẮP MỞ BẢO TRÌ     │         ║  │   chơi ở    │ │
    │   │    (20 × 20 cm)       │         ║  │   làn này   │ │
    │   │  Nhấc lên chỉnh mạch  │         ║  │             │ │
    │   │  Board trắng + ESP32  │         ║  ▲             │ │
    │   │  + 3x 74HC595 + Còi   │         ║  │             │ │
    │   └───────────────────────┘         ║[HC-SR04]       │ │
    │  ◄─ Khe USB-C (cổng COM)            ║ (Y=50, X=42.5) │ │
Y=50└─────────────────────────────────────┴────────────────┘ ▼
    ◄─────────────── 35 cm ───────────────►◄──── 15 cm ────►
                       ▲
                HƯỚNG NGƯỜI XEM / GIẢNG VIÊN ĐỨNG DEMO
```

### Bảng tọa độ đặt chính xác 8 cụm phần cứng (đo bằng thước kẻ!)

| Cụm phần cứng | Tọa độ `(X, Y)` | Khoảng cách tới vạch dừng | Cách gắn chuẩn |
| :--- | :---: | :---: | :--- |
| **`RFID #1` (`IO7`)** — Xe ưu tiên | `(5 cm, 7.5 cm)` | `30 cm` *(đầu Làn A)* | Dán ngửa áp sát **mặt dưới** bìa lòng đường Làn A (chỉ 1 lớp carton mỏng `2–3 mm`) |
| **`RFID #2` (`IO18`)** — Phạt nguội / Qua ngã tư | `(38 cm, 7.5 cm)` | **Sau vạch dừng A `3 cm`** | Dán ngửa áp sát **mặt dưới** bìa (bên trong ô Ngã tư, sát sau vạch dừng `X=35`) |
| **`IR #1` (`IO0`)** — Làn A Mức 1 | `(20 cm, 15 cm)` | **`15 cm`** *(khớp code!)* | Gắn mép vỉa hè cao `2 cm`, chĩa vuông góc lên Làn A (`Y=15 → 0`) |
| **`IR #2` (`IO1`)** — Làn A Mức 2 | `(12 cm, 15 cm)` | **`23 cm`** *(khớp code!)* | Gắn mép vỉa hè cao `2 cm`, chĩa vuông góc lên Làn A (`Y=15 → 0`) |
| **`IR #3` (`IO3`)** — Xác nhận dừng Làn B | `(35 cm, 18 cm)` | **`3 cm`** *(sát vạch dừng B)* | Gắn mép vỉa hè cao `2 cm`, chĩa vuông góc sang Làn B (`X=35 → 50`) |
| **`HC-SR04` (`IO2/IO19`)** — Đo cm Làn B | `(42.5 cm, 45 cm)` | **`30 cm`** *(khớp code!)* | Gắn cuối Làn B cao `2–2.5 cm`, 2 mắt tròn chĩa thẳng dọc tim đường lên `Y=15` |
| **Trụ đèn A + LED 7 thanh A (`IC2`)** | `(33 cm, 17 cm)` | Sát góc giao | Cột cao `11–12 cm`, quay chéo `30°` về phía Làn A & người xem |
| **Trụ đèn B + LED 7 thanh B (`IC3`)** | `(33 cm, 22 cm)` | Cách Trụ A `5 cm` | Cột cao `11–12 cm`, quay chéo `30°` về phía Làn B & người xem |

---

## 3. Mặt cắt ngang hộp sa bàn 2 tầng (Cao `7 cm` — Giấu sạch 100% dây)

```text
                           [Trụ A + 7A]
                              ┌───┐
      [Xe 115]  [IR#2]  [IR#1]│🚦 │  (Vạch dừng X=35)
       ┌────┐    ┌─┐     ┌─┐  │   │  █     [Xe vượt]
 ══════╧════╧════╧═╧═════╧═╧══╧═══╧══█═══════╧════╧════  ◄── Mặt đường carton (3mm)
 │    [RFID #1]   │       │     │          [RFID #2]  │  ▲
 │   (dán ngửa)   └───────┼─────┼────┐    (dán ngửa)  │  │ Gầm rỗng cao 7 cm
 │                        ▼     ▼    ▼                │  │ (chứa board trắng,
 │    ══USB──► [ BOARD TRẮNG: ESP32-C3 + 3x 74HC595 ] │  │  nằm gọn dưới góc
 │             [ + Còi Buzzer (khoét lỗ thoát âm)   ] │  │  35 × 35 cm)
 └────────────────────────────────────────────────────┘  ▼
                         Mặt đáy carton cứng (50 × 50 cm)
```

---

## 4. 5 Quy tắc vàng để lắp cảm biến KHÔNG BAO GIỜ bị nhiễu

1. **Siêu âm `HC-SR04` cuối Làn B (`X = 42.5, Y = 50`):**
   * Góc mở sóng siêu âm là hình nón `~15°` → ở cuối tầm `35 cm`, chùm sóng rộng chỉ `~9.2 cm` (nhỏ hơn lòng đường `15 cm`).
   * **BẮT BUỘC:** Dọc lòng đường Làn B (`X = 36..49, Y = 0..50`) và **phía trên mép ô Ngã tư (`Y = 0`) ĐỂ THOÁNG HOÀN TOÀN** — không dựng biển báo/cây/tường chắn phía đối diện mắt siêu âm!
   * Đặt mặt 2 mắt siêu âm **thẳng đứng vuông góc mặt đường**, cao **`2 – 2.5 cm`** (ngang đúng đuôi/hông xe mô hình, tránh chúc xuống đất kẻo dội sóng mặt đường!).
   * Dán cố định `HC-SR04` vào 1 **cổng chào / chốt gác mini** bằng bìa ở mép `Y = 50`, luồn 4 dây `VCC(3V3), GND, TRIG, ECHO` chui ngay xuống gầm về board trắng!
2. **3 cảm biến hồng ngoại (`IR #1`, `IR #2`, `IR #3`):**
   * Khoét 2 lỗ nhỏ trên hộp ngụy trang (nhà chờ xe buýt / cột đèn / bốt điện) vừa khít 2 bóng LED hồng ngoại đen–trắng ở độ cao **`1.5 – 2 cm`**.
   * **Chỉnh chiết áp (vít xanh trên từng mạch IR) SAU KHI dán vào sa bàn:**
     * Để đường trống → vặn ngược chiều kim đồng hồ cho tới khi đèn báo xanh lá trên mạch IR vừa **TẮT HẲN**.
     * Đặt xe đồ chơi ngang qua làn (`3–8 cm`) → đèn báo xanh lá **SÁNG RÕ**.
     * Rút xe ra → đèn báo **TẮT NGAY** (không bao giờ tự sáng do bắt nhầm nền xa!).
3. **2 module `RFID RC522` (`RFID #1` & `RFID #2`):**
   * Chỗ dán `RFID #1` (`X=5`) và `RFID #2` (`X=38`) **CHỈ DÁN 1 LỚP BÌA CARTON MỎNG (`2–3 mm`) + 1 TỜ GIẤY ĐEN MẶT ĐƯỜNG** (tổng độ dày `< 4 mm`).
   * Dán thẻ RFID **sát gầm xe đồ chơi** (xe cứu thương dán thẻ `0B:D3:03:07`, 3 xe dân thường dán 3 thẻ còn lại) và vẽ dấu **`+` hoặc kẻ sọc vàng mờ** trên mặt đường tại vị trí `RFID #1` để khi demo đẩy xe đi đúng tâm vùng đọc!
4. **2 Trụ đèn tích hợp LED 7 thanh (`IC2` & `IC3`):**
   * Dùng ống giấy cuộn cứng (hoặc ống hút trà sữa lớn bọc giấy đen) đường kính `~1.5 cm`, cao **`11–12 cm`**, luồn toàn bộ dây của Module đèn (`4 dây`) + LED 7 thanh `5161AS` (`8 dây`) đi gọn bên trong lòng ống xuống gầm hộp!
   * Mặt LED 7 thanh gắn ngay bên cạnh hoặc phía trên cụm đèn 3 màu, hướng góc **`30°`** về phía người xem để cả tài xế lẫn giảng viên đọc rõ chữ số `8 → 1`.
5. **Còi Buzzer & Nắp bảo trì:**
   * Dán còi Active Buzzer ngửa áp sát mặt dưới vỉa hè góc `35 × 35 cm`, chọc **4–5 lỗ nhỏ bằng đầu bút bi** phía trên để tiếng bíp-bíp xe ưu tiên thoát ra vang rõ.
   * **Nắp mở bảo trì `20 × 20 cm`:** Cắt rời hẳn 1 ô vuông giữa khu `35 × 35 cm`, dán 4 nẹp gờ đỡ nhỏ bên dưới mép lỗ để đặt nắp lên bằng phẳng, trang trí tiểu cảnh công viên/tòa nhà lên chính chiếc nắp đó → khi cần chỉnh dây hay bấm nút `RST` chỉ việc nhấc nắp lên!

---

## 5. Bảng kích thước cắt bìa carton (Cut List chuẩn `50 × 50 × 7 cm`)

Dùng bìa carton cứng dày `3–4 mm` (1 thùng mì tôm / thùng nước ngọt lớn là dư):

| STT | Bộ phận | Số lượng | Kích thước cắt | Ghi chú lắp ráp |
| :-: | :--- | :-: | :---: | :--- |
| 1 | **Tấm mặt đường (tầng trên)** | 1 tấm | `50 × 50 cm` | Phủ giấy đen ở vùng chữ L (`Làn A` + `Ngã tư` + `Làn B`); khoét ô bảo trì `20 × 20 cm` trong góc `35 × 35 cm` |
| 2 | **Tấm đáy hộp (tầng dưới)** | 1 tấm | `50 × 50 cm` | Đặt cố định board trắng (ESP32 + 3x 74HC595) nằm ngay dưới ô bảo trì `20 × 20 cm` |
| 3 | **4 thành hộp xung quanh** | 4 thanh | `50 × 7 cm` *(2 thanh)*<br>`49.2 × 7 cm` *(2 thanh)* | Khoét khe `3 × 2 cm` ở thành bên **TRÁI** (cạnh góc `35 × 35 cm`) để luồn cáp USB-C vào cổng **`COM`** |
| 4 | **Thanh giằng chống võng bên trong** | 2 thanh | `30 × 7 cm` | Dán chữ T dưới gầm vùng Làn A & Làn B *(chừa trống vị trí `RFID #1`, `RFID #2` và board trắng!)* |
| 5 | **Tấm vỉa hè nổi góc trung tâm** | 1 tấm | `35 × 35 cm` | Dán giấy xám, khoét đồng tâm ô bảo trì `20 × 20 cm` (phần bìa `20 × 20 cm` cắt ra giữ lại làm **nắp đậy**!) |
| 6 | **4 nẹp đỡ nắp bảo trì** | 4 thanh | `22 × 2 cm` | Dán thò ra `1 cm` ở mặt dưới viền lỗ `20 × 20 cm` để nắp đặt lên không bị tụt |
| 7 | **2 Trụ đèn chữ L** | 2 bộ | Ống cao `12 cm` + tay ngang `4 cm` | Bọc giấy đen/bạc, luồn dây đèn & 7 thanh bên trong ống |
| 8 | **3 hộp ngụy trang `IR #1, #2, #3`** | 3 hộp nhỏ | `4 × 3 × 3.5 cm` | Dạng tủ điện / bốt giao thông nhỏ, khoét mặt trước cho 2 mắt IR thò ra cao `2 cm` |
| 9 | **Giá đỡ `HC-SR04` cuối Làn B** | 1 miếng chữ L | Đế `6 × 3 cm` + mặt dựng `6 × 4.5 cm` | Khoét 2 lỗ tròn `Ø 16 mm` (tâm cách mặt đường `2.2 cm`) để 2 mắt siêu âm lọt vừa khít |

---

## 6. Trình tự lắp ráp 6 bước (Để KHÔNG phải tháo ra làm lại!)

1. **Bước 1 — Test đỗ 100% mạch ngoài bàn trước:** Pass hết 9 tình huống mật độ (`T1–T9`), vượt đèn đỏ & xe ưu tiên 115 trong `TESTING_ROADMAP.md` rồi mới cắt bìa.
2. **Bước 2 — Cắt tấm mặt đường `50 × 50 cm` & dán màu:** Dán giấy đen mặt đường cho Làn A (`35 × 15`), Ngã tư (`15 × 15`), Làn B (`15 × 35`); dán vạch dừng trắng nét liền tại `X = 35` (Làn A) và `Y = 15` (Làn B), kẻ vạch đứt/vạch đi bộ; dán vỉa hè xám `35 × 35 cm` (đã khoét nắp `20 × 20 cm`).
3. **Bước 3 — Cố định phần cứng dưới mặt đường trước:** Dán ngửa `RFID #1 (X=5)` và `RFID #2 (X=38)` sát mặt dưới Làn A; thử đặt xe cứu thương lướt mặt trên xem có ăn thẻ ngay không rồi mới dán keo cố định.
4. **Bước 4 — Lắp các cụm trên mặt đường & luồn dây xuống gầm:** Dựng 2 trụ đèn + 2 LED 7 thanh, dán `IR #1 (X=20)`, `IR #2 (X=6)`, `IR #3 (Y=18)` và giá đỡ `HC-SR04 (Y=50)`, luồn toàn bộ dây qua các lỗ nhỏ khoét sẵn ngay chân cảm biến xuống gầm.
5. **Bước 5 — Cắm lại toàn bộ dây vào board trắng & test thực chiến với xe đồ chơi:** Đặt board trắng vào tấm đáy (đúng dưới ô nắp `20 × 20 cm`), chỉnh lại vít chiết áp 3 con IR, test lại `HC-SR04` xem không bị dội vật cản nền, chạy thử đủ 4 chức năng.
6. **Bước 6 — Dán kín 4 thành hộp `7 cm` & trang trí:** Bắn keo nến ghép mặt trên + 4 thành + tấm đáy, trang trí cây xanh/tòa nhà lên nắp bảo trì `20 × 20 cm` là hoàn thiện sa bàn chuẩn bài bảo vệ!
