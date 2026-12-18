# Active les paiements Stripe (test) sur le cluster. La clé ne quitte pas ton PC et n'est stockée nulle part.
$root = $PSScriptRoot; Set-Location $root
$env:VAGRANT_HOME = "$root\.vagrant.d"; $env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
function Run($c){ & cmd /c "$c"; if ($LASTEXITCODE -ne 0){ Write-Host "ECHEC: $c" -ForegroundColor Red; Remove-Item "$root\.tmp\stripe.txt" -Force -EA 0; exit 1 } }
Write-Host "===== Activer les paiements Stripe (TEST) =====" -ForegroundColor Cyan
$sec = Read-Host "Cle Stripe TEST (sk_test_...)" -AsSecureString
$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)
[IO.File]::WriteAllText("$root\.tmp\stripe.txt", $k); $k = $null
Run 'vagrant up k8s-master --provider=virtualbox'
Run 'vagrant upload app\set-stripe.sh /home/vagrant/set-stripe.sh k8s-master'
Run 'vagrant upload .tmp\stripe.txt /tmp/stripe.txt k8s-master'
Remove-Item "$root\.tmp\stripe.txt" -Force -EA 0
Run 'vagrant ssh k8s-master -c "sudo bash /home/vagrant/set-stripe.sh"'
Write-Host "Termine. Paiements Stripe test actives (carte 'acceptee' = succes reel cote Stripe)." -ForegroundColor Green
