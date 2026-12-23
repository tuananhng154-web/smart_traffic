// Chạy chính firmware trên máy tính với phần cứng giả (thư mục mock/) và đo thời gian từng pha đèn.
// Cách chạy (cần g++), từ thư mục gốc project:
//   g++ -std=c++17 -w -Ifirmware/test_pc/mock -Iinclude firmware/test_pc/test.cpp -static -o .pio/test_pc.exe
//   .pio/test_pc.exe
#define WOKWI_SIM
#include "../smart_traffic_esp32c3/smart_traffic_esp32c3.cpp"
uint32_t T=0; int pins[32]; Ser Serial; Esp ESP; W WiFi; Sp SPI; std::string pendingCmd; int NET_MS=2;
int fails=0;
void step(){loop();T+=5;}
void until(TrafficState s){for(int i=0;i<20000&&currentState!=s;i++)step(); if(currentState!=s){printf("  !! khong toi duoc trang thai\n");fails++;}}
void runMs(uint32_t ms){uint32_t e=T+ms;while((int32_t)(e-T)>0)step();}
void reset(){for(int&p:pins)p=1;emergencyActive=emergencyHoldGreen=false;enterState(STATE_A_GREEN,12);runMs(300);}
// do thoi gian o trong trang thai s (tinh tu bay gio)
uint32_t dwell(TrafficState s){uint32_t t=T;while(currentState==s&&!emergencyHoldGreen&&T-t<30000)step();return T-t;}
void check(const char*n,uint32_t got,uint32_t want){bool ok=got+150>=want&&got<=want+150;if(!ok)fails++;printf("%-4s %-52s %5u ms (can %u)\n",ok?"DAT":"LOI",n,got,want);}
void cmd(const char*c){pendingCmd=c;}
#define MEASURE(n,trigger,st,want) {trigger; uint32_t t0=T; step(); uint32_t d=currentState==st?dwell(st)+(0):0; check(n,d?T-t0:0,want);}
int main(){
 for(int&p:pins)p=1; setup(); runMs(300);
 uint32_t t=T; until(STATE_A_YELLOW); check("Chu ky thuong: vang A",dwell(STATE_A_YELLOW),3000);
 check("Chu ky thuong: xanh B",dwell(STATE_B_GREEN),12000); check("Chu ky thuong: vang B",dwell(STATE_B_YELLOW),3000);
 reset(); until(STATE_B_GREEN); runMs(2000); MEASURE("AUTO khi B xanh: vang B",cmd("AUTO"),STATE_B_YELLOW,3000);
 reset(); until(STATE_B_GREEN); runMs(2000); MEASURE("FORCE_A khi B xanh: vang dem B",cmd("FORCE_A"),STATE_FORCE_A_WAIT,2000);
 reset(); MEASURE("FORCE_B khi A xanh: vang dem A",cmd("FORCE_B"),STATE_FORCE_B_WAIT,2000);
 MEASURE("AUTO khi giu xanh B: vang B",(runMs(500),cmd("AUTO")),STATE_B_YELLOW,3000);
 reset(); cmd("NIGHT"); runMs(1000); MEASURE("AUTO khi nhay vang: xanh A",cmd("AUTO"),STATE_A_GREEN,12000);
 auto hold=[&]{reset(); runMs(8000); simEmergIn=true; runMs(500); if(!emergencyHoldGreen){puts("  !! khong giu xanh");fails++;}};
 auto pass=[&]{uint32_t t=T; while(emergencyHoldGreen&&T-t<30000)step();};
 hold(); simEmergOut=true; pass(); check("Xe 115 qua RFID #2: xanh A con lai",currentState==STATE_A_GREEN?dwell(STATE_A_GREEN):0,3000);
 check("   ... roi vang A",dwell(STATE_A_YELLOW),3000);
 hold(); cmd("EMERGENCY"); pass(); check("Xe 115 qua (bam web): xanh A con lai",currentState==STATE_A_GREEN?dwell(STATE_A_GREEN):0,3000);
 hold(); pass(); check("Het 25s bao ve: xanh A con lai",currentState==STATE_A_GREEN?dwell(STATE_A_GREEN):0,3000);
 reset(); cmd("FORCE_B"); runMs(4000); simEmergIn=true; while(currentState==STATE_MANUAL_B_GREEN)step();
 check("Xe 115 den khi giu xanh B: B xanh con lai",currentState==STATE_B_GREEN?dwell(STATE_B_GREEN):0,5000);
 check("   ... roi vang B",dwell(STATE_B_YELLOW),3000);
 printf("=> %d loi\n",fails); return fails!=0;}
