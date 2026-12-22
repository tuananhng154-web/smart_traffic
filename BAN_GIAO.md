# Bàn giao project Smart Traffic

Dành cho người làm tiếp. Cập nhật ngày 23/12/2026.

## 1. Chạy thử trong 5 phút

| Muốn | Làm |
|---|---|
| Xem web, không cần mạch | Bấm đúp `scripts/3_mo_web_gia_lap.bat`, mở http://127.0.0.1:3000/#demo |
| Nạp firmware vào ESP32-C3 | Cắm cáp vào cổng **COM**, bấm đúp `scripts/1_nap_firmware.bat` |
| Xem web với mạch thật | Bấm đúp `scripts/2_mo_web_mach_that.bat`, mở http://127.0.0.1:3002/#demo |
| Chạy trên Wokwi | Dán các file trong `wokwi/web/` vào wokwi.com, rồi `npm.cmd run wokwi` trong `webapp` |

Cần cài trước: Node.js 24 trở lên, và VS Code có tiện ích PlatformIO IDE (chỉ khi nạp mạch).

## 2. Hệ thống gồm những gì

```text
Cảm biến → ESP32 (quyết định đèn) ⇄ MQTT ⇄ webapp/server ⇄ webapp/public (trình duyệt)
                                              └─ SQLite (webapp/data)
```

ESP32 tự điều khiển đèn. Web chỉ hiển thị, lưu lịch sử và gửi lệnh. Chi tiết: [SYSTEM_DESIGN.md](docs/thiet-ke/SYSTEM_DESIGN.md).

## 3. Muốn sửa gì thì mở file nào

| Muốn sửa | File chính | Phải sửa hoặc làm kèm |
|---|---|---|
| WiFi, mã thẻ, biển số | `include/config.h` | Nạp lại firmware |
| Thời gian đèn, luật ưu tiên, luật vi phạm | `firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp` | `dashboard/simulator.js` (bản JavaScript của cùng luật), rồi chạy `python wokwi/gen_diagram.py` |
| Topic MQTT của mạch thật | `include/config.h` | `webapp/mach_that.env` phải trùng |
| Trường dữ liệu trong gói tin | `publishStatus()`, `publishEvent()` trong firmware | `dashboard/simulator.js`, `webapp/server/db.js`, `webapp/public/app.js` |
| Giao diện web | `webapp/public/` | Tải lại trang |
| Kịch bản demo và câu thuyết minh | `webapp/public/demo.js` | [DEMO_SCRIPT.md](docs/quay-video/DEMO_SCRIPT.md) |
| Chân cắm | Đầu file firmware | [HARDWARE_GUIDE.md](docs/phan-cung/HARDWARE_GUIDE.md), `wokwi/gen_diagram.py` |

**Không sửa tay** các file trong `wokwi/web/`: chúng được `wokwi/gen_diagram.py` sinh ra và sẽ bị ghi đè.

`dashboard/index.html` là web cũ, chỉ giữ để tham khảo. Nhưng `dashboard/simulator.js` vẫn được `webapp` và Docker dùng, **đừng xóa thư mục này**.

## 4. Kiểm tra trước khi giao cho người khác

```powershell
# Web và luật đèn bản JavaScript (chạy trong thư mục webapp)
npm.cmd test

# Luật đèn trong firmware, chạy trên máy tính (từ thư mục gốc, cần g++)
g++ -std=c++17 -w -Ifirmware/test_pc/mock -Iinclude firmware/test_pc/test.cpp -static -o .pio/test_pc.exe
.pio/test_pc.exe

# Biên dịch cho ESP32-C3, không cần cắm mạch
scripts\1_nap_firmware.bat -ChiBuild
```

## 5. Tình trạng

| Phần | Tình trạng |
|---|---|
| Web, server, thiết bị giả lập, 7 kịch bản demo | Có kiểm thử tự động |
| Luật đèn trong firmware | Đo thời gian pha trên máy tính, chưa đo trên mạch thật |
| Biên dịch cho ESP32-C3 | Đạt với platform 6.10.0 (`env:full`, qua `1_nap_firmware.bat -ChiBuild`) |
| Firmware hiện tại trên mạch thật | **Chưa thử** |
| Trọn 7 kịch bản trên wokwi.com, build Docker | **Chưa thử** |

Lỗi đáng nhớ đã sửa: `loop()` từng lấy giờ trước khi xử lý lệnh, nên pha vừa đổi bị tính là đã hết và đèn vàng bị bỏ qua. Nếu sửa `loop()`, luôn gọi `calcRemainingSec()` **sau** `maintainConnectivity()` và `checkBothRfid()`.

## 6. Việc nên làm tiếp, theo thứ tự

1. **Thử trên mạch thật.** Làm 9 tình huống trong [TESTING_ROADMAP.md](docs/phan-cung/TESTING_ROADMAP.md) rồi 7 kịch bản demo. *Xong khi:* tab Demo báo Đạt cả 7 với mạch thật.
2. **Lệnh ép xanh không được cắt đèn vàng.** Hiện gửi `FORCE_B` khi làn A đang vàng, hoặc gửi `FORCE_A` hai lần liền khi làn B đang xanh, thì đèn chuyển xanh ngay. Sửa trong `onMqttMessage()` và `command()` của `simulator.js`. *Xong khi:* có kiểm thử cho hai trường hợp này ở cả hai bên.
3. **Mạng chập chờn không được làm khựng đèn.** `mqtt.connect()` chặn vòng lặp trong lúc chờ broker, thử lại mỗi 5 giây. Đo bằng cách rút Internet của WiFi khi mạch đang chạy, rồi rút ngắn thời gian chờ hoặc chuyển phần mạng sang task riêng. *Xong khi:* đèn và còi chạy đều khi mất Internet.
4. **Không mất biên bản khi mất mạng.** Sự kiện xảy ra lúc mất MQTT hiện bị bỏ. Cần hàng đợi trong ESP32 và thời điểm xảy ra trong gói tin (hiện dùng giờ server nhận).
5. **Bảo mật.** Broker công cộng không có mật khẩu, ai biết topic đều gửi được lệnh. Cần broker riêng có tài khoản và TLS, và đăng nhập cho web.
6. **Bỏ web cũ.** Chuyển `simulator.js` vào `webapp`, sửa các chỗ `require` và `Dockerfile`, rồi xóa `dashboard/`.

## 7. Dễ vấp

- Cáp phải cắm vào cổng **COM**, WiFi phải là **2,4 GHz**.
- Toàn mạch dùng **3V3**, không dùng chân 5V. HC-SR04 phải là loại chạy được 3 đến 5,5 V.
- Dùng `127.0.0.1` thay cho `localhost`.
- Mạch tắt thì web vẫn có thể hiện trạng thái cũ, vì HiveMQ giữ lại gói `/status` cuối cùng. Hãy nhìn chấm **Thiết bị** ở góc trên bên phải.
- Sau khi cập nhật code web phải tắt server (Ctrl+C) và chạy lại, nếu không trang có thể trống.
- `include/config.h` chứa mật khẩu WiFi và đã được Git bỏ qua. Đừng gửi file này hoặc file `.bin` đã biên dịch cho người ngoài.
- Bản platform trong `platformio.ini` được cố định có chủ đích. Script nạp dùng bộ công cụ riêng ở `%USERPROFILE%\.pio-st` để không lẫn với project ESP32 khác.
