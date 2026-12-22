#pragma once
struct SPISettings{SPISettings(int,int,int){}}; struct Sp{void begin(int,int,int){} void beginTransaction(SPISettings){} void endTransaction(){} void transfer(int){}}; extern Sp SPI;
