param([string]$Serial,[string]$Sdk=$env:ANDROID_HOME,[string]$BuildTools,[string]$AndroidJar,[string]$Adb)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$src=$PSScriptRoot
if(!$BuildTools){$BuildTools=Join-Path $Sdk 'build-tools/35.0.0'}
if(!$AndroidJar){$AndroidJar=Join-Path $Sdk 'platforms/android-35/android.jar'}
if(!$Adb){$Adb=Join-Path $Sdk 'platform-tools/adb.exe'}
$bt=$BuildTools
$jar=$AndroidJar
$homeDir=Join-Path $env:LOCALAPPDATA 'PadBridge'
New-Item -ItemType Directory -Force $homeDir | Out-Null
Set-Location $homeDir
New-Item -ItemType Directory -Force classes,dex | Out-Null
$key=if(Test-Path key.txt){(Get-Content key.txt -Raw).Trim()}else{[guid]::NewGuid().ToString('N')}
Set-Content key.txt $key -Encoding ascii
. "$src/android-key.ps1"
if(!(Test-Path Trusted.java)){'package dev.padbridge.client; final class Trusted {static final String[] AP={};}'|Set-Content Trusted.java}
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$bt\core-lambda-stubs.jar" -d classes Trusted.java "$src\Recovery.java" "$src\ControlBar.java" "$src\Lab.java" "$src\Transport.java" Key.java
jar cf compiled.jar -C classes .
& "$bt\d8.bat" --min-api 28 --lib $jar --output dex compiled.jar
New-Item -ItemType Directory -Force ui | Out-Null
Copy-Item "$src\ui\vendor\*" -Destination ui -Force
Get-ChildItem "$src\ui" -File | Copy-Item -Destination ui -Force
$svg=Get-Content "$src/mark.svg" -Raw
$page=Get-Content .\ui\index.html -Raw
$page.Replace('__MARK__',$svg) | Set-Content .\ui\index.html -Encoding utf8NoBOM
Copy-Item "$src\res" .\ -Recurse -Force
$vector=(Get-Content res\drawable\blossom.xml -Raw).Replace('__PATH__',([xml]$svg).svg.path.d)
$vector | Set-Content res\drawable\blossom.xml
$vector.Replace('#101114','#FFFFFF') | Set-Content res\drawable\intro.xml
& "$bt\aapt2.exe" compile --dir res -o pad-res.zip
& "$bt\aapt2.exe" link -I $jar -A ui --manifest "$src\AndroidManifest.xml" -o raw.apk pad-res.zip

jar uf raw.apk -C dex classes.dex
& "$bt\zipalign.exe" -f 4 raw.apk aligned.apk
if(!(Test-Path signing.txt)){[guid]::NewGuid().ToString('N') | Set-Content signing.txt -Encoding ascii}
if(!(Test-Path private.jks)){keytool -genkeypair -keystore private.jks -storepass:file signing.txt -keypass:file signing.txt -alias padbridge -keyalg RSA -validity 3650 -dname 'CN=PadBridge Local'}
& "$bt\apksigner.bat" sign --ks private.jks --ks-pass file:signing.txt --out lab.apk aligned.apk
& "$bt\apksigner.bat" verify lab.apk
if($Serial){
 if($Serial -notmatch '^[A-Za-z0-9._-]+$'){throw 'USB serial required'}
 & $Adb -s $Serial install -r lab.apk
 & $Adb -s $Serial reverse tcp:19763 tcp:19763
 Set-Content paired-serial $Serial -Encoding ascii
}
Write-Host "Private APK: $homeDir/lab.apk"
