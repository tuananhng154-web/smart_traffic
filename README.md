# 🚦 SMART TRAFFIC LIGHT SYSTEM USING IoT

> Hệ thống điều khiển giao thông ngã tư thông minh ứng dụng kiến trúc **Edge – Cloud** trên vi điều khiển **ESP32-C3-DevKitM-1 Dual USB**, kết hợp **2x RFID RC522**, **3x Cảm biến IR**, **1x Siêu âm HC-SR04**, **3x IC dịch thanh ghi 74HC595N** và **Web Dashboard IoT** thời gian thực.

[![MCU](https://img.shields.io/badge/MCU-ESP32--C3%20Dual%20USB-blue)](docs/HARDWARE_GUIDE.md)
[![Framework](https://img.shields.io/badge/Build-PlatformIO%20(Arduino)-orange)](platformio.ini)
[![Protocol](https://img.shields.io/badge/IoT-MQTT%20%2F%20WebSocket-brightgreen)](dashboard/index.html)
[![Architecture](https://img.shields.io/badge/Architecture-Edge%20%E2%80%93%20Cloud%20Non--Blocking-purple)](firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp)

---

## Mục lục
1. [Giới thiệu](#1-giới-thiệu)
2. [Tác giả](#2-tác-giả)
3. [Môi trường hoạt động & Bill of Materials (BOM)](#3-môi-trường-hoạt-động--bill-of-materials-bom)
4. [Sơ đồ Schematic & Đấu nối phần cứng](#4-sơ-đồ-schematic--đấu-nối-phần-cứng)
5. [Tích hợp hệ thống (Kiến trúc Edge – Cloud)](#5-tích-hợp-hệ-thống-kiến-trúc-edge--cloud)
6. [Các thuật toán cơ bản](#6-các-thuật-toán-cơ-bản)
7. [Thiết kế dữ liệu, cấu hình & Các Payload MQTT](#7-thiết-kế-dữ-liệu-cấu-hình--các-payload-mqtt)
8. [Đặc tả các hàm cốt lõi](#8-đặc-tả-các-hàm-cốt-lõi)
9. [Hướng dẫn cài đặt, chạy thử & Self-Test](#9-hướng-dẫn-cài-đặt-chạy-thử--self-test)
10. [Phát sinh & Khắc phục sự cố thực tế](#10-phát-sinh--khắc-phục-sự-cố-thực-tế)
11. [Kết quả thực nghiệm](#11-kết-quả-thực-nghiệm)

---

## 1. Giới thiệu

**Đề bài / Mục tiêu sản phẩm:** Nghiên cứu, thiết kế và chế tạo hoàn chỉnh mô hình hệ thống điều khiển đèn giao thông ngã tư thông minh ứng dụng công nghệ IoT trên sa bàn thực tế (`50 × 50 cm`, bố cục 1/4 ngã tư, mỗi nhánh đường dài `35 cm`), giải quyết đồng thời 4 bài toán thực tế:
1. Điều phối chu kỳ đèn tín hiệu an toàn, trực quan (đếm ngược chỉ sáng khi `≤ 8s`).
2. Tự động co giãn đèn xanh theo mật độ phương tiện thực tế giữa 2 làn và chống bỏ đói khi cả 2 làn cùng ùn tắc.
3. Mở hành lang luồng xanh đón trước cho xe ưu tiên (`115`) để xả sạch hàng xe dân đứng chắn phía trước.
4. Giám sát bắt lỗi vượt đèn đỏ định danh biển số (ETC) tự động và cho phép điều khiển cưỡng chế từ xa qua Web Dashboard.

**Hướng tiếp cận:**
* **Xử lý tại biên (Edge Computing — 100% Non-blocking):** Toàn bộ máy trạng thái đèn (FSM), đọc cảm biến, lọc nhiễu, điều khiển còi ưu tiên và bắt vi phạm chạy trực tiếp trên **ESP32-C3** bằng bộ đếm `millis()` (không dùng `delay()` trong `loop()`). Hệ thống vẫn điều khiển ngã tư an toàn bình thường kể cả khi mất kết nối WiFi/MQTT.
* **Tối ưu chân GPIO bằng mở rộng SPI:** Sử dụng **3 IC `74HC595N` nối tầng** dùng chung bus SPI với **2 module `RFID RC522`** giúp điều khiển đồng thời 6 bóng đèn giao thông, 2 LED 7 thanh `5161AS` độc lập và 1 còi Buzzer chỉ bằng **11/11 chân GPIO sạch** trên ESP32-C3 Dual USB.
* **Chuẩn hóa mật độ 2 làn về cùng đơn vị `cm`:** Kết hợp **Ước lượng Trung điểm (Midpoint Quantization)** cho 2 mắt IR Làn A và **Sensor Fusion (`IR #3` + `HC-SR04` lọc Median-3)** cho Làn B để so sánh trực tiếp chênh lệch hàng xe $\Delta Q = Q_{\text{mình}} - Q_{\text{đối diện}}$.

**Sản phẩm đạt được:**
1. **Chu kỳ chuẩn `15s` đối xứng (`12s` Xanh + `3s` Vàng = `15s` Đỏ):** 2 LED 7 thanh `5161AS` tại 2 trụ đèn chỉ bật đếm ngược `8 → 1` giây cuối (`> 8s` tự tắt giống đèn giao thông thực tế).
2. **Thích ứng mật độ 2 làn (`+0s` đến `+6s`) & Chống bỏ đói:** Chốt thời lượng ngay đầu pha Xanh + cộng bù Top-up khi còn `> 8s` + khóa cứng khi `≤ 8s` để không giật LED; phát cảnh báo `CONGESTION_BOTH` và chạy cân bằng `12s/12s` khi cả 2 làn cùng ùn tắc nặng (`≥ 29 cm`).
3. **Phạt nguội vượt đèn đỏ định danh biển số (`RFID #2`, không dùng còi):** Bỏ qua đèn Xanh, đèn Vàng (`3s`) và `0,5s` đầu chuyển Đỏ; bắt ngay lập tức 2 xe khác UID, cooldown `1s` cùng UID, miễn phạt xe `115`, tự động lưu biên bản vào `LocalStorage` và xuất báo cáo Excel `.CSV`.
4. **Xe ưu tiên `115` thông minh (`RFID #1 → RFID #2`, còi nhịp `250ms/250ms`):** Kêu còi liên tục từ lúc `RFID #1` phát hiện xe đến cho tới khi `RFID #2` xác nhận đã qua ngã tư; chủ động rút Đỏ `> 8s` về đúng `8s` để xả hàng xe dân; nếu đang Xanh `< 8s` thì dừng đếm giây giữ Xanh và đếm lại từ `3s` đối xứng 2 làn sau khi xe đi qua.
5. **Web Dashboard giám sát & cưỡng chế từ xa (Manual Override):** Hiển thị realtime 2 trụ đèn, số giây trên 2 LED 7 thanh, độ dài hàng xe `cm` của 2 làn, bảng phạt nguội tìm kiếm theo biển số/UID, nút cưỡng chế `AUTO / FORCE_A / FORCE_B` *(có pha Vàng đệm 2s an toàn)* / `NIGHT / EMERGENCY`.

* **Tài liệu đặc tả yêu cầu (Chức năng & Phi chức năng):** Xem chi tiết tại **[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)**.
* **Ảnh chụp minh họa:** *(Cập nhật ảnh thực tế vào `docs/images/` sau khi hoàn thiện sa bàn)*
  <!-- ![Sa bàn tổng quan](docs/images/hardware_overview.jpg) -->
* **Video demo:** *(Upload video `.mp4` lên mục GitHub Releases và dán link tại đây)*

---

## 2. Tác giả

* **Tên nhóm:** **Nhóm 02** — Học phần *Internet of Things (IoT)*
* **Thành viên trong nhóm:**

| STT | Họ và tên | MSSV | Vai trò & Công việc đảm nhận |
| --: | :--- | :---: | :--- |
| 1 | **Nguyễn Tuấn Anh** *(Trưởng nhóm)* | `20235264` | Kiến trúc hệ thống Edge–Cloud, FSM non-blocking, thuật toán mật độ quy đổi `cm` & tích hợp tổng thể |
| 2 | **Phạm Khắc Bình** | `20235274` | Tích hợp 2 module RFID RC522, logic ưu tiên xe khẩn cấp `115` & đấu nối phần cứng |
| 3 | **Ngô Đức Anh** | `20235259` | Logic bắt lỗi vượt đèn đỏ phạt nguội, gia công sa bàn `50×50 cm` & giao diện Web Dashboard IoT |

---

## 3. Môi trường hoạt động & Bill of Materials (BOM)

* **Vi điều khiển:** ESP32-C3-DevKitM-1 Dual USB (`RISC-V 32-bit 160 MHz`, `4 MB Flash`, `WiFi 2.4 GHz`)
* **Công cụ & Framework:** PlatformIO (VS Code), Arduino Core for ESP32 (`espressif32`), `PubSubClient 2.8`, `ArduinoJson 6.21`, `MFRC522 1.4`
* **Truyền thông & Web:** MQTT Broker `broker.hivemq.com` (`TCP :1883` cho ESP32, `WSS :8884` cho trình duyệt), HTML5 / CSS3 / Vanilla JS + `MQTT.js` + `LocalStorage`
* **Nguồn cấp:** Đồng bộ **`3.3V`** toàn mạch từ cổng USB-C **`COM`** của ESP32-C3 *(không cần cầu phân áp nhờ sử dụng `HC-SR04` bản dải rộng `3–5.5V`)*

### Bill of Materials (BOM)

| STT | Tên linh kiện | SL | Thông số / Nguồn | Ý nghĩa trong hệ thống |
| --: | :--- | :-: | :--- | :--- |
| 1 | **ESP32-C3-DevKitM-1 Dual USB** | 1 | Cắm cáp cổng **`COM`** | Vi điều khiển trung tâm xử lý tại biên & kết nối WiFi/MQTT |
| 2 | **Module RFID RC522 + 4 thẻ từ** | 2 | `13.56 MHz`, `3V3`, SPI | `RFID #1`: nhận diện xe ưu tiên `115` • `RFID #2`: phạt nguội & xác nhận xe `115` qua ngã tư |
| 3 | **Cảm biến hồng ngoại IR** | 3 | Active LOW, `3V3` | `IR #1 (15cm)` & `IR #2 (29cm)` đo mật độ Làn A • `IR #3` xác nhận xe dừng vạch Làn B |
| 4 | **Cảm biến siêu âm HC-SR04** | 1 | Bản `2020` (`3–5.5V`), `3V3` | Đặt cuối đường Làn B (`35 cm`) đo chính xác độ dài hàng xe chờ (`cm`) |
| 5 | **IC dịch thanh ghi `74HC595N`** | 3 | DIP-16 nối tầng SPI, `3V3` | Mở rộng 3 chân SPI thành 24 ngõ ra điều khiển 6 đèn, 2 LED 7 thanh và còi |
| 6 | **Module đèn giao thông 3 màu** | 2 | 4 chân (`GND, R, Y, G`), âm chung | Hiển thị đèn Đỏ – Vàng – Xanh cho Trụ Làn A & Trụ Làn B |
| 7 | **LED 7 thanh `5161AS` (0.56")** | 2 | 1 chữ số, âm chung | Hiển thị đếm ngược độc lập (`≤ 8s`) trên từng trụ đèn Làn A & Làn B |
| 8 | **Còi Active Buzzer** | 1 | Tích cực mức HIGH | Phát còi nhịp `250ms/250ms` báo động xe ưu tiên `115` đang đi qua ngã tư |
| 9 | **Điện trở hạn dòng `330Ω–470Ω`** | 14 | `1/4W` | Hạn dòng bảo vệ 14 thanh LED (`a..g`) của 2 con `5161AS` |
| 10 | **Sa bàn 1/4 ngã tư & 4 xe mô hình** | 1 | Carton `50×50×7 cm`, ngã tư `15×15 cm` | Giấu toàn bộ mạch điện dưới gầm `7 cm`, 1 xe cứu thương + 3 xe thường gắn thẻ RFID |

---

## 4. Sơ đồ Schematic & Đấu nối phần cứng

> 📖 Xem hướng dẫn đấu nối chi tiết từng chân `5161AS`, sơ đồ cắm breadboard 3 IC `74HC595N` tại **[docs/HARDWARE_GUIDE.md](docs/HARDWARE_GUIDE.md)** và bản vẽ cắt bìa sa bàn `50×50 cm` tại **[docs/DIORAMA_DESIGN.md](docs/DIORAMA_DESIGN.md)**.

<!-- ![Sơ đồ đấu nối tổng quan](docs/images/schematic.png) -->

### Bảng phân bổ 11/11 chân GPIO sạch trên ESP32-C3-DevKitM-1 Dual USB

| Chân ESP32-C3 | Header | Ngoại vi kết nối | Nguồn | Vai trò |
| :---: | :---: | :--- | :---: | :--- |
| **`IO0`** | J1-9 | `IR #1 (OUT)` | `3V3` | Cảm biến mật độ Làn A (cách vạch dừng `15 cm`) |
| **`IO1`** | J1-10 | `IR #2 (OUT)` | `3V3` | Cảm biến mật độ Làn A (cách vạch dừng `29 cm`) |
| **`IO2`** | J1-4 | `HC-SR04 (TRIG)` | `3V3` | Phát xung đo khoảng cách cuối Làn B (`35 cm`) |
| **`IO3`** | J1-5 | `IR #3 (OUT)` | `3V3` | Xác nhận có xe dừng tại vạch dừng Làn B |
| **`IO4`** | J3-11 | `SPI SCK` chung | — | `RC522 #1/#2 SCK` + chân `11 (SH_CP)` của cả 3 IC `74HC595` |
| **`IO5`** | J3-10 | `SPI MISO` chung | — | `RC522 #1/#2 MISO` |
| **`IO6`** | J3-9 | `SPI MOSI` chung | — | `RC522 #1/#2 MOSI` + chân `14 (DS)` của `IC1 74HC595` |
| **`IO7`** | J3-8 | `RC522 #1 (SDA/SS)` | `3V3` | Đọc thẻ xe ưu tiên `115` tại đầu đường Làn A (`RST → 3V3`) |
| **`IO10`** | J1-11 | `74HC595 LATCH` chung | `3V3` | Chân `12 (ST_CP)` chốt dữ liệu đồng thời cho cả 3 IC `74HC595` |
| **`IO18`** | J3-13 | `RC522 #2 (SDA/SS)` | `3V3` | Đọc thẻ biển số ngay sau vạch dừng Làn A (`RST → 3V3`) |
| **`IO19`** | J3-14 | `HC-SR04 (ECHO)` | `3V3` | Nhận xung phản xạ siêu âm Làn B *(đã giải phóng khỏi USB JTAG)* |

* **Chuỗi 3 IC `74HC595N` nối tầng (`IO6 → IC1 → IC2 → IC3`):**
  * **`IC1`**: `Q0..Q2` = Đèn A (`R, Y, G`) • `Q3..Q5` = Đèn B (`R, Y, G`) • `Q6` = Active Buzzer
  * **`IC2`**: LED 7 thanh `5161AS` của **Trụ đèn Làn A** (`Q0..Q6` → trở `330Ω–470Ω` → `a..g`)
  * **`IC3`**: LED 7 thanh `5161AS` của **Trụ đèn Làn B** (`Q0..Q6` → trở `330Ω–470Ω` → `a..g`)
* **Các chân bỏ trống bảo vệ board:** `IO20/IO21` (cổng `COM`), `IO9` (`BOOT`), `IO8` (`LED RGB WS2812`).

---

## 5. Tích hợp hệ thống (Kiến trúc Edge – Cloud)

### Thành phần Phần cứng
| Thành phần | Vai trò |
| :--- | :--- |
| **ESP32-C3 (Edge Node)** | Đọc cảm biến, chạy FSM điều khiển đèn/còi/7-thanh tại chỗ, lọc nhiễu & đồng bộ MQTT |
| **Cụm cảm biến đầu vào** | `2x RFID RC522` (định danh thẻ), `3x IR` (phát hiện điểm), `1x HC-SR04` (đo khoảng cách cm) |
| **Cụm chấp hành ngõ ra** | `3x 74HC595N` mở rộng 24 bit xuất ra 2 Module đèn, 2 LED `5161AS` và 1 Active Buzzer |
| **Máy tính / Trình duyệt** | Chạy Web Dashboard IoT giám sát trực tiếp, lưu CSDL phạt nguội & gửi lệnh Override |

### Thành phần Phần mềm
| Thành phần | Nằm trên | Vai trò |
| :--- | :--- | :--- |
| **Firmware `smart_traffic_esp32c3.cpp`** | ESP32-C3 | Vòng lặp non-blocking (`millis()`), FSM 9 trạng thái, SPI multiplexing, MQTT Client |
| **MQTT Broker (`broker.hivemq.com`)** | Cloud | Trung gian định tuyến tin nhắn thời gian thực (`TCP :1883` ↔ `WSS :8884`) |
| **Web Dashboard (`dashboard/index.html`)** | Trình duyệt | Giao diện giám sát trực quan, lọc nhật ký, lưu trữ `LocalStorage`, xuất Excel `.CSV` |

### Luồng giao tiếp Edge – Cloud (Mermaid Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    participant Sensor as "Cảm biến (2xRFID, 3xIR, HC-SR04)"
    participant ESP32 as "ESP32-C3 (Edge Node)"
    participant Out as "3x 74HC595 (Đèn, 7-Seg, Còi)"
    participant MQTT as "HiveMQ MQTT Broker"
    participant Web as "Web Dashboard + LocalStorage"

    loop Mỗi 100ms - 150ms (Non-blocking)
        Sensor->>ESP32: Tín hiệu RFID UID / IR / xung ECHO (cm)
        ESP32->>ESP32: Lọc nhiễu (Debounce, Median-3) & Cập nhật FSM
        ESP32->>Out: Đẩy 3 byte SPI (Chốt LATCH đồng bộ 24 ngõ ra)
    end

    ESP32->>MQTT: Publish /status (Retained JSON mỗi giây / khi đổi cảm biến)
    MQTT-->>Web: Đẩy gói /status qua WSS :8884 -> Cập nhật đèn, LED, cm hàng xe

    Note over Sensor,Web: Khi xảy ra Vượt đèn đỏ / Xe 115 / Cộng giờ / Ùn tắc kép
    ESP32->>MQTT: Publish /event (VIOLATION, EMERGENCY, DENSITY, CONGESTION_BOTH)
    MQTT-->>Web: Hiện Alert Banner + Lưu vĩnh viễn vào LocalStorage

    Note over Web,ESP32: Khi người trực bấm Manual Override (FORCE_A / FORCE_B / NIGHT / AUTO)
    Web->>MQTT: Publish /cmd ("FORCE_A")
    MQTT-->>ESP32: onMqttMessage() -> Chuyển pha Vàng đệm 2s -> Ép Xanh an toàn
```

---

## 6. Các thuật toán cơ bản

### 6.1. Chu kỳ đèn `15s` & Hiển thị LED 7 thanh độc lập (`≤ 8s`)
* Mỗi trục chạy tiêu chuẩn **Xanh `12s` + Vàng `3s` = `15s`** (trục đối diện Đỏ đúng **`15s`**).
* Mỗi LED 7 thanh chỉ bật sáng khi thời gian còn lại của chính làn đó **`≤ 8s`** (`8 → 1`), khi **`> 8s`** hoặc đang giữ Xanh chờ xe `115` (`HOLD`) thì **tắt LED** (`0x00`).

```mermaid
flowchart LR
    AG["STATE_A_GREEN: 12s (+0..6s) | A Xanh, B Đỏ"] --> AY["STATE_A_YELLOW: 3s | A Vàng, B Đỏ"]
    AY --> BG["STATE_B_GREEN: 12s (+0..6s) | A Đỏ, B Xanh"]
    BG --> BY["STATE_B_YELLOW: 3s | A Đỏ, B Vàng"]
    BY --> AG
```

### 6.2. Thuật toán thích ứng mật độ 2 làn (Quy đổi `cm` & Chống bỏ đói)

```mermaid
flowchart TD
    S["Quét cảm biến mỗi 150ms"] --> LA["Làn A (2x IR: 15cm, 29cm)"]
    S --> LB["Làn B (IR #3 vạch dừng + HC-SR04 @ 35cm)"]

    LA --> LA0["IR1=0 (kể cả IR2=1) -> Q_A = 0 cm"]
    LA --> LA1["IR1=1, IR2=0 (giữa 2 IR) -> Q_A = 22 cm"]
    LA --> LA2["IR1=1, IR2=1 (tắc dài) -> Q_A = 32 cm"]

    LB --> LB0["IR3=0 -> Ép Q_B = 0 cm (chống nhiễu US)"]
    LB --> LB1["IR3=1 -> Q_B = clamp(35 - median3, 6, 35) cm"]

    LA0 --> CMP{"So sánh dQ = Q_mình - Q_đối_diện"}
    LA1 --> CMP
    LA2 --> CMP
    LB0 --> CMP
    LB1 --> CMP

    CMP -->|"Cả 2 ≥ 29 cm"| BOTH["Chạy cân bằng 12s/12s + Gửi cảnh báo CONGESTION_BOTH"]
    CMP -->|"dQ < 5 cm (vùng chết)"| Z["+0s (Chu kỳ chuẩn 12s)"]
    CMP -->|"dQ ≥ 5 cm"| ADD["bonus = min(6, floor(dQ / 5))s (Pre-Green + Top-up >8s, khóa ≤8s)"]
```

| Tình huống thực tế | $Q_A$ | $Q_B$ | $\Delta Q$ | Xanh A | Xanh B | Ghi chú |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Cả 2 làn thông thoáng | `0 cm` | `0 cm` | `0` | `12s` | `12s` | Chu kỳ chuẩn `15s` |
| Làn A 1 xe lẻ qua `IR #2` (`IR1=0, IR2=1`) | `0 cm` | `0 cm` | `0` | `12s` | `12s` | Bỏ qua xe lẻ |
| Làn B vắng vạch (`IR3=0`), có vật cản siêu âm | `0 cm` | `0 cm` | `0` | `12s` | `12s` | Chống nhiễu `HC-SR04` |
| Làn A **nằm giữa 2 IR**, B trống | **`22 cm`** | `0 cm` | `+22 cm` | **`16s` (+4s)** | `12s` | Ước lượng trung điểm |
| Làn A **tắc dài (`IR1+IR2`)**, B trống | **`32 cm`** | `0 cm` | `+32 cm` | **`18s` (+6s)** | `12s` | Mức cộng tối đa |
| Làn A trống, B xếp hàng `20 cm` (`d = 15 cm`) | `0 cm` | **`20 cm`** | `-20 cm` | `12s` | **`16s` (+4s)** | Đo `cm` liên tục |
| Hai làn đông ngang nhau (`22 cm` vs `20 cm`) | `22 cm` | `20 cm` | `+2 cm` | **`12s`** | **`12s`** | Vùng chết `< 5 cm` |
| Làn A tắc dài (`32 cm`) vs B đông vừa (`21 cm`) | `32 cm` | `21 cm` | `+11 cm` | **`14s` (+2s)** | `12s` | Ưu tiên làn dài hơn |
| **Cả 2 làn cùng ùn tắc nặng (`≥ 29 cm`)** | **`32 cm`** | **`≥ 29 cm`** | `< 5 cm` | **`12s`** | **`12s`** | Chống bỏ đói + `CONGESTION_BOTH` |

### 6.3. Thuật toán Xe ưu tiên `115` (`RFID #1 → #2`) & Phạt nguội (`RFID #2`)
* **Phạt nguội vượt đèn đỏ (`RFID #2`, KHÔNG bật còi):**
  * Bỏ qua hoàn toàn khi Làn A đang **Xanh**, đang **Vàng (`3s`)**, hoặc mới chuyển Đỏ **`< 500 ms`**.
  * Sau `0,5s` Đỏ: 2 xe **khác UID** bắt ngay không chờ; **cùng 1 UID** áp dụng cooldown `1000 ms`; thẻ xe cứu thương `115` được **miễn phạt (`EXEMPT`)**.
* **Xe ưu tiên `115` (`RFID #1` đầu đường → `RFID #2` ngã tư, DÙNG BUZZER `250ms/250ms`):**
  * `RFID #1` quét thấy xe `115` → bật còi nhịp bíp-bíp liên tục (timeout bảo vệ `25s`), khóa hoàn toàn cộng giờ mật độ Làn B.
  * Nếu Làn A đang Đỏ **`> 8s`** → rút ngay `STATE_B_GREEN` về `5s` (`5s Xanh B + 3s Vàng B = ĐÚNG 8s Đỏ A`) để sớm mở Xanh xả hàng xe dân phía trước; nếu Đỏ **`≤ 8s`** thì đếm tiếp bình thường.
  * Nếu Làn A đang Xanh **`< 8s`** mà xe `115` chưa qua `RFID #2` → kích hoạt `emergencyHoldGreen` (**dừng đếm giây, tắt cả 2 LED 7 thanh**); ngay khi `RFID #2` xác nhận xe đã đi qua → **tắt ngay còi Buzzer** và quay lại đếm ngược từ **`3s`** đối xứng 2 làn (`3→2→1` Xanh A / `6→5→4→3→2→1` Đỏ B).

---

## 7. Thiết kế dữ liệu, cấu hình & Các Payload MQTT

### 7.1. Các Topic & Gói tin JSON MQTT (`Base: nhom02/smart_traffic_ta`)

1. **Topic `.../status` (ESP32 → Dashboard, Retained, buffer `768 B`):**
```json
{
  "module": "SMART_TRAFFIC",
  "state": "A_GREEN",
  "remaining": 14,
  "dispA": -2,
  "dispB": -2,
  "aRed": false, "aYellow": false, "aGreen": true,
  "bRed": true,  "bYellow": false, "bGreen": false,
  "buzzer": false,
  "emergencyActive": false,
  "emergencyHold": false,
  "irA1": true, "irA2": false, "irB": true,
  "queueACm": 22.0,
  "queueBCm": 15.4,
  "usDistBCm": 19.6,
  "levelA": 1, "levelB": 1,
  "congestionBoth": false,
  "densityBonusSec": 1,
  "violations": 2,
  "lastViolPlate": "29A-123.45",
  "lastViolUid": "06:1F:29:07",
  "emergencies": 1,
  "lastRfidUid": "0B:D3:03:07"
}
```
*(Quy ước `dispA / dispB`: `-2` = tắt LED khi `> 8s` hoặc `HOLD`; `-1` = dấu `-` chế độ Manual; `0..8` = số giây đang sáng.)*

2. **Topic `.../event` (ESP32 → Dashboard, Realtime):**
```json
{
  "type": "VIOLATION",
  "detail": "Phat nguoi: Bien so [29A-123.45] vuot den do Lan A! (Tong: 2)",
  "plate": "29A-123.45",
  "uid": "06:1F:29:07",
  "lane": "Làn A",
  "violations": 2,
  "emergencies": 1
}
```
*Các loại `type`:* `VIOLATION`, `EXEMPT`, `EMERGENCY`, `EMERGENCY_PASSED`, `DENSITY`, `CONGESTION_BOTH`, `OVERRIDE`, `SYSTEM`.

3. **Topic `.../cmd` (Dashboard → ESP32, Plain text):**
* `AUTO` (trả về tự động) • `FORCE_A` (ép Xanh A, có Vàng đệm 2s) • `FORCE_B` (ép Xanh B, có Vàng đệm 2s) • `NIGHT` (nháy vàng ban đêm `600ms`) • `EMERGENCY` (mô phỏng xe 115 đến / qua ngã tư) • `RESET_STATS` (đặt lại bộ đếm).

### 7.2. Cơ sở dữ liệu `LocalStorage` (Web Dashboard) & Cấu hình `include/config.h`
* **`LocalStorage` trên trình duyệt** tự lưu vĩnh viễn kể cả khi F5/tắt tab:
  * `smart_traffic_nhom02_tickets_v1`: mảng tối đa **500 biên bản** `{ time, plate, uid, lane, exempt }` → hỗ trợ tìm kiếm trực tiếp & xuất Excel `.CSV` chuẩn UTF-8 BOM.
  * `smart_traffic_nhom02_logs_v1`: mảng tối đa **300 nhật ký sự kiện** `{ time, type, detail }` → lọc theo nhóm (`Mật độ`, `Phạt nguội`, `Ưu tiên 115`, `Override`) & xuất CSV.
* **Cấu hình cục bộ [`include/config.example.h`](include/config.example.h):** Tách riêng thông tin WiFi 2.4GHz, MQTT Topic và ánh xạ 4 mã thẻ RFID (`CFG_EMERGENCY_UID` → `CUU-THUONG-115`, `CFG_CAR1..3_UID` → `29A-123.45`, `30G-678.90`, `30K-999.99`). File thật `include/config.h` được đưa vào `.gitignore` để không lộ mật khẩu WiFi khi đẩy lên GitHub.

---

## 8. Đặc tả các hàm cốt lõi

Toàn bộ firmware được triển khai trong **[`firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp`](firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp)**:

* **`flushShiftRegisters()`** — Đẩy đồng thời 3 byte (24 bit) qua SPI `1 MHz` ra 3 IC `74HC595N`, luôn kéo `HIGH` cả 2 chân `SS` của RFID trước khi đẩy xung để chống xung đột bus SPI:
```cpp
digitalWrite(PIN_RFID_EMERG_SS, HIGH);
digitalWrite(PIN_RFID_VIOL_SS,  HIGH);
SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
digitalWrite(PIN_SR_LATCH, LOW);
SPI.transfer(srDigitLaneB); // IC3: LED 7 thanh Làn B
SPI.transfer(srDigitLaneA); // IC2: LED 7 thanh Làn A
SPI.transfer(byteIC1);      // IC1: 6 bóng đèn + Buzzer
digitalWrite(PIN_SR_LATCH, HIGH);
SPI.endTransaction();
```

* **`updateDensitySensors(now, remainingSec)` & `calcDensityBonusSec(qSelf, qOther)`** — Quét 3 IR có lọc debounce `300 ms`, bắn 1 xung `HC-SR04` non-blocking (`timeout 6 ms`) lọc trung vị `median3`, quy đổi `queueACm` (ước lượng trung điểm `0 / 22 / 32 cm`) và `queueBCm` (`Sensor Fusion`), tính giờ cộng và phát hiện ùn tắc kép `CONGESTION_BOTH`:
```cpp
int calcDensityBonusSec(float qSelf, float qOther) {
  float deltaQ = qSelf - qOther;
  if (deltaQ < DENSITY_CM_PER_SEC) return 0; // Vùng chết < 5cm
  int bonus = (int)(deltaQ / DENSITY_CM_PER_SEC);
  return (bonus > DENSITY_MAX_BONUS_SEC) ? DENSITY_MAX_BONUS_SEC : bonus;
}
```

* **`applyDensityTopUp(now, remainingSec)`** — Cộng bù thời lượng Xanh khi mật độ tăng thêm ở đầu pha Xanh, **khóa cứng ngay khi `remainingSec <= 8`** để LED 7 thanh đếm mượt không giật tắt và khóa Làn B khi `emergencyActive == true`.

* **`handleEmergencyApproaching()` & `finishEmergency()`** — Điều phối thông minh xe cứu thương `115` giữa 2 đầu đọc `RFID #1 → #2`: bật còi nhịp `250ms/250ms`, rút Đỏ `> 8s` về `8s`, kích hoạt `emergencyHoldGreen` khi Xanh `< 8s`, và tắt còi + đếm lại từ `3s` ngay khi xe qua `RFID #2`.

* **`checkBothRfid(now, remainingSec)`** — Quét luân phiên `RFID #1 (IO7)` và `RFID #2 (IO18)` mỗi `100 ms`; áp dụng trễ an toàn `RED_GRACE_PERIOD_MS = 500 ms`, bắt ngay 2 xe khác UID và cooldown `1000 ms` cho cùng 1 UID.

---

## 9. Hướng dẫn cài đặt, chạy thử & Self-Test

### Cấu trúc thư mục dự án
```text
smart-traffic-iot/
├── .gitignore                                           # Chặn .pio/, .vscode/ & include/config.h
├── README.md                                            # Tài liệu tổng quan & đặc tả hệ thống
├── platformio.ini                                       # Cấu hình PlatformIO (env:full)
├── include/
│   └── config.example.h                                 # File mẫu cấu hình WiFi, MQTT & 4 UID thẻ
├── firmware/
│   └── smart_traffic_esp32c3/
│       └── smart_traffic_esp32c3.cpp                    # Firmware chính hoàn chỉnh
├── dashboard/
│   └── index.html                                       # Web Dashboard realtime + LocalStorage + CSV
└── docs/
    ├── REQUIREMENTS.md                                  # Đặc tả yêu cầu chức năng & phi chức năng
    ├── HARDWARE_GUIDE.md                                # Sơ đồ đấu nối chi tiết 11 GPIO + 3x 74HC595
    ├── TESTING_ROADMAP.md                               # 9 kịch bản test mật độ & checklist nghiệm thu
    ├── DIORAMA_DESIGN.md                                # Bản vẽ & Cut List sa bàn 1/4 ngã tư 50×50 cm
    └── TaiLieu_PhanTich_Firmware_SmartTraffic.pdf       # Bản PDF phân tích chi tiết firmware
```

### Các bước cài đặt & chạy thử
1. **Tạo file cấu hình cá nhân:** Copy `include/config.example.h` thành `include/config.h`, điền tên/mật khẩu WiFi **2.4 GHz** và 4 mã UID thẻ RFID của bạn.
2. **Nạp firmware qua PlatformIO:** Cắm cáp USB-C vào đúng **cổng chữ `COM`** trên ESP32-C3 Dual USB → mở thư mục bằng VS Code (PlatformIO) → bấm **Upload (`→`)** cho `env:full` → mở **Serial Monitor (`115200 baud`)**.
3. **Mở Web Dashboard:** Mở trực tiếp file [`dashboard/index.html`](dashboard/index.html) bằng Chrome/Edge, kiểm tra ô Topic khớp `CFG_MQTT_BASE_TOPIC` → xác nhận báo **`MQTT: Đã kết nối`** & **`ESP32: Online`**.

### Kịch bản Self-Test nhanh (30 giây)
1. **Power-on Self-Test:** Vừa bật nguồn, cả **2 LED 7 thanh sáng số `8`** và **6 bóng đèn sáng đồng loạt `0,8s`**; Serial in `Version: 0x92 (OK)` cho cả 2 `RFID` và khoảng cách khởi động của `HC-SR04`.
2. **Kiểm tra chu kỳ & đếm ngược:** Đèn chạy `12s Xanh + 3s Vàng = 15s Đỏ`; LED 7 thanh mỗi trụ chỉ bật sáng khi còn `≤ 8s`.
3. **Kiểm tra 3 tính năng thông minh:** Che `IR #1` lúc Làn A Đỏ → sang Xanh A tự chốt `16s (+4s)`; quẹt thẻ xe dân thường qua `RFID #2` lúc Làn A Đỏ (`≥ 0.5s`) → Dashboard lưu biên bản biển số; quẹt thẻ `115` qua `RFID #1` → còi bíp-bíp & rút Đỏ về `8s`, quẹt qua `RFID #2` → tắt còi!

> 📋 Xem đầy đủ **9 kịch bản test mật độ (`T1–T9`)** và checklist nghiệm thu tại **[docs/TESTING_ROADMAP.md](docs/TESTING_ROADMAP.md)**.

---

## 10. Phát sinh & Khắc phục sự cố thực tế

| # | Sự cố phát sinh | Nguyên nhân gốc rễ | Giải pháp đã áp dụng & xác minh |
| :-: | :--- | :--- | :--- |
| 1 | **Đèn Xanh lá sáng yếu hơn Đỏ/Vàng & `HC-SR04` luôn báo `99.9 cm`** | Đo đồng hồ phát hiện chân `5V` trên bản ESP32-C3 Dual USB chỉ ra **`2.3V`** (do mặc định hở pad `IN-OUT`), trong khi `3V3` chuẩn `3.2V`. LED Xanh cần áp mở `~3V` và `HC-SR04` không chạy ở `2.3V`. | Kiểm chứng `HC-SR04` bản chip 2020 hỗ trợ dải `3–5.5V` → chuyển đồng bộ toàn mạch (`3x 74HC595`, `HC-SR04`, `3x IR`, `2x RC522`) sang thanh **`3V3`**. Đèn Xanh sáng đều, bỏ được cầu phân áp và `HC-SR04` đo ổn định từng `cm`. |
| 2 | **Chân `IO19` đọc xung `ECHO` luôn timeout dù mạch đấu đúng** | Trên ESP32-C3, `IO19` mặc định gắn với ngoại vi `USB_SERIAL_JTAG` (`USB_D+`) có điện trở kéo lên nội bộ khi cấu hình `INPUT`. | Gọi `CLEAR_PERI_REG_MASK(USB_SERIAL_JTAG_CONF0_REG, USB_SERIAL_JTAG_USB_PAD_ENABLE \| USB_SERIAL_JTAG_DP_PULLUP)` trong `setup()` để giải phóng hoàn toàn `IO18/IO19` thành GPIO thuần (không ảnh hưởng cổng `COM`). |
| 3 | **Xung đột bus SPI dùng chung giữa `2x RFID RC522` và `3x 74HC595N`** | Khi dịch xung `SCK/MOSI` ra 3 IC `74HC595N`, module `RC522` có thể bắt nhầm xung nhịp nếu chân `SS` không được giữ mức `HIGH` trước giao dịch. | Trước khi khởi tạo SPI kéo `HIGH` tất cả `IO7, IO18, IO10`; trong `flushShiftRegisters()` luôn bọc giao dịch bằng `SPI.beginTransaction()` và giữ `IO7 = IO18 = HIGH`. |
| 4 | **LED 7 thanh đang đếm `7 → 6` bị tắt phụt khi cộng giờ mật độ** | Nếu cộng thêm `+3s..+6s` khi đèn Xanh đang trong giai đoạn đếm ngược `≤ 8s`, thời gian còn lại bật ngược lên `> 8s` làm LED 7 thanh tắt tạm thời. | Thiết kế **Cơ chế Lai**: đo mật độ liên tục suốt pha Đỏ để chốt sẵn giờ ngay đầu pha Xanh (`Pre-Green`), chỉ cho phép cộng bù Top-up khi còn `> 8s` và **khóa cứng khi `≤ 8s`**. |

---

## 11. Kết quả thực nghiệm

* **Tài nguyên biên dịch (PlatformIO `env:full` — 0 lỗi, 0 cảnh báo):**
  * **RAM:** `12.0%` (`39.340 / 327.680 bytes`)
  * **Flash:** `58.7%` (`769.578 / 1.310.720 bytes`)
* **Hình ảnh thực tế** *(thả ảnh vào `docs/images/` và bỏ dấu chú thích `<!-- -->` để hiển thị trên GitHub)*:
  * **Mô hình sa bàn 1/4 ngã tư (`50 × 50 cm`):**
    <!-- ![Sa bàn 1/4 ngã tư](docs/images/diorama_overview.jpg) -->
  * **Mạch phần cứng ESP32-C3 + 3x 74HC595N + Cảm biến:**
    <!-- ![Mạch phần cứng thực tế](docs/images/circuit_hardware.jpg) -->
  * **Giao diện Web Dashboard (Giám sát đèn, đo `cm` hàng xe & Biên bản phạt nguội):**
    <!-- ![Web Dashboard IoT](docs/images/dashboard_ui.jpg) -->
