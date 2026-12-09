# Export ฐานข้อมูล dev เป็นไฟล์ SQL (schema + data) ไว้ใช้นำเข้า dev/prod ครั้งถัดไป
# ใช้: powershell -File scripts/db-export.ps1   (อ่าน DATABASE_URL จาก .env)
# ผลลัพธ์: backups/fiberdata-<วันที่>-<migration ล่าสุด>.sql  — ไฟล์นี้มีข้อมูลลูกค้าจริง ห้าม commit ลง branch ที่ push ขึ้น GitHub public
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$line = Get-Content (Join-Path $root ".env") | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
if (-not $line) { throw "ไม่พบ DATABASE_URL ใน .env" }
$url = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim('"', "'")
if ($url -notmatch '^postgres(ql)?://([^:]+):([^@]*)@([^:/]+):?(\d*)/([^?]+)') { throw "DATABASE_URL รูปแบบไม่ถูกต้อง" }
$env:PGPASSWORD = [uri]::UnescapeDataString($Matches[3])
$dbUser = [uri]::UnescapeDataString($Matches[2]); $dbHost = $Matches[4]; $dbPort = if ($Matches[5]) { $Matches[5] } else { "5432" }; $dbName = $Matches[6]
$mig = (Get-ChildItem (Join-Path $root "prisma/migrations") -Directory | Sort-Object Name | Select-Object -Last 1).Name
$dir = Join-Path $root "backups"; New-Item -ItemType Directory -Force $dir | Out-Null
$out = Join-Path $dir ("fiberdata-{0}-{1}.sql" -f (Get-Date -Format "yyyy-MM-dd"), $mig)
$pgDump = (Get-Command pg_dump -ErrorAction SilentlyContinue).Source
if (-not $pgDump) { $pgDump = Join-Path $env:LOCALAPPDATA "Programs\pgsql\bin\pg_dump.exe" }
& $pgDump -h $dbHost -p $dbPort -U $dbUser -d $dbName --no-owner --no-privileges --encoding=UTF8 -f $out
if ($LASTEXITCODE -ne 0) { throw "pg_dump ล้มเหลว ($LASTEXITCODE)" }
Remove-Item Env:PGPASSWORD
"{0}  {1:N0} KB  migration {2}" -f $out, ((Get-Item $out).Length / 1KB), $mig
