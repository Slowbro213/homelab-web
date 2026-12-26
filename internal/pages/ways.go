package pages

import (
	"cmp"
	"errors"
	"fmt"
	"slices"
	"strings"
)

// Ways is how requests get into the homelab. content/ways.yaml says what its fields
// mean.
type Ways struct {
	Stops    []Stop // the ones that every request has
	Requests []Request
	Back     struct{ Lead, Text string }
}

// Request is something that a visitor can ask for.
type Request struct {
	ID, Title, Asks, Finds string
	Stops                  []Stop
	Logo                   string `yaml:"-"`
}

// Stop is a place on the way of a request.
type Stop struct {
	Place                  `yaml:",inline"`
	Past                   Place
	Name, Does, Lead, Text string
}

// Place is a part of the homelab, or one of its programs.
type Place struct{ At, Pod string }

// More doesn't fit next to a stop on a phone.
const short = 32

func (t *Texts) readWays(from Sources) error {
	if err := load(from.Content, "ways.yaml", &t.Ways); err != nil {
		return err
	}
	var problems []error
	problem := func(format string, a ...any) {
		problems = append(problems, fmt.Errorf("content/ways.yaml: "+format, a...))
	}
	part := func(id string) *Part {
		if i := slices.IndexFunc(t.Parts, func(p Part) bool { return p.ID == id }); i >= 0 {
			return &t.Parts[i]
		}
		return nil
	}
	check := func(s *Stop) {
		if p := part(s.At); p != nil {
			s.Name = cmp.Or(s.Name, p.Title)
		}
		for _, id := range []string{s.At, cmp.Or(s.Past.At, s.At)} {
			if part(id) == nil && !slices.ContainsFunc(t.Outside, func(o Outside) bool { return o.ID == id }) {
				problem("there's no %q", id)
			}
		}
		// What Traefik does depends on the request.
		if s.Name == "" || s.Lead == "" || s.Text == "" || len(s.Does) > short || (s.Does == "") != (s.At == "traefik") {
			problem("the stop at %q lacks something, or says too much", s.At)
		}
	}
	// The cluster only lets a request go where the network rules allow it. An answer may go
	// back, so one of the two has to be allowed to ask the other one.
	allowed := func(a, b string) bool {
		p, q := part(a), part(b)
		return a == b || p == nil || q == nil || slices.Contains(p.Asks, Name{q.ID, q.Title}) || slices.Contains(q.Asks, Name{p.ID, p.Title})
	}

	for i := range t.Ways.Stops {
		check(&t.Ways.Stops[i])
	}
	for i := range t.Ways.Requests {
		r := &t.Ways.Requests[i]
		if !plainID.MatchString(r.ID) || r.Title == "" || !strings.HasPrefix(r.Asks, "https://") || r.Finds == "" || len(r.Finds) > short || len(r.Stops) == 0 {
			problem("%q lacks something, or says too much", r.ID)
			continue
		}
		var way []string
		for j := range r.Stops {
			check(&r.Stops[j])
		}
		for _, s := range slices.Concat(t.Ways.Stops, r.Stops) {
			way = append(way, cmp.Or(s.Past.At, s.At), s.At)
		}
		for j := range way[1:] {
			if !allowed(way[j], way[j+1]) {
				problem("%s can't get from %s to %s", r.ID, way[j], way[j+1])
			}
		}
		if p := part(r.Stops[0].At); p != nil {
			r.Logo = p.Logo
		}
	}
	if len(t.Ways.Stops) == 0 || len(t.Ways.Requests) == 0 || t.Ways.Back.Lead == "" || t.Ways.Back.Text == "" {
		problem("something is missing")
	}
	return errors.Join(problems...)
}
