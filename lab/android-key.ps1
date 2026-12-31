$relay=if(Test-Path 'relay.json'){(Get-Content 'relay.json' -Raw|ConvertFrom-Json).endpoint}else{''}
if($relay -and $relay -notmatch '^https://[A-Za-z0-9.-]+/[_A-Za-z0-9/-]+$'){throw 'Invalid endpoint'}
Set-Content Key.java ('package dev.padbridge.client; class Key {static final String VALUE="'+$key+'"; static final String RELAY="'+$relay+'";}') -Encoding ascii
