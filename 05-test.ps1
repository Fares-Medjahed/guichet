param([string]$Provider = 'virtualbox')
# Etape 3 : envoie le code dans k8s-worker1 et lance le test docker compose.
$root = $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
if ($Provider -eq 'virtualbox') { $env:VAGRANT_HOME = "$root\.vagrant.d" }
$env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
$log = "$root\test.log"
"Debut $(Get-Date)" | Out-File $log -Encoding utf8
function Run($cmd) {
  # la sortie s'affiche ET va dans test.log
  & cmd /c "$cmd 2>&1" | ForEach-Object { Write-Host $_; Add-Content $log $_ }
  if ($LASTEXITCODE -ne 0) { Write-Host "ECHEC. Ecris 'fini' a Claude, il lira test.log" -ForegroundColor Red; exit 1 }
}
foreach ($vm in 'k8s-master','k8s-worker1','k8s-worker2') { Run "vagrant up $vm --provider=$Provider" }
Run 'tar -cf .tmp\app.tar -C app .'
Run 'vagrant upload .tmp\app.tar /home/vagrant/app.tar k8s-worker1'
Run 'vagrant ssh k8s-worker1 -c "mkdir -p /home/vagrant/app && tar -xf /home/vagrant/app.tar -C /home/vagrant/app"'
Run 'vagrant upload test-vm.sh /home/vagrant/test-vm.sh k8s-worker1'
Run 'vagrant ssh k8s-worker1 -c "sudo bash /home/vagrant/test-vm.sh"'
