# Mở web giám sát. Cách dùng: bấm đúp 2_mo_web_mach_that.bat hoặc 3_mo_web_gia_lap.bat
param([ValidateSet('real', 'start')][string]$CheDo = 'real')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Join-Path (Split-Path $PSScriptRoot -Parent) 'webapp')

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node -or [int]((node -v) -replace '^v(\d+).*', '$1') -lt 24) {
  Write-Host '[DỪNG] Cần Node.js 24 trở lên: https://nodejs.org' -ForegroundColor Red; exit 1
}
if (-not (Test-Path 'node_modules')) { npm.cmd ci; if ($LASTEXITCODE -ne 0) { exit 1 } }

$cong = 3000
if ($CheDo -eq 'real') {
  $cong = 3002
  # Topic trên web phải trùng topic trong firmware
  $tepEnv = Get-Content 'mach_that.env' -Raw -Encoding UTF8
  $cauHinh = '..\include\config.h'
  if (Test-Path $cauHinh) {
    $mach = [regex]::Match((Get-Content $cauHinh -Raw -Encoding UTF8), 'CFG_MQTT_BASE_TOPIC\s+"([^"]+)"').Groups[1].Value
    $web = [regex]::Match($tepEnv, '(?m)^MQTT_BASE_TOPIC=(\S+)').Groups[1].Value
    if ($mach -ne $web) { Write-Host "[DỪNG] Topic không khớp: config.h là '$mach', mach_that.env là '$web'. Sửa cho giống nhau." -ForegroundColor Red; exit 1 }
  }
}
if (Get-NetTCPConnection -State Listen -LocalPort $cong -LocalAddress 127.0.0.1, 0.0.0.0 -ErrorAction SilentlyContinue) {
  Write-Host "[DỪNG] Cổng $cong đang được dùng, có thể web đã mở từ trước. Tắt cửa sổ đang chạy web cũ (Ctrl+C) rồi chạy lại." -ForegroundColor Red; exit 1
}
Write-Host "Mở trình duyệt tại http://127.0.0.1:$cong/#demo   (Ctrl+C để tắt)" -ForegroundColor Green
npm.cmd run $CheDo
