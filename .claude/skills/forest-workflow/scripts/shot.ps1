# 用無頭 Chrome 截圖，並印出 console 錯誤（需先開 serve.js）
# 例：.\shot.ps1 -Page "" -Query "?shot" -Out "$env:TEMP\day.png"
#     .\shot.ps1 -Page "m5-habitat/" -Query "?night" -Out "$env:TEMP\night.png"
param(
  [string]$Page = "",
  [string]$Query = "",
  [string]$Out = "$env:TEMP\forest-shot.png",
  [int]$Budget = 8000,
  [string]$Size = "1280,800"
)
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$profile = Join-Path $env:TEMP "forest-shot-profile"
$log = Join-Path $env:TEMP "forest-shot-log.txt"
$url = "http://127.0.0.1:8765/$Page$Query"
$args = @("--headless=new", "--user-data-dir=$profile", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  "--window-size=$Size", "--virtual-time-budget=$Budget", "--enable-logging=stderr", "--v=0", "--screenshot=$Out", "`"$url`"")
Start-Process -FilePath $chrome -ArgumentList $args -Wait -NoNewWindow -RedirectStandardError $log
Get-Content $log | Select-String -Pattern "Uncaught|TypeError|ReferenceError|404|CONSOLE.*(RES|FC|DRY)" | Select-Object -First 20 | ForEach-Object { $_.Line }
"screenshot: $Out"
