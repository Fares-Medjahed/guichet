# Desactive l'hyperviseur Windows pour que VirtualBox utilise AMD-V. Annulable avec 4-REACTIVER-HYPERV.bat
$log = "$PSScriptRoot\hyperv.log"
function Say($t, $c = 'White') { Write-Host $t -ForegroundColor $c; Add-Content $log "$(Get-Date -Format s)  $t" }
try {
  $vol = Get-CimInstance -Namespace 'root/CIMV2/Security/MicrosoftVolumeEncryption' -ClassName Win32_EncryptableVolume -ErrorAction Stop | Where-Object DriveLetter -eq 'C:'
  $st = if ($vol) { (Invoke-CimMethod -InputObject $vol -MethodName GetProtectionStatus -ErrorAction Stop).ProtectionStatus } else { 0 }
} catch {
  Say "ARRET : impossible de verifier le chiffrement de C: ($($_.Exception.Message)). Rien n'a ete modifie." Red; exit
}
if ($st -ne 0) { Say "ARRET : C: est chiffre (BitLocker, statut $st). Rien n'a ete modifie. Dis-le a Claude." Red; exit }
Say "OK : C: n'est pas protege par BitLocker" Green
bcdedit /set hypervisorlaunchtype off
if ($LASTEXITCODE -ne 0) { Say "ECHEC : bcdedit a refuse. Dis-le a Claude." Red; exit }
Say "C'est fait. REDEMARRE le PC (Demarrer > Redemarrer)." Cyan
