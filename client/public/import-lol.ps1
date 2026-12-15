# Importe tes skins depuis le client League of Legends (lance et connecte) vers le site LoL Skin Manager.
# Rien a installer : PowerShell est deja dans Windows. Le script lit ton inventaire sur TON PC (127.0.0.1),
# puis ouvre le site avec un lien "#import=..." : la partie apres le # n'est jamais envoyee a un serveur.
# Usage :  irm https://franck-rigault.github.io/Lol-skin-nanager/import-lol.ps1 | iex
param([string]$Site = 'https://franck-rigault.github.io/Lol-skin-nanager/')
$ErrorActionPreference = 'Stop'

function Stop-Script($msg) { Write-Host "X $msg" -ForegroundColor Red; return }

# 1. Retrouver le client (lockfile, sinon ligne de commande du processus)
$port = $null; $pass = $null
foreach ($f in @('C:\Riot Games\League of Legends\lockfile', 'D:\Riot Games\League of Legends\lockfile')) {
  if (Test-Path $f) {
    $p = (Get-Content $f -Raw).Trim().Split(':')
    if ($p.Count -ge 5) { $port = $p[2]; $pass = $p[3]; break }
  }
}
if (-not $port) {
  try {
    $cmd = (Get-CimInstance Win32_Process -Filter "Name='LeagueClientUx.exe'").CommandLine
    if ($cmd -match '--app-port=(\d+)') { $port = $Matches[1] }
    if ($cmd -match '--remoting-auth-token=([\w-]+)') { $pass = $Matches[1] }
  } catch { }
}
if (-not $port -or -not $pass) { Stop-Script "Client LoL introuvable. Lance League of Legends et connecte-toi, puis relance."; return }
Write-Host "- Client LoL trouve (port $port)"

# 2. Appels vers le client local uniquement (certificat auto-signe accepte pour 127.0.0.1 seulement)
$extra = @{}
if ($PSVersionTable.PSVersion.Major -ge 6) { $extra['SkipCertificateCheck'] = $true }
else {
  Add-Type @"
using System.Net;
public static class LocalOnlyCerts {
  public static void Enable() {
    ServicePointManager.ServerCertificateValidationCallback = (s, c, ch, e) => {
      var r = s as HttpWebRequest; return r != null && r.RequestUri.Host == "127.0.0.1";
    };
  }
}
"@
  [LocalOnlyCerts]::Enable()
}
$auth = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("riot:$pass"))
# Decodage UTF-8 explicite : sinon PowerShell 5.1 abime les accents des pseudos
function Get-Lcu($path) {
  $r = Invoke-WebRequest -UseBasicParsing -Uri "https://127.0.0.1:$port$path" -Headers @{ Authorization = $auth } @extra
  [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
}

try { $me = Get-Lcu '/lol-summoner/v1/current-summoner' } catch { Stop-Script "Le client ne repond pas : est-il bien connecte a ton compte ? ($($_.Exception.Message))"; return }
$name = $me.gameName; $tag = $me.tagLine
if (-not $name -and $me.displayName) { $name = ($me.displayName -split '#')[0]; $tag = ($me.displayName -split '#')[1] }
if (-not $name -or -not $tag) { Stop-Script "Impossible de lire ton Riot ID depuis le client."; return }
Write-Host "- Compte connecte : $name#$tag"

$region = ''
try { $region = ([string](Get-Lcu '/riotclient/region-locale').region).ToLower() } catch { }

# 3. Inventaire de skins (possedes uniquement, pas les locations)
$items = Get-Lcu '/lol-inventory/v2/inventory/CHAMPION_SKIN'

# L'inventaire du client contient aussi des elements qui ne sont pas des skins du catalogue (skins de base, etc.) :
# on ne garde que les identifiants connus du site, sinon le lien devient enorme et Windows refuse de l'ouvrir.
$known = $null
try {
  $cat = (Invoke-WebRequest -UseBasicParsing -Uri ($Site.Split('#')[0] + 'catalog.json')).Content
  $known = New-Object 'System.Collections.Generic.HashSet[int]'
  foreach ($m in [regex]::Matches($cat, '"id":(\d+),"championId"')) { [void]$known.Add([int]$m.Groups[1].Value) }
  if ($known.Count -lt 100) { $known = $null }
} catch { }
if (-not $known) { Write-Host '! Catalogue du site illisible : aucun filtrage (le lien risque d''etre tres long).' -ForegroundColor Yellow }

$pairs = @()
foreach ($it in $items) {
  if ($null -eq $it.itemId) { continue }
  if ($known -and -not $known.Contains([int]$it.itemId)) { continue }
  if ($it.owned -eq $false -or $it.rental -eq $true -or $it.ownershipType -eq 'RENTAL') { continue }
  $d = ''
  $raw = [string]$it.purchaseDate
  if ($raw -match '^(\d{4})(\d{2})(\d{2})T') { $d = "$($Matches[1])-$($Matches[2])-$($Matches[3])" }
  elseif ($raw -match '^(\d{4}-\d{2}-\d{2})') { $d = $Matches[1] }
  $pairs += ('[{0},"{1}"]' -f [int]$it.itemId, $d)
}
Write-Host "- $($pairs.Count) skin(s) possede(s) selon le client"

# 4. Lien vers le site (base64url du JSON)
$esc = { param($s) ([string]$s).Replace('\', '\\').Replace('"', '\"') }
$json = '{"n":"' + (& $esc $name) + '","t":"' + (& $esc $tag) + '","r":"' + (& $esc $region) + '","s":[' + ($pairs -join ',') + ']}'
$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
$link = $Site.Split('#')[0] + '#import=' + $b64
try { Set-Clipboard -Value $link } catch { }
# Au-dela de quelques milliers de caracteres, Windows peut refuser d'ouvrir le lien : on bascule sur le presse-papiers.
$opened = $false
if ($link.Length -lt 8000) {
  try { Start-Process $link; $opened = $true } catch { }
}
if ($opened) {
  Write-Host "OK Ouverture du site... (le lien est aussi dans ton presse-papiers)" -ForegroundColor Green
} else {
  try { Start-Process ($Site.Split('#')[0]) } catch { }
  Write-Host "OK Lien copie dans ton presse-papiers ($($link.Length) caracteres)." -ForegroundColor Green
  Write-Host "  Dans le site ouvert : clique dans la barre d'adresse, remplace tout par le lien (Ctrl+V) puis Entree." -ForegroundColor Green
}
