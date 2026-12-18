# Active Stripe test en LOCAL (docker compose). La clé ne quitte pas ton PC et n'est stockée dans aucun fichier versionné.
$root = $PSScriptRoot; Set-Location $root
$env:VAGRANT_HOME = "$root\.vagrant.d"; $env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
function Run($c){ & cmd /c "$c"; if ($LASTEXITCODE -ne 0){ Write-Host "ECHEC: $c" -ForegroundColor Red; Remove-Item "$root\.tmp\stripe.txt" -Force -EA 0; exit 1 } }
Write-Host "===== Activer Stripe (TEST) en local =====" -ForegroundColor Cyan
$sec = Read-Host "Cle Stripe TEST (sk_test_...)" -AsSecureString
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)
[IO.File]::WriteAllText("$root\.tmp\stripe.txt", $k); $k = $null
Run 'vagrant up k8s-worker1 --provider=virtualbox'
Run 'vagrant upload app\set-stripe-local.sh /home/vagrant/set-stripe-local.sh k8s-worker1'
Run 'vagrant upload .tmp\stripe.txt /tmp/stripe.txt k8s-worker1'
Remove-Item "$root\.tmp\stripe.txt" -Force -EA 0
Run 'vagrant ssh k8s-worker1 -c "sudo bash /home/vagrant/set-stripe-local.sh"'
Write-Host "Termine. Paie sur http://192.168.56.11:3000 : la carte 'acceptee' cree un vrai paiement Stripe test." -ForegroundColor Green
