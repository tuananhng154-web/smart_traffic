#pragma once
#include "Arduino.h"
extern std::string pendingCmd; extern int NET_MS;
struct PubSubClient{ void(*cb)(char*,byte*,unsigned)=0; bool c=false; PubSubClient(WiFiClient&){}
 bool connected(){return c;} bool connect(const char*){return c=true;} void subscribe(const char*){}
 void setServer(const char*,int){} void setCallback(void(*f)(char*,byte*,unsigned)){cb=f;} void setBufferSize(int){}
 void publish(const char*,const char*,bool=false){T+=NET_MS;}
 void loop(){ if(!pendingCmd.empty()){std::string p=pendingCmd;pendingCmd="";cb((char*)"",(byte*)p.data(),p.size());} } };
