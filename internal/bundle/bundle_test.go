package bundle

import (
	"strings"
	"testing"
	"testing/fstest"
)

func files(pairs ...string) fstest.MapFS {
	fsys := fstest.MapFS{}
	for i := 0; i < len(pairs); i += 2 {
		fsys[pairs[i]] = &fstest.MapFile{Data: []byte(pairs[i+1])}
	}
	return fsys
}

func online(name string) (string, error) {
	return "/assets/" + name[strings.LastIndex(name, "/")+1:], nil
}

func TestScripts(t *testing.T) {
	got, err := Bundle(files(
		"panel/main.ts", `import { add } from "./sum.ts"; const n: number = add(40, 2); console.log(n);`,
		"panel/sum.ts", `export const add = (a: number, b: number): number => a + b; export const unused = "not needed";`,
	), "panel/main.ts", online)
	if err != nil {
		t.Fatal(err)
	}
	if s := string(got); !strings.Contains(s, "console.log") || strings.Contains(s, "not needed") || strings.Contains(s, "number") {
		t.Errorf("got %s", s)
	}
}

func TestStyles(t *testing.T) {
	got, err := Bundle(files(
		"look/site.css", `@import "./lamp.css"; body { color: red }`,
		"look/lamp.css", `@font-face { font-family: X; src: url("../fonts/x.woff2") }`,
		"fonts/x.woff2", "",
	), "look/site.css", online)
	if err != nil {
		t.Fatal(err)
	}
	if s := string(got); !strings.Contains(s, "/assets/x.woff2") || !strings.Contains(s, "body{color:red}") {
		t.Errorf("got %s", s)
	}
}

func TestNothingFromElsewhere(t *testing.T) {
	for name, fsys := range map[string]fstest.MapFS{
		"a package":      files("main.ts", `import x from "lodash"; x()`),
		"a missing file": files("main.ts", `import x from "./x.ts"; x()`),
		"a mistake":      files("main.ts", "let = = 3"),
	} {
		if _, err := Bundle(fsys, "main.ts", online); err == nil || !strings.Contains(err.Error(), "main.ts") {
			t.Errorf("%s: got %v", name, err)
		}
	}
	if _, err := Bundle(files("a.css", `a { background: url(https://example.com/a.png) }`), "a.css", online); err == nil {
		t.Error("a style may load a picture from another host")
	}
}
