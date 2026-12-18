#!/bin/bash
cd "$(dirname "$0")" || exit 1
export VAGRANT_HOME="$PWD/.vagrant.d"
set -o pipefail
for vm in k8s-master k8s-worker1 k8s-worker2; do vagrant up "$vm" --provider=virtualbox >/dev/null; done
tar -cf app.tar -C app .
vagrant upload app.tar /home/vagrant/app.tar k8s-worker1
vagrant ssh k8s-worker1 -c "mkdir -p /home/vagrant/app && tar -xf /home/vagrant/app.tar -C /home/vagrant/app"
vagrant upload test-vm.sh /home/vagrant/test-vm.sh k8s-worker1
vagrant ssh k8s-worker1 -c "sudo bash /home/vagrant/test-vm.sh"
echo; read -n1 -s -p "Terminé. Appuie sur une touche..."
