# PC : 16 Go de RAM, Ryzen 7 3700U (4c/8t). Total VM = 9 Go, ~6 Go restent a Windows.
NODES = [
  { name: "k8s-master",  ip: "192.168.56.10", cpu: 2, mem: 2048 },
  { name: "k8s-worker1", ip: "192.168.56.11", cpu: 2, mem: 3072 },
  { name: "k8s-worker2", ip: "192.168.56.12", cpu: 2, mem: 4096 },
]

Vagrant.configure("2") do |config|
  config.vm.box = "bento/ubuntu-22.04"
  config.vm.boot_timeout = 900  # VirtualBox est lent quand Hyper-V est actif
  config.ssh.connect_timeout = 180
  config.ssh.keep_alive = true
  config.vm.synced_folder ".", "/vagrant", disabled: true
  NODES.each do |n|
    config.vm.define n[:name] do |node|
      node.vm.hostname = n[:name]
      node.vm.network "private_network", ip: n[:ip]
      node.vm.provider "virtualbox" do |v|
        v.gui = false
        v.name = n[:name]
        v.cpus = n[:cpu]
        v.memory = n[:mem]
      end
      node.vm.provider "vmware_desktop" do |v|
        v.gui = false
        v.vmx["displayName"] = n[:name]
        v.vmx["numvcpus"] = n[:cpu].to_s
        v.vmx["memsize"] = n[:mem].to_s
      end
      node.vm.provision "shell", path: "provision.sh", args: [n[:ip]]
    end
  end
end
