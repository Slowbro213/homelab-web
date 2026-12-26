package pages

import (
	"io/fs"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/hosting"
)

func sources(t *testing.T) Sources {
	t.Helper()
	sub := func(name string) fs.FS {
		dir, err := fs.Sub(os.DirFS("../.."), name)
		if err != nil {
			t.Fatal(err)
		}
		return dir
	}
	return Sources{Content: sub("content"), Web: sub("web"), Protocol: sub("protocol")}
}

func find(text, pattern string) (list []string) {
	for _, m := range regexp.MustCompile(pattern).FindAllStringSubmatch(text, -1) {
		list = append(list, m[1])
	}
	return list
}

// The site as it goes online.
func TestSite(t *testing.T) {
	files, err := Build(sources(t))
	if err != nil {
		t.Fatal(err)
	}
	policy := string(files["_headers"])
	for _, name := range []string{"index.html", "404.html"} {
		page := string(files[name])
		// The policy in _headers wouldn't let any of these work.
		for _, m := range find(page, `(<style|<script>|javascript:| style=| on[a-z]+=)`) {
			t.Errorf("%s has a %q in it", name, m)
		}
		for _, link := range find(page, `(?:href|src)="(/[^"#]*)"`) {
			if _, ok := files[strings.TrimPrefix(link, "/")]; !ok && link != "/" {
				t.Errorf("%s: %s isn't there", name, link)
			}
		}
		ids := find(page, ` id="([^"]*)"`)
		for _, link := range find(page, `href="#([^"]*)"`) {
			if !slices.Contains(ids, link) {
				t.Errorf("%s: #%s leads nowhere", name, link)
			}
		}
		slices.Sort(ids)
		if n := len(ids); len(slices.Compact(ids)) != n {
			t.Errorf("%s uses an id twice", name)
		}
	}
	page := string(files["index.html"])
	// Everything that the page asks has to be in the policy, and nothing else.
	asked := append(find(page, `data-visit="(https://[^/"]*)`), find(page, `data-keyhole="([^"]*)"`)...)
	allowed := strings.Fields(find(policy, `connect-src 'self' ([^;]*);`)[0])
	slices.Sort(asked)
	slices.Sort(allowed)
	if !slices.Equal(asked, allowed) {
		t.Errorf("the page asks %v, and may ask %v", asked, allowed)
	}
	// Scripts and pages have to agree on names.
	var scripts strings.Builder
	for name, content := range files {
		if strings.HasSuffix(name, ".js") {
			scripts.Write(content)
		}
	}
	if scripts.Len() < 10_000 || scripts.Len() > 80_000 {
		t.Errorf("the scripts have %d bytes", scripts.Len())
	}
	if _, ok := files["_headers"]; !ok || len(files) < 12 {
		t.Errorf("only %d files", len(files))
	}
	if _, err := hosting.Read(memory(files)); err != nil {
		t.Errorf("the host can't read it: %v", err)
	}
}

func memory(files hosting.Files) fstest.MapFS {
	all := fstest.MapFS{}
	for name, content := range files {
		all[name] = &fstest.MapFile{Data: content}
	}
	return all
}

func TestMap(t *testing.T) {
	texts, err := read(sources(t))
	if err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, floor := range texts.Floors {
		for _, zone := range floor {
			for _, column := range zone.Columns {
				seen += len(column)
			}
		}
	}
	if seen != len(texts.Parts) || seen < 30 {
		t.Errorf("%d parts on the wall, out of %d", seen, len(texts.Parts))
	}
	// Who asks somebody is on their list as well.
	for _, p := range texts.Parts {
		for _, other := range p.Asks {
			i := slices.IndexFunc(texts.Parts, func(o Part) bool { return o.ID == other.ID })
			if !slices.Contains(texts.Parts[i].AskedBy, Name{p.ID, p.Title}) {
				t.Errorf("%s asks %s, which doesn't know that", p.ID, other.ID)
			}
		}
	}
	if len(texts.Machines) != 2 || len(texts.Asleep) == 0 || len(texts.Log.Entries) == 0 {
		t.Errorf("something is missing: %d machines, %d asleep, %d entries", len(texts.Machines), len(texts.Asleep), len(texts.Log.Entries))
	}
}

func TestOf(t *testing.T) {
	parts := []Part{{ID: "chart", Space: "monitoring", Pods: []string{"loki"}}, {ID: "rest", Space: "monitoring"}, {ID: "only", Space: "vault", Pods: []string{"vault-0"}}}
	for in, want := range map[[2]string]string{{"monitoring", "loki-0"}: "chart", {"monitoring", "grafana-1"}: "rest", {"vault", "vault-0"}: "only", {"vault", "other"}: "", {"nowhere", "x"}: ""} {
		if got := Of(parts, in[0], in[1]); got != want {
			t.Errorf("%v belongs to %q, want %q", in, got, want)
		}
	}
}

// Mistakes in the content don't get online.
func TestMistakes(t *testing.T) {
	good := sources(t)
	for name, c := range map[string]struct{ file, from, to, want string }{
		"a part without a text":     {"parts.yaml", "    what:", "    why:", "parts.yaml"},
		"a field that isn't one":    {"parts.yaml", "    what:", "    whta:", "whta"},
		"a zone that isn't there":   {"parts.yaml", "    zone: in", "    zone: out-there", "out-there"},
		"a strange name":            {"parts.yaml", "  - id: traefik", "  - id: Traefik!", "isn't a name of its own"},
		"a window that isn't there": {"log.yaml", "rang: [", "rang: [no-such-alarm, ", "no-such-alarm"},
		"a switch too many":         {"gate.yaml", "- id: root", "- id: toor", "gate.yaml"},
		"a route to nowhere":        {"routes.json", `"traefik": {`, `"nobody": {`, "nobody"},
	} {
		broken := fstest.MapFS{}
		for _, file := range []string{"asleep.yaml", "gate.yaml", "log.yaml", "machines.yaml", "parts.yaml", "routes.json"} {
			text, err := fs.ReadFile(good.Content, file)
			if err != nil {
				t.Fatal(err)
			}
			if file == c.file {
				if !strings.Contains(string(text), c.from) {
					t.Errorf("%s: there's no %q in %s", name, c.from, file)
				}
				text = []byte(strings.Replace(string(text), c.from, c.to, 1))
			}
			broken[file] = &fstest.MapFile{Data: text}
		}
		_, err := read(Sources{Content: broken, Web: good.Web, Protocol: good.Protocol})
		if err == nil || !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestTicks(t *testing.T) {
	scale := ticks(20, 100, 5)
	if first, last := scale[0], scale[len(scale)-1]; len(scale) != 17 || first != (Tick{20, 132, true}) || last != (Tick{100, 12, true}) || scale[1].Long {
		t.Errorf("a strange scale: %v", scale)
	}
}
