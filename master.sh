#!/usr/bin/env bash
set -euo pipefail
if [ ! -f /etc/kubernetes/admin.conf ]; then
  kubeadm init --apiserver-advertise-address=192.168.56.10 --pod-network-cidr=10.244.0.0/16
fi
install -d -o vagrant -g vagrant /home/vagrant/.kube
install -o vagrant -g vagrant -m 600 /etc/kubernetes/admin.conf /home/vagrant/.kube/config
export KUBECONFIG=/etc/kubernetes/admin.conf
curl -fsSL -o /tmp/flannel.yml https://github.com/flannel-io/flannel/releases/download/v0.26.7/kube-flannel.yml
# Flannel doit passer par le reseau host-only, pas par la carte NAT
sed -i '/- --kube-subnet-mgr/a\        - --iface-can-reach=192.168.56.1' /tmp/flannel.yml
kubectl apply -f /tmp/flannel.yml
