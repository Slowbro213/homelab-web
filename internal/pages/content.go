package pages

import (
	"encoding/json/v2"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/Slowbro213/homelab-web/internal/routes"
	"go.yaml.in/yaml/v4"
)

// Texts is everything that the page says and that isn't written in its template.
type Texts struct {
	Zones    []Zone // the layers above Kubernetes, from the lowest to the highest
	Parts    []Part
	Logos    []Logo
	Outside  []Outside
	Machines []Machine
	Gate     Gate
	Asleep   []Sleeper
	Ways     Ways
	Lines    Lines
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
		Parts []string // what it was about, as in parts.yaml, or the name of a laptop
		Steps []struct {
			At, Text   string
			Rang, Dark []string
		}
		Since, Read string
	}
}

// Name is the title of an alarm.
func (l Log) Name(id string) string {
	for _, w := range l.Windows {
		if w.ID == id {
			return w.Title
		}
	}
	return id
}

func (l *Log) read(from Sources) error {
	if err := load(from.Content, "log.yaml", l); err != nil {
		return err
	}
	var problems []error
	before := time.Now().AddDate(1, 0, 0)
	for _, e := range l.Entries {
		if e.Day.After(before) || e.Title == "" || e.Since == "" || len(e.Steps) < 2 || len(e.Parts) == 0 {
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

// Zone is a layer of the cluster, with the parts that lie on it.
type Zone struct {
	ID, Title, About string
	Parts            []Part `yaml:"-"`
}

// Outside is something that the homelab uses and that isn't in the cluster.
type Outside struct{ ID, Title, Group, What, Why, Read, Visit, Code string }

// Part is something that runs in the cluster. content/parts.yaml says what its
// fields mean.
type Part struct {
	ID, Title, Space  string
	Pods              []string
	Zone              string
	Usual             int // how many pods it has on a normal day
	What, Why         string
	Read, Visit, Code string
	Here              struct{ Chapter, Says string }

	Logo  string
	Face  string            // the program that has the logo in the drawing
	Signs map[string]string // the other programs that have one, and which

	Online        string `yaml:"-"` // how far it gets outside
	Asks, AskedBy []Name `yaml:"-"` // the parts it may connect to, and those that may connect to it
}

// Address is where one can visit it, as a browser would show it.
func (p Part) Address() string { return strings.TrimPrefix(p.Visit, "https://") }

// Logo is something that's cut out of a sheet: the line along which it's cut, and what's
// printed on it.
type Logo struct {
	ID    string
	Paths template.HTML
}

// Name is enough to link to a part.
type Name struct{ ID, Title string }

func read(from Sources) (Texts, error) {
	var texts Texts
	return texts, errors.Join(texts.readParts(from), texts.readLines(from), texts.readLogos(from), texts.readOutside(from), texts.readWays(from), load(from.Content, "machines.yaml", &texts.Machines), load(from.Content, "asleep.yaml", &texts.Asleep), texts.Gate.read(from), texts.Log.read(from), texts.agree())
}

// agree checks that whatever the texts say about the drawing is in it.
func (t *Texts) agree() error {
	var problems []error
	for _, e := range t.Log.Entries {
		for _, id := range e.Parts {
			if !slices.ContainsFunc(t.Parts, func(p Part) bool { return p.ID == id }) && !slices.ContainsFunc(t.Machines, func(m Machine) bool { return m.Name == id }) {
				problems = append(problems, fmt.Errorf("content/log.yaml: %q is about %q, which isn't there", e.Title, id))
			}
		}
	}
	return errors.Join(problems...)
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
				problem("the routes know %q, which isn't there", other)
			}
		}
	}
	for i := range parts {
		p := &parts[i]
		if p.Title == "" || p.What == "" || p.Usual < 1 {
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
		zones[z].Parts = append(zones[z].Parts, *p)
	}
	t.Parts, t.Zones = parts, zones
	for _, z := range zones {
		if z.Title == "" || z.About == "" || len(z.Parts) == 0 {
			problem("the zone %s lacks something", z.ID)
		}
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

// These are written into the page as they are, so nothing else may be in them.
var logo = regexp.MustCompile(`^<svg xmlns="http://www\.w3\.org/2000/svg" viewBox="-14 -14 28 28">(<path d="[-\w. ]+"/><path transform="translate\(-12 -12\)(?: scale\([\d.]+\))?"(?: fill-rule="evenodd")? d="[-\w., ]+"/>)</svg>\s*$`)

func (t *Texts) readLogos(from Sources) error {
	files, err := fs.Glob(from.Web, "art/logos/*.svg")
	if err != nil {
		return err
	}
	var problems []error
	wanted := map[string]bool{}
	for _, p := range t.Parts {
		// Only keyhole and the glass box look like nothing else.
		if (p.Logo == "") != (p.Zone == "you") {
			problems = append(problems, fmt.Errorf("content/parts.yaml: %s needs a logo, or has one too many", p.ID))
		}
		wanted[p.Logo] = true
		for _, name := range p.Signs {
			wanted[name] = true
		}
	}
	for _, l := range t.Lines.Lines {
		wanted[l.Logo] = true
	}
	delete(wanted, "")
	for _, name := range files {
		id := strings.TrimSuffix(path.Base(name), ".svg")
		text, err := fs.ReadFile(from.Web, name)
		if err != nil {
			return err
		}
		if m := logo.FindSubmatch(text); m == nil {
			problems = append(problems, fmt.Errorf("web/%s: make it with web/art/logos.mjs", name))
		} else if !wanted[id] {
			problems = append(problems, fmt.Errorf("web/%s: nobody needs it", name))
		} else {
			t.Logos = append(t.Logos, Logo{id, template.HTML(m[1])})
		}
		delete(wanted, id)
	}
	for _, id := range slices.Sorted(maps.Keys(wanted)) {
		problems = append(problems, fmt.Errorf("content: there's no logo %q in web/art/logos", id))
	}
	return errors.Join(problems...)
}

func (t *Texts) readOutside(from Sources) error {
	if err := load(from.Content, "outside.yaml", &t.Outside); err != nil {
		return err
	}
	for i, o := range t.Outside {
		if o.Title == "" || o.What == "" || o.Group == "" || !plainID.MatchString(o.ID) || slices.ContainsFunc(t.Outside[:i], func(p Outside) bool { return p.ID == o.ID }) || slices.ContainsFunc(t.Parts, func(p Part) bool { return p.ID == o.ID }) {
			return fmt.Errorf("content/outside.yaml: %q lacks something, or isn't a name of its own", o.ID)
		}
	}
	return nil
}

// Namespaces in which nothing ever runs.
var empty = []string{"default", "glovebox-gate", "kube-node-lease", "kube-public"}
