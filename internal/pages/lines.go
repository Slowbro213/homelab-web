package pages

import (
	"encoding/json/v2"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"regexp"
	"slices"

	"go.yaml.in/yaml/v4"
)

// Lines is what the lines in the logs say. content/lines.yaml says what its fields mean.
type Lines struct {
	Means map[string]string
	Lines []Line
}

// Line is a kind of line. The scripts get it as JSON.
type Line struct {
	Kind  string            `json:"kind"`
	Part  string            `json:"part,omitzero"`
	Layer string            `json:"layer"`
	Logo  string            `json:"logo,omitzero"`
	Who   string            `json:"who"`
	Says  Sentences         `json:"says"`
	Why   string            `json:"why"`
	Means map[string]string `json:"means"`
	Types map[string]string `json:"types" yaml:"-"` // of the values, as keyhole calls them
}

// Sentences are several ways to say something. A single one doesn't need a list in YAML.
type Sentences []string

func (s *Sentences) UnmarshalYAML(node *yaml.Node) error {
	if node.Kind == yaml.ScalarNode {
		*s = Sentences{node.Value}
		return nil
	}
	return node.Decode((*[]string)(s))
}

// The layers in the drawing that aren't a zone in parts.yaml.
var below = []string{"nixos", "kubernetes"}

// What a sentence may take from outside of the line itself.
var around = []string{"on", "pod"}

var blank = regexp.MustCompile(`\{([^}]*)\}`)

func (t *Texts) readLines(from Sources) error {
	if err := load(from.Content, "lines.yaml", &t.Lines); err != nil {
		return err
	}
	var kinds []struct {
		Kind    string            `json:"kind"`
		Values  map[string]string `json:"values"`
		Example struct {
			On   string `json:"on"`
			Pod  string `json:"pod"`
			Text []any  `json:"text"` // a value is a list of its name and its text
		} `json:"example"`
	}
	text, err := fs.ReadFile(from.Protocol, "lines.json")
	if err == nil {
		err = json.Unmarshal(text, &kinds)
	}
	if err != nil {
		return fmt.Errorf("lines.json: %w", err)
	}
	var problems []error
	problem := func(format string, a ...any) {
		problems = append(problems, fmt.Errorf("content/lines.yaml: "+format, a...))
	}
	lines, used := t.Lines.Lines, map[string]bool{}
	for i, k := range kinds {
		if i >= len(lines) || lines[i].Kind != k.Kind {
			problem("%s should be in place %d, as in protocol/lines.json", k.Kind, i+1)
			return errors.Join(problems...)
		}
		l := &lines[i]
		if p := slices.IndexFunc(t.Parts, func(p Part) bool { return p.ID == l.Part }); p >= 0 {
			l.Layer, l.Logo = t.Parts[p].Zone, t.Parts[p].Logo
		} else if l.Part != "" || !slices.Contains(below, l.Layer) && !slices.ContainsFunc(t.Zones, func(z Zone) bool { return z.ID == l.Layer }) {
			problem("%s is from %q in %q, which isn't there", l.Kind, l.Part, l.Layer)
		}
		// Some look better with a logo of their own than with the shape of their sheet.
		if l.Logo == "" && slices.ContainsFunc(t.Parts, func(p Part) bool { return p.Logo == l.Layer }) {
			l.Logo = l.Layer
		}
		if l.Who == "" || l.Why == "" {
			problem("%s lacks something", l.Kind)
		}
		known := map[string]bool{"on": k.Example.On != "", "pod": k.Example.Pod != ""}
		for _, piece := range k.Example.Text {
			if value, ok := piece.([]any); ok && len(value) == 2 {
				known[fmt.Sprint(value[0])] = true
			}
		}
		works := false
		for _, says := range l.Says {
			whole := says != ""
			for _, m := range blank.FindAllStringSubmatch(says, -1) {
				if k.Values[m[1]] == "" && !slices.Contains(around, m[1]) {
					problem("%s has no value %q", l.Kind, m[1])
				}
				whole = whole && known[m[1]]
			}
			works = works || whole
		}
		if !works {
			problem("none of the sentences of %s has everything it needs in keyhole's example", l.Kind)
		}
		for name := range l.Means {
			if k.Values[name] == "" {
				problem("%s has no value %q", l.Kind, name)
			}
		}
		// The page gets the meaning of every value, also of those that mean the same everywhere.
		l.Types = k.Values
		all := map[string]string{}
		for name := range k.Values {
			if all[name] = l.Means[name]; all[name] == "" {
				all[name], used[name] = t.Lines.Means[name], true
			}
			if all[name] == "" {
				problem("nothing about the value %q in %s", name, l.Kind)
			}
		}
		l.Means = all
	}
	if len(lines) != len(kinds) {
		problem("%s isn't in protocol/lines.json", lines[len(kinds)].Kind)
	}
	for _, name := range slices.Sorted(maps.Keys(t.Lines.Means)) {
		if !used[name] {
			problem("nobody needs the meaning of %q", name)
		}
	}
	return errors.Join(problems...)
}
