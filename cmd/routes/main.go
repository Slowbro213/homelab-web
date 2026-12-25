// Command routes reads the network rules of the cluster and says which parts of it
// may talk to each other. It only knows the parts in content/parts.yaml, so nothing
// else gets into its answer. On the control node:
//
//	kubectl get networkpolicies,namespaces,pods,deployments,statefulsets,daemonsets -A -o json |
//	  jq -c '[.items[] | {kind, space: .metadata.namespace, name: .metadata.name,
//	    labels: (.spec.template.metadata.labels // .metadata.labels),
//	    host: ((.spec.template.spec // .spec).hostNetwork // false),
//	    spec: (if .kind == "NetworkPolicy" then .spec else null end)}]'
//
// And with that, here:
//
//	go run ./cmd/routes < rules.json > content/routes.json
package main

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"log"
	"os"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/pages"
	"git.thanaspapa.com/thanas-papa/homelab-web/internal/routes"
)

func main() {
	log.SetFlags(0)
	var things []routes.Thing
	if err := json.UnmarshalRead(os.Stdin, &things); err != nil {
		log.Fatal(err)
	}
	_, parts, err := pages.Parts(os.DirFS("content"))
	if err != nil {
		log.Fatal(err)
	}
	found := routes.Find(things, func(space, name string) string { return pages.Of(parts, space, name) })
	if err := json.MarshalWrite(os.Stdout, found, json.Deterministic(true), jsontext.WithIndent("  ")); err != nil {
		log.Fatal(err)
	}
	os.Stdout.WriteString("\n")
}
