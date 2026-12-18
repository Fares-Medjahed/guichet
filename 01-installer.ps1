# Etape 1a : installe VirtualBox et Vagrant sur D:. A lancer en PowerShell administrateur. Relancable.
$root = $PSScriptRoot
New-Item -ItemType Directory -Force "$root\.vagrant.d", "$root\.tmp", "$root\.vbox" | Out-Null
[Environment]::SetEnvironmentVariable('VAGRANT_HOME', "$root\.vagrant.d", 'User')
$env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"

function Find-VBox {
  $dirs = @([Environment]::GetEnvironmentVariable('VBOX_MSI_INSTALL_PATH','Machine'), 'D:\VirtualBox', "$env:ProgramFiles\Oracle\VirtualBox") | Where-Object { $_ }
  foreach ($d in $dirs) { $p = Join-Path $d 'VBoxManage.exe'; if (Test-Path $p) { return $p } }
}
function Find-Vagrant {
  $c = (Get-Command vagrant -ErrorAction SilentlyContinue).Source
  if ($c) { return $c }
  if (Test-Path 'D:\HashiCorp\Vagrant\bin\vagrant.exe') { return 'D:\HashiCorp\Vagrant\bin\vagrant.exe' }
}

$reboot = $false
if (-not (Find-VBox)) {
  Write-Host "Installation de VirtualBox..." -ForegroundColor Yellow
  winget install --id Oracle.VirtualBox -e --location 'D:\VirtualBox' --accept-source-agreements
  if (-not (Find-VBox)) { Write-Host "ECHEC : VirtualBox non installe. Envoie-moi une capture." -ForegroundColor Red; exit 1 }
}
$vbox = Find-VBox
& $vbox setproperty machinefolder "$root\.vbox"
Write-Host "OK : VirtualBox $(& $vbox --version) (VM stockees sur D:)" -ForegroundColor Green

if (-not (Find-Vagrant)) {
  Write-Host "Installation de Vagrant..." -ForegroundColor Yellow
  winget install --id Hashicorp.Vagrant -e --location 'D:\HashiCorp\Vagrant' --accept-source-agreements
  if (-not (Find-Vagrant)) { Write-Host "Vagrant introuvable. REDEMARRE le PC et relance ce script." -ForegroundColor Yellow; exit }
  $reboot = $true
}
Write-Host "OK : Vagrant installe" -ForegroundColor Green
if ($reboot) { Write-Host "Tout est installe. REDEMARRE le PC, puis dis-le a Claude." -ForegroundColor Cyan }
else { Write-Host "Tout est pret. Etape suivante : 02-cluster.ps1" -ForegroundColor Cyan }
