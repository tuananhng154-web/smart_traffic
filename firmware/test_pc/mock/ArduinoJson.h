#pragma once
struct V{template<class A>void operator=(const A&){}}; template<int N>struct StaticJsonDocument{V operator[](const char*){return V();}};
template<class D>void serializeJson(D&,char*b){b[0]=0;}
