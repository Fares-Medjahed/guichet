#!/bin/bash
cd "$(dirname "$0")" || exit 1
echo "===== Prérequis Mac (VirtualBox + Vagrant) ====="
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew n'est pas installé. Installe-le depuis https://brew.sh puis relance."; read -n1 -s; exit 1
fi
command -v VBoxManage >/dev/null 2>&1 || { echo "Installation de VirtualBox..."; brew install --cask virtualbox; }
command -v vagrant   >/dev/null 2>&1 || { echo "Installation de Vagrant...";    brew install --cask vagrant; }
if command -v VBoxManage >/dev/null 2>&1 && command -v vagrant >/dev/null 2>&1; then
  echo "OK : $(vagrant --version) / VirtualBox $(VBoxManage --version)"
  echo "Étape suivante : 2-creer-les-vm.command"
else
  echo "ÉCHEC : VirtualBox ou Vagrant manquant. Sous macOS, autorise l'extension Oracle dans Réglages Système > Confidentialité et sécurité, puis relance."
fi
echo; read -n1 -s -p "Appuie sur une touche pour fermer..."
