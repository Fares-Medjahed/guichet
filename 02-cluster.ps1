param([string]$Provider = 'virtualbox')
# Etape 1b : cree les 3 VM et le cluster. Relancable sans risque (ne supprime rien).
$root = $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force "$root\.tmp" | Out-Null
if ($Provider -eq 'virtualbox') { $env:VAGRANT_HOME = "$root\.vagrant.d" }
$env:TEMP = "$root\.tmp"; $env:TMP = "$root\.tmp"
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) { $env:Path += ';D:\HashiCorp\Vagrant\bin' }
if (-not $env:VBOX_MSI_INSTALL_PATH) { $env:VBOX_MSI_INSTALL_PATH = [Environment]::GetEnvironmentVariable('VBOX_MSI_INSTALL_PATH','Machine') }
Start-Transcript -Path "$root\cluster.log" -Append | Out-Null
function Check($msg) { if ($LASTEXITCODE -ne 0) { Write-Host "ECHEC : $msg" -ForegroundColor Red; Stop-Transcript; exit 1 } }

foreach ($vm in 'k8s-master','k8s-worker1','k8s-worker2') {
  vagrant up $vm --provider=$Provider --provision
  $essai = 1
  while ($LASTEXITCODE -ne 0 -and $essai -lt 4) {
    $essai++
    Write-Host "$vm n'a pas repondu, on le redemarre (essai $essai/4)..." -ForegroundColor Yellow
    vagrant reload $vm --provision
  }
  Check "vagrant up $vm"
}
vagrant upload master.sh /tmp/master.sh k8s-master; Check "upload master.sh"
vagrant ssh k8s-master -c "sudo bash /tmp/master.sh"; Check "kubeadm init / Flannel"

$out = vagrant ssh k8s-master -c "sudo kubeadm token create --print-join-command"
$join = ($out | Where-Object { $_ -match '^kubeadm join' } | Select-Object -First 1)
if (-not $join) { Write-Host "ECHEC : commande join introuvable" -ForegroundColor Red; Stop-Transcript; exit 1 }
$join = $join.Trim()
foreach ($w in 'k8s-worker1','k8s-worker2') {
  Stop-Transcript | Out-Null   # ne pas ecrire le token de join dans le log
  vagrant ssh $w -c "test -f /etc/kubernetes/kubelet.conf || sudo $join"
  $code = $LASTEXITCODE
  Start-Transcript -Path "$root\cluster.log" -Append | Out-Null
  if ($code -ne 0) { Write-Host "ECHEC : join $w" -ForegroundColor Red; Stop-Transcript; exit 1 }
}
vagrant ssh k8s-master -c "kubectl wait --for=condition=Ready nodes --all --timeout=240s; kubectl get nodes -o wide"
Stop-Transcript | Out-Null
