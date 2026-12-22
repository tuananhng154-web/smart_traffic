# Nạp firmware cho ESP32-C3. Cách dùng: bấm đúp 1_nap_firmware.bat
#   -ChiBuild : chỉ biên dịch, không cần cắm mạch     -Cong COM5 : chỉ định cổng khi có nhiều thiết bị
param([switch]$ChiBuild, [string]$Cong = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$goc = Split-Path $PSScriptRoot -Parent
Set-Location $goc

function Stop-Voi($thongBao) { Write-Host "`n[DỪNG] $thongBao" -ForegroundColor Red; exit 1 }

# 1. Tìm PlatformIO
$pio = Join-Path $HOME '.platformio\penv\Scripts\pio.exe'
if (-not (Test-Path $pio)) {
  $lenh = Get-Command pio -ErrorAction SilentlyContinue
  if (-not $lenh) { Stop-Voi 'Chưa có PlatformIO. Cài VS Code, thêm tiện ích "PlatformIO IDE", khởi động lại VS Code rồi chạy lại file này.' }
  $pio = $lenh.Source
}
# Bộ biên dịch riêng cho project này: không bị lẫn phiên bản với các project ESP32 khác trên máy.
# Giữ tên thư mục thật ngắn: đường dẫn dài làm trình biên dịch báo "CreateProcess: No such file or directory"
if (-not $env:PLATFORMIO_CORE_DIR) { $env:PLATFORMIO_CORE_DIR = Join-Path $HOME '.pio-st' }

# 2. Cấu hình WiFi và thẻ
$cauHinh = Join-Path $goc 'include\config.h'
if (-not (Test-Path $cauHinh)) { Copy-Item (Join-Path $goc 'include\config.example.h') $cauHinh }
if (-not $ChiBuild -and (Get-Content $cauHinh -Raw -Encoding UTF8) -match 'YOUR_WIFI') {
  Write-Host 'Điền tên và mật khẩu WiFi 2,4 GHz vào include\config.h, LƯU rồi ĐÓNG Notepad để chạy tiếp.' -ForegroundColor Yellow
  Start-Process notepad.exe -ArgumentList "`"$cauHinh`"" -Wait
}
$noiDung = Get-Content $cauHinh -Raw -Encoding UTF8
if ($noiDung -match 'YOUR_WIFI' -and -not $ChiBuild) { Stop-Voi 'include\config.h chưa điền WiFi. Mở file, sửa CFG_WIFI_SSID và CFG_WIFI_PASS rồi chạy lại.' }
if ($noiDung -match 'CFG_EMERGENCY_UID\s+"00:00:00:00"') {
  Write-Host '[LƯU Ý] Chưa điền mã thẻ thật. Đèn vẫn chạy; quẹt từng thẻ vào RFID #1, ghi lại mã hiện ở dưới, điền vào config.h rồi nạp lại.' -ForegroundColor Yellow
}

# 3. Biên dịch và nạp
Write-Host "`nĐang biên dịch. Lần đầu phải tải bộ công cụ nên có thể mất nhiều phút." -ForegroundColor Cyan
& $pio run -e full
if ($LASTEXITCODE -ne 0) { Stop-Voi 'Biên dịch lỗi. Xem dòng "error" đầu tiên ở trên.' }
if ($ChiBuild) { Write-Host "`nBiên dịch thành công." -ForegroundColor Green; exit 0 }

$thamSo = @('run', '-e', 'full', '-t', 'upload')
if ($Cong) { $thamSo += @('--upload-port', $Cong) }
& $pio @thamSo
if ($LASTEXITCODE -ne 0) { Stop-Voi 'Nạp lỗi. Cắm cáp vào cổng chữ COM, đóng mọi Serial Monitor, thử cáp khác. Nếu vẫn lỗi: rút dây IO2 rồi nạp lại.' }

# 4. Xem mạch báo gì (Ctrl+C để thoát)
Write-Host "`nNạp xong. Đợi dòng [MQTT] Ket noi thanh cong!   Bấm Ctrl+C để thoát." -ForegroundColor Green
$xem = @('device', 'monitor', '-b', '115200')
if ($Cong) { $xem += @('-p', $Cong) }
& $pio @xem
