$pc=if(Test-Path 'near.json'){(Get-Content 'near.json' -Raw|ConvertFrom-Json).computer}else{''}
if($pc -and $pc -notmatch '^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$'){throw 'Invalid computer address'}
$relay=if(Test-Path 'relay.json'){(Get-Content 'relay.json' -Raw|ConvertFrom-Json).endpoint}else{''}
if($relay -and $relay -notmatch '^https://[A-Za-z0-9.-]+/[_A-Za-z0-9/-]+$'){throw 'Invalid endpoint'}
Set-Content Key.java ('package dev.padbridge.client; class Key {static final String PC="'+$pc+'";static final String VALUE="'+$key+'"; static final String RELAY="'+$relay+'";}') -Encoding ascii
