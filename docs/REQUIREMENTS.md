# ĐẶC TẢ YÊU CẦU CHỨC NĂNG VÀ PHI CHỨC NĂNG

**Dự án:** Hệ thống Giao thông Thông minh tại Ngã tư ứng dụng Công nghệ IoT *(Smart Traffic Light System using IoT)*  
**Đơn vị thực hiện:** Nhóm 02 — Học phần *Internet of Things (IoT)*  
**Phạm vi áp dụng:** Hệ thống phần cứng thực tế chạy trên **ESP32-C3-DevKitM-1 Dual USB**, sa bàn 1/4 ngã tư (`50 × 50 cm`, ngã tư `15 × 15 cm`, đường dẫn `L = 35 cm`) và Web Dashboard IoT thời gian thực.

---

## 1. Đối tượng người dùng và các bên liên quan (Stakeholders)

1. **Người tham gia giao thông (Tài xế ô tô, xe máy):**
   * *Nhu cầu:* Giảm thời gian chờ đèn đỏ vô ích ở làn vắng; quan sát tín hiệu đèn và đồng hồ đếm ngược rõ ràng (`8 → 1` giây cuối) để chủ động tốc độ; được cảnh báo kịp thời bằng còi khi có xe ưu tiên đang tiếp cận nút giao.
2. **Người điều khiển phương tiện ưu tiên (Xe cứu thương 115, Cứu hỏa 114, CSGT):**
   * *Nhu cầu:* Được hệ thống tự động nhận diện từ xa để sớm bật đèn xanh xả sạch hàng xe dân đứng chắn phía trước và giữ luồng xanh thông suốt cho tới khi đi qua nút giao an toàn, đồng thời được miễn phạt nguội.
3. **Lực lượng điều phối / Cảnh sát giao thông (CSGT):**
   * *Nhu cầu:* Giám sát trực quan trạng thái 2 trục đèn, độ dài hàng xe (`cm`) và cảnh báo ùn tắc kép từ xa qua Web Dashboard; tra cứu và xuất báo cáo Excel `.CSV` danh sách phương tiện vi phạm vượt đèn đỏ theo biển số; can thiệp cưỡng chế từ xa (*Manual Override*) khi có sự cố hoặc chế độ nháy vàng ban đêm.
4. **Đội ngũ kỹ thuật vận hành hệ thống:**
   * *Nhu cầu:* Theo dõi trạng thái kết nối thiết bị (`Online/Offline`), giá trị cảm biến thô (`IR`, `HC-SR04`, `RFID`) để kiểm định, hiệu chỉnh và bảo trì nhanh chóng.

---

## 2. Yêu cầu chức năng (Functional Requirements — FR)

### FR1 — Điều khiển chu kỳ đèn tiêu chuẩn & Đếm ngược độc lập (`≤ 8s`)
* Hệ thống điều phối luân phiên 2 trục đường cắt nhau (**Làn A** – tuyến chính, **Làn B** – tuyến cắt ngang) theo máy trạng thái hữu hạn (FSM): `Xanh → Vàng → Đỏ`.
* Chu kỳ tiêu chuẩn đối xứng mỗi trục là **`15 giây`**: **Xanh `12s` + Vàng `3s` = Đỏ `15s`** cho trục đối diện.
* Tuyệt đối đảm bảo loại trừ lẫn nhau: tại mọi thời điểm, khi một làn đang **Xanh** hoặc **Vàng** thì làn còn lại bắt buộc ở trạng thái **Đỏ**.
* Hai LED 7 thanh âm chung `5161AS` gắn độc lập tại 2 trụ đèn (`IC2` cho Làn A, `IC3` cho Làn B) tuân theo quy tắc thực tế: **chỉ sáng hiển thị đếm ngược từ `8 → 1` giây cuối**; khi thời gian còn lại `> 8s`, đang giữ Xanh chờ xe ưu tiên (`HOLD`) hoặc chế độ nháy vàng ban đêm thì **tự động tắt LED** (`0x00`); khi cưỡng chế thủ công thì hiển thị dấu `-`.

### FR2 — Điều tiết đèn xanh thích ứng theo mật độ 2 làn & Chống bỏ đói
* Hệ thống đo mật độ liên tục mỗi `150 ms` ở mọi pha đèn và **chuẩn hóa độ dài hàng xe 2 làn về cùng đơn vị `cm`** trên chiều dài làn đo `L = 35 cm`:
  * **Làn A (`2x IR` đặt ở `15 cm` và `29 cm`, lọc debounce `300 ms`):**
    * `IR #1 = 0` *(kể cả `IR #1 = 0, IR #2 = 1`: bỏ qua mặc định 1 xe lẻ vừa đi qua `IR #2`)* → $Q_A = 0\text{ cm}$ *(Thông thoáng)*.
    * `IR #1 = 1, IR #2 = 0` *(đuôi hàng xe nằm giữa 2 IR)* → áp dụng **Ước lượng Trung điểm** $Q_A = \frac{15 + 29}{2} = 22\text{ cm}$ *(Đông vừa)*.
    * `IR #1 = 1, IR #2 = 1` *(tắc dài vượt `IR #2`)* → $Q_A = \frac{29 + 35}{2} = 32\text{ cm}$ *(Tắc dài)*.
  * **Làn B (`IR #3` tại vạch dừng + `HC-SR04` cuối đường `35 cm`, Sensor Fusion + lọc Median-3):**
    * Khi `IR #3 = 0` *(không có xe dừng ở vạch dừng)* → ép cứng $Q_B = 0\text{ cm}$ để loại bỏ hoàn toàn nhiễu phản xạ siêu âm.
    * Khi `IR #3 = 1` → tính độ dài hàng xe thực đo $Q_B = \text{clamp}(35 - d_{\text{med}},\ 6,\ 35)\text{ cm}$.
* **Quy tắc cộng giờ theo chênh lệch tương đối** ($\Delta Q = Q_{\text{mình}} - Q_{\text{đối diện}}$):
  * $\Delta Q < 5\text{ cm}$ *(vùng chết `±5 cm`)* → `+0s` (chạy đúng `12s` chuẩn).
  * $\Delta Q \ge 5\text{ cm}$ → cứ dài hơn đối diện **`5 cm` cộng `+1s`**, tối đa **`+6s`** *(đèn Xanh tối đa `18s`)*.
* **Cơ chế cấp giờ Lai (Pre-Green + Top-up):** Chốt thời lượng ngay đầu pha Xanh dựa trên hàng xe tích tụ trong pha Đỏ; cho phép cộng bù khi mật độ tăng thêm trong giai đoạn còn `> 8s`; **khóa cứng không cộng thêm khi còn `≤ 8s`** để LED 7 thanh không bị giật tắt giữa chừng.
* **Chống bỏ đói khi cả 2 làn cùng ùn tắc nặng ($Q_A \ge 29\text{ cm}$ và $Q_B \ge 29\text{ cm}$):** Tự động vận hành công bằng **`12s / 12s`** và đẩy sự kiện cảnh báo **`CONGESTION_BOTH`** lên Web Dashboard *(cooldown `15s`)*.

### FR3 — Mở luồng xanh đón trước & Cảnh báo cho xe ưu tiên (`RFID #1 → RFID #2`)
* Đầu đọc **`RFID #1` (`IO7`)** đặt tại đầu đường Làn A nhận diện thẻ xe cứu thương hợp lệ (`CUU-THUONG-115`), đầu đọc **`RFID #2` (`IO18`)** tại vạch dừng ngã tư xác nhận xe đã đi qua.
* Ngay khi `RFID #1` phát hiện xe `115`:
  * **Còi Active Buzzer** lập tức kêu nhịp **bíp–bíp liên tục (`250 ms` bật / `250 ms` nghỉ)** cho tới khi `RFID #2` xác nhận xe đã qua ngã tư *(có chốt bảo vệ tự tắt sau `25 giây`)*.
  * **Khóa hoàn toàn cộng giờ mật độ của Làn B** trong suốt thời gian xe ưu tiên đang tiếp cận.
  * Nếu Làn A đang **Đỏ `> 8s`** → rút ngay pha Xanh Làn B còn `5s` (`5s` Xanh B + `3s` Vàng B = **đúng `8s` Đỏ cho Làn A**) để sớm bật Xanh xả sạch hàng xe dân đứng phía trước.
  * Nếu Làn A đang **Đỏ `≤ 8s`** → giữ nguyên đếm ngược bình thường sang Xanh A.
  * Nếu Làn A đang **Xanh `< 8s`** mà xe `115` chưa đi qua `RFID #2` → kích hoạt chế độ giữ Xanh (`HOLD`), **dừng đếm giây và tắt cả 2 LED 7 thanh** đối xứng 2 làn.
* Ngay khi `RFID #2` xác nhận xe `115` đã đi qua ngã tư: **tắt ngay còi Buzzer**; nếu trước đó đang giữ Xanh (`HOLD`) thì **quay lại đếm ngược từ `3s`** đối xứng 2 làn (`3 → 2 → 1` Xanh A / `6 → 5 → 4 → 3 → 2 → 1` Đỏ B) rồi hoàn trả chu kỳ tự động.

### FR4 — Phát hiện & Lưu biên bản phạt nguội vượt đèn đỏ định danh biển số (`RFID #2`)
* Đầu đọc **`RFID #2` (`IO18`)** chôn ngay sau vạch dừng Làn A (`2–3 cm`) thực hiện định danh phương tiện theo ánh xạ `UID → Biển số` (bảng danh sách trong `include/config.h`, xe ngoài danh sách ghi `XE-LA (UID)`).
* **Không dùng còi Buzzer** cho trường hợp vượt đèn đỏ (còi dành riêng cho xe ưu tiên).
* **Quy tắc bắt lỗi chuẩn thực tế:**
  * Bỏ qua hoàn toàn khi Làn A đang **Xanh** hoặc đang **Vàng (`3s`)**.
  * Bỏ qua trong **`0,5 giây` (`500 ms`) đầu tiên** sau khi Làn A chuyển sang Đỏ để tránh phạt oan xe vừa lướt qua vạch lúc giao pha.
  * Sau `0,5s` Đỏ cho tới hết Đỏ: bắt mọi phương tiện thường/xe lạ vượt qua vạch; **2 xe khác UID bắt ngay không chờ**, **cùng 1 UID áp dụng cooldown `1 giây` (`1000 ms`)** tránh ghi trùng.
  * Thẻ xe cứu thương `115` đi qua khi đèn Đỏ được ghi nhận **MIỄN PHẠT (`EXEMPT`)**.
* Mỗi trường hợp vi phạm được tăng bộ đếm trên ESP32 và gửi ngay sự kiện `VIOLATION` lên Dashboard kèm biển số, UID và thời gian.

### FR5 — Kết nối IoT, Web Dashboard giám sát & Lưu trữ dữ liệu
* ESP32-C3 đồng bộ trạng thái đèn, số hiển thị trên 2 LED 7 thanh, trạng thái 3 IR, khoảng cách siêu âm `HC-SR04`, độ dài hàng xe `cm` của 2 làn và thống kê vi phạm/ưu tiên lên MQTT Broker (`broker.hivemq.com`) qua 3 topic `/status`, `/event`, `/cmd`.
* Web Dashboard (`dashboard/index.html`) hiển thị mô phỏng ngã tư thời gian thực, cảnh báo banner tức thời, bộ lọc nhật ký, tìm kiếm biên bản theo biển số/UID, **lưu vĩnh viễn vào `LocalStorage`** *(tối đa 500 biên bản & 300 nhật ký)* và hỗ trợ **xuất file Excel `.CSV`** chuẩn UTF-8 BOM không lỗi tiếng Việt.

### FR6 — Điều khiển cưỡng chế từ xa (Manual Override)
* Cho phép người vận hành từ Web Dashboard gửi 6 lệnh xuống ESP32-C3:
  * `AUTO`: trả hệ thống về chế độ tự động.
  * `FORCE_A` / `FORCE_B`: ép xanh cố định Làn A hoặc Làn B — **bắt buộc đi qua pha đệm Vàng an toàn `2 giây`** nếu làn đối diện đang Xanh.
  * `NIGHT`: kích hoạt chế độ nháy đèn Vàng ban đêm (chu kỳ `600 ms`, tắt cả 2 LED 7 thanh).
  * `EMERGENCY`: mô phỏng xe ưu tiên `115` đến (bấm lần 1) và đã qua ngã tư (bấm lần 2).
  * `RESET_STATS`: đặt lại bộ đếm vi phạm & lượt ưu tiên trên ESP32.

---

## 3. Yêu cầu phi chức năng (Non-Functional Requirements — NFR)

### NFR1 — Tính thời gian thực & Kiến trúc Non-blocking
* Tuyệt đối không sử dụng hàm `delay()` trong vòng lặp chính `loop()`; mọi tác vụ (FSM, còi nhịp `250 ms`, quét RFID `100 ms`, đọc cảm biến mật độ `150 ms`, tái kết nối WiFi/MQTT) vận hành đồng thời bằng `millis()`.
* Phép đo siêu âm `HC-SR04` giới hạn `pulseIn` timeout tối đa **`6 ms`** (`~100 cm`) nên không gây khựng nhịp còi Buzzer hay làm chậm thời gian quét thẻ RFID (`≤ 150 ms`).

### NFR2 — Tính an toàn giao thông & Vận hành độc lập tại biên (Fail-Safe & Edge Computing)
* Thiết kế FSM và mã bit `74HC595N` đảm bảo **không bao giờ xảy ra trạng thái xung đột 2 làn cùng Xanh**; mọi chuyển đổi pha (cả tự động, xe ưu tiên lẫn cưỡng chế `FORCE_A / FORCE_B`) đều có pha đệm **Vàng `2–3s`**.
* Khi mất kết nối WiFi hoặc MQTT Broker, ESP32-C3 vẫn duy trì 100% logic điều khiển ngã tư cục bộ và tự động thử kết nối lại định kỳ (WiFi `10s`, MQTT `5s`) mà không làm gián đoạn chu kỳ đèn.
* Chốt bảo vệ `EMERGENCY_MAX_TIMEOUT_MS = 25s` tự động tắt còi và nhả chế độ giữ Xanh nếu xe ưu tiên không đi qua `RFID #2`.

### NFR3 — Độ tin cậy phần cứng & Lọc nhiễu cảm biến
* **Chống nhiễu cảm biến:** 3 mắt IR áp dụng lọc debounce 2 mẫu liên tiếp (`300 ms`); siêu âm `HC-SR04` áp dụng lọc trung vị trượt **Median-3** kết hợp **Sensor Fusion** với `IR #3` để triệt tiêu nhiễu dội sóng.
* **Chống xung đột bus SPI:** Luôn kéo `HIGH` cả 2 chân `SS` của `RC522` (`IO7`, `IO18`) trước mỗi lần dịch 3 byte ra chuỗi `3x 74HC595N` qua `SPI.beginTransaction()`.
* **An toàn điện áp GPIO:** Toàn mạch vận hành đồng bộ ở mức **`3.3V`** (`ESP32-C3`, `2x RC522`, `3x IR`, `HC-SR04` bản dải rộng `3–5.5V`, `3x 74HC595N`), có điện trở hạn dòng `330Ω–470Ω` cho 14 thanh LED `5161AS`, không sử dụng các chân hệ thống (`IO20/21`, `IO9`, `IO8`).

### NFR4 — Bảo mật cấu hình & Tính dễ bảo trì
* Tách biệt thông tin nhạy cảm (WiFi SSID/Password, MQTT Topic, danh sách UID thẻ) vào `include/config.h` (được loại khỏi Git qua `.gitignore`) và cung cấp file mẫu `include/config.example.h`.
* Toàn bộ tham số hình học sa bàn (`LANE_LENGTH_CM = 35`, `LANE_A_IR1_CM = 15`, `LANE_A_IR2_CM = 29`) và tham số thời gian được gom thành hằng số tập trung ở đầu firmware, dễ hiệu chỉnh mà không cần sửa thuật toán.
* Sa bàn `50 × 50 × 7 cm` thiết kế gầm kỹ thuật giấu kín dây kèm **nắp bảo trì rời `20 × 20 cm`** giúp thao tác kiểm tra mạch nhanh gọn.

### NFR5 — Hiệu năng tài nguyên & Khả năng mở rộng
* Dung lượng firmware biên dịch tối ưu trên ESP32-C3: **RAM `12.0%`** (`~39 KB / 320 KB`), **Flash `58.7%`** (`~770 KB / 1.31 MB`), còn dư lớn bộ nhớ để mở rộng.
* Giao tiếp theo chuẩn giao thức mở MQTT JSON, dễ dàng nâng cấp tích hợp thêm cơ sở dữ liệu máy chủ (Firebase / PostgreSQL), camera AI nhận diện biển số thực tế (ESP32-CAM) hoặc kết nối liên động nhiều ngã tư thành làn sóng xanh đô thị.

---

## 4. Bảng ánh xạ Yêu cầu ↔ Thành phần thực hiện

| Mã YC | Nhóm yêu cầu | Phần cứng phụ trách | Hàm / Thành phần phần mềm chính |
| :---: | :--- | :--- | :--- |
| **FR1** | Chu kỳ `15s` & LED `≤ 8s` | `3x 74HC595N`, 2 Module đèn, 2x `5161AS` | `enterState()`, `syncLaneDisplaysFromState()`, `flushShiftRegisters()` |
| **FR2** | Mật độ 2 làn (`cm`) & Chống bỏ đói | `IR #1, #2` (`IO0, IO1`), `IR #3` (`IO3`), `HC-SR04` (`IO2, IO19`) | `updateDensitySensors()`, `calcDensityBonusSec()`, `applyDensityTopUp()` |
| **FR3** | Xe ưu tiên `115` & Còi `250ms` | `RFID #1` (`IO7`), `RFID #2` (`IO18`), Buzzer (`IC1 Q6`) | `handleEmergencyApproaching()`, `activateHoldGreen()`, `finishEmergency()`, `updateBuzzer()` |
| **FR4** | Phạt nguội vượt đèn đỏ (`+0.5s`) | `RFID #2` (`IO18`) + 4 thẻ từ | `checkBothRfid()`, `isLaneARedState()`, `lookupLicensePlate()` |
| **FR5** | IoT MQTT, Dashboard & CSV | WiFi ESP32-C3, HiveMQ Broker, Trình duyệt | `publishStatus()`, `publishEvent()`, `dashboard/index.html` (`LocalStorage`, `exportTicketsCSV()`) |
| **FR6** | Điều khiển cưỡng chế từ xa | MQTT `/cmd` ↔ FSM ESP32-C3 | `onMqttMessage()`, `STATE_FORCE_A_WAIT`, `STATE_FORCE_B_WAIT`, `STATE_NIGHT_BLINK` |
