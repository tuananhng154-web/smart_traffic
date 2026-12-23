#pragma once
struct MFRC522{enum{UNUSED_PIN=255}; struct{byte size;byte uidByte[10];}uid; MFRC522(int,int){} bool PICC_IsNewCardPresent(){return 0;} bool PICC_ReadCardSerial(){return 0;} void PICC_HaltA(){} void PCD_StopCrypto1(){}};
