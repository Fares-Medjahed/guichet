# Met le projet sur GitHub (depot public "guichet"). Le token reste sur ton PC (saisie masquee) et est supprime apres.
$root = $PSScriptRoot; Set-Location $root
$env:VAGRANT_HOME = "$root\.vagrant.d"; $env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
"" | Out-File "$root\github.log"
function Run($c){ & cmd /c "$c 2>&1" | ForEach-Object { Write-Host $_; Add-Content "$root\github.log" $_ }
  if ($LASTEXITCODE -ne 0){ Write-Host "ECHEC. Ecris 'fini' a Claude, il lira github.log" -ForegroundColor Red; Remove-Item "$root\.tmp\ghcr.txt" -Force -EA 0; exit 1 } }
Write-Host "===== Guichet -> GitHub =====" -ForegroundColor Cyan
Write-Host "Token : https://github.com/settings/tokens/new?scopes=repo,write:packages,read:packages&description=Guichet" 
$sec  = Read-Host "Token GitHub classic (repo + write:packages + read:packages)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$tok  = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
try { $me = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers @{ Authorization = "Bearer $tok"; 'User-Agent' = 'guichet' }; $user = $me.login }
catch { Write-Host "Token refuse par GitHub : verifie qu'il est copie en entier et valide." -ForegroundColor Red; exit 1 }
Write-Host "Compte GitHub detecte : $user" -ForegroundColor Green
$tf = "$root\.tmp\ghcr.txt"; [IO.File]::WriteAllText($tf, $tok); $tok = $null
Run 'vagrant up k8s-worker1 --provider=virtualbox'
Run 'tar -cf .tmp\proj.tar --exclude=.vagrant --exclude=.vagrant.d --exclude=.vbox --exclude=.tmp --exclude=*.log --exclude=*.tar --exclude=node_modules --exclude=.next --exclude=target --exclude=.env .'
Run 'vagrant upload .tmp\proj.tar /home/vagrant/proj.tar k8s-worker1'
Run 'vagrant ssh k8s-worker1 -c "sudo rm -rf /home/vagrant/projet && mkdir -p /home/vagrant/projet && tar -xf /home/vagrant/proj.tar -C /home/vagrant/projet"'
Run 'vagrant upload .tmp\ghcr.txt /tmp/ghcr.txt k8s-worker1'
Remove-Item $tf -Force -EA 0
Run 'vagrant upload app\github-push.sh /home/vagrant/github-push.sh k8s-worker1'
Run "vagrant ssh k8s-worker1 -c `"sudo bash /home/vagrant/github-push.sh $user`""
Write-Host "Termine : https://github.com/$user/guichet" -ForegroundColor Green
