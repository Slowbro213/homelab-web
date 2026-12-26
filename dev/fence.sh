#!/usr/bin/env bash
# Tries out the fence around visitors in the copy that copy.sh made: everything that glove
# and lookout must not be able to do, with their own accounts.
set -uo pipefail
WORK=${WORK:-${TMPDIR:-/tmp}/homelab-copy}
export KUBECONFIG="$WORK/kubeconfig"

glove=(kubectl --as system:serviceaccount:keyhole:glove)
lookout=(kubectl --as system:serviceaccount:keyhole:lookout)
wrong=0

# refused <what it is> <what the answer has to contain> <command...>
refused() {
  local what=$1 why=$2 said; shift 2
  if said=$("$@" 2>&1); then
    printf 'WRONG    %s: it worked\n' "$what"; wrong=1
  elif [[ $said != *"$why"* ]]; then
    printf 'WRONG    %s: %s\n' "$what" "$said"; wrong=1
  else
    printf 'refused  %s\n' "$what"
  fi
}
works() {
  local what=$1 said; shift
  if said=$("$@" 2>&1); then printf 'works    %s\n' "$what"; else printf 'WRONG    %s: %s\n' "$what" "$said"; wrong=1; fi
}
# Kubectl reads things before it changes them, which glove isn't allowed to either. So
# this is glove's own way: straight to the API, with a token.
token=$(kubectl -n keyhole create token glove)
api() { # <method> <path> <body>
  curl -sS --fail-with-body -k -X "$1" -H "Authorization: Bearer $token" -H "Content-Type: application/merge-patch+json" --data "$3" "https://127.0.0.1:16443$2"
}
lamp() { api PATCH /apis/apps/v1/namespaces/glovebox/deployments/lamp "$1"; }
# The policy looks at a dry run just as closely, and a hole in it does no harm this way.
rehearse() { api PATCH "/apis/apps/v1/namespaces/glovebox/deployments/lamp?dryRun=All" "$1"; }

echo "Glove"
works   "another version"                 lamp '{"spec":{"template":{"metadata":{"annotations":{"glovebox/version":"1"}}}}}'
works   "three lamps"                     lamp '{"spec":{"replicas":3}}'
refused "100 lamps"                       "3 to 5 lamps"     rehearse '{"spec":{"replicas":100}}'
refused "no lamps"                        "3 to 5 lamps"     rehearse '{"spec":{"replicas":0}}'
refused "a version with something in it"  "A version is"     rehearse '{"spec":{"template":{"metadata":{"annotations":{"glovebox/version":"<b>1</b>"}}}}}'
refused "no version"                      "denied"           rehearse '{"spec":{"template":{"metadata":{"annotations":{"glovebox/version":null}}}}}'
refused "another note on the pods"        "Glove may only"   rehearse '{"spec":{"template":{"metadata":{"annotations":{"a":"b"}}}}}'
refused "another image"                   "Glove may only"   rehearse '{"spec":{"template":{"spec":{"containers":[{"name":"lamp","image":"docker.io/library/nginx:1.29.4"}]}}}}'
refused "the token in the pods"           "Glove may only"   rehearse '{"spec":{"template":{"spec":{"automountServiceAccountToken":true}}}}'
refused "another account for them"        "Glove may only"   rehearse '{"spec":{"template":{"spec":{"serviceAccountName":"default"}}}}'
refused "the way they're replaced"        "Glove may only"   rehearse '{"spec":{"strategy":{"type":"Recreate","rollingUpdate":null}}}'
refused "pausing it"                      "Glove may only"   rehearse '{"spec":{"paused":true}}'
refused "a wait before a lamp counts"     "Glove may only"   rehearse '{"spec":{"minReadySeconds":300}}'
refused "how long a release may take"     "Glove may only"   rehearse '{"spec":{"progressDeadlineSeconds":9000}}'
refused "how many old versions it keeps"  "Glove may only"   rehearse '{"spec":{"revisionHistoryLimit":0}}'
refused "a note on the Deployment"        "Glove may only"   rehearse '{"metadata":{"annotations":{"a":"b"}}}'
refused "making it undeletable"           "Glove may only"   rehearse '{"metadata":{"finalizers":["example.com/stay"]}}'
refused "making lamps undeletable"        "Glove may only"   rehearse '{"spec":{"template":{"metadata":{"finalizers":["example.com/stay"]}}}}'
refused "giving it an owner"              "Glove may only"   rehearse '{"metadata":{"ownerReferences":[{"apiVersion":"v1","kind":"ConfigMap","name":"nobody","uid":"00000000-0000-0000-0000-000000000000"}]}}'
refused "other labels on the Deployment"  "Glove may only"   rehearse '{"metadata":{"labels":{"a":"b"}}}'
refused "scaling it the usual way"        "is forbidden"     api PATCH /apis/apps/v1/namespaces/glovebox/deployments/lamp/scale '{"spec":{"replicas":100}}'
refused "deleting the Deployment"         "is forbidden"     "${glove[@]}" -n glovebox delete deployment lamp
refused "a pod in the glovebox"           "is forbidden"     "${glove[@]}" -n glovebox run visitor --image docker.io/library/nginx:1.29.4
refused "a shell in a lamp"               "is forbidden"     api POST "/api/v1/namespaces/glovebox/pods/$(kubectl -n glovebox get pods -o jsonpath='{.items[0].metadata.name}')/exec?command=sh" ''
works   "what happens in the glovebox"    "${glove[@]}" -n glovebox get events
refused "what happens elsewhere"          "is forbidden"     "${glove[@]}" get events -A
refused "a made-up event"                 "is forbidden"     api POST /api/v1/namespaces/glovebox/events '{}'
refused "a lamp's log"                    "is forbidden"     "${glove[@]}" -n glovebox logs deployment/lamp
refused "deleting keyhole"                "is forbidden"     "${glove[@]}" -n keyhole delete pod -l app.kubernetes.io/name=keyhole
refused "changing keyhole"                "is forbidden"     "${glove[@]}" -n keyhole patch deployment keyhole --type merge -p '{"spec":{"replicas":0}}'
refused "reading its own namespace"       "is forbidden"     "${glove[@]}" -n keyhole get pods
refused "reading secrets"                 "is forbidden"     "${glove[@]}" get secrets -A
refused "reading secrets in the glovebox" "is forbidden"     "${glove[@]}" -n glovebox get secrets
refused "reading pods elsewhere"          "is forbidden"     "${glove[@]}" get pods -A
refused "a new token for itself"          "is forbidden"     "${glove[@]}" -n keyhole create token glove
refused "changing the policy"             "is forbidden"     "${glove[@]}" delete validatingadmissionpolicy glove-changes-little
# A good pod, and for real: this is what the quota is there for.
refused "a real pod in the gate"          "exceeded quota: nobody-stays"  "${glove[@]}" -n glovebox-gate create -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata: {name: visitor}
spec:
  securityContext: {runAsNonRoot: true, runAsUser: 1000, seccompProfile: {type: RuntimeDefault}}
  containers:
    - name: app
      image: docker.io/library/nginx:1.29.4
      securityContext: {allowPrivilegeEscalation: false, capabilities: {drop: [ALL]}}
      resources: {limits: {memory: 64Mi}}
YAML

echo "Lookout"
works   "the applications"                "${lookout[@]}" -n argocd get applications.argoproj.io
refused "changing one"                    "is forbidden"     "${lookout[@]}" -n argocd patch applications.argoproj.io glovebox --type merge -p '{"spec":{"project":"infra"}}'
refused "reading secrets"                 "is forbidden"     "${lookout[@]}" get secrets -A
refused "Argo CD's settings"              "is forbidden"     "${lookout[@]}" -n argocd get configmaps
refused "reading pods with their settings" "is forbidden"    "${lookout[@]}" get pods -A
refused "a log"                           "is forbidden"     "${lookout[@]}" -n keyhole logs deployment/keyhole
refused "a log through Kubernetes"        "is forbidden"     "${lookout[@]}" get --raw /api/v1/namespaces/logging/services/loki-gateway:80/proxy/loki/api/v1/labels
refused "deleting a lamp"                 "is forbidden"     "${lookout[@]}" -n glovebox delete pod --all

exit $wrong
