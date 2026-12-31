$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:PAD_USB_SERIAL=(Get-Content (Join-Path $env:LOCALAPPDATA 'PadBridge/paired-serial') -Raw).Trim()
node lab/server.mjs
