#!/usr/bin/env bash
# A small copy of my homelab in Docker: two k3s machines with the names that the laptops
# have, Argo CD, Kyverno, Prometheus, and the rules from the homelab repo. The page is next
# to it, like online, only that nobody else is there to see what breaks.
#
#   dev/copy.sh up        takes a few minutes and 4 GB of memory
#   dev/copy.sh update    after changing something in one of the three repos
#   dev/copy.sh down
#
# HOMELAB and KEYHOLE are the folders of the other two repos. What counts is what's
# committed there. What differs from the real one is all in `repos` below.
set -euo pipefail
cd "$(dirname "$0")/.."

HOMELAB=${HOMELAB:-../homelab}
KEYHOLE=${KEYHOLE:-../../Gitea/keyhole}
WORK=${WORK:-${TMPDIR:-/tmp}/homelab-copy}
PORT=${PORT:-8088} # keyhole
PAGE=${PAGE:-8089}
export KUBECONFIG="$WORK/kubeconfig"

SUBNET=10.77.0.0/24
GIT=10.77.0.3 # Pods can't ask Docker for a name.
LAN=10.78.0 # What the network rules call the machines.
K3S=rancher/k3s:v1.35.6-k3s1
ARGOCD=v3.1.0
GO=golang:1.27.5-trixie
NODE=node:24.24.0-trixie-slim
CRANE=gcr.io/go-containerregistry/crane:v0.22.1

say() { printf '\n— %s\n' "$*"; }

# cable <own number> <the other machine's> is what a machine does before k3s starts.
# At home, the laptops send each other the packets of their pods just as they are. Docker's
# network goes through this computer's firewall, which may drop packets from senders that it
# doesn't expect there. NixOS does. So the two get a cable of their own.
cable() {
  echo "ip link add lan0 type vxlan id 1 dstport 4789 local 10.77.0.$1 remote 10.77.0.$2 &&
    ip address add $LAN.$1/24 dev lan0 && ip link set lan0 up && exec k3s"
}

machines() {
  say "Two machines, a registry and a Git server"
  docker network create --subnet "$SUBNET" copy >/dev/null
  mkdir -p "$WORK/git"
  printf 'mirrors:\n  registry.gentoo.lan:\n    endpoint: ["http://copy-registry:5000"]\n' > "$WORK/registries.yaml"
  docker run -d --name copy-registry --network copy registry:3 >/dev/null
  docker run -d --name copy-git --network copy --ip "$GIT" -v "$WORK/git:/git:ro" "$GO" \
    sh -c 'git config --system safe.directory "*" && exec git daemon --base-path=/git --export-all --reuseaddr' >/dev/null
  # The backend is the real one's. With another, calls from one machine to the other come from
  # an address that the network rules don't know.
  local common=(--privileged --network copy --tmpfs /run --tmpfs /var/run -e K3S_TOKEN=copy
    -v "$WORK/registries.yaml:/etc/rancher/k3s/registries.yaml:ro" --entrypoint sh)
  docker run -d --name copy-cachyos --hostname cachyos --ip 10.77.0.11 "${common[@]}" \
    -p 127.0.0.1:16443:6443 -p "127.0.0.1:$PORT:80" "$K3S" -c "$(cable 11 12) server --node-name cachyos \
      --node-ip $LAN.11 --flannel-iface lan0 --flannel-backend host-gw --tls-san 127.0.0.1" >/dev/null
  docker run -d --name copy-tux --hostname tux --ip 10.77.0.12 "${common[@]}" "$K3S" \
    -c "$(cable 12 11) agent --server https://$LAN.11:6443 --node-name registry.gentoo.lan \
      --node-ip $LAN.12 --flannel-iface lan0" >/dev/null
  for name in copy-cachyos copy-tux; do docker exec $name mount --make-rshared /; done # for the node exporter
  until docker exec copy-cachyos cat /etc/rancher/k3s/k3s.yaml 2>/dev/null | sed 's/:6443/:16443/' > "$KUBECONFIG" \
    && [ "$(kubectl get nodes --no-headers 2>/dev/null | grep -c ' Ready')" = 2 ]; do sleep 2; done
}

# The page isn't in the cluster. Cloudflare hands it out, so here that's done by the program
# that Cloudflare has made for trying things out. NixOS can't run it, but Docker can.
page() {
  say "The page"
  rm -rf "$WORK/site" && git archive --prefix=site/ HEAD | tar -x -C "$WORK"
  # This one asks the keyhole of the copy.
  sed -i "s#https://keyhole.thanaspapa.com#http://keyhole.localhost:$PORT#g" "$WORK/site/web/_headers" "$WORK/site/web/pages/index.html"
  (cd "$WORK/site" && go run ./cmd/site build && mkdir node_modules)
  docker rm -f copy-page >/dev/null 2>&1 || true
  docker run -d --name copy-page -p "127.0.0.1:$PAGE:$PAGE" --user "$(id -u):$(id -g)" -e HOME=/tmp -e WRANGLER_SEND_METRICS=false \
    -v "$WORK/site:/site" -v "$PWD/node_modules:/site/node_modules:ro" -v "$(realpath /etc/ssl/certs/ca-certificates.crt):/etc/ssl/certs/ca-certificates.crt:ro" \
    -w /site "$NODE" node_modules/.bin/wrangler dev --ip 0.0.0.0 --port "$PAGE" >/dev/null
}

image() {
  say "Keyhole and the lamps"
  docker build -q -t copy/keyhole "$KEYHOLE"
  # Docker itself only pushes to a registry that has a certificate.
  docker save copy/keyhole -o "$WORK/keyhole.tar" && chmod a+r "$WORK/keyhole.tar"
  docker run --rm --network copy -v "$WORK:/work:ro" "$CRANE" push --insecure /work/keyhole.tar copy-registry:5000/frontends/keyhole:main \
    | tee "$WORK/keyhole.ref"
}

# publish <folder> <name> puts a commit of what's in the folder where Argo CD looks.
publish() {
  git -C "$1" -c user.name=copy -c user.email=copy@localhost commit -qam "For the copy" --allow-empty
  rm -rf "$WORK/git/$2.git" && git clone -q --bare "$1" "$WORK/git/$2.git"
}

repos() {
  say "The repos, with what's different in the copy"
  local all=(-e "s#192.168.1.0/24#$LAN.0/24#g" -e "s#https://github.com/Slowbro213/#git://$GIT/#g"
    -e "s#https://git.thanaspapa.com/thanas-papa/#git://$GIT/#g" -e "s#- host: keyhole.thanaspapa.com#- host: keyhole.localhost#g")
  for name in homelab keyhole; do
    local from=$HOMELAB; [ $name = keyhole ] && from=$KEYHOLE
    rm -rf "$WORK/$name" && git clone -q "$from" "$WORK/$name" --branch "$(git -C "$from" branch --show-current)" --single-branch
    git -C "$WORK/$name" switch -qC main
    git -C "$WORK/$name" grep -lz . -- '*.yaml' | (cd "$WORK/$name" && xargs -0 sed -i "${all[@]}")
  done
  sed -i "s#http://localhost:8080#http://homelab.localhost:$PAGE#" "$WORK/keyhole/deploy/k8s/keyhole.yaml"
  for app in k8s/.argocd-source-keyhole glovebox/.argocd-source-glovebox; do
    # Like the workflow does it.
    printf 'kustomize:\n  images:\n    - registry.gentoo.lan/frontends/keyhole=registry.gentoo.lan/frontends/keyhole@%s\n' \
      "$(cut -d@ -f2 "$WORK/keyhole.ref")" > "$WORK/keyhole/deploy/$app.yaml"
  done
  git -C "$WORK/keyhole" add -A
  publish "$WORK/homelab" homelab
  publish "$WORK/keyhole" keyhole
}

# settle <application> waits until Argo CD has installed it.
settle() {
  for _ in $(seq 120); do
    case $(kubectl -n argocd get application "$1" -o jsonpath='{.status.sync.status} {.status.health.status}') in
      "Synced Healthy") return ;;
    esac
    sleep 2
  done
  kubectl -n argocd get application "$1" -o jsonpath='{.status.conditions[*].message}{"\n"}{.status.operationState.message}{"\n"}'
  return 1
}

cluster() {
  say "Argo CD, which installs the rest"
  kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
  # Its network rules have to be there from the start, or it couldn't reach what installs
  # them. They only let it out to the internet, and the Git server isn't there.
  kubectl apply -f "$WORK/homelab/apps/security-baseline/network-policies/argocd.yaml" -f - <<YAML
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: copy-git, namespace: argocd}
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
    - to: [{ipBlock: {cidr: $SUBNET}}]
      ports: [{protocol: TCP, port: 9418}]
YAML
  kubectl apply -n argocd --server-side --force-conflicts -f "https://raw.githubusercontent.com/argoproj/argo-cd/$ARGOCD/manifests/core-install.yaml" >/dev/null
  kubectl wait --for=condition=Established --timeout=60s crd/applications.argoproj.io crd/appprojects.argoproj.io >/dev/null
  kubectl apply -n argocd --server-side --force-conflicts -f "$WORK/homelab/apps/argocd/config/argocd-cm.yaml"
  # Its web interface would have made this up. There's none here.
  kubectl -n argocd patch secret argocd-secret --patch '{"stringData": {"server.secretkey": "copy"}}'
  for part in deployment/argocd-redis deployment/argocd-repo-server statefulset/argocd-application-controller; do
    kubectl -n argocd rollout status --timeout=180s "$part"
  done
  local apps=$WORK/homelab/clusters/gentoo/apps
  kubectl apply -f "$apps/projects.yaml" >/dev/null

  say "Kyverno, and then the rules, which need its types"
  kubectl create namespace kyverno --dry-run=client -o yaml | kubectl apply -f -
  kubectl apply -f "$apps/infra/kyverno/"
  settle kyverno
  # Some of the namespaces come with apps that aren't here.
  kubectl kustomize "$WORK/homelab/apps/security-baseline" | sed -n 's/^  namespace: //p' | sort -u \
    | xargs -n 1 kubectl create namespace >/dev/null 2>&1 || true
  applications
}

applications() {
  local apps=$WORK/homelab/clusters/gentoo/apps
  kubectl apply -f "$apps/projects.yaml" -f "$apps/security-baseline.yaml"
  settle security-baseline
  kubectl apply -f "$apps/infra/keyhole-rights.yaml" -f "$apps/keyhole.yaml" -f "$apps/glovebox.yaml"

  # The metrics without what needs passwords, a volume or somebody to tell.
  kubectl patch --local -f "$apps/infra/monitoring.yaml" --type merge -o yaml -p '{"spec": {"source": {"helm": {"valuesObject": {
    "grafana": {"enabled": false}, "alertmanager": {"enabled": false}, "defaultRules": {"create": false},
    "prometheus": {"prometheusSpec": {"storageSpec": null, "scrapeInterval": "10s"}}}}}}}' | kubectl apply -f -
}

ready() {
  say "Waiting for all of it"
  for app in $(kubectl -n argocd get applications -o name); do settle "${app#*/}"; done
  kubectl -n monitoring rollout status --timeout=180s statefulset/prometheus-monitoring-kube-prometheus-prometheus
  kubectl -n argocd get applications
  echo; echo "http://homelab.localhost:$PAGE"
}

case ${1-} in
  up) docker inspect copy-cachyos >/dev/null 2>&1 || machines; page; image; repos; cluster; ready ;;
  update)
    page; image; repos
    applications >/dev/null
    kubectl -n argocd annotate applications --all argocd.argoproj.io/refresh=hard --overwrite >/dev/null
    sleep 5; ready ;;
  down)
    docker rm -fv copy-cachyos copy-tux copy-registry copy-git copy-page 2>/dev/null || true
    docker network rm copy 2>/dev/null || true
    rm -rf "$WORK" ;;
  *) sed -n '2,12p' "$0" | cut -c3-; exit 1 ;;
esac
