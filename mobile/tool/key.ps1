# Makes the key that signs the Android app. Run it once, on your own computer, in your own terminal:
#   powershell -ExecutionPolicy Bypass -File tool\key.ps1
# The key goes into a folder outside the project. Nothing is sent anywhere, and git ignores android/key.properties.
param([string]$Folder = "$HOME\enclave-key")
$ErrorActionPreference = 'Stop'
$android = Join-Path (Split-Path $PSScriptRoot) 'android'
$props = Join-Path $android 'key.properties'
$store = Join-Path $Folder 'enclave.jks'
# A second key would lock everyone out of updates, so an old one is never replaced.
foreach ($f in $store, $props) { if (Test-Path $f) { Write-Host "There is already a key: $f. Nothing was changed."; exit 1 } }
$keytool = @("$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe", "$env:JAVA_HOME\bin\keytool.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $keytool) { Write-Host 'keytool was not found. Install Android Studio first.'; exit 1 }

function Read-Plain([string]$Ask) { (New-Object System.Net.NetworkCredential('', (Read-Host $Ask -AsSecureString))).Password }
Write-Host 'Choose a password for the key: 12 or more letters and digits, no spaces. You will not see it while you type.'
$one = Read-Plain 'Password'
if ($one -notmatch '^[A-Za-z0-9_.!@-]{12,}$') { Write-Host 'Use 12 or more letters and digits. These signs are also fine: _ . ! @ -'; exit 1 }
if ($one -cne (Read-Plain 'The same password again')) { Write-Host 'The two passwords are not the same. Start again.'; exit 1 }

New-Item -ItemType Directory -Force $Folder | Out-Null
$env:ENCLAVE_KEY_PASSWORD = $one
$ErrorActionPreference = 'Continue' # keytool also writes its ordinary messages to the error stream
try { & $keytool -genkeypair -keystore $store -storetype PKCS12 -storepass:env ENCLAVE_KEY_PASSWORD -alias enclave -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=Enclave' }
finally { Remove-Item Env:ENCLAVE_KEY_PASSWORD }
if (-not (Test-Path $store)) { Write-Host 'The key was not made.'; exit 1 }
[IO.File]::WriteAllText($props, "storeFile=$($store.Replace('\', '/'))`nstorePassword=$one`nkeyAlias=enclave`nkeyPassword=$one`n")
# Only your own Windows account may read them.
foreach ($f in $Folder, $props) { & icacls $f /inheritance:r /grant:r "$($env:USERNAME):$(if ($f -eq $Folder) { '(OI)(CI)' })F" | Out-Null }

Write-Host ''
Write-Host "Done. The key is here: $store"
Write-Host 'Now copy that file to a USB stick, and keep the password in another safe place.'
Write-Host 'Without both of them, nobody can ever update the app on people''s phones. Never send either to anyone.'
