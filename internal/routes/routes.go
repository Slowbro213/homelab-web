// Package routes works out which parts of the homelab may talk to each other, from
// the network rules of the cluster.
package routes

import (
	"cmp"
	"maps"
	"slices"
)

// Thing is something in the cluster: a NetworkPolicy, a Namespace, or whatever
// starts programs.
type Thing struct {
	Kind   string            `json:"kind"`
	Space  string            `json:"space"`
	Name   string            `json:"name"`
	Labels map[string]string `json:"labels"`
	Host   bool              `json:"host"` // uses the network of its machine, where no rules apply
	Spec   *Policy           `json:"spec"`
}

// Policy is what matters here in a NetworkPolicy.
type Policy struct {
	PodSelector Selector `json:"podSelector"`
	PolicyTypes []string `json:"policyTypes"`
	Ingress     []Rule   `json:"ingress"`
	Egress      []Rule   `json:"egress"`
}

// Rule allows some peers on some ports. None means all of them.
type Rule struct {
	From  []Peer `json:"from"`
	To    []Peer `json:"to"`
	Ports []Port `json:"ports"`
}

// Port is where a rule allows something. Without a number, it's all of them.
type Port struct {
	Protocol string `json:"protocol"`
	Port     any    `json:"port"` // a number, or a name that only the program knows
}

// Peer is who a rule is about.
type Peer struct {
	NamespaceSelector *Selector `json:"namespaceSelector"`
	PodSelector       *Selector `json:"podSelector"`
	IPBlock           *struct {
		CIDR string `json:"cidr"`
	} `json:"ipBlock"`
}

// Selector picks things by their labels.
type Selector struct {
	MatchLabels      map[string]string `json:"matchLabels"`
	MatchExpressions []struct {
		Key      string   `json:"key"`
		Operator string   `json:"operator"`
		Values   []string `json:"values"`
	} `json:"matchExpressions"`
}

func (s Selector) match(labels map[string]string) bool {
	for key, value := range s.MatchLabels {
		if labels[key] != value {
			return false
		}
	}
	for _, e := range s.MatchExpressions {
		value, ok := labels[e.Key]
		switch e.Operator {
		case "In":
			ok = ok && slices.Contains(e.Values, value)
		case "NotIn":
			ok = !slices.Contains(e.Values, value)
		case "DoesNotExist":
			ok = !ok
		}
		if !ok {
			return false
		}
	}
	return true
}

// Part is what the rules mean for one part of the homelab.
type Part struct {
	Asks   []string `json:"asks,omitzero"`   // the parts it may connect to
	Online string   `json:"online,omitzero"` // how far it gets outside: "internet", or only "cloudflare"
}

// One of Cloudflare's address ranges. Whoever may use it, and not the whole internet,
// is there for the storage or a small program of mine.
const cloudflare = "173.245.48.0/20"

// dns is where everybody may ask for names. Such lines would tell nothing.
const dns = 53.0

// Find works it out. partOf says which part a program belongs to, or nothing if it
// isn't on the map.
func Find(things []Thing, partOf func(space, name string) string) map[string]Part {
	spaces, policies := map[string]map[string]string{}, map[string][]*Policy{}
	var programs []Thing
	for _, t := range things {
		switch t.Kind {
		case "Namespace":
			spaces[t.Name] = t.Labels
		case "NetworkPolicy":
			policies[t.Space] = append(policies[t.Space], t.Spec)
		default:
			if !t.Host && partOf(t.Space, t.Name) != "" {
				programs = append(programs, t)
			}
		}
	}
	w := world{spaces, policies}
	parts := map[string]Part{}
	asks := map[string]map[string]bool{}
	for _, a := range programs {
		from := partOf(a.Space, a.Name)
		part := parts[from]
		if online := w.online(a); part.Online != "internet" && online != "" {
			part.Online = online
		}
		parts[from] = part
		for _, b := range programs {
			to := partOf(b.Space, b.Name)
			if from == to || asks[from][to] || !w.allowed(a, b) {
				continue
			}
			if asks[from] == nil {
				asks[from] = map[string]bool{}
			}
			asks[from][to] = true
		}
	}
	for id, part := range parts {
		part.Asks = slices.Sorted(maps.Keys(asks[id]))
		parts[id] = part
	}
	return parts
}

type world struct {
	spaces   map[string]map[string]string
	policies map[string][]*Policy
}

// about returns the policies for a program in one direction. Without any, everything
// is allowed.
func (w world) about(t Thing, direction string) []*Policy {
	var found []*Policy
	for _, p := range w.policies[t.Space] {
		types := p.PolicyTypes
		if types == nil {
			types = []string{"Ingress"}
			if p.Egress != nil {
				types = append(types, "Egress")
			}
		}
		if slices.Contains(types, direction) && p.PodSelector.match(t.Labels) {
			found = append(found, p)
		}
	}
	return found
}

func (w world) is(peer Peer, space string, t Thing) bool {
	switch {
	case peer.IPBlock != nil:
		return false
	case peer.NamespaceSelector == nil:
		if t.Space != space {
			return false
		}
	case !peer.NamespaceSelector.match(w.spaces[t.Space]):
		return false
	}
	return peer.PodSelector == nil || peer.PodSelector.match(t.Labels)
}

// anywhere is what a rule without ports allows.
var anywhere = Port{Protocol: "any"}

func (r Rule) ports() []Port {
	if len(r.Ports) == 0 {
		return []Port{anywhere}
	}
	return r.Ports
}

// meet says whether two rules can be about the same connection. One that asks for a
// name isn't worth a line on the map.
func (p Port) meet(o Port) bool {
	kind := func(p Port) string { return cmp.Or(p.Protocol, "TCP") }
	if p != anywhere && o != anywhere && kind(p) != kind(o) || p.Port == dns || o.Port == dns {
		return false
	}
	_, named := p.Port.(string)
	_, otherNamed := o.Port.(string)
	return p.Port == nil || o.Port == nil || named || otherNamed || p.Port == o.Port
}

func (w world) allowed(a, b Thing) bool {
	leaving, coming := w.about(a, "Egress"), w.about(b, "Ingress")
	out, in := []Port{}, []Port{}
	if len(leaving) == 0 {
		out = append(out, anywhere)
	}
	if len(coming) == 0 {
		in = append(in, anywhere)
	}
	for _, p := range leaving {
		for _, r := range p.Egress {
			if len(r.To) == 0 || slices.ContainsFunc(r.To, func(peer Peer) bool { return w.is(peer, a.Space, b) }) {
				out = append(out, r.ports()...)
			}
		}
	}
	for _, p := range coming {
		for _, r := range p.Ingress {
			if len(r.From) == 0 || slices.ContainsFunc(r.From, func(peer Peer) bool { return w.is(peer, b.Space, a) }) {
				in = append(in, r.ports()...)
			}
		}
	}
	return slices.ContainsFunc(out, func(p Port) bool { return slices.ContainsFunc(in, p.meet) })
}

func (w world) online(t Thing) string {
	leaving := w.about(t, "Egress")
	if len(leaving) == 0 {
		return "internet"
	}
	far := ""
	for _, p := range leaving {
		for _, r := range p.Egress {
			if !slices.ContainsFunc(r.ports(), anywhere.meet) {
				continue
			}
			if len(r.To) == 0 {
				return "internet"
			}
			for _, peer := range r.To {
				if peer.IPBlock == nil {
					continue
				}
				switch peer.IPBlock.CIDR {
				case "0.0.0.0/0":
					return "internet"
				case cloudflare:
					far = "cloudflare"
				}
			}
		}
	}
	return far
}
