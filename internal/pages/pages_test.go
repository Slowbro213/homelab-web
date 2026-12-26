package pages

import (
	"io/fs"
	"net/http/httptest"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/Slowbro213/homelab-web/internal/hosting"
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
	if asked = slices.Compact(asked); !slices.Equal(asked, allowed) {
		t.Errorf("the page asks %v, and may ask %v", asked, allowed)
	}
	// Scripts and pages have to agree on names.
	ids, size := find(page, ` id="([^"]*)"`), 0
	for name, content := range files {
		if strings.HasSuffix(name, ".js") {
			size += len(content)
		}
	}
	if size < 10_000 || size > 140_000 {
		t.Errorf("the scripts have %d bytes", size)
	}
	for name, script := range folder(t, "chapters") {
		for _, id := range find(script, `[^.\w]get(?:<\w+>)?\("([^"]*)"\)`) {
			if !slices.Contains(ids, id) {
				t.Errorf("%s looks for #%s, which isn't there", name, id)
			}
		}
	}
	model := folder(t, "model")
	for _, scene := range find(page, ` data-scene="([^"]*)"`) {
		if !regexp.MustCompile(`(?m)^  ` + scene + `: `).MatchString(model["scenes.ts"]) {
			t.Errorf("there's no scene %s", scene)
		}
	}
	look := folder(t, "look")["base.css"]
	for _, color := range find(page, ` data-color="([^"]*)"`) {
		if !strings.Contains(look, `[data-color="`+color+`"]`) && !strings.Contains(look, `[data-color=`+color+`]`) {
			t.Errorf("nobody knows the color of %s", color)
		}
	}
	for _, part := range find(page, ` data-at="([^"]*)"`) {
		// A request comes from the visitor.
		if part != "you" && !slices.Contains(ids, "part-"+part) {
			t.Errorf("something goes through %s, which has no card", part)
		}
	}
	if _, ok := files["_headers"]; !ok || len(files) < 10 {
		t.Errorf("only %d files", len(files))
	}
	if _, err := hosting.Read(memory(files)); err != nil {
		t.Errorf("the host can't read it: %v", err)
	}
}

// Browsers keep the files that belong to the page forever, because their names change with
// their content. They must not keep the answer that one is missing: that can happen to
// whoever comes in the middle of a release.
func TestKept(t *testing.T) {
	files, err := Build(sources(t))
	if err != nil {
		t.Fatal(err)
	}
	host := files.Handler()
	kept := func(name string) bool {
		w := httptest.NewRecorder()
		host.ServeHTTP(w, httptest.NewRequest("GET", "/"+name, nil))
		return strings.Contains(w.Header().Get("Cache-Control"), "immutable")
	}
	for name := range files {
		if got, want := kept(name), strings.HasPrefix(name, "assets/"); got != want {
			t.Errorf("%s: kept is %v, want %v", name, got, want)
		}
	}
	if kept("assets/main.0123456789.js") {
		t.Error("browsers would remember that a file is missing")
	}
}

// The styles put the drawing next to the text, and the script has to know when.
func TestWide(t *testing.T) {
	wide := find(folder(t, "chapters")["dom.ts"], `wide = matchMedia\("([^"]*)"\)`)
	if len(wide) != 1 {
		t.Fatalf("dom.ts says %q", wide)
	}
	seen := 0
	for name, style := range folder(t, "look") {
		for _, asked := range find(style, `@media (\(min-width[^{]*\)) *\{`) {
			seen++
			if asked != wide[0] {
				t.Errorf("%s asks for %q, and the script for %q", name, asked, wide[0])
			}
		}
	}
	if seen < 5 {
		t.Errorf("only %d styles ask", seen)
	}
}

// folder returns the files in a folder of web/.
func folder(t *testing.T, name string) map[string]string {
	t.Helper()
	web, files := sources(t).Web, map[string]string{}
	entries, err := fs.ReadDir(web, name)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		text, err := fs.ReadFile(web, name+"/"+e.Name())
		if err != nil {
			t.Fatal(err)
		}
		files[e.Name()] = string(text)
	}
	return files
}

func memory(files hosting.Files) fstest.MapFS {
	all := fstest.MapFS{}
	for name, content := range files {
		all[name] = &fstest.MapFile{Data: content}
	}
	return all
}

func TestParts(t *testing.T) {
	texts, err := read(sources(t))
	if err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, zone := range texts.Zones {
		seen += len(zone.Parts)
	}
	if seen != len(texts.Parts) || seen < 30 || len(texts.Zones) != 6 {
		t.Errorf("%d parts on %d layers, out of %d", seen, len(texts.Zones), len(texts.Parts))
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
	if len(texts.Machines) != 2 || len(texts.Outside) == 0 || len(texts.Asleep) == 0 || len(texts.Log.Entries) == 0 || len(texts.Ways.Requests) == 0 || len(texts.Logos) == 0 || len(texts.Lines.Lines) == 0 {
		t.Errorf("something is missing: %d machines, %d outside, %d asleep, %d entries, %d requests, %d logos, %d lines", len(texts.Machines), len(texts.Outside), len(texts.Asleep), len(texts.Log.Entries), len(texts.Ways.Requests), len(texts.Logos), len(texts.Lines.Lines))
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
		"an entry about nobody":     {"log.yaml", "    parts: [", "    parts: [no-such-part, ", "no-such-part"},
		"two with the same name":    {"outside.yaml", "- id: cloud-names", "- id: traefik", "traefik"},
		"a switch too many":         {"gate.yaml", "- id: root", "- id: toor", "gate.yaml"},
		"a route to nowhere":        {"routes.json", `"traefik": {`, `"nobody": {`, "nobody"},
		"a stop that isn't there":   {"ways.yaml", "- at: alarm-clock", "- at: doorbell", "doorbell"},
		"a stop that says too much": {"ways.yaml", "does: Puts the page together", "does: Puts the whole page together for you", `"gitea"`},
		"a way that's closed":       {"ways.yaml", "- at: glovebox", "- at: vault", "can't get from traefik to vault"},
		"a part without its logo":   {"parts.yaml", "    logo: postgres\n", "", "postgres needs a logo"},
		"a logo that isn't there":   {"parts.yaml", "    logo: traefik", "    logo: treafik", "treafik"},
		"a line without a text":     {"lines.yaml", "  - kind: zot.pushed", "  - kind: zot.pulled", "zot.pushed should be in place"},
		"a line from nobody":        {"lines.yaml", "    part: zot", "    part: zoo", `"zoo"`},
		"a line with a hole":        {"lines.yaml", "version of {image}", "version of {picture}", `zot.pushed has no value "picture"`},
		"a value without a meaning": {"lines.yaml", "      image: The name of the image\n", "      image: ''\n", `nothing about the value "image"`},
	} {
		broken := fstest.MapFS{}
		for _, file := range []string{"asleep.yaml", "gate.yaml", "lines.yaml", "log.yaml", "machines.yaml", "outside.yaml", "parts.yaml", "routes.json", "ways.yaml"} {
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
