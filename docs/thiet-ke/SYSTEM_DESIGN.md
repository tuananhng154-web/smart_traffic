# PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG GIAO THÔNG THÔNG MINH IoT

Học phần IT4735 — Internet of Things · Nhóm 02

Quy trình thực hiện: **Khảo sát → Phân tích yêu cầu → Phân tích hành vi → Thiết kế kiến trúc → Thiết kế chi tiết → Cài đặt & triển khai → Kiểm thử → Đánh giá**.

---

## 1. Khảo sát và xác định bài toán

| Vấn đề tại ngã tư dùng đèn cố định | Giải pháp của hệ thống |
|---|---|
| Làn vắng vẫn được xanh lâu như làn đông | Đo độ dài hàng xe, cộng thêm 0–6 s đèn xanh |
| Xe cứu thương bị chặn sau đèn đỏ | Nhận diện bằng RFID, mở luồng xanh và bật còi |
| Khó phát hiện vượt đèn đỏ | RFID tại vạch dừng, lập biên bản tự động |
| Không giám sát, điều khiển được từ xa | Web dashboard qua MQTT |
| Không có số liệu để đánh giá | Lưu lịch sử cảm biến và sự kiện vào cơ sở dữ liệu |

**Phạm vi:** mô hình một ngã tư, hai làn đo (A, B); xe ưu tiên và phạt nguội chỉ áp dụng cho làn A.

## 2. Phân tích yêu cầu

### 2.1. Tác nhân và ca sử dụng

```mermaid
flowchart LR
  CSGT([Người điều phối])
  KT([Kỹ thuật viên])
  XE([Phương tiện])
  UT([Xe ưu tiên])
  subgraph HT[Hệ thống]
    U1((Giám sát trực tiếp))
    U2((Điều khiển cưỡng chế))
    U3((Xem lịch sử, thống kê))
    U4((Tra cứu, xuất biên bản))
    U5((Điều tiết đèn theo mật độ))
    U6((Phát hiện vượt đèn đỏ))
    U7((Mở luồng ưu tiên))
    U8((Giả lập cảm biến))
    U9((Trình diễn kịch bản))
  end
  CSGT --> U1 & U2 & U3 & U4
  KT --> U1 & U8 & U9
  XE --> U5 & U6
  UT --> U7
```

### 2.2. Yêu cầu chức năng

| Mã | Yêu cầu | Thành phần thực hiện |
|---|---|---|
| FR1 | Chu kỳ Xanh 12 s → Vàng 3 s, đếm ngược khi ≤ 8 s | Firmware / thiết bị ảo |
| FR2 | Cộng giờ xanh theo chênh lệch hàng xe | Firmware / thiết bị ảo |
| FR3 | Ưu tiên xe cứu thương | Firmware / thiết bị ảo |
| FR4 | Phát hiện vượt đèn đỏ | Firmware / thiết bị ảo |
| FR5 | Gửi dữ liệu cảm biến và sự kiện qua MQTT | Thiết bị |
| FR6 | Lưu lịch sử 7 ngày | `server/db.js` |
| FR7 | Giám sát thời gian thực | `server/server.js`, `public/` |
| FR8 | Biểu đồ, thống kê, tìm kiếm, xuất CSV | REST API, `public/` |
| FR9 | Điều khiển từ xa 6 lệnh | `POST /api/command` |
| FR10 | Trình diễn 7 kịch bản có thuyết minh, xác nhận bằng dữ liệu mạch thật | `public/demo.js` |

Đặc tả chi tiết luật giao thông: [REQUIREMENTS.md](REQUIREMENTS.md).

### 2.3. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đáp ứng |
|---|---|---|
| NFR1 | Đèn vẫn chạy khi mất mạng | Toàn bộ FSM nằm ở thiết bị biên |
| NFR2 | Web cập nhật gần thời gian thực | MQTT → SSE, không hỏi vòng |
| NFR3 | An toàn đầu vào | Danh sách lệnh cho phép, giới hạn kích thước gói, chèn bằng `textContent`, câu lệnh SQL có tham số |
| NFR4 | Hạn chế truy cập | Server và broker chỉ nghe `127.0.0.1` khi chạy trực tiếp |
| NFR5 | Dễ triển khai | Một lệnh `npm run real` hoặc `scripts/2_mo_web_mach_that.bat` |

### 2.4. Đặc tả ca sử dụng chính

**UC — Phát hiện vượt đèn đỏ**
- *Tiền điều kiện:* làn A đã đỏ ít nhất 0,5 s.
- *Luồng chính:* xe qua vạch → RFID #2 đọc UID → tra biển số → gửi `VIOLATION` → server lưu → web cảnh báo.
- *Ngoại lệ:* đèn xanh/vàng thì bỏ qua; cùng UID trong 1 s thì bỏ qua; xe 115 thì ghi `EXEMPT`.

**UC — Điều khiển cưỡng chế**
- *Tiền điều kiện:* server kết nối MQTT.
- *Luồng chính:* người dùng bấm lệnh → server kiểm tra hợp lệ → publish `/cmd` → thiết bị đổi pha → trạng thái mới về web.
- *Ngoại lệ:* lệnh lạ → HTTP 400; mất MQTT → HTTP 503.

## 3. Phân tích hành vi

### 3.1. Sơ đồ trạng thái đèn

```mermaid
stateDiagram-v2
  [*] --> A_GREEN
  A_GREEN --> A_YELLOW: hết giờ
  A_YELLOW --> B_GREEN: hết 3s
  B_GREEN --> B_YELLOW: hết giờ
  B_YELLOW --> A_GREEN: hết 3s
  A_GREEN --> FORCE_B_WAIT: FORCE_B
  B_GREEN --> FORCE_A_WAIT: FORCE_A
  FORCE_B_WAIT --> MANUAL_B_GREEN: 2s
  FORCE_A_WAIT --> MANUAL_A_GREEN: 2s
  A_GREEN --> NIGHT_BLINK: NIGHT
  NIGHT_BLINK --> A_GREEN: AUTO
  MANUAL_A_GREEN --> A_GREEN: AUTO
  MANUAL_B_GREEN --> B_YELLOW: AUTO
  B_GREEN --> B_YELLOW: AUTO
```

Sơ đồ chỉ vẽ các chuyển tiếp tiêu biểu. Lệnh từ xa nhận được ở mọi trạng thái.

### 3.2. Hoạt động: cộng giờ theo mật độ

```mermaid
flowchart TD
  S[Đọc IR và siêu âm] --> Q[Quy đổi Q_A, Q_B ra cm]
  Q --> D{Q mình - Q đối diện ≥ 5 cm?}
  D -- Không --> Z[Xanh 12 s]
  D -- Có --> B["Cộng min(6, floor(ΔQ/5)) s"]
  B --> L{Còn > 8 s?}
  L -- Có --> T[Cho phép cộng bù]
  L -- Không --> K[Khóa thời gian]
```

### 3.3. Tuần tự: từ cảm biến đến web

```mermaid
sequenceDiagram
  participant D as ESP32 / thiết bị ảo
  participant M as MQTT Broker
  participant S as Server
  participant DB as SQLite
  participant W as Trình duyệt
  D->>M: publish /status, /event
  M->>S: chuyển tiếp
  S->>DB: INSERT
  S-->>W: SSE status / log
  W->>S: GET /api/history
  S->>DB: SELECT gộp theo thời gian
  S-->>W: JSON
  W->>S: POST /api/command
  S->>M: publish /cmd
  M->>D: lệnh
```

## 4. Thiết kế kiến trúc

```mermaid
flowchart LR
  subgraph P[Lớp cảm nhận]
    HW[ESP32-C3 + IR, HC-SR04, RFID]
  end
  subgraph N[Lớp mạng]
    BR{{MQTT Broker}}
  end
  subgraph A[Lớp ứng dụng]
    SV[server.js] --- DB[(SQLite)]
    UI[Web Dashboard]
  end
  HW <--> BR <--> SV
  SV <-->|REST + SSE| UI
```

| Chế độ triển khai | Nguồn dữ liệu | Broker | Cách chạy |
|---|---|---|---|
| Phần cứng thật | ESP32-C3 | `broker.hivemq.com` hoặc broker riêng | `npm run real` (cổng `3002`) |

**Lý do chọn công nghệ:** MQTT nhẹ và đã có trong firmware; SQLite không cần cài máy chủ; SSE đủ cho luồng đẩy một chiều và tự kết nối lại; giao diện HTML/CSS/JS thuần nên không cần bước build; Three.js dựng 3D và được phục vụ tại chỗ nên chạy được khi không có mạng.

## 5. Thiết kế chi tiết

### 5.1. Mô-đun

| Tệp | Trách nhiệm |
|---|---|
| `webapp/server/server.js` | Thu nhận MQTT, REST, SSE, phục vụ web |
| `webapp/server/db.js` | Lược đồ, ghi, truy vấn, dọn dữ liệu cũ |
| `webapp/public/app.js` | Ba màn hình: Giám sát, Demo, Lịch sử |
| `webapp/public/demo.js` | Nội dung 7 kịch bản và bộ chạy, không phụ thuộc giao diện |
| `webapp/public/scene3d.js` | Ngã tư 3D (Three.js), dựng xe theo dữ liệu cảm biến |

### 5.2. Giao thức MQTT (gốc: `nhom02/smart_traffic_ta`)

| Topic | Chiều | Nội dung |
|---|---|---|
| `/status` | Thiết bị → server | JSON: pha đèn, 3 IR, khoảng cách, hàng xe, bộ đếm |
| `/event` | Thiết bị → server | JSON: `type`, `detail`, `plate`, `uid`, `lane` |
| `/cmd` | Server → thiết bị | `AUTO`, `FORCE_A`, `FORCE_B`, `NIGHT`, `EMERGENCY`, `RESET_STATS` |

### 5.3. REST API

| Phương thức | Đường dẫn | Chức năng |
|---|---|---|
| GET | `/api/status` | Trạng thái mới nhất, thiết bị online |
| GET | `/api/history?minutes=` | Chuỗi hàng xe và vi phạm theo thời gian |
| GET | `/api/stats?minutes=` | Trung bình, đếm sự kiện, biển số nhiều nhất |
| GET | `/api/events?type=&q=&limit=` | Tra cứu sự kiện |
| GET | `/api/export/events.csv`, `telemetry.csv` | Xuất dữ liệu (tối đa 5000 dòng) |
| GET | `/api/stream` | Luồng SSE: `status` (đang hoạt động), `snapshot` (trạng thái cuối, thiết bị đang tắt), `log` (sự kiện) |
| POST | `/api/command` | `{ "cmd": "NIGHT" }` |

### 5.4. Cơ sở dữ liệu

```mermaid
erDiagram
  TELEMETRY {
    int ts
    text state
    int remaining
    real queue_a
    real queue_b
    real us_b
    int ir_a1
    int ir_a2
    int ir_b
    int bonus
    int congestion
    int emergency
  }
  EVENTS {
    int id PK
    int ts
    text type
    text detail
    text plate
    text uid
    text lane
  }
```

Hai bảng độc lập, liên hệ với nhau qua mốc thời gian. Một mẫu `telemetry` được ghi khi pha hoặc cảm biến đổi, hoặc tối thiểu 2 s một lần. Dữ liệu quá 7 ngày được xóa.

### 5.5. Giao diện

| Màn hình | Thành phần |
|---|---|
| Giám sát | Ngã tư 3D, pha đèn, chế độ điều khiển, hàng xe hai làn, mật độ, vi phạm, xe ưu tiên, hoạt động gần đây |
| Demo | Ngã tư 3D, pha đèn, danh sách kịch bản, thanh thuyết minh |
| Lịch sử | Biểu đồ hàng xe theo khoảng thời gian, nhật ký sự kiện (lọc, tìm kiếm), xuất CSV |

Mô tả từng chức năng: [FEATURES.md](FEATURES.md).

### 5.6. Bộ chạy kịch bản demo

Mỗi kịch bản là một dãy bước. Một bước gồm việc cần làm, **bằng chứng** (điều kiện trên dữ liệu thiết bị gửi về) và câu thuyết minh.

```mermaid
flowchart TD
  N[Bước tiếp theo] --> E{Dữ liệu đã có bằng chứng?}
  E -- Có --> S[Hiện câu thuyết minh, chờ đủ thời gian đọc] --> N
  E -- Chưa --> H[Web hiện hướng dẫn cho người thao tác trên sa bàn] --> E
```

Nhờ vậy web không thuyết minh điều chưa xảy ra.

## 6. Cài đặt và triển khai

Yêu cầu: Node.js 24 trở lên.

```powershell
cd webapp
npm.cmd install
npm.cmd run real   # http://127.0.0.1:3002, cấu hình trong mach_that.env
```

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | 3002 | Cổng web |
| `HOST` | 127.0.0.1 | Địa chỉ lắng nghe |
| `MQTT_URL` | (trống) | Broker ngoài; trống thì dùng broker nội bộ |
| `MQTT_PORT` | 1883 | Cổng broker nội bộ |
| `MQTT_BASE_TOPIC` | `nhom02/smart_traffic_ta` | Topic gốc |
| `DB_FILE` | `webapp/data/mach_that.db` | Tệp cơ sở dữ liệu |

## 7. Kiểm thử

`npm test` chạy kiểm thử đầu-cuối server mạch thật: MQTT (giả lập gói từ ESP32) → server → SQLite → REST/SSE/CSV.

| # | Trường hợp | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| T1 | Gói retained cũ trước khi có gói live | Sự kiện SSE là `snapshot`, `online = false` | Đạt |
| T2 | Gói live `IR1=1` (`19 cm`), `IR1+IR2` (`26.5 cm`), `B=30 cm` | `online = true`, lưu đúng `queueACm/queueBCm` | Đạt |
| T3 | Sự kiện `VIOLATION` và lệnh `NIGHT` | Lưu sự kiện, chuyển lệnh tới broker | Đạt |
| T4 | Lệnh không hợp lệ / sai `Content-Type` / `/api/sim` | HTTP 400 / 400 / 404 | Đạt |
| T5 | Xuất CSV (`events.csv`, `telemetry.csv`) | Có tiêu đề cột | Đạt |

## 8. Đánh giá và hướng phát triển

**Hạn chế**
- Chưa có đăng nhập và phân quyền; không nên mở server ra Internet.
- Broker công cộng không xác thực: ai biết topic đều gửi được lệnh hoặc dữ liệu giả.
- Biển số lấy từ bảng ánh xạ thẻ RFID, chưa nhận dạng bằng hình ảnh.

**Hướng phát triển:** đăng nhập và phân quyền; broker riêng có TLS; nhận dạng biển số bằng camera; phối hợp nhiều ngã tư.
