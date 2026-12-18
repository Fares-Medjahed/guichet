#!/usr/bin/env bash
set -euo pipefail
NODE_IP="$1"
export DEBIAN_FRONTEND=noninteractive
dpkg --configure -a || true  # reprise apres une coupure

swapoff -a
sed -ri '/\sswap\s/s/^#?/#/' /etc/fstab

printf 'overlay\nbr_netfilter\n' > /etc/modules-load.d/k8s.conf
modprobe overlay
modprobe br_netfilter
cat > /etc/sysctl.d/99-k8s.conf <<SYS
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
SYS
sysctl --system >/dev/null

apt-get update -q
apt-get install -yq containerd apt-transport-https ca-certificates curl gpg conntrack socat
mkdir -p /etc/containerd
containerd config default | sed 's/SystemdCgroup = false/SystemdCgroup = true/; s#sandbox_image = .*#sandbox_image = "registry.k8s.io/pause:3.10"#' > /etc/containerd/config.toml
systemctl restart containerd
systemctl enable containerd

install -d -m 755 /etc/apt/keyrings
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.31/deb/Release.key | gpg --dearmor --yes -o /etc/apt/keyrings/kubernetes.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes.gpg] https://pkgs.k8s.io/core:/stable:/v1.31/deb/ /' > /etc/apt/sources.list.d/kubernetes.list
apt-get update -q
apt-get install -yq --allow-change-held-packages kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl
echo "KUBELET_EXTRA_ARGS=--node-ip=${NODE_IP}" > /etc/default/kubelet
systemctl enable kubelet
