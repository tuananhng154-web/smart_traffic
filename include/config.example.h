#pragma once

// =========================================================================
// FILE CẤU HÌNH MẪU (TEMPLATE) — KHÔNG CHỨA MẬT KHẨU THẬT!
// Cách dùng: Copy file này thành "include/config.h" rồi điền thông số thật.
// File "include/config.h" đã được đưa vào .gitignore để không lộ WiFi lên Git.
// =========================================================================

// 1. Mạng WiFi 2.4GHz (ESP32-C3 không hỗ trợ băng tần 5GHz)
#define CFG_WIFI_SSID       "YOUR_WIFI_2.4GHZ_NAME"
#define CFG_WIFI_PASS       "YOUR_WIFI_PASSWORD"

// 2. MQTT Broker & Topic (khớp MQTT_BASE_TOPIC trong webapp/mach_that.env)
#define CFG_MQTT_BROKER     "broker.hivemq.com"
#define CFG_MQTT_PORT       1883
#define CFG_MQTT_BASE_TOPIC "nhom02/smart_traffic_ta"

// 3. DANH SÁCH THẺ RFID RC522 (quẹt thẻ xem Serial Monitor để lấy mã UID thật)
// Thẻ xe cứu thương 115: ưu tiên luồng xanh tại RFID #1 VÀ miễn phạt tại RFID #2
#define CFG_EMERGENCY_UID   "00:00:00:00"

// 3 thẻ xe dân thường định danh biển số phạt nguội tại RFID #2
#define CFG_CAR1_UID        "11:11:11:11"
#define CFG_CAR1_PLATE      "29A-123.45"

#define CFG_CAR2_UID        "22:22:22:22"
#define CFG_CAR2_PLATE      "30G-678.90"

#define CFG_CAR3_UID        "33:33:33:33"
#define CFG_CAR3_PLATE      "30K-999.99"
