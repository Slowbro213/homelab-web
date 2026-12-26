package pages

import (
	"encoding/json/v2"
	"errors"
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"time"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/routes"
	"go.yaml.in/yaml/v4"
)

// Texts is everything that the page says and that isn't written in its template.
type Texts struct {
	Floors   [][]Zone // the map, from top to bottom
	Parts    []Part
	Machines []Machine
	Gate     Gate
	Asleep   []Sleeper
	Log      Log
}

// Machine is what's written on a laptop's plate.
type Machine struct{ Name, Shape, Model, Processor, Memory, Disk, Duty string }

// Sleeper is something that's switched off until it's needed.
type Sleeper struct {
	Title, Space, Name string
	Copies             int
	Rule, Visit        string
}

// Log is what went wrong, and which alarms went off.
type Log struct {
	Windows []Name
	Entries []struct {
		Day   time.Time
		Title string
		Steps []struct {
			At, Text   string
			Rang, Dark []string
		}
		Since, Read string
	}
}

func (l *Log) read(from Sources) error {
	if err := load(from.Content, "log.yaml", l); err != nil {
		return err
	}
	var problems []error
	before := time.Now().AddDate(1, 0, 0)
	for _, e := range l.Entries {
		if e.Day.After(before) || e.Title == "" || e.Since == "" || len(e.Steps) < 2 {
			problems = append(problems, fmt.Errorf("content/log.yaml: %q lacks something, or isn't in its place", e.Title))
		}
		before = e.Day
		for _, s := range e.Steps {
			for _, id := range slices.Concat(s.Rang, s.Dark) {
				if !slices.ContainsFunc(l.Windows, func(w Name) bool { return w.ID == id }) {
					problems = append(problems, fmt.Errorf("content/log.yaml: there's no window %s", id))
				}
			}
		}
	}
	return errors.Join(problems...)
}

// Gate is the manifest that visitors try to get past the guards.
type Gate struct {
	Switches []struct{ ID, Title, Why string }
	Lines    []struct {
		Text   string `json:"text"`
		If     string `json:"if"`
		Unless string `json:"unless"`
	}
}

// Zone is an area of the map.
type Zone struct {
	ID, Title string
	Floor     int
	Columns   [][]Part `yaml:"-"`
}

// Part is something that runs in the homelab. content/parts.yaml says what its
// fields mean.
type Part struct {
	ID, Title, Space string
	Pods             []string
	Zone             string
	Column, Lamps    int
	What, Why        string
	Read, Visit      string

	Online        string `yaml:"-"` // how far it gets outside
	Asks, AskedBy []Name `yaml:"-"` // the parts it may connect to, and those that may connect to it
}

// Name is enough to link to a part.
type Name struct{ ID, Title string }

func read(from Sources) (Texts, error) {
	var texts Texts
	return texts, errors.Join(texts.readParts(from), load(from.Content, "machines.yaml", &texts.Machines), load(from.Content, "asleep.yaml", &texts.Asleep), texts.Gate.read(from), texts.Log.read(from))
}

// Parts returns the parts without what the network rules say about them.
func Parts(content fs.FS) (zones []Zone, parts []Part, err error) {
	var file struct {
		Zones []Zone
		Parts []Part
	}
	err = load(content, "parts.yaml", &file)
	return file.Zones, file.Parts, err
}

func load(content fs.FS, name string, into any) error {
	text, err := fs.ReadFile(content, name)
	if err != nil {
		return err
	}
	d, err := yaml.NewLoader(strings.NewReader(string(text)), yaml.WithKnownFields())
	if err == nil {
		err = d.Load(into)
	}
	if err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}

// Of says which part a program belongs to: the one that asks for it by name, or else
// the one that takes the rest of its namespace.
func Of(parts []Part, space, name string) string {
	rest := ""
	for _, p := range parts {
		if p.Space != space {
			continue
		}
		if len(p.Pods) == 0 {
			rest = p.ID
		} else if slices.ContainsFunc(p.Pods, func(pod string) bool { return strings.HasPrefix(name, pod) }) {
			return p.ID
		}
	}
	return rest
}

var plainID = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

func (g *Gate) read(from Sources) error {
	if err := load(from.Content, "gate.yaml", &g.Switches); err != nil {
		return err
	}
	var file struct {
		Switches []string `json:"switches"`
		Lines    any      `json:"lines"`
	}
	file.Lines = &g.Lines
	text, err := fs.ReadFile(from.Protocol, "gate.json")
	if err == nil {
		err = json.Unmarshal(text, &file)
	}
	if err != nil {
		return fmt.Errorf("gate.json: %w", err)
	}
	// keyhole wants to hear them in this order.
	if !slices.EqualFunc(g.Switches, file.Switches, func(s struct{ ID, Title, Why string }, id string) bool {
		return s.ID == id && s.Title != "" && s.Why != ""
	}) {
		return fmt.Errorf("content/gate.yaml doesn't have exactly the switches of gate.json: %v", file.Switches)
	}
	return nil
}

func (t *Texts) readParts(from Sources) error {
	zones, parts, err := Parts(from.Content)
	if err != nil {
		return err
	}
	var may map[string]routes.Part
	text, err := fs.ReadFile(from.Content, "routes.json")
	if err == nil {
		err = json.Unmarshal(text, &may)
	}
	if err != nil {
		return fmt.Errorf("routes.json: %w", err)
	}
	var problems []error
	problem := func(format string, a ...any) {
		problems = append(problems, fmt.Errorf("content/parts.yaml: "+format, a...))
	}
	names := map[string]Name{}
	for _, p := range parts {
		if _, ok := names[p.ID]; ok || !plainID.MatchString(p.ID) {
			problem("%q isn't a name of its own", p.ID)
		}
		names[p.ID] = Name{p.ID, p.Title}
	}
	for id, p := range may {
		for _, other := range append(p.Asks, id) {
			if _, ok := names[other]; !ok {
				problem("the routes know %q, which isn't on the map", other)
			}
		}
	}
	for i := range parts {
		p := &parts[i]
		if p.Title == "" || p.What == "" || p.Lamps < 1 || p.Column < 1 || p.Column > 5 {
			problem("%s lacks something", p.ID)
		}
		p.Online = may[p.ID].Online
		for _, other := range parts {
			if slices.Contains(may[p.ID].Asks, other.ID) {
				p.Asks = append(p.Asks, names[other.ID])
			}
			if slices.Contains(may[other.ID].Asks, p.ID) {
				p.AskedBy = append(p.AskedBy, names[other.ID])
			}
		}
		z := slices.IndexFunc(zones, func(z Zone) bool { return z.ID == p.Zone })
		if z < 0 {
			problem("%s is in zone %q, which isn't there", p.ID, p.Zone)
			continue
		}
		columns := &zones[z].Columns
		if last := len(*columns) - 1; last >= 0 && (*columns)[last][0].Column == p.Column {
			(*columns)[last] = append((*columns)[last], *p)
		} else {
			*columns = append(*columns, []Part{*p})
		}
	}
	t.Parts = parts
	for _, z := range zones {
		for len(t.Floors) < z.Floor {
			t.Floors = append(t.Floors, nil)
		}
		t.Floors[z.Floor-1] = append(t.Floors[z.Floor-1], z)
	}

	public, err := fs.ReadFile(from.Protocol, "parts.txt")
	if err != nil {
		return err
	}
	spaces := strings.Fields(string(public))
	for _, space := range spaces {
		if !slices.ContainsFunc(parts, func(p Part) bool { return p.Space == space }) && !slices.Contains(empty, space) {
			problem("nothing about the namespace %s", space)
		}
	}
	for _, p := range parts {
		if !slices.Contains(spaces, p.Space) {
			problem("%s is in the namespace %s, which keyhole never names", p.ID, p.Space)
		}
	}
	return errors.Join(problems...)
}

// Namespaces in which nothing ever runs.
var empty = []string{"default", "glovebox-gate", "kube-node-lease", "kube-public"}
