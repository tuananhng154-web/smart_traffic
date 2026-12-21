# HƯỚNG DẪN ĐẤU NỐI PHẦN CỨNG FULL v3 — 2x RFID + 3x IR + 1x HC-SR04 + 3x 74HC595N

* **Vi điều khiển:** ESP32-C3-DevKitM-1 Dual USB *(cắm cáp vào cổng **`COM`**!)*
* **Sa bàn thực tế:** `50 × 50 cm` *(ngã tư `15 × 15 cm`, đường dẫn đo `L = 35 cm`)*
* **Tổng số chân dùng:** Đúng **11/11 chân GPIO sạch**, không đụng `COM (20/21)`, `BOOT (9)`, `RGB (8)`!

---

## 1. Bảng phân bổ 11 chân cố định trên ESP32-C3-DevKitM-1 Dual USB

| Chân ESP32-C3 | Header | Kết nối tới | Nguồn cảm biến |
| :---: | :---: | :--- | :---: |
| **IO0** | J1-9 | **`IR #1` (`OUT`)** — Mật độ Làn A (cách vạch dừng **`15 cm`**) | `3V3` & `GND` |
| **IO1** | J1-10 | **`IR #2` (`OUT`)** — Mật độ Làn A (cách vạch dừng **`29 cm`**) | `3V3` & `GND` |
| **IO2** | J1-4 | **`HC-SR04` (`TRIG`)** — Siêu âm cuối đường Làn B (cách vạch dừng **`35 cm`**) | **`3V3`** *(bản chip 2020)* & `GND` |
| **IO3** | J1-5 | **`IR #3` (`OUT`)** — Xác nhận có xe dừng tại vạch dừng Làn B | `3V3` & `GND` |
| **IO4** | J3-11 | **Chung SPI SCK:** `RC522 #1 SCK` + `RC522 #2 SCK` + **chân 11 (`SH_CP`) của cả 3 IC 74HC595** | — |
| **IO5** | J3-10 | **Chung SPI MISO:** `RC522 #1 MISO` + `RC522 #2 MISO` | — |
| **IO6** | J3-9 | **Chung SPI MOSI:** `RC522 #1 MOSI` + `RC522 #2 MOSI` + **chân 14 (`DS`) của IC1 74HC595** | — |
| **IO7** | J3-8 | **`RC522 #1` (`SDA/SS`)** — Xe ưu tiên (đầu Làn A) | **`3V3`!** (`RST → 3V3`) |
| **IO18** | J3-13 | **`RC522 #2` (`SDA/SS`)** — Bắt vượt đèn đỏ định danh biển số (vạch dừng Làn A) | **`3V3`!** (`RST → 3V3`) |
| **IO19** | J3-14 | **`HC-SR04` (`ECHO`)** — **Nối thẳng `IO19`** *(khi cấp `VCC = 3V3`)*; chỉ cần cầu phân áp `1kΩ+2kΩ` nếu dùng nguồn `5V` ngoài! | *(Cổng `USB` bỏ trống)* |
| **IO10** | J1-11 | **Chung chân 12 (`ST_CP / LATCH`) của cả 3 IC 74HC595** | **`3V3`** *(đồng bộ toàn mạch)* |

> ⚠️ **TUYỆT ĐỐI NHỚ:**
> * **Toàn mạch chạy đồng bộ nguồn `3V3` (`~3.2V`):** `2x RFID RC522`, `3x IR`, `HC-SR04` (bản 2020 chạy 3–5.5V) và `3x 74HC595` đều ăn thanh **`3V3`** — **KHÔNG CẦN CẦU PHÂN ÁP** (do chân `5V` trên bản ESP32-C3 Dual USB mặc định hở `IN-OUT` chỉ ra `2.3V`).
> * Nếu sau này cấp nguồn **`5.0V` ngoài** cho `HC-SR04` thì **BẮT BUỘC** lắp lại cầu phân áp `1kΩ + 2kΩ` (`3x 1kΩ`) trước chân `IO19`!
> * Chân **`RST`** của cả 2 con `RC522` nối thẳng lên **`3V3`**. Chân `IRQ` bỏ trống.
> * **ĐỂ TRỐNG:** `IO20/IO21` (cổng `COM`), `IO9` (BOOT), `IO8` (LED RGB WS2812).

---

## 2. Sơ đồ 10 chân vật lý LED 7 thanh 0.56" Âm Chung (`5161AS`)

Nhìn mặt trước, dấu chấm (`DP`) ở góc dưới phải:
```text
          10   9   8   7   6
         [g]  [f] [G] [a] [b]
         ┌───────────────────┐
         │     ─── a ───     │
         │    f         b    │
         │     ─── g ───     │
         │    e         c    │
         │     ─── d ───  ●  │ (DP)
         └───────────────────┘
         [e]  [d] [G] [c] [DP]
          1    2   3   4   5
```

| Chân `5161AS` | Thanh | Nối vào `74HC595` (**IC2 = Làn A**, **IC3 = Làn B**) |
| :---: | :---: | :--- |
| **7** | **`a`** | Qua trở `330Ω–470Ω` → **Q0** (chân 15) |
| **6** | **`b`** | Qua trở `330Ω–470Ω` → **Q1** (chân 1) |
| **4** | **`c`** | Qua trở `330Ω–470Ω` → **Q2** (chân 2) |
| **2** | **`d`** | Qua trở `330Ω–470Ω` → **Q3** (chân 3) |
| **1** | **`e`** | Qua trở `330Ω–470Ω` → **Q4** (chân 4) |
| **9** | **`f`** | Qua trở `330Ω–470Ω` → **Q5** (chân 5) |
| **10** | **`g`** | Qua trở `330Ω–470Ω` → **Q6** (chân 6) |
| **3** & **8** | **`COM`** | Nối thẳng xuống **`GND`** |

*(Ghi chú: **IC2** nối vào **LED 7 thanh của Trụ đèn Làn A**; **IC3** nối vào **LED 7 thanh của Trụ đèn Làn B**. Theo thực tế, mỗi LED chỉ sáng hiển thị số từ **`8 → 0` giây cuối**, khi còn `> 8s` LED sẽ tự động tắt!)*

---

## 3. Sơ đồ nối tầng 3 IC `74HC595N` (DIP-16)

Cắm cả 3 IC vượt rãnh giữa board trắng, **khuyết chữ U hướng lên trên**:

### 3.1. Các dây nối chung cho CẢ 3 IC
* **Chân 16 (`VCC`)** & **Chân 10 (`MR`)** → **`5V`** *(nếu dùng trở `220Ω` cho 2 LED 7 thanh thì cấp `3V3` cho IC2 & IC3)*
* **Chân 8 (`GND`)** & **Chân 13 (`OE`)** → **`GND`**
* **Chân 11 (`SH_CP / CLK`)** → nối chung cả 3 IC về **`IO4`**
* **Chân 12 (`ST_CP / LATCH`)** → nối chung cả 3 IC về **`IO10`**

### 3.2. Đường dữ liệu nối tầng (3 sợi dây)
```text
ESP32 [IO6 MOSI] ──► IC1 chân 14 (DS)
                     IC1 chân  9 (Q7') ──► IC2 chân 14 (DS)
                                           IC2 chân  9 (Q7') ──► IC3 chân 14 (DS)
```

### 3.3. Ngõ ra của từng IC
* **IC1 (Đèn giao thông & Còi Buzzer):**
  * `Q0 (15), Q1 (1), Q2 (2)` → cắm thẳng **`R, Y, G`** của **Module đèn Làn A** *(GND nối GND chung)*
  * `Q3 (3), Q4 (4), Q5 (5)` → cắm thẳng **`R, Y, G`** của **Module đèn Làn B** *(GND nối GND chung)*
  * `Q6 (6)` → chân dương **`(+)` Còi Active Buzzer** *(chân âm về GND)*
* **IC2:** LED 7 thanh **đặt tại Trụ đèn Làn A** (`Q0..Q6` → 7 con trở `330Ω–470Ω` → thanh `a..g`; `COM -> GND`) — chỉ hiện số khi Làn A còn **`≤ 8s`**!
* **IC3:** LED 7 thanh **đặt tại Trụ đèn Làn B** (`Q0..Q6` → 7 con trở `330Ω–470Ω` → thanh `a..g`; `COM -> GND`) — chỉ hiện số khi Làn B còn **`≤ 8s`**!
