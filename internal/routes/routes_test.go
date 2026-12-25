package routes

import (
	"encoding/json/v2"
	"slices"
	"testing"
)

const recording = `[
	{"kind": "Namespace", "name": "shop", "labels": {"name": "shop"}},
	{"kind": "Namespace", "name": "data", "labels": {"name": "data"}},
	{"kind": "Namespace", "name": "system", "labels": {"name": "system"}},
	{"kind": "Deployment", "space": "shop", "name": "web", "labels": {"app": "web"}},
	{"kind": "Deployment", "space": "shop", "name": "worker", "labels": {"app": "worker"}},
	{"kind": "StatefulSet", "space": "data", "name": "postgres", "labels": {"app": "postgres"}},
	{"kind": "DaemonSet", "space": "data", "name": "exporter", "labels": {"app": "exporter"}, "host": true},
	{"kind": "Deployment", "space": "system", "name": "dns", "labels": {"app": "dns"}},
	{"kind": "Deployment", "space": "system", "name": "gate", "labels": {"app": "gate"}},
	{"kind": "Deployment", "space": "secret", "name": "hidden", "labels": {"app": "web"}},
	{"kind": "Pod", "space": "free", "name": "free", "labels": {}},
	{"kind": "NetworkPolicy", "space": "system", "name": "dns", "spec": {"podSelector": {"matchLabels": {"app": "dns"}}, "policyTypes": ["Egress"], "egress": [{"ports": [{"port": 53}]}]}},
	{"kind": "NetworkPolicy", "space": "system", "name": "gate", "spec": {"podSelector": {"matchLabels": {"app": "gate"}}, "policyTypes": ["Egress"], "egress": [
		{"to": [{"namespaceSelector": {}}], "ports": [{"protocol": "TCP"}]}]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "gate", "spec": {"podSelector": {"matchLabels": {"app": "web"}}, "ingress": [
		{"from": [{"podSelector": {"matchLabels": {"app": "gate"}}, "namespaceSelector": {"matchLabels": {"name": "system"}}}], "ports": [{"port": 8080}]}]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "calls", "spec": {"podSelector": {"matchLabels": {"app": "worker"}}, "ingress": [{"ports": [{"protocol": "UDP"}]}]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "nothing", "spec": {"podSelector": {}, "policyTypes": ["Ingress", "Egress"]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "names", "spec": {"podSelector": {}, "policyTypes": ["Egress"], "egress": [
		{"to": [{"namespaceSelector": {"matchLabels": {"name": "system"}}}], "ports": [{"port": 53}]}]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "web", "spec": {"podSelector": {"matchLabels": {"app": "web"}}, "egress": [
		{"to": [{"namespaceSelector": {"matchExpressions": [{"key": "name", "operator": "In", "values": ["data"]}]}, "podSelector": {"matchLabels": {"app": "postgres"}}}], "ports": [{"port": 5432}]}]}},
	{"kind": "NetworkPolicy", "space": "shop", "name": "worker", "spec": {"podSelector": {"matchLabels": {"app": "worker"}}, "policyTypes": ["Egress"], "egress": [
		{"to": [{"namespaceSelector": {"matchLabels": {"name": "data"}}}], "ports": [{"port": 5432}]}, {"to": [{"ipBlock": {"cidr": "0.0.0.0/0"}}]}]}},
	{"kind": "NetworkPolicy", "space": "data", "name": "in", "spec": {"podSelector": {}, "policyTypes": ["Ingress", "Egress"], "ingress": [
		{"from": [{"namespaceSelector": {}, "podSelector": {"matchLabels": {"app": "web"}}}], "ports": [{"port": 5432}]}],
		"egress": [{"to": [{"ipBlock": {"cidr": "173.245.48.0/20"}}], "ports": [{"port": 443}]}]}}
]`

func TestFind(t *testing.T) {
	var things []Thing
	if err := json.Unmarshal([]byte(recording), &things); err != nil {
		t.Fatal(err)
	}
	parts := Find(things, func(space, name string) string {
		if space == "secret" {
			return ""
		}
		return name
	})
	if got := parts["web"].Asks; !slices.Equal(got, []string{"postgres"}) {
		t.Errorf("web may ask %v", got)
	}
	// The other side doesn't let it in, and asking for names isn't worth a line.
	if got := parts["worker"].Asks; len(got) > 0 {
		t.Errorf("worker may ask %v", got)
	}
	// Any port will do if a rule doesn't say which, and without rules nothing is forbidden.
	if got := parts["gate"].Asks; !slices.Equal(got, []string{"dns", "free", "web"}) {
		t.Errorf("the gate may ask %v", got)
	}
	for name, want := range map[string]string{"web": "", "worker": "internet", "postgres": "cloudflare", "dns": "", "gate": "", "free": "internet"} {
		if got := parts[name].Online; got != want {
			t.Errorf("%s gets to %q, want %q", name, got, want)
		}
	}
	for _, name := range []string{"hidden", "exporter", ""} {
		if _, ok := parts[name]; ok {
			t.Errorf("%q is on the map", name)
		}
	}
}
