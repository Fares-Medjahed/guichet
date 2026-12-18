#!/bin/bash
cd "$(dirname "$0")" || exit 1
export VAGRANT_HOME="$PWD/.vagrant.d"
mkdir -p .tmp
echo "===== Activer les paiements Stripe (TEST) ====="
read -s -p "Cle Stripe TEST (sk_test_...) : " SK; echo
printf '%s' "$SK" > .tmp/stripe.txt; unset SK
run(){ "$@"; [ $? -ne 0 ] && { echo "ECHEC"; rm -f .tmp/stripe.txt; exit 1; }; }
run vagrant up k8s-master --provider=virtualbox
run vagrant upload app/set-stripe.sh /home/vagrant/set-stripe.sh k8s-master
run vagrant upload .tmp/stripe.txt /tmp/stripe.txt k8s-master
rm -f .tmp/stripe.txt
run vagrant ssh k8s-master -c "sudo bash /home/vagrant/set-stripe.sh"
echo "Termine. Paiements Stripe test actives."
read -n1 -s -p "Appuie sur une touche..."
