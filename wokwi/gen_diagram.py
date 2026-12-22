# Sinh diagram.json và bản sao firmware cho wokwi.com.  Chạy lại sau khi sửa firmware: python wokwi/gen_diagram.py
import json, pathlib
here = pathlib.Path(__file__).parent
root = here.parent
parts, conns = [], []

def part(type_, id_, left, top, **attrs):
    parts.append({"type": type_, "id": id_, "left": left, "top": top, "attrs": attrs})

def wire(a, b, color="green"):
    conns.append([a, b, color, []])

def label(id_, text, left, top):
    parts.append({"type": "wokwi-text", "id": id_, "left": left, "top": top, "attrs": {"text": text}})

part("board-esp32-c3-devkitm-1", "esp", 0, 0)
wire("esp:TX", "$serialMonitor:RX", "")
wire("esp:RX", "$serialMonitor:TX", "")
V, G = "esp:3V3.1", "esp:GND.1"

# 3 IC 74HC595 nối tầng
for i, x in enumerate((220, 420, 620), 1):
    ic = f"sr{i}"
    part("wokwi-74hc595", ic, x, 0)
    wire(f"{ic}:VCC", V, "red"); wire(f"{ic}:MR", V, "red")
    wire(f"{ic}:GND", G, "black"); wire(f"{ic}:OE", G, "black")
    wire(f"{ic}:SHCP", "esp:4", "yellow"); wire(f"{ic}:STCP", "esp:10", "blue")
wire("sr1:DS", "esp:6"); wire("sr2:DS", "sr1:Q7S"); wire("sr3:DS", "sr2:Q7S")

# IC1: 6 đèn + còi
for q, (id_, color, x, y) in enumerate([
        ("aR", "red", 200, -250), ("aY", "yellow", 200, -190), ("aG", "green", 200, -130),
        ("bR", "red", 290, -250), ("bY", "yellow", 290, -190), ("bG", "green", 290, -130)]):
    part("wokwi-led", id_, x, y, color=color)
    wire(f"sr1:Q{q}", f"{id_}:A", color); wire(f"{id_}:C", G, "black")
part("wokwi-buzzer", "buz", 340, -130, volume="0.3")
part("wokwi-led", "buzLed", 420, -130, color="purple", label="COI")
wire("sr1:Q6", "buz:2", "purple"); wire("buz:1", G, "black")
wire("sr1:Q6", "buzLed:A", "purple"); wire("buzLed:C", G, "black")

# IC2, IC3: LED 7 thanh âm chung
for ic, id_, x in (("sr2", "segA", 500), ("sr3", "segB", 640)):
    part("wokwi-7segment", id_, x, -200, common="cathode")
    for q, seg in enumerate("ABCDEFG"):
        wire(f"{ic}:Q{q}", f"{id_}:{seg}", "orange")
    wire(f"{id_}:COM", G, "black")

label("t1", "LAN A", 195, -280); label("t2", "LAN B", 285, -280)
label("t3", "Dem nguoc A", 490, -230); label("t4", "Dem nguoc B", 630, -230)

# Công tắc IR: gạt sang TRÁI (nối GND) = có xe
for id_, pin, text, x in (("irA1", "0", "IR1 lan A 15cm", -260), ("irA2", "1", "IR2 lan A 29cm", -140), ("irB", "3", "IR3 lan B", -20)):
    part("wokwi-slide-switch", id_, x, 240, value="1")
    wire(f"{id_}:2", f"esp:{pin}"); wire(f"{id_}:1", G, "black")
    label(f"t_{id_}", text, x - 10, 275)

part("wokwi-hc-sr04", "us", 120, 190, distance="20")
wire("us:VCC", V, "red"); wire("us:GND", G, "black")
wire("us:TRIG", "esp:2"); wire("us:ECHO", "esp:19")
label("t_us", "Sieu am lan B (click de chinh)", 110, 300)

# Nút thay RFID
for id_, pin, color, text, x in (("btnIn", "7", "blue", "115 den (RFID1)", 330),
                                 ("btnOut", "18", "green", "115 qua (RFID2)", 460),
                                 ("btnCar", "8", "red", "Xe thuong (RFID2)", 590)):
    part("wokwi-pushbutton", id_, x, 230, color=color, bounce="0")
    wire(f"{id_}:1.l", f"esp:{pin}", color); wire(f"{id_}:2.l", G, "black")
    label(f"t_{id_}", text, x - 10, 290)

(here / "diagram.json").write_text(json.dumps({
    "version": 1, "author": "Nhom 02", "editor": "wokwi",
    "parts": parts, "connections": conns, "dependencies": {}}, indent=2), encoding="utf-8")

web = here / "web"
web.mkdir(exist_ok=True)
src = (root / "firmware/smart_traffic_esp32c3/smart_traffic_esp32c3.cpp").read_text(encoding="utf-8")
(web / "sketch.ino").write_text("#define WOKWI_SIM\n" + src, encoding="utf-8")
(web / "config.wokwi.h").write_text((root / "include/config.wokwi.h").read_text(encoding="utf-8"), encoding="utf-8")
(web / "libraries.txt").write_text("PubSubClient\nArduinoJson\nMFRC522\n", encoding="utf-8")
(web / "diagram.json").write_text((here / "diagram.json").read_text(encoding="utf-8"), encoding="utf-8")
print(len(parts), "parts,", len(conns), "connections")
