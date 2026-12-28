# Construit le fichier signé à envoyer sur le Play Store.
# La première fois, crée la clé d'envoi. Le mot de passe n'est ni affiché, ni enregistré.
param([string]$Dossier = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'RYZELFit'))
$ErrorActionPreference = 'Stop'

$studio = 'C:\Program Files\Android\Android Studio\jbr'
if (-not (Test-Path "$studio\bin\keytool.exe")) { throw "Android Studio est introuvable dans $studio." }
$env:JAVA_HOME = $studio
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
$keytool = "$studio\bin\keytool.exe"
New-Item -ItemType Directory -Force $Dossier | Out-Null
$cle = Join-Path $Dossier 'ryzelfit-upload.jks'
$nouvelle = -not (Test-Path $cle)

function Read-Secret([string]$Texte) {
  $s = Read-Host $Texte -AsSecureString
  [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}

# keytool et Gradle écrivent aussi des messages normaux sur la sortie d'erreur : seul le code de retour compte.
function Invoke-Outil([scriptblock]$Commande, [string]$Echec) {
  $ErrorActionPreference = 'Continue'
  & $Commande
  if ($LASTEXITCODE -ne 0) { throw $Echec }
}

try {
  if (-not $env:RYZELFIT_MDP) {
    if ($nouvelle) {
      Write-Host 'Choisis le mot de passe de la clé (8 caractères ou plus). Note-le dans un endroit sûr.'
      $env:RYZELFIT_MDP = Read-Secret 'Mot de passe'
      if ((Read-Secret 'Encore une fois') -cne $env:RYZELFIT_MDP) { throw 'Les deux mots de passe sont différents. Relance le script.' }
    } else { $env:RYZELFIT_MDP = Read-Secret 'Mot de passe de la clé' }
  }
  if ($env:RYZELFIT_MDP.Length -lt 8) { throw 'Le mot de passe doit faire au moins 8 caractères.' }
  $env:RYZELFIT_CLE = $cle

  if ($nouvelle) {
    Invoke-Outil { & $keytool -genkeypair -keystore $cle -storetype PKCS12 -alias ryzelfit -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=RYZELFit' -storepass:env RYZELFIT_MDP } "La clé n'a pas pu être créée."
  }
  $infos = Invoke-Outil { & $keytool -list -v -keystore $cle -alias ryzelfit -storepass:env RYZELFIT_MDP } 'Mot de passe refusé.'

  Push-Location $PSScriptRoot
  try { Invoke-Outil { & .\gradlew.bat --no-daemon --console=plain bundleRelease assembleRelease | Out-Host } 'La construction a échoué.' }
  finally { Pop-Location }

  $version = (Select-String -Path "$PSScriptRoot\app\build.gradle" -Pattern 'versionName "(.+?)"').Matches[0].Groups[1].Value
  Copy-Item "$PSScriptRoot\app\build\outputs\bundle\release\app-release.aab" "$Dossier\RYZELFit-$version.aab" -Force
  Copy-Item "$PSScriptRoot\app\build\outputs\apk\release\app-release.apk" "$Dossier\RYZELFit-$version.apk" -Force
  Write-Host "`nTerminé. Pour le Play Store : $Dossier\RYZELFit-$version.aab"
  Write-Host "Empreinte de ta clé d'envoi, à communiquer (elle est publique) :"
  Write-Host (($infos | Select-String 'SHA256:\s*([0-9A-F:]{95})').Matches[0].Groups[1].Value)
  if ($nouvelle) { Write-Host "`nGarde une copie de $cle ailleurs que sur ce PC, avec son mot de passe." }
} finally { Remove-Item Env:RYZELFIT_MDP, Env:RYZELFIT_CLE -ErrorAction SilentlyContinue }
