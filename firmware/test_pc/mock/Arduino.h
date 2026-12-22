#pragma once
#include <string>
#include <cstdint>
#include <cstdio>
#include <cmath>
#include <functional>
#include <strings.h>
typedef uint8_t byte;
extern uint32_t T;
// ESP32: unsigned long = 32 bit (Windows cung vay)
inline unsigned long millis(){return T;}
inline unsigned long micros(){static uint32_t u=0;return u+=20;} // tự tăng để vòng chờ ECHO kết thúc
inline void delay(int m){T+=m;} inline void delayMicroseconds(int){}
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define FALLING 2
#define HEX 16
#define IRAM_ATTR
#define MSBFIRST 1
#define SPI_MODE0 0
extern int pins[32];
inline int digitalRead(int p){return pins[p];} inline void digitalWrite(int,int){} inline void pinMode(int,int){}
inline int digitalPinToInterrupt(int p){return p;} inline void attachInterrupt(int,void(*)(),int){}
inline unsigned long pulseIn(int,int,unsigned long){return 0;}
inline uint32_t esp_random(){return 1;}
struct String{ std::string s; String(const char*c=""):s(c){} String(const std::string&x):s(x){}
 String(int v,int=10):s(std::to_string(v)){} String(unsigned v,int=10):s(std::to_string(v)){} String(unsigned long v,int=10):s(std::to_string(v)){}
 String(float v,int d){char b[32];snprintf(b,32,"%.*f",d,v);s=b;}
 const char*c_str()const{return s.c_str();} size_t length()const{return s.size();}
 String&operator+=(const String&o){s+=o.s;return*this;} String&operator+=(char c){s+=c;return*this;}
 bool equalsIgnoreCase(const String&o)const{return !strcasecmp(s.c_str(),o.s.c_str());}
 void trim(){} void toUpperCase(){for(auto&c:s)c=toupper(c);} bool operator==(const char*c)const{return s==c;} };
inline String operator+(const String&a,const String&b){return String(a.s+b.s);}
struct Ser{void begin(int){} template<class...A>void printf(A...){} void println(const char*){} }; extern Ser Serial;
struct Esp{uint64_t getEfuseMac(){return 1;}}; extern Esp ESP;
