# KỊCH BẢN TEST & CHECKLIST NGHIỆM THU HỆ THỐNG GIAO THÔNG THÔNG MINH IoT
**Vi điều khiển:** ESP32-C3-DevKitM-1 Dual USB *(LUÔN cắm cáp vào cổng chữ **`COM`**!)*  
**Vùng đo cảm biến:** `L = 30 cm` (`IR #1 = 15 cm`, `IR #2 = 23 cm`, `HC-SR04 Làn B = 30 cm`)  
**Firmware:** `firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp` (`env:full`)  
**Cấu hình WiFi & 4 mã UID:** `include/config.h` | **Dashboard:** `webapp/` (http://127.0.0.1:3002)

---

## 1. Sơ đồ 11 chân sạch trên ESP32-C3-DevKitM-1 Dual USB

```text
                       ┌────[ ĂNG-TEN WiFi ]────┐
                 GND ──┤ 1  J1            J3  1 ├── GND
                 3V3 ──┤ 2                    2 ├── TX  (IO21 - Cổng COM ❌ KHÔNG CẮM)
                 3V3 ──┤ 3                    3 ├── RX  (IO20 - Cổng COM ❌ KHÔNG CẮM)
   HC-SR04 TRIG  IO2 ──┤ 4                    4 ├── GND
   IR #3 (Vạch B)IO3 ──┤ 5                    5 ├── IO9 (Nút BOOT        ❌ ĐỂ TRỐNG)
                 GND ──┤ 6                    6 ├── IO8 (LED RGB WS2812  ❌ ĐỂ TRỐNG)
                 RST ──┤ 7                    7 ├── GND
                 GND ──┤ 8                    8 ├── IO7  ──► RFID #1 SDA (Xe ưu tiên)
   IR #1 (A 15cm)IO0 ──┤ 9                    9 ├── IO6  ──► SPI MOSI (2xRFID + IC1 DS)
   IR #2 (A 23cm)IO1 ──┤ 10                  10 ├── IO5  ──► SPI MISO (2xRFID)
   74HC595 LATCH 10  ──┤ 11                  11 ├── IO4  ──► SPI SCK  (2xRFID + 3x74HC595)
                 GND ──┤ 12                  12 ├── GND
                  5V ──┤ 13                  13 ├── IO18 ──► RFID #2 SDA (Vạch dừng Làn A)
                  5V ──┤ 14                  14 ├── IO19 ◄── HC-SR04 ECHO (Cầu phân áp 1k+2k)
                 GND ──┤ 15                  15 ├── GND
                       └───[ COM ]────[ USB ]───┘
                              ▲
                       CẮM CÁP VÀO ĐÂY!
```

---

## 2. Kịch bản test chi tiết Phần Mật Độ Giao Thông (2 IR Làn A + IR #3 & HC-SR04 Làn B)

**Công thức đã cài trong firmware:**
* **Làn A (`2x IR` tại `15 cm` và `23 cm`, làn `30 cm`):**
  * `IR1 = 0` *(kể cả `IR1 = 0, IR2 = 1`)* → **`Q_A = 0 cm`**
  * `IR1 = 1, IR2 = 0` *(nằm giữa 2 IR)* → **`Q_A = 19 cm`** *(trung điểm `(15+23)/2`)*
  * `IR1 = 1, IR2 = 1` *(tắc dài)* → **`Q_A = 26.5 cm`** *(trung điểm `(23+30)/2`)*
* **Làn B (`IR #3` ở vạch dừng + `HC-SR04` cuối đường `30 cm`):**
  * `IR3 = 0` → **`Q_B = 0 cm`** *(chống nhiễu siêu âm 100%)*
  * `IR3 = 1` → **`Q_B = clamp(30 - d_med, 6, 30) cm`**
* **Cộng giờ:** $\Delta Q = Q_{\text{mình}} - Q_{\text{đối diện}}$. Nếu $\Delta Q < 5\text{ cm}$ → **`+0s`**; nếu $\Delta Q \ge 5\text{ cm}$ → cộng **`+floor(ΔQ / 5)` giây** (tối đa **`+6s`**). Chốt đầu pha Xanh + cộng bù Top-up khi còn `> 8s`; **khóa cứng khi `≤ 8s`**!

### Bước 0 — Kiểm tra nhanh `HC-SR04` ngay khi nạp code (Mở Serial Monitor `115200`)
* Vừa bật nguồn / bấm `RST`, xem dòng đầu tiên trên Serial:
  `[HC-SR04 - LAN B (IO2/IO19)] Khoang cach khoi dong: XX.X cm (L=30cm)`
* Đưa tay/xe lại gần mắt siêu âm (cách `10 cm`, `20 cm`) và che `IR #3` → xem dòng `[MAT DO]` trên Serial & viên **`US ...cm`** trên Dashboard có nhảy đúng số `cm` theo thước kẻ không. *(Nếu luôn hiện `99.9 cm`, kiểm tra lại dây `IO2` / cầu phân áp `IO19` / nguồn `5V` của `HC-SR04`!)*

### 9 Tình huống test mật độ chuẩn thực tế (làm lần lượt từng tình huống!)

| # | Tên tình huống | Thao tác trên sa bàn | Kết quả kỳ vọng (Đèn + LED 7 thanh + Dashboard) | Đạt |
| :-: | :--- | :--- | :--- | :-: |
| **T1** | **Đường thông thoáng** | Để trống cả 2 làn (`IR1=0, IR2=0, IR3=0`) | Dashboard hiện `A: 0 cm \| B: 0 cm`. Cả 2 làn chạy chuẩn **Xanh `12s` + Vàng `3s` = `15s`**. LED 7 thanh mỗi bên chỉ sáng từ **`8 → 1`**. | [ ] |
| **T2** | **Chống nhiễu siêu âm Làn B (`IR3 = 0`)** | Làn B **không đặt xe ở vạch dừng (`IR3 = 0`)**, nhưng đưa tay/xe chắn trước mắt `HC-SR04` cuối Làn B (cách `10 cm`) | Viên `US 10cm` đổi số, nhưng vì `IR3 = 0` nên **`Q_B` vẫn giữ cứng `0 cm`** → Làn B **KHÔNG cộng giờ oan** (chạy đúng `12s`). | [ ] |
| **T3** | **Lọc 1 xe lẻ qua `IR #2` Làn A (`IR1 = 0, IR2 = 1`)** | Để trống `IR #1`, chỉ đặt 1 xe chắn `IR #2` ở đầu Làn A | `IR2` đỏ trên web nhưng **`Q_A` vẫn bằng `0 cm`** (bỏ qua 1 xe lẻ vừa chạy qua `IR #2`) → Làn A **KHÔNG cộng giờ oan** (`12s`). | [ ] |
| **T4** | **Làn A nằm giữa 2 IR (`19 cm`) vs B trống (`0 cm`)** | Khi Làn A đang Đỏ, đặt xe chắn **`IR #1` (`IR2 = 0`)**, Làn B trống | Dashboard hiện **`A: 19 cm \| B: 0 cm`**. Ngay khi Làn A vừa chuyển sang Xanh: chốt sẵn **`15s` (`12 + 3s`)**! Log hiện `Chot dau pha Xanh A: +3s`. | [ ] |
| **T5** | **Làn A tắc dài (`26.5 cm`) vs B trống (`0 cm`)** | Khi Làn A đang Đỏ, xếp xe chắn cả **`IR #1` và `IR #2`**, Làn B trống | Dashboard hiện **`A: 27 cm \| B: 0 cm`** (JSON `26.5 cm`). Ngay khi Làn A chuyển sang Xanh: chốt sẵn **`17s` (`12 + 5s`)**! | [ ] |
| **T6** | **Làn B đo cm thực tế vs A trống (`0 cm`)** | Khi Làn B đang Đỏ, đặt xe chắn `IR #3` + xếp hàng xe sao cho mắt `HC-SR04` đo khoảng **`10 cm`** (`Q_B = 30 - 10 = 20 cm`) | Dashboard hiện **`A: 0 cm \| B: 20 cm`**. Vừa sang Xanh B: chốt sẵn **`16s` (`12 + 4s`)**. Xếp dài thêm sát siêu âm (`d < 2 cm` → `Q_B = 30 cm`) → chốt **`18s` (`+6s`)**! | [ ] |
| **T7** | **Cơ chế Lai: Cộng bù Top-up (`> 8s`) vs Khóa cứng (`≤ 8s`)** | **Bước 1:** Khi Làn A mới sang Xanh (`11s`, còn `> 8s`), đặt xe chắn `IR #1` → **Bước 2:** Đợi LED 7 thanh A sáng số **`7` (`≤ 8s`)**, đặt thêm xe chắn `IR #2` | **Bước 1 (`> 8s`):** Cộng bù ngay `+3s` (`Cong bu Xanh A: +3s`).<br>**Bước 2 (`≤ 8s`):** **KHÔNG cộng thêm nữa**, LED 7 thanh đếm mượt `7 → 6 → ... → 1` không bao giờ bị giật tắt! | [ ] |
| **T8** | **Hai làn đông ngang nhau (Deadband `< 5 cm`) & Chênh lệch 2 làn** | **8a:** A giữa 2 IR (`19 cm`), B xếp xe tới `d ≈ 15 cm` (`Q_B ≈ 15 cm`)<br>**8b:** A tắc dài (`26.5 cm`), B chỉ `20 cm` (`ΔQ = 6.5 cm`) | **8a (`|19 - 15| < 5cm`):** Hai làn ngang nhau → **cả 2 chạy `12s` (`+0s`)**!<br>**8b (`26.5 - 20 = 6.5cm`):** Làn A dài hơn hẳn → Làn A được cộng **`+1s` (`13s`)**, Làn B chạy `12s`. | [ ] |
| **T9** | **Cả 2 làn cùng ùn tắc nặng (`CONGESTION_BOTH` — Chống bỏ đói)** | Xếp kín cả 2 làn: Làn A chắn `IR1 + IR2` (`26.5 cm`) **VÀ** Làn B chắn `IR3` + `HC-SR04 ≤ 7 cm` (`Q_B ≥ 23 cm`) | Dashboard bật cảnh báo **`Cả hai làn đang ùn tắc`**, ghi log **`CONGESTION_BOTH`** và chạy công bằng **`12s / 12s`** không bên nào bị bỏ đói! | [ ] |

---

## 3. Checklist nhanh 4 phần còn lại (Kiểm tra tổng thể không ảnh hưởng chéo)

- [ ] **1. Chu kỳ `15s` & LED 7 thanh (`≤ 8s`):** Bật nguồn sáng `8-8` + 6 bóng trong `0.8s`; Xanh `12s` + Vàng `3s` = Đỏ `15s`; LED chỉ bật khi `≤ 8s`.
- [ ] **2. Vượt đèn đỏ (`RFID #2` — KHÔNG Buzzer):**
  * Xanh & Vàng (`3s`) → bỏ qua. Đỏ `< 0.5s` → bỏ qua.
  * Đỏ `≥ 0.5s`: quẹt 2 thẻ khác UID liên tiếp → bắt ngay cả 2; cùng 1 UID chờ `1s`; thẻ `115` → Miễn phạt.
- [ ] **3. Xe ưu tiên (`RFID #1 → #2` — Còi `250ms/250ms`):**
  * Quẹt `115` vào `RFID #1` lúc Làn B đang tắc (kể cả `Q_B = 30 cm`) → **Làn B lập tức bị KHÓA không cộng giờ**, Đỏ Làn A `> 8s` rút ngay về đúng **`8s`**!
  * Làn A Xanh `< 8s` mà `115` chưa qua `RFID #2` → dừng đếm tắt 2 LED (`HOLD`); qua `RFID #2` → tắt còi & quay lại đếm từ **`3s`** đối xứng 2 làn!
- [ ] **4. Manual Override & LocalStorage:** `FORCE_A` / `FORCE_B` có Vàng đệm `2s`; F5 giữ nguyên bảng phạt nguội; xuất `.CSV` chuẩn UTF-8 tiếng Việt.
