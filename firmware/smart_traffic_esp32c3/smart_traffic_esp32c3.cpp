/*
 * =========================================================================
 * SMART TRAFFIC LIGHT SYSTEM — HỆ THỐNG GIAO THÔNG THÔNG MINH IoT
 * Cấu hình: 2x RFID RC522 + 3x IR + 1x HC-SR04 + 3x IC 74HC595N nối tầng
 * Board:    ESP32-C3-DevKitM-1 Dual USB (cắm cáp vào cổng chữ COM!)
 * Sa bàn:   50x50cm (ngã tư 15x15cm, chiều dài làn đo L = 30cm)
 * =========================================================================
 * Quy tắc nghiệp vụ chuẩn thực tế:
 *  1. Chu kỳ chuẩn 15s/trục: Xanh 12s + Vàng 3s = Đỏ 15s (đối xứng 2 làn).
 *     LED 7 thanh mỗi trụ đèn chỉ sáng khi còn <= 8s (> 8s tự tắt).
 *  2. Vượt đèn đỏ (RFID #2 - IO18, KHÔNG dùng Buzzer):
 *     - Bỏ qua xe khi đèn Xanh hoặc đèn Vàng.
 *     - Bắt hết xe vượt sau khi Làn A đã chuyển Đỏ >= 0.5s tới khi hết Đỏ.
 *     - 2 xe khác UID bắt ngay không chờ; cùng 1 UID cooldown 1s.
 *     - Xe cứu thương 115 được miễn phạt.
 *  3. Xe ưu tiên (RFID #1 - IO7 -> RFID #2 - IO18, DÙNG BUZZER 250ms/250ms):
 *     - Khi RFID #1 quét thấy xe 115: bật còi nhịp bíp-bíp (250ms/250ms) cho
 *       tới khi RFID #2 xác nhận xe 115 đã qua ngã tư (timeout an toàn 25s).
 *     - Nếu Làn A đang Đỏ > 8s: rút ngay về đúng 8s (B Xanh 5s + B Vàng 3s)
 *       để sớm bật Xanh xả sạch hàng xe dân phía trước.
 *     - Nếu Làn A đang Đỏ <= 8s: giữ nguyên tiếp tục đếm ngược (khóa mật độ B).
 *     - Khi Làn A đang Xanh và còn < 8s mà xe 115 chưa qua RFID #2: dừng đếm
 *       giây (tắt đếm ngược cả 2 làn), giữ Xanh cho xe 115 đi qua; ngay khi
 *       qua RFID #2 thì tắt còi và quay lại đếm ngược từ 3s (đối xứng 2 làn).
 *  4. Mật độ giao thông (2x IR Làn A + IR #3 & HC-SR04 Làn B — quy đổi cm):
 *     - Làn A (IR1 @ 15cm, IR2 @ 23cm, L = 30cm):
 *         IR1=0         -> 0cm (kể cả IR1=0, IR2=1: bỏ qua 1 xe lẻ vừa qua IR2)
 *         IR1=1, IR2=0  -> trung điểm (15+23)/2 = 19cm (Đông vừa)
 *         IR1=1, IR2=1  -> trung điểm (23+30)/2 = 26.5cm (Tắc dài)
 *     - Làn B (IR3 tại vạch dừng + HC-SR04 cuối đường 30cm, lọc Median-3):
 *         IR3=0 -> 0cm | IR3=1 -> Q_B = clamp(30 - d_med, 6, 30) cm
 *     - So sánh chênh lệch dQ = Q_mình - Q_đối_diện:
 *         dQ < 5cm -> +0s | dQ >= 5cm -> +floor(dQ/5) giây (tối đa +6s).
 *     - Cơ chế Lai: chốt đầu pha Xanh + cộng bù Top-up khi > 8s; khóa khi <= 8s.
 *     - Cả 2 làn >= 23cm: chạy cân bằng 12s/12s + cảnh báo CONGESTION_BOTH!
 * =========================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <MFRC522.h>
#include "soc/usb_serial_jtag_reg.h"
#ifdef WOKWI_SIM
#include "config.wokwi.h"
#elif __has_include("config.h")
#include "config.h"
#else
#error "Chua co include/config.h: chay scripts/1_nap_firmware.bat, hoac chep config.example.h thanh config.h"
#endif

// =========================================================================
// 1. CẤU HÌNH NHANH (WIFI & UID 4 THẺ CHỈNH TRONG include/config.h)
// =========================================================================
#define ALLOW_ANY_RFID_FOR_EMERG   0

const char* WIFI_SSID       = CFG_WIFI_SSID;
const char* WIFI_PASS       = CFG_WIFI_PASS;
const char* MQTT_BROKER     = CFG_MQTT_BROKER;
const int   MQTT_PORT       = CFG_MQTT_PORT;
const char* MQTT_BASE_TOPIC = CFG_MQTT_BASE_TOPIC;

// =========================================================================
// 2. SƠ ĐỒ 11 CHÂN SẠCH TRÊN ESP32-C3-DEVKITM-1 DUAL USB
// =========================================================================
#define PIN_IR_A_MED        0   // IR #1: Làn A cách vạch dừng 15 cm
#define PIN_IR_A_HIGH       1   // IR #2: Làn A cách vạch dừng 23 cm
#define PIN_US_B_TRIG       2   // HC-SR04 TRIG: cuối đường Làn B (30 cm)
#define PIN_IR_B_DENSITY    3   // IR #3: Làn B tại vạch dừng đèn đỏ

#define PIN_SPI_SCK         4   // Chung: RC522 #1/#2 SCK + cả 3 IC 74HC595 chân 11 (SH_CP)
#define PIN_SPI_MISO        5   // Chung: RC522 #1/#2 MISO
#define PIN_SPI_MOSI        6   // Chung: RC522 #1/#2 MOSI + IC1 74HC595 chân 14 (DS)
#define PIN_RFID_EMERG_SS   7   // RC522 #1 SDA (Xe ưu tiên, đầu Làn A)
#define PIN_RFID_VIOL_SS    18  // RC522 #2 SDA (Vạch dừng ngã tư Làn A)
#define PIN_US_B_ECHO       19  // HC-SR04 ECHO (qua cầu phân áp 1k + 2k -> 3.3V!)
#define PIN_RFID_RST        MFRC522::UNUSED_PIN // Nối chân RST cả 2 RC522 lên 3V3

#define PIN_SR_LATCH        10  // Chung cả 3 IC 74HC595 chân 12 (ST_CP)

// Bit ngõ ra trên IC 74HC595 #1 (Q0..Q6)
#define BIT_A_RED     0
#define BIT_A_YELLOW  1
#define BIT_A_GREEN   2
#define BIT_B_RED     3
#define BIT_B_YELLOW  4
#define BIT_B_GREEN   5
#define BIT_BUZZER    6

// Bảng mã LED 7 thanh Âm Chung 5161AS (Q0..Q6 = a, b, c, d, e, f, g; 1 = SÁNG)
const uint8_t SEG_DIGIT[10] = {
  0x3F, // 0
  0x06, // 1
  0x5B, // 2
  0x4F, // 3
  0x66, // 4
  0x6D, // 5
  0x7D, // 6
  0x07, // 7
  0x7F, // 8
  0x6F  // 9
};
const uint8_t SEG_DASH  = 0x40; // Hiển thị "-" khi Manual Override
const uint8_t SEG_BLANK = 0x00; // Tắt khi > 8s, khi giữ Xanh chờ xe 115, hoặc Nháy vàng

// =========================================================================
// 3. THAM SỐ GIAO THÔNG (CHU KỲ CHUẨN 15s: XANH 12s + VÀNG 3s = ĐỎ 15s)
// =========================================================================
const int TIME_A_GREEN_DEFAULT          = 12; // 12s Xanh + 3s Vàng = 15s (Làn B Đỏ 15s)
const int TIME_B_GREEN_DEFAULT          = 12; // 12s Xanh + 3s Vàng = 15s (Làn A Đỏ 15s)
const int TIME_YELLOW                   = 3;  // 3s đèn Vàng an toàn
const int TIME_FORCE_WAIT               = 2;  // 2s đèn Vàng đệm khi cưỡng chế Override

const int COUNTDOWN_SHOW_MAX_SEC        = 8;  // Chỉ hiện LED 7 thanh khi còn <= 8s
const int EMERGENCY_PREEMPT_RED_SEC     = 8;  // Đang Đỏ > 8s -> rút về đúng 8s (B Xanh 5s + B Vàng 3s)
const int EMERGENCY_HOLD_THRESHOLD_SEC  = 8;  // Đang Xanh < 8s -> dừng đếm giây chờ xe 115 đi qua
const int TIME_POST_EMERG_GREEN_SEC     = 3;  // Xe 115 qua ngã tư xong -> quay lại đếm ngược từ 3s

const unsigned long RED_GRACE_PERIOD_MS       = 500;   // Sau 0.5s chuyển Đỏ mới bắt vượt đèn đỏ
const unsigned long VIOLATION_COOLDOWN_MS     = 1000;  // Cùng 1 UID chờ 1s; khác UID bắt ngay lập tức
const unsigned long EMERGENCY_MAX_TIMEOUT_MS  = 25000; // Chốt an toàn tự tắt còi sau 25s nếu xe 115 không qua RFID #2
const unsigned long BUZZER_BEEP_INTERVAL_MS   = 250;   // Nhịp còi ưu tiên: 250ms kêu / 250ms nghỉ

// Tham số hình học sa bàn thực tế (IR Làn A @ 15cm & 23cm, HC-SR04 Làn B @ 30cm)
const float         LANE_LENGTH_CM              = 30.0f; // Khoảng cách HC-SR04 cuối Làn B -> đèn (giả định Làn A cùng 30cm)
const float         LANE_A_IR1_CM               = 15.0f; // Vị trí IR #1 Làn A tính từ đèn
const float         LANE_A_IR2_CM               = 23.0f; // Vị trí IR #2 Làn A (đồng thời là ngưỡng Mức 2)
const float         LANE_A_MID1_CM              = (LANE_A_IR1_CM + LANE_A_IR2_CM) / 2.0f; // 19.0 cm
const float         LANE_A_MID2_CM              = (LANE_A_IR2_CM + LANE_LENGTH_CM) / 2.0f; // 26.5 cm
const float         MIN_QUEUE_WHEN_IR3_CM       = 6.0f;  // Tối thiểu ~1 xe khi IR #3 = 1 dù siêu âm lệch tia
const unsigned long US_TIMEOUT_US               = 6000;  // Timeout 6ms (~100cm), không làm khựng Buzzer/RFID
const float         DENSITY_CM_PER_SEC          = 5.0f;  // Dài hơn đối diện mỗi 5cm -> +1s (vùng chết < 5cm = 0s)
const int           DENSITY_MAX_BONUS_SEC       = 6;     // Cộng tối đa +6s (Xanh max 18s)
const unsigned long CONGESTION_BOTH_COOLDOWN_MS = 15000; // Chống spam cảnh báo ùn tắc kép (15s/lần)

// =========================================================================
// 4. ĐỐI TƯỢNG & BIẾN TOÀN CỤC
// =========================================================================
WiFiClient   espClient;
PubSubClient mqtt(espClient);
MFRC522      rfidEmerg(PIN_RFID_EMERG_SS, PIN_RFID_RST);
MFRC522      rfidViol(PIN_RFID_VIOL_SS,   PIN_RFID_RST);

// Phải đứng trước mọi hàm: Arduino/Wokwi tự chèn khai báo hàm ngay trước hàm đầu tiên
enum TrafficState {
  STATE_A_GREEN,
  STATE_A_YELLOW,
  STATE_B_GREEN,
  STATE_B_YELLOW,
  STATE_NIGHT_BLINK,
  STATE_MANUAL_A_GREEN,
  STATE_MANUAL_B_GREEN,
  STATE_FORCE_A_WAIT, // Đệm Vàng B (2s) trước khi cưỡng chế Xanh A
  STATE_FORCE_B_WAIT  // Đệm Vàng A (2s) trước khi cưỡng chế Xanh B
};

#ifdef WOKWI_SIM
// Wokwi không có RC522: 3 nút bấm (nhấn = quẹt thẻ, nối GND)
#define PIN_SIM_EMERG_IN   PIN_RFID_EMERG_SS  // IO7 : xe 115 quẹt RFID #1
#define PIN_SIM_EMERG_OUT  PIN_RFID_VIOL_SS   // IO18: xe 115 quẹt RFID #2
#define PIN_SIM_CAR        8                  // IO8 : xe thường quẹt RFID #2

volatile bool simEmergIn = false, simEmergOut = false, simCar = false;
void IRAM_ATTR onSimEmergIn()  { simEmergIn  = true; }
void IRAM_ATTR onSimEmergOut() { simEmergOut = true; }
void IRAM_ATTR onSimCar()      { simCar      = true; }

String simReadEmergRfid() {
  if (!simEmergIn) return "";
  simEmergIn = false;
  return CFG_EMERGENCY_UID;
}

// Nút xe thường lần lượt đổi qua 3 thẻ
String simReadViolRfid() {
  static uint8_t next = 0;
  if (simEmergOut) { simEmergOut = false; return CFG_EMERGENCY_UID; }
  if (!simCar) return "";
  simCar = false;
  const char* cars[3] = { CFG_CAR1_UID, CFG_CAR2_UID, CFG_CAR3_UID };
  return cars[next++ % 3];
}
#endif

TrafficState currentState = STATE_A_GREEN;

unsigned long stateStartTime       = 0;
int           currentDuration      = TIME_A_GREEN_DEFAULT;
int           lastRemainingSec     = -1;

// Theo dõi thời điểm Làn A bắt đầu chuyển ĐỎ (phục vụ trễ an toàn 0.5s)
bool          wasLaneARed          = false;
unsigned long laneARedStartTime    = 0;

// Quản lý Xe ưu tiên (từ lúc quét RFID #1 tới khi đi qua RFID #2)
bool          emergencyActive      = false; // Đang có xe ưu tiên tiếp cận -> bật còi nhịp 250ms
bool          emergencyHoldGreen   = false; // Đang dừng đếm giây giữ Xanh (< 8s) chờ xe 115 qua ngã tư
unsigned long emergencyStartMs     = 0;
unsigned long lastBuzzerToggleMs   = 0;

// Trạng thái 3 cảm biến IR & 1 siêu âm HC-SR04 mật độ
bool          irA1                 = false;
bool          irA2                 = false;
bool          irB                  = false;
bool          pendingA1            = false;
bool          pendingA2            = false;
bool          pendingB             = false;
int           streakA1             = 0;
int           streakA2             = 0;
int           streakB              = 0;

float         usSamples[3]         = { 99.9f, 99.9f, 99.9f };
int           usSampleIdx          = 0;
int           usSampleCount        = 0;
float         usDistBCm            = 99.9f; // Khoảng cách thô HC-SR04 sau lọc Median-3
float         lastPubUsDistCm      = 99.9f;
float         queueACm             = 0.0f;  // Độ dài hàng xe ước lượng Làn A (0 / 19 / 26.5 cm)
float         queueBCm             = 0.0f;  // Độ dài hàng xe thực đo Làn B (0..30 cm)
float         lastPubQueueBCm      = -10.0f;
int           levelA               = 0;     // 0=Thoáng, 1=Đông vừa, 2=Tắc dài
int           levelB               = 0;     // 0=Thoáng, 1=Đông vừa (<23cm), 2=Tắc dài (>=23cm)
bool          congestionBothActive = false;
unsigned long lastCongestionBothMs = 0;
int           bonusGrantedSec      = 0;

// Thống kê vi phạm (RFID #2) & ưu tiên (RFID #1)
int           violationCount       = 0;
int           emergencyCount       = 0;
String        lastRfidUid          = "";
String        lastViolPlate        = "";
String        lastViolUid          = "";
unsigned long lastViolationTime    = 0;
unsigned long lastSensorCheckTime  = 0;
unsigned long lastRfidCheckTime    = 0;
unsigned long lastBlinkTime        = 0;
bool          nightBlinkOn         = false;

// Bộ đệm 3 byte cho 3 IC 74HC595N nối tầng
uint8_t       srLightsMask         = 0;
uint8_t       srDigitLaneA         = SEG_BLANK; // IC2: LED 7 thanh Làn A
uint8_t       srDigitLaneB         = SEG_BLANK; // IC3: LED 7 thanh Làn B
int           lastLaneADisp        = -2;        // -2 = tắt, -1 = "-", 0..8 = số hiển thị
int           lastLaneBDisp        = -2;
bool          buzzerActive         = false;

// Quản lý WiFi & MQTT non-blocking
unsigned long lastWifiAttempt      = 0;
unsigned long lastMqttAttempt      = 0;
unsigned long lastStatusPublish    = 0;
String        topicStatus;
String        topicEvent;
String        topicCmd;

// =========================================================================
// 5. TRA CỨU BIỂN SỐ & ĐIỀU KHIỂN 3 IC 74HC595N (NON-BLOCKING)
// =========================================================================
bool isLaneARedState(TrafficState s) {
  return (s == STATE_B_GREEN || s == STATE_B_YELLOW ||
          s == STATE_MANUAL_B_GREEN || s == STATE_FORCE_A_WAIT);
}

String lookupLicensePlate(const String& uid) {
  if (uid.equalsIgnoreCase(CFG_EMERGENCY_UID)) return "CUU-THUONG-115";
  if (uid.equalsIgnoreCase(CFG_CAR1_UID))      return CFG_CAR1_PLATE;
  if (uid.equalsIgnoreCase(CFG_CAR2_UID))      return CFG_CAR2_PLATE;
  if (uid.equalsIgnoreCase(CFG_CAR3_UID))      return CFG_CAR3_PLATE;
  return "XE-LA (" + uid + ")";
}

void flushShiftRegisters() {
  uint8_t byteIC1 = srLightsMask;
  if (buzzerActive) {
    byteIC1 |= (1 << BIT_BUZZER);
  }

#ifndef WOKWI_SIM
  // Kéo HIGH cả 2 chân SS của RC522 để 2 mạch RFID không nghe nhầm xung SPI
  digitalWrite(PIN_RFID_EMERG_SS, HIGH);
  digitalWrite(PIN_RFID_VIOL_SS,  HIGH);
#endif

  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(PIN_SR_LATCH, LOW);
  SPI.transfer(srDigitLaneB); // Dịch xa nhất tới IC3 (LED 7 thanh Làn B)
  SPI.transfer(srDigitLaneA); // Tới IC2 (LED 7 thanh Làn A)
  SPI.transfer(byteIC1);      // Ở lại IC1 (2 Module đèn + Buzzer)
  digitalWrite(PIN_SR_LATCH, HIGH);
  SPI.endTransaction();
}

void setTrafficLights(bool aR, bool aY, bool aG, bool bR, bool bY, bool bG) {
  uint8_t mask = 0;
  if (aR) mask |= (1 << BIT_A_RED);
  if (aY) mask |= (1 << BIT_A_YELLOW);
  if (aG) mask |= (1 << BIT_A_GREEN);
  if (bR) mask |= (1 << BIT_B_RED);
  if (bY) mask |= (1 << BIT_B_YELLOW);
  if (bG) mask |= (1 << BIT_B_GREEN);
  srLightsMask = mask;
  flushShiftRegisters();
}

uint8_t encodeSingleDigit(int secVal, int& outDispCode) {
  if (secVal == -1) {
    outDispCode = -1;
    return SEG_DASH; // Dấu "-" cho Manual Override
  }
  if (secVal < 0 || secVal > COUNTDOWN_SHOW_MAX_SEC) {
    outDispCode = -2;
    return SEG_BLANK; // > 8 giây hoặc đang giữ Xanh chờ xe 115 -> TẮT LED 7 thanh
  }
  outDispCode = secVal;
  return SEG_DIGIT[secVal];
}

void updateLaneDisplays(int secLaneA, int secLaneB) {
  srDigitLaneA = encodeSingleDigit(secLaneA, lastLaneADisp);
  srDigitLaneB = encodeSingleDigit(secLaneB, lastLaneBDisp);
  flushShiftRegisters();
}

// Tính số giây hiển thị độc lập của Làn A (IC2) và Làn B (IC3) — đối xứng 2 làn
void syncLaneDisplaysFromState(int phaseRemSec) {
  // Khi đang dừng đếm giây giữ Xanh chờ xe ưu tiên đi qua -> TẮT đếm ngược cả 2 làn!
  if (emergencyHoldGreen) {
    updateLaneDisplays(-2, -2);
    return;
  }

  int remA = -2, remB = -2;
  switch (currentState) {
    case STATE_A_GREEN:
      remA = phaseRemSec;               // Làn A Xanh: chỉ sáng khi <= 8s
      remB = phaseRemSec + TIME_YELLOW; // Làn B Đỏ  : cộng thêm 3s Vàng A, chỉ sáng khi <= 8s
      break;
    case STATE_A_YELLOW:
    case STATE_FORCE_B_WAIT:
      remA = phaseRemSec;               // Làn A Vàng (3..1)
      remB = phaseRemSec;               // Làn B Đỏ cuối (3..1)
      break;
    case STATE_B_GREEN:
      remB = phaseRemSec;               // Làn B Xanh: chỉ sáng khi <= 8s
      remA = phaseRemSec + TIME_YELLOW; // Làn A Đỏ  : cộng thêm 3s Vàng B, chỉ sáng khi <= 8s
      break;
    case STATE_B_YELLOW:
    case STATE_FORCE_A_WAIT:
      remB = phaseRemSec;               // Làn B Vàng (3..1)
      remA = phaseRemSec;               // Làn A Đỏ cuối (3..1)
      break;
    case STATE_MANUAL_A_GREEN:
    case STATE_MANUAL_B_GREEN:
      remA = -1; remB = -1;             // Hiện "-" trên cả 2 LED
      break;
    case STATE_NIGHT_BLINK:
    default:
      remA = -2; remB = -2;             // Tắt cả 2 LED
      break;
  }
  updateLaneDisplays(remA, remB);
}

// =========================================================================
// 6. ĐỒNG BỘ MQTT LÊN WEB DASHBOARD
// =========================================================================
const char* stateToString(TrafficState s) {
  if (emergencyHoldGreen) {
    if (s == STATE_A_GREEN) return "A_GREEN_EMERG_HOLD";
    if (s == STATE_B_GREEN) return "B_GREEN_EMERG_HOLD";
  }
  switch (s) {
    case STATE_A_GREEN:        return "A_GREEN";
    case STATE_A_YELLOW:       return "A_YELLOW";
    case STATE_B_GREEN:        return "B_GREEN";
    case STATE_B_YELLOW:       return "B_YELLOW";
    case STATE_NIGHT_BLINK:    return "NIGHT_BLINK";
    case STATE_MANUAL_A_GREEN: return "MANUAL_A_GREEN";
    case STATE_MANUAL_B_GREEN: return "MANUAL_B_GREEN";
    case STATE_FORCE_A_WAIT:   return "FORCE_A_WAIT";
    case STATE_FORCE_B_WAIT:   return "FORCE_B_WAIT";
    default:                   return "UNKNOWN";
  }
}

void publishEvent(const char* type, const String& detail, const String& plate = "", const String& uid = "") {
  Serial.printf("[EVENT][%s] %s\n", type, detail.c_str());
  if (!mqtt.connected()) return;

  StaticJsonDocument<320> doc;
  doc["type"]        = type;
  doc["detail"]      = detail;
  doc["plate"]       = plate;
  doc["uid"]         = uid;
  doc["lane"]        = "Làn A";
  doc["violations"]  = violationCount;
  doc["emergencies"] = emergencyCount;

  char buf[320];
  serializeJson(doc, buf);
  mqtt.publish(topicEvent.c_str(), buf);
}

void publishStatus(int remainingSec) {
  if (!mqtt.connected()) return;

  StaticJsonDocument<768> doc;
  doc["module"]          = "SMART_TRAFFIC";
  doc["state"]           = stateToString(currentState);
  doc["remaining"]       = remainingSec;
  doc["dispA"]           = lastLaneADisp; // -2: tắt, -1: "-", 0..8: số trên LED A
  doc["dispB"]           = lastLaneBDisp; // -2: tắt, -1: "-", 0..8: số trên LED B
  doc["aRed"]            = (bool)(srLightsMask & (1 << BIT_A_RED));
  doc["aYellow"]         = (bool)(srLightsMask & (1 << BIT_A_YELLOW));
  doc["aGreen"]          = (bool)(srLightsMask & (1 << BIT_A_GREEN));
  doc["bRed"]            = (bool)(srLightsMask & (1 << BIT_B_RED));
  doc["bYellow"]         = (bool)(srLightsMask & (1 << BIT_B_YELLOW));
  doc["bGreen"]          = (bool)(srLightsMask & (1 << BIT_B_GREEN));
  doc["buzzer"]          = emergencyActive; // Buzzer đang trong chế độ báo động xe ưu tiên
  doc["emergencyActive"] = emergencyActive;
  doc["emergencyHold"]   = emergencyHoldGreen;
  doc["irA1"]            = irA1;
  doc["irA2"]            = irA2;
  doc["irB"]             = irB;
  doc["queueACm"]        = roundf(queueACm * 10.0f) / 10.0f;
  doc["queueBCm"]        = roundf(queueBCm * 10.0f) / 10.0f;
  doc["usDistBCm"]       = roundf(usDistBCm * 10.0f) / 10.0f;
  doc["levelA"]          = levelA;
  doc["levelB"]          = levelB;
  doc["congestionBoth"]  = congestionBothActive;
  doc["densityBonusSec"] = bonusGrantedSec;
  doc["violations"]      = violationCount;
  doc["lastViolPlate"]   = lastViolPlate;
  doc["lastViolUid"]     = lastViolUid;
  doc["emergencies"]     = emergencyCount;
  doc["lastRfidUid"]     = lastRfidUid;

  char buf[768];
  serializeJson(doc, buf);
  mqtt.publish(topicStatus.c_str(), buf, true);
}

// =========================================================================
// 7. MÁY TRẠNG THÁI (FSM) & XỬ LÝ XE ƯU TIÊN + BUZZER NHỊP 250ms/250ms
// =========================================================================
void enterState(TrafficState newState, int durationSec, int initialBonusSec = 0) {
  bool nowLaneARed = isLaneARedState(newState);
  // Chỉ đặt mốc bắt đầu Đỏ (0.5s grace period) đúng lúc chuyển từ KHÔNG Đỏ -> ĐỎ!
  if (nowLaneARed && !wasLaneARed) {
    laneARedStartTime = millis();
  }
  wasLaneARed = nowLaneARed;

  currentState     = newState;
  stateStartTime   = millis();
  currentDuration  = durationSec;
  bonusGrantedSec  = initialBonusSec;
  lastRemainingSec = -1;

  switch (currentState) {
    case STATE_A_GREEN:
      setTrafficLights(false, false, true, true, false, false);
      Serial.printf("\n[FSM] ---> LAN A XANH (%ds) | LAN B DO (%ds)\n", currentDuration, currentDuration + TIME_YELLOW);
      break;

    case STATE_A_YELLOW:
      setTrafficLights(false, true, false, true, false, false);
      Serial.printf("\n[FSM] ---> LAN A VANG (%ds) | LAN B DO (%ds cuoi)\n", currentDuration, currentDuration);
      break;

    case STATE_B_GREEN:
      setTrafficLights(true, false, false, false, false, true);
      Serial.printf("\n[FSM] ---> LAN B XANH (%ds) | LAN A DO (%ds)\n", currentDuration, currentDuration + TIME_YELLOW);
      break;

    case STATE_B_YELLOW:
      setTrafficLights(true, false, false, false, true, false);
      Serial.printf("\n[FSM] ---> LAN B VANG (%ds) | LAN A DO (%ds cuoi)\n", currentDuration, currentDuration);
      break;

    case STATE_FORCE_A_WAIT:
      setTrafficLights(true, false, false, false, true, false);
      Serial.println("\n[OVERRIDE] Pha dem an toan: LAN B VANG (2s) truoc khi ep Xanh A...");
      break;

    case STATE_FORCE_B_WAIT:
      setTrafficLights(false, true, false, true, false, false);
      Serial.println("\n[OVERRIDE] Pha dem an toan: LAN A VANG (2s) truoc khi ep Xanh B...");
      break;

    case STATE_NIGHT_BLINK:
      nightBlinkOn = true;
      lastBlinkTime = millis();
      setTrafficLights(false, true, false, false, true, false);
      Serial.println("\n[OVERRIDE] Che do NHAY VANG BAN DEM");
      break;

    case STATE_MANUAL_A_GREEN:
      setTrafficLights(false, false, true, true, false, false);
      Serial.println("\n[OVERRIDE] Cuong che: LAN A XANH | LAN B DO");
      break;

    case STATE_MANUAL_B_GREEN:
      setTrafficLights(true, false, false, false, false, true);
      Serial.println("\n[OVERRIDE] Cuong che: LAN B XANH | LAN A DO");
      break;
  }

  syncLaneDisplaysFromState(currentDuration);
  publishStatus(currentDuration);
}

// Bật chế độ dừng đếm giây giữ Xanh (đối xứng cho cả 2 làn)
void activateHoldGreen() {
  if (emergencyHoldGreen) return;
  emergencyHoldGreen = true;
  syncLaneDisplaysFromState(0); // Tắt đếm số cả 2 LED 7 thanh
  Serial.println("[UU TIEN] Den Xanh < 8s -> DUNG DEM GIAY (ca 2 lan), giu Xanh cho xe uu tien di qua!");
  publishEvent("EMERGENCY", "Den Xanh < 8s -> Dung dem giay, giu luong xanh cho xe 115 di qua!");
  publishStatus(0);
}

// Kết thúc trạng thái xe ưu tiên khi RFID #2 xác nhận xe 115 ĐÃ QUA ngã tư (hoặc timeout 25s)
void finishEmergency(const String& reason) {
  if (!emergencyActive) return;

  emergencyActive = false;
  buzzerActive    = false;
  flushShiftRegisters(); // Tắt còi ngay lập tức!

  publishEvent("EMERGENCY_PASSED", reason + " -> Tat coi Buzzer!", "CUU-THUONG-115", CFG_EMERGENCY_UID);

  // Nếu trước đó đang dừng đếm giây giữ Xanh (< 8s) -> quay lại đếm ngược từ 3s (đối xứng cả 2 làn!)
  if (emergencyHoldGreen) {
    emergencyHoldGreen = false;
    stateStartTime     = millis();
    currentDuration    = TIME_POST_EMERG_GREEN_SEC; // Đếm ngược từ 3s (3 -> 2 -> 1 -> Vàng 3s)
    lastRemainingSec   = -1;
    Serial.printf("[UU TIEN] Xe 115 da qua -> Quay lai dem nguoc tu %ds (doi xung 2 lan)!\n", TIME_POST_EMERG_GREEN_SEC);
    syncLaneDisplaysFromState(currentDuration);
    publishStatus(currentDuration);
  } else {
    int rem = currentDuration - (int)((millis() - stateStartTime) / 1000);
    if (rem < 0) rem = 0;
    syncLaneDisplaysFromState(rem);
    publishStatus(rem);
  }
}

// Cập nhật còi Buzzer nhịp bíp-bíp liên tục 250ms/250ms trong suốt lúc emergencyActive == true
void updateBuzzer(unsigned long now) {
  if (!emergencyActive) {
    if (buzzerActive) {
      buzzerActive = false;
      flushShiftRegisters();
    }
    return;
  }

  // Chốt an toàn chống hú mãi mãi nếu xe 115 không đi qua RFID #2
  if (now - emergencyStartMs >= EMERGENCY_MAX_TIMEOUT_MS) {
    finishEmergency("Het thoi gian bao ve 25s (khong thay qua RFID #2)");
    return;
  }

  // Nhịp bíp-bíp 250ms bật / 250ms nghỉ
  if (now - lastBuzzerToggleMs >= BUZZER_BEEP_INTERVAL_MS) {
    lastBuzzerToggleMs = now;
    buzzerActive = !buzzerActive;
    flushShiftRegisters();
  }
}

// Kích hoạt khi RFID #1 phát hiện xe ưu tiên đang tiếp cận Làn A
void handleEmergencyApproaching(const String& sourceLabel, const String& uid = "") {
  if (emergencyActive) return; // Đang xử lý xe ưu tiên rồi -> bỏ qua không kích hoạt lặp

  unsigned long now = millis();
  emergencyActive    = true;
  emergencyHoldGreen = false;
  emergencyStartMs   = now;
  lastBuzzerToggleMs = now;
  buzzerActive       = true; // Bật tiếng bíp đầu tiên ngay lập tức!
  emergencyCount++;
  flushShiftRegisters();

  int elapsedSec = (int)((now - stateStartTime) / 1000);
  int remSec     = currentDuration - elapsedSec;
  if (remSec < 0) remSec = 0;

  // --- Rẽ nhánh theo pha hiện tại của Làn A ---
  if (currentState == STATE_B_GREEN) {
    // Làn A đang ĐỎ: thời gian Đỏ còn lại = remB + TIME_YELLOW
    int laneARedRem = remSec + TIME_YELLOW;
    if (laneARedRem > EMERGENCY_PREEMPT_RED_SEC) {
      // Đỏ > 8s -> rút ngay về ĐÚNG 8s (B Xanh còn 5s + B Vàng 3s = 8s Đỏ cho Làn A!)
      int newRemB = EMERGENCY_PREEMPT_RED_SEC - TIME_YELLOW; // 8 - 3 = 5s
      currentDuration  = elapsedSec + newRemB;
      lastRemainingSec = -1;
      syncLaneDisplaysFromState(newRemB);
      String msg = "Xe 115 dang den (" + sourceLabel + ") | Lan A dang Do " + String(laneARedRem) + "s (>8s) -> Rut ve 8s dem nguoc de xa xe dan!";
      publishEvent("EMERGENCY", msg, "CUU-THUONG-115", uid);
      publishStatus(newRemB);
    } else {
      // Đỏ <= 8s -> tiếp tục đếm ngược bình thường (đồng thời khóa IR3 không cộng giờ B)
      String msg = "Xe 115 dang den (" + sourceLabel + ") | Lan A dang Do " + String(laneARedRem) + "s (<=8s) -> Tiep tuc dem nguoc, bat coi bao hieu!";
      publishEvent("EMERGENCY", msg, "CUU-THUONG-115", uid);
      publishStatus(remSec);
    }
  } else if (currentState == STATE_B_YELLOW) {
    // Đỏ <= 3s (< 8s) -> tiếp tục đếm ngược bình thường sang Xanh A
    String msg = "Xe 115 dang den (" + sourceLabel + ") | Lan A sap Xanh (" + String(remSec) + "s) -> Tiep tuc dem nguoc!";
    publishEvent("EMERGENCY", msg, "CUU-THUONG-115", uid);
    publishStatus(remSec);
  } else if (currentState == STATE_A_GREEN) {
    // Làn A đang Xanh
    String msg = "Xe 115 dang den (" + sourceLabel + ") | Lan A dang Xanh (" + String(remSec) + "s) -> Bat coi bao hieu!";
    publishEvent("EMERGENCY", msg, "CUU-THUONG-115", uid);
    if (remSec < EMERGENCY_HOLD_THRESHOLD_SEC) {
      // Đang Xanh < 8s -> dừng đếm giây ngay để xe 115 đi qua!
      activateHoldGreen();
    } else {
      publishStatus(remSec);
    }
  } else if (currentState == STATE_A_YELLOW) {
    // Làn A đang Vàng (Làn B vẫn Đỏ chưa chạy) -> mở lại Xanh A và giữ Xanh chờ xe 115 qua
    publishEvent("EMERGENCY", "Xe 115 dang den (" + sourceLabel + ") khi Lan A Vang -> Giu Xanh A cho xe 115 qua!", "CUU-THUONG-115", uid);
    enterState(STATE_A_GREEN, TIME_A_GREEN_DEFAULT);
    activateHoldGreen();
  } else if (currentState == STATE_MANUAL_B_GREEN || currentState == STATE_FORCE_B_WAIT) {
    // Đang ép Xanh B -> chuyển sang B Xanh 5s + B Vàng 3s = 8s Đỏ cho Làn A rồi mở Xanh A
    publishEvent("EMERGENCY", "Xe 115 dang den (" + sourceLabel + ") -> Rut Lan B ve 5s Xanh (+3s Vang = 8s Do A)!", "CUU-THUONG-115", uid);
    enterState(STATE_B_GREEN, EMERGENCY_PREEMPT_RED_SEC - TIME_YELLOW);
  } else {
    // NIGHT_BLINK hoặc MANUAL_A_GREEN hoặc FORCE_A_WAIT -> mở Xanh A giữ luồng cho xe 115 qua
    publishEvent("EMERGENCY", "Xe 115 dang den (" + sourceLabel + ") -> Mo luong xanh Lan A!", "CUU-THUONG-115", uid);
    enterState(STATE_A_GREEN, TIME_A_GREEN_DEFAULT);
    activateHoldGreen();
  }
}

// =========================================================================
// 8. LỆNH MQTT & TỰ ĐỘNG KẾT NỐI LẠI (NON-BLOCKING)
// =========================================================================
void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String cmd = "";
  for (unsigned int i = 0; i < length; i++) cmd += (char)payload[i];
  cmd.trim(); cmd.toUpperCase();
  Serial.printf("[MQTT CMD] Nhan lenh: %s\n", cmd.c_str());

  if (cmd == "AUTO") {
    emergencyActive = false;
    emergencyHoldGreen = false;
    buzzerActive = false;
    publishEvent("OVERRIDE", "Chuyen ve che do TU DONG");
    // Không cắt ngang đèn Xanh/Vàng: làn đang chạy phải qua đủ pha Vàng rồi mới đổi làn
    switch (currentState) {
      case STATE_B_GREEN:
      case STATE_MANUAL_B_GREEN:
      case STATE_FORCE_A_WAIT:
        enterState(STATE_B_YELLOW, TIME_YELLOW); // hết Vàng B, FSM tự sang Xanh A
        break;
      case STATE_FORCE_B_WAIT:
        enterState(STATE_A_YELLOW, TIME_YELLOW); // hết Vàng A, FSM tự sang Xanh B
        break;
      case STATE_A_YELLOW:
      case STATE_B_YELLOW:
        break; // đã ở chu kỳ tự động, để pha Vàng chạy hết
      default:
        enterState(STATE_A_GREEN, TIME_A_GREEN_DEFAULT);
        break;
    }
  } else if (cmd == "FORCE_A") {
    emergencyActive = false;
    emergencyHoldGreen = false;
    buzzerActive = false;
    publishEvent("OVERRIDE", "Cuong che EP XANH LAN A");
    if (currentState == STATE_B_GREEN || currentState == STATE_MANUAL_B_GREEN) {
      enterState(STATE_FORCE_A_WAIT, TIME_FORCE_WAIT);
    } else {
      enterState(STATE_MANUAL_A_GREEN, 0);
    }
  } else if (cmd == "FORCE_B") {
    emergencyActive = false;
    emergencyHoldGreen = false;
    buzzerActive = false;
    publishEvent("OVERRIDE", "Cuong che EP XANH LAN B");
    if (currentState == STATE_A_GREEN || currentState == STATE_MANUAL_A_GREEN) {
      enterState(STATE_FORCE_B_WAIT, TIME_FORCE_WAIT);
    } else {
      enterState(STATE_MANUAL_B_GREEN, 0);
    }
  } else if (cmd == "NIGHT") {
    emergencyActive = false;
    emergencyHoldGreen = false;
    buzzerActive = false;
    publishEvent("OVERRIDE", "Bat che do NHAY VANG BAN DEM");
    enterState(STATE_NIGHT_BLINK, 0);
  } else if (cmd == "EMERGENCY") {
    if (emergencyActive) {
      // Bấm lần 2 trên Dashboard để mô phỏng xe 115 đã đi qua RFID #2!
      finishEmergency("Web Dashboard xac nhan xe 115 da qua nga tu");
    } else {
      handleEmergencyApproaching("Web Dashboard", CFG_EMERGENCY_UID);
    }
  } else if (cmd == "RESET_STATS") {
    violationCount = 0;
    emergencyCount = 0;
    lastViolPlate  = "";
    lastViolUid    = "";
    publishEvent("SYSTEM", "Da reset bo dem vi pham & uu tien");
    publishStatus(lastRemainingSec < 0 ? 0 : lastRemainingSec);
  }
}

void maintainConnectivity(unsigned long now) {
  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastWifiAttempt >= 10000) {
      lastWifiAttempt = now;
      Serial.printf("[WiFi] Dang ket noi toi %s...\n", WIFI_SSID);
      WiFi.begin(WIFI_SSID, WIFI_PASS);
    }
    return;
  }

  if (!mqtt.connected()) {
    if (now - lastMqttAttempt >= 5000) {
      lastMqttAttempt = now;
      String clientId = "ESP32C3_Traffic_" + String((uint32_t)ESP.getEfuseMac(), HEX);
#ifdef WOKWI_SIM
      clientId += "_" + String(esp_random(), HEX); // mọi máy ảo Wokwi có cùng MAC
#endif
      Serial.printf("[MQTT] Dang ket noi toi %s...\n", MQTT_BROKER);
      if (mqtt.connect(clientId.c_str())) {
        Serial.println("[MQTT] Ket noi thanh cong!");
        mqtt.subscribe(topicCmd.c_str());
        publishEvent("SYSTEM", "ESP32-C3 Smart Traffic System (2x IR + HC-SR04 Midpoint Density) Online");
        publishStatus(lastRemainingSec < 0 ? 0 : lastRemainingSec);
      }
    }
  } else {
    mqtt.loop();
  }
}

// =========================================================================
// 9. QUÉT ĐỒNG THỜI 2 MODULE RFID RC522
// =========================================================================
String readRfidUid(MFRC522& reader) {
  if (!reader.PICC_IsNewCardPresent() || !reader.PICC_ReadCardSerial()) {
    return "";
  }
  String uidStr = "";
  for (byte i = 0; i < reader.uid.size; i++) {
    if (reader.uid.uidByte[i] < 0x10) uidStr += "0";
    uidStr += String(reader.uid.uidByte[i], HEX);
    if (i < reader.uid.size - 1) uidStr += ":";
  }
  uidStr.toUpperCase();
  reader.PICC_HaltA();
  reader.PCD_StopCrypto1();
  return uidStr;
}

void checkBothRfid(unsigned long now, int remainingSec) {
  if (now - lastRfidCheckTime < 100) return;
  lastRfidCheckTime = now;

  // --- A. Quét RFID #1 (IO7): Phát hiện xe ưu tiên ĐANG ĐẾN đầu Làn A ---
#ifdef WOKWI_SIM
  String uidEmerg = simReadEmergRfid();
#else
  String uidEmerg = readRfidUid(rfidEmerg);
#endif
  if (uidEmerg.length() > 0) {
    lastRfidUid = uidEmerg;
    Serial.printf("[RFID #1 - DAU LAN A] Phat hien UID: %s\n", uidEmerg.c_str());
    if (ALLOW_ANY_RFID_FOR_EMERG || uidEmerg.equalsIgnoreCase(CFG_EMERGENCY_UID)) {
      handleEmergencyApproaching("RFID #1", uidEmerg);
    } else {
      publishEvent("SYSTEM", "RFID #1: Xe thuong [" + lookupLicensePlate(uidEmerg) + "], khong phai xe uu tien.");
    }
  }

  // --- B. Quét RFID #2 (IO18): Tại vạch dừng ngã tư Làn A ---
#ifdef WOKWI_SIM
  String uidViol = simReadViolRfid();
#else
  String uidViol = readRfidUid(rfidViol);
#endif
  if (uidViol.length() > 0) {
    String plate = lookupLicensePlate(uidViol);
    bool isEmergCard = uidViol.equalsIgnoreCase(CFG_EMERGENCY_UID);
    bool isLaneARed  = isLaneARedState(currentState);

    Serial.printf("[RFID #2 - NGA TU] Phat hien [%s] (UID: %s) | Lan A %s\n",
                  plate.c_str(), uidViol.c_str(), isLaneARed ? "DANG DO" : "XANH/VANG");

    // 1. Nếu là XE ƯU TIÊN 115 đi qua ngã tư -> TẮT CÒI & kết thúc ưu tiên (MIỄN PHẠT!)
    if (isEmergCard) {
      if (emergencyActive) {
        finishEmergency("RFID #2 xac nhan xe uu tien 115 da di qua nga tu");
      }
      if (isLaneARed) {
        publishEvent("EXEMPT", "Xe uu tien 115 di qua vach do -> MIEN PHAT!", plate, uidViol);
      }
      return;
    }

    // 2. Nếu là XE THƯỜNG / XE LẠ:
    //    - Đang Xanh hoặc đang Vàng -> BỎ QUA hoàn toàn!
    if (!isLaneARed) {
      return;
    }

    //    - Đang Đỏ nhưng chưa đủ 0.5 giây kể từ lúc chuyển Đỏ -> BỎ QUA!
    if (now - laneARedStartTime < RED_GRACE_PERIOD_MS) {
      Serial.printf("[VACH DUNG] Bo qua [%s] (moi chuyen Do %lums < 500ms).\n",
                    plate.c_str(), now - laneARedStartTime);
      return;
    }

    //    - Đã chuyển Đỏ >= 0.5s: 2 xe KHÁC UID bắt ngay không chờ; CÙNG 1 UID chờ 1s!
    bool sameCarTooFast = (uidViol.equalsIgnoreCase(lastViolUid) &&
                           (now - lastViolationTime < VIOLATION_COOLDOWN_MS));
    if (!sameCarTooFast) {
      lastViolationTime = now;
      violationCount++;
      lastViolPlate = plate;
      lastViolUid   = uidViol;
      // KHÔNG bật còi Buzzer cho xe vượt đèn đỏ!
      String msg = "Phat nguoi: Bien so [" + plate + "] vuot den do Lan A! (Tong: " + String(violationCount) + ")";
      publishEvent("VIOLATION", msg, plate, uidViol);
      publishStatus(remainingSec);
    }
  }
}

// =========================================================================
// 10. ĐO MẬT ĐỘ 2 LÀN (2x IR LÀN A TRUNG ĐIỂM + IR #3 & HC-SR04 LÀN B)
// =========================================================================
float median3(float a, float b, float c) {
  if (a > b) { float t = a; a = b; b = t; }
  if (b > c) { float t = b; b = c; c = t; }
  if (a > b) { float t = a; a = b; b = t; }
  return b;
}

// Độ rộng xung ECHO (µs), 0 = không có sóng phản xạ
unsigned long readEchoUs() {
#ifdef WOKWI_SIM
  // Wokwi hạ xung nhịp CPU mô phỏng, mà pulseIn() của ESP32 lại đếm theo chu kỳ CPU nên đo ra quá ngắn.
  // micros() chạy theo bộ định thời riêng nên không bị ảnh hưởng.
  unsigned long t0 = micros();
  while (digitalRead(PIN_US_B_ECHO) == LOW)  { if (micros() - t0 > US_TIMEOUT_US) return 0; }
  t0 = micros();
  while (digitalRead(PIN_US_B_ECHO) == HIGH) { if (micros() - t0 > US_TIMEOUT_US) return 0; }
  return micros() - t0;
#else
  return pulseIn(PIN_US_B_ECHO, HIGH, US_TIMEOUT_US);
#endif
}

float readUltrasonicBSingleCm() {
  digitalWrite(PIN_US_B_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_US_B_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_US_B_TRIG, LOW);

  unsigned long dur = readEchoUs();
  if (dur == 0) return 99.9f; // Ngoài tầm đo / không có sóng phản xạ
  return (dur * 0.0343f) / 2.0f;
}

bool debounceIr(bool rawVal, bool& stableVal, bool& pendingVal, int& streak) {
  if (rawVal == stableVal) {
    pendingVal = stableVal;
    streak = 0;
    return false;
  }
  if (rawVal == pendingVal) {
    streak++;
    if (streak >= 2) { // Ổn định 2 chu kỳ (~300ms) -> chốt trạng thái mới
      stableVal = rawVal;
      streak = 0;
      return true;
    }
  } else {
    pendingVal = rawVal;
    streak = 1;
  }
  return false;
}

// Tính thời gian cộng (giây) từ chênh lệch hàng xe (cm): dQ = Q_mình - Q_đối_diện
int calcDensityBonusSec(float qSelf, float qOther) {
  float deltaQ = qSelf - qOther;
  if (deltaQ < DENSITY_CM_PER_SEC) return 0; // Vùng chết < 5cm -> 2 làn ngang nhau (+0s)
  int bonus = (int)(deltaQ / DENSITY_CM_PER_SEC);
  if (bonus > DENSITY_MAX_BONUS_SEC) bonus = DENSITY_MAX_BONUS_SEC;
  return bonus;
}

// Quét liên tục 3x IR + 1x HC-SR04 (chạy ở mọi pha để có sẵn Q_A, Q_B khi chuyển Xanh!)
void updateDensitySensors(unsigned long now, int remainingSec) {
  if (now - lastSensorCheckTime < 150) return;
  lastSensorCheckTime = now;

  bool changed = false;
  changed |= debounceIr(digitalRead(PIN_IR_A_MED)     == LOW, irA1, pendingA1, streakA1);
  changed |= debounceIr(digitalRead(PIN_IR_A_HIGH)    == LOW, irA2, pendingA2, streakA2);
  changed |= debounceIr(digitalRead(PIN_IR_B_DENSITY) == LOW, irB,  pendingB,  streakB);

  // Đo 1 phát HC-SR04 non-blocking (<= 6ms) và lọc trung vị 3 mẫu trượt (Median-3)
  float dRaw = readUltrasonicBSingleCm();
  usSamples[usSampleIdx] = dRaw;
  usSampleIdx = (usSampleIdx + 1) % 3;
  if (usSampleCount < 3) usSampleCount++;
  usDistBCm = (usSampleCount < 3) ? dRaw : median3(usSamples[0], usSamples[1], usSamples[2]);

  // --- A. Làn A: Ước lượng Trung điểm (Midpoint Quantization) ---
  // Lưu ý: IR1 = 0 && IR2 = 1 -> bỏ qua mặc định là 1 xe lẻ vừa chạy qua IR #2!
  if (irA1 && irA2) {
    queueACm = LANE_A_MID2_CM; // (23 + 30) / 2 = 26.5 cm (Tắc dài)
    levelA   = 2;
  } else if (irA1) {
    queueACm = LANE_A_MID1_CM; // (15 + 23) / 2 = 19.0 cm (Nằm giữa 2 IR - Đông vừa)
    levelA   = 1;
  } else {
    queueACm = 0.0f;           // Thông thoáng (hoặc 1 xe lẻ chạy ngang IR #2)
    levelA   = 0;
  }

  // --- B. Làn B: Sensor Fusion (IR #3 tại vạch dừng + HC-SR04 cuối đường 30cm) ---
  if (!irB) {
    queueBCm = 0.0f;
    levelB   = 0;
  } else {
    if (usDistBCm < 2.0f) {
      queueBCm = LANE_LENGTH_CM; // Xe đứng sát mắt siêu âm -> đầy 30cm
    } else if (usDistBCm <= LANE_LENGTH_CM) {
      queueBCm = LANE_LENGTH_CM - usDistBCm;
      if (queueBCm < MIN_QUEUE_WHEN_IR3_CM) queueBCm = MIN_QUEUE_WHEN_IR3_CM;
    } else {
      queueBCm = MIN_QUEUE_WHEN_IR3_CM; // IR #3 thấy xe đầu hàng nhưng siêu âm lệch tia
    }
    levelB = (queueBCm >= LANE_A_IR2_CM) ? 2 : 1; // >= 23cm là Tắc dài (đồng bộ Làn A)
  }

  // --- C. Kiểm tra Ùn tắc Kép (Cả 2 làn đều tắc nặng >= 23cm -> Chống bỏ đói) ---
  bool bothNow = (levelA == 2 && levelB == 2);
  if (bothNow && (!congestionBothActive || (now - lastCongestionBothMs >= CONGESTION_BOTH_COOLDOWN_MS))) {
    lastCongestionBothMs = now;
    String msg = "CA 2 LAN CUNG UN TAC NANG (A=" + String(queueACm, 0) + "cm, B=" +
                 String(queueBCm, 0) + "cm) -> Chay can bang 12s/12s chong bo doi!";
    publishEvent("CONGESTION_BOTH", msg);
    changed = true;
  }
  if (bothNow != congestionBothActive) {
    congestionBothActive = bothNow;
    changed = true;
  }

  // Cập nhật Dashboard & Serial ngay nếu IR đổi, hàng xe B đổi >= 1.5cm, hoặc khoảng cách siêu âm đổi >= 3cm
  bool usMoved = (fabsf(usDistBCm - lastPubUsDistCm) >= 3.0f);
  if (changed || fabsf(queueBCm - lastPubQueueBCm) >= 1.5f || usMoved) {
    lastPubQueueBCm = queueBCm;
    lastPubUsDistCm = usDistBCm;
    Serial.printf("[MAT DO] A(IR1=%d,IR2=%d -> Q=%.0fcm) | B(IR3=%d, US=%.1fcm -> Q=%.1fcm) | Both=%d\n",
                  irA1, irA2, queueACm, irB, usDistBCm, queueBCm, congestionBothActive);
    publishStatus(remainingSec);
  }
}

// Cộng bù Top-up trong pha Xanh (CHỈ chạy khi còn > 8s; khi <= 8s khóa cứng để không giật LED 7 thanh!)
void applyDensityTopUp(unsigned long now, int remainingSec) {
  if (emergencyHoldGreen) return;
  if (remainingSec <= COUNTDOWN_SHOW_MAX_SEC) return; // Đã vào 8s đếm ngược -> KHÓA!

  if (currentState == STATE_A_GREEN) {
    int targetBonus = calcDensityBonusSec(queueACm, queueBCm);
    if (targetBonus > bonusGrantedSec) {
      int add = targetBonus - bonusGrantedSec;
      bonusGrantedSec = targetBonus;
      currentDuration += add;
      int newRem = currentDuration - (int)((now - stateStartTime) / 1000);
      syncLaneDisplaysFromState(newRem);
      String msg = "Cong bu Xanh A: +" + String(add) + "s (Tong +" + String(bonusGrantedSec) +
                   "s | A=" + String(queueACm, 0) + "cm vs B=" + String(queueBCm, 0) + "cm)";
      publishEvent("DENSITY", msg);
      publishStatus(newRem);
    }
  } else if (currentState == STATE_B_GREEN && !emergencyActive) {
    // Chỉ cộng bù cho Làn B khi KHÔNG có xe ưu tiên 115 đang tới Làn A!
    int targetBonus = calcDensityBonusSec(queueBCm, queueACm);
    if (targetBonus > bonusGrantedSec) {
      int add = targetBonus - bonusGrantedSec;
      bonusGrantedSec = targetBonus;
      currentDuration += add;
      int newRem = currentDuration - (int)((now - stateStartTime) / 1000);
      syncLaneDisplaysFromState(newRem);
      String msg = "Cong bu Xanh B: +" + String(add) + "s (Tong +" + String(bonusGrantedSec) +
                   "s | B=" + String(queueBCm, 0) + "cm vs A=" + String(queueACm, 0) + "cm)";
      publishEvent("DENSITY", msg);
      publishStatus(newRem);
    }
  }
}

// =========================================================================
// 11. SETUP
// =========================================================================
void setup() {
  Serial.begin(115200);
  delay(800);
  Serial.println("\n=======================================================");
  Serial.println("  SMART TRAFFIC LIGHT IoT (2xIR + HC-SR04 Midpoint)    ");
  Serial.println("=======================================================");

  topicStatus = String(MQTT_BASE_TOPIC) + "/status";
  topicEvent  = String(MQTT_BASE_TOPIC) + "/event";
  topicCmd    = String(MQTT_BASE_TOPIC) + "/cmd";

  // Giải phóng hoàn toàn chân IO18/IO19 khỏi USB-Serial/JTAG nội bộ (tắt pull-up D+ trên IO19!)
  CLEAR_PERI_REG_MASK(USB_SERIAL_JTAG_CONF0_REG, USB_SERIAL_JTAG_USB_PAD_ENABLE | USB_SERIAL_JTAG_DP_PULLUP);

  pinMode(PIN_IR_A_MED,     INPUT_PULLUP);
  pinMode(PIN_IR_A_HIGH,    INPUT_PULLUP);
  pinMode(PIN_IR_B_DENSITY, INPUT_PULLUP);
  pinMode(PIN_US_B_TRIG,    OUTPUT);
  digitalWrite(PIN_US_B_TRIG, LOW);
  pinMode(PIN_US_B_ECHO,    INPUT);

  // Đo thử HC-SR04 khi khởi động để kiểm tra đấu dây IO2 / IO19
  delay(50);
  float testUs = readUltrasonicBSingleCm();
  Serial.printf("[HC-SR04 - LAN B (IO2/IO19)] Khoang cach khoi dong: %.1f cm (L=%.0fcm)\n", testUs, LANE_LENGTH_CM);

#ifdef WOKWI_SIM
  pinMode(PIN_SIM_EMERG_IN,  INPUT_PULLUP);
  pinMode(PIN_SIM_EMERG_OUT, INPUT_PULLUP);
  pinMode(PIN_SIM_CAR,       INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_SIM_EMERG_IN),  onSimEmergIn,  FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_SIM_EMERG_OUT), onSimEmergOut, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_SIM_CAR),       onSimCar,      FALLING);
  pinMode(PIN_SR_LATCH, OUTPUT); digitalWrite(PIN_SR_LATCH, HIGH);
  SPI.begin(PIN_SPI_SCK, PIN_SPI_MISO, PIN_SPI_MOSI);
  Serial.println("[WOKWI] RFID duoc thay bang 3 nut bam");
#else
  // Kéo HIGH tất cả các chân CS/Latch SPI TRƯỚC KHI bật bus SPI
  pinMode(PIN_RFID_EMERG_SS, OUTPUT); digitalWrite(PIN_RFID_EMERG_SS, HIGH);
  pinMode(PIN_RFID_VIOL_SS,  OUTPUT); digitalWrite(PIN_RFID_VIOL_SS,  HIGH);
  pinMode(PIN_SR_LATCH,      OUTPUT); digitalWrite(PIN_SR_LATCH,      HIGH);

  SPI.begin(PIN_SPI_SCK, PIN_SPI_MISO, PIN_SPI_MOSI);

  rfidEmerg.PCD_Init();
  delay(50);
  byte v1 = rfidEmerg.PCD_ReadRegister(rfidEmerg.VersionReg);
  Serial.printf("[RFID #1 - UU TIEN (IO7) ] Version: 0x%02X (%s)\n", v1, (v1 == 0x00 || v1 == 0xFF) ? "CHUA KET NOI" : "OK");

  rfidViol.PCD_Init();
  delay(50);
  byte v2 = rfidViol.PCD_ReadRegister(rfidViol.VersionReg);
  Serial.printf("[RFID #2 - NGA TU  (IO18)] Version: 0x%02X (%s)\n", v2, (v2 == 0x00 || v2 == 0xFF) ? "CHUA KET NOI" : "OK");
#endif

  // Tự test sáng số 8 trên CẢ 2 LED + 6 đèn trong 0.8s khi khởi động
  updateLaneDisplays(8, 8);
  setTrafficLights(true, true, true, true, true, true);
  delay(800);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(1024);

  enterState(STATE_A_GREEN, TIME_A_GREEN_DEFAULT);
}

// =========================================================================
// 12. LOOP CHÍNH (100% NON-BLOCKING)
// =========================================================================
// Số giây còn lại của pha hiện tại (0 ở các chế độ không đếm giây)
int calcRemainingSec() {
  if (currentState == STATE_NIGHT_BLINK || currentState == STATE_MANUAL_A_GREEN ||
      currentState == STATE_MANUAL_B_GREEN || emergencyHoldGreen) {
    return 0;
  }
  int rem = currentDuration - (int)((millis() - stateStartTime) / 1000);
  return (rem < 0) ? 0 : rem;
}

void loop() {
  // Lệnh MQTT, thẻ RFID và timeout xe 115 có thể đổi pha ngay trong các hàm này
  updateBuzzer(millis());
  maintainConnectivity(millis());

  // Luôn quét cả 2 đầu đọc RFID & cảm biến mật độ ở mọi chế độ!
  checkBothRfid(millis(), calcRemainingSec());
  updateDensitySensors(millis(), calcRemainingSec());

  // Phải lấy giờ SAU các bước trên: dùng giờ cũ sẽ tính pha vừa đổi còn 0s -> bỏ qua đèn Vàng!
  unsigned long now = millis();
  int remainingSec = calcRemainingSec();

  // Chế độ giữ Xanh chờ xe ưu tiên đi qua RFID #2 (dừng đếm giây cả 2 làn!)
  if (emergencyHoldGreen) {
    if (now - lastStatusPublish >= 1500) {
      lastStatusPublish = now;
      publishStatus(0);
    }
    return;
  }

  if (currentState == STATE_NIGHT_BLINK) {
    if (now - lastBlinkTime >= 600) {
      lastBlinkTime = now;
      nightBlinkOn = !nightBlinkOn;
      setTrafficLights(false, nightBlinkOn, false, false, nightBlinkOn, false);
    }
    if (now - lastStatusPublish >= 2000) {
      lastStatusPublish = now;
      publishStatus(0);
    }
    return;
  }

  if (currentState == STATE_MANUAL_A_GREEN || currentState == STATE_MANUAL_B_GREEN) {
    if (now - lastStatusPublish >= 2000) {
      lastStatusPublish = now;
      publishStatus(0);
    }
    return;
  }

  // Nếu có xe ưu tiên đang tới (chưa qua RFID #2) mà pha Xanh Làn A tụt xuống < 8s -> DỪNG ĐẾM GIÂY!
  if (emergencyActive && currentState == STATE_A_GREEN && remainingSec < EMERGENCY_HOLD_THRESHOLD_SEC) {
    activateHoldGreen();
    return;
  }

  if (remainingSec != lastRemainingSec) {
    lastRemainingSec = remainingSec;
    syncLaneDisplaysFromState(remainingSec);
    publishStatus(remainingSec);
    lastStatusPublish = now;
  }

  // Cộng bù Top-up mật độ nếu vẫn còn > 8s (khi <= 8s khóa cứng để không giật LED 7 thanh!)
  applyDensityTopUp(now, remainingSec);

  // Chuyển trạng thái khi hết giờ (kèm Pre-Green Allocation dựa trên hàng xe tích lúc Đỏ!)
  if (remainingSec <= 0) {
    switch (currentState) {
      case STATE_A_GREEN:
        enterState(STATE_A_YELLOW, TIME_YELLOW);
        break;
      case STATE_A_YELLOW: {
        // Khóa hoàn toàn bonus Làn B nếu xe ưu tiên 115 đang chờ ở Làn A!
        int bonusB = emergencyActive ? 0 : calcDensityBonusSec(queueBCm, queueACm);
        enterState(STATE_B_GREEN, TIME_B_GREEN_DEFAULT + bonusB, bonusB);
        if (bonusB > 0) {
          String msg = "Chot dau pha Xanh B: +" + String(bonusB) + "s (B=" +
                       String(queueBCm, 0) + "cm vs A=" + String(queueACm, 0) + "cm)";
          publishEvent("DENSITY", msg);
        }
        break;
      }
      case STATE_B_GREEN:
        enterState(STATE_B_YELLOW, TIME_YELLOW);
        break;
      case STATE_B_YELLOW: {
        int bonusA = calcDensityBonusSec(queueACm, queueBCm);
        enterState(STATE_A_GREEN, TIME_A_GREEN_DEFAULT + bonusA, bonusA);
        if (bonusA > 0) {
          String msg = "Chot dau pha Xanh A: +" + String(bonusA) + "s (A=" +
                       String(queueACm, 0) + "cm vs B=" + String(queueBCm, 0) + "cm)";
          publishEvent("DENSITY", msg);
        }
        break;
      }
      case STATE_FORCE_A_WAIT:
        enterState(STATE_MANUAL_A_GREEN, 0);
        break;
      case STATE_FORCE_B_WAIT:
        enterState(STATE_MANUAL_B_GREEN, 0);
        break;
      default:
        break;
    }
  }
}
