# Étape 4 à 9 : build+push GHCR, secrets, déploiement Kubernetes, monitoring. Le token reste sur ton PC.
$root = $PSScriptRoot; Set-Location $root
$env:VAGRANT_HOME = "$root\.vagrant.d"; $env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
"" | Out-File "$root\deploy.log"
function Run($c){ & cmd /c "$c 2>&1" | ForEach-Object { Write-Host $_; Add-Content "$root\deploy.log" $_ }
  if ($LASTEXITCODE -ne 0){ Write-Host "ECHEC. Ecris 'fini' a Claude, il lira deploy.log" -ForegroundColor Red; Remove-Item "$root\.tmp\ghcr.txt" -Force -EA 0; exit 1 } }

Write-Host "===== Deploiement de Guichet sur Kubernetes =====" -ForegroundColor Cyan
$email = Read-Host "Ton email (pour le secret, peu importe lequel)"
$sec   = Read-Host "Token GitHub classic (repo + write:packages + read:packages)" -AsSecureString
$bstr  = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$tok   = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
try { $me = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers @{ Authorization = "Bearer $tok"; 'User-Agent' = 'guichet' }; $user = $me.login }
catch { Write-Host "Token refuse par GitHub : verifie qu'il est copie en entier et valide." -ForegroundColor Red; exit 1 }
Write-Host "Compte GitHub detecte : $user" -ForegroundColor Green
$tf = "$root\.tmp\ghcr.txt"; [IO.File]::WriteAllText($tf, $tok); $tok = $null

foreach ($vm in 'k8s-master','k8s-worker1','k8s-worker2') { Run "vagrant up $vm --provider=virtualbox" }
Run 'tar -cf .tmp\app.tar -C app .'
Run 'vagrant upload .tmp\app.tar /home/vagrant/app.tar k8s-worker1'
Run 'vagrant ssh k8s-worker1 -c "mkdir -p /home/vagrant/app && tar -xf /home/vagrant/app.tar -C /home/vagrant/app"'
Run 'tar -cf .tmp\k8s.tar -C app\k8s .'
Run 'vagrant upload .tmp\k8s.tar /home/vagrant/k8s.tar k8s-master'
Run 'vagrant ssh k8s-master -c "mkdir -p /home/vagrant/k8s && tar -xf /home/vagrant/k8s.tar -C /home/vagrant/k8s"'
Run 'vagrant upload app\ghcr-build-push.sh /home/vagrant/ghcr-build-push.sh k8s-worker1'
Run 'vagrant upload app\deploy.sh /home/vagrant/deploy.sh k8s-master'
Run 'vagrant upload .tmp\ghcr.txt /tmp/ghcr.txt k8s-worker1'
Run 'vagrant upload .tmp\ghcr.txt /tmp/ghcr.txt k8s-master'
Remove-Item $tf -Force -EA 0   # le token ne reste pas sur Windows

Write-Host "===== Build + push des images vers GHCR (long la 1re fois) =====" -ForegroundColor Cyan
Run "vagrant ssh k8s-worker1 -c `"sudo bash /home/vagrant/ghcr-build-push.sh $user`""
Write-Host "===== Deploiement + monitoring =====" -ForegroundColor Cyan
Run "vagrant ssh k8s-master -c `"sudo bash /home/vagrant/deploy.sh $user $email`""
Write-Host "Termine. Ecris 'fini' a Claude." -ForegroundColor Green
