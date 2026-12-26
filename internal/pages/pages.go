// Package pages makes the site out of its texts, look and scripts.
package pages

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"path"
	"strings"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/bundle"
	"git.thanaspapa.com/thanas-papa/homelab-web/internal/hosting"
)

// Sources are the folders that the site is made of.
type Sources struct {
	Content  fs.FS // what it says
	Web      fs.FS // how it looks and what it does
	Protocol fs.FS // what it and keyhole have agreed on
}

// Build returns all files of the site.
func Build(from Sources) (hosting.Files, error) {
	texts, err := read(from)
	if err != nil {
		return nil, err
	}
	a := assets{web: from.Web, files: hosting.Files{}}
	pages, err := template.New("").Funcs(template.FuncMap{
		"asset": a.file, "style": a.style, "script": a.script, "note": note, "ticks": ticks, "callers": callers, "add": func(a, b int) int { return a + b },
	}).ParseFS(from.Web, "pages/*.html")
	if err != nil {
		return nil, err
	}
	var problems []error
	for _, name := range []string{"index.html", "404.html"} {
		var out bytes.Buffer
		if err := pages.ExecuteTemplate(&out, name, texts); err != nil {
			problems = append(problems, err)
			continue
		}
		a.files[name] = out.Bytes()
	}
	for _, name := range []string{"_headers", "robots.txt"} {
		content, err := fs.ReadFile(from.Web, name)
		if err != nil {
			problems = append(problems, err)
			continue
		}
		a.files[name] = content
	}
	if err := errors.Join(problems...); err != nil {
		return nil, err
	}
	return a.files, nil
}

// note is the address of a published note about the homelab.
func note(name string) string {
	return "https://thanaspapa.com/homelab/" + name
}

// assets are files whose names change with their content, so browsers can keep them
// forever.
type assets struct {
	web   fs.FS
	files hosting.Files
}

func (a assets) add(name string, content []byte) string {
	kind, sum := path.Ext(name), sha256.Sum256(content)
	online := fmt.Sprintf("assets/%s.%x%s", strings.TrimSuffix(path.Base(name), kind), sum[:5], kind)
	a.files[online] = content
	return "/" + online
}

func (a assets) file(name string) (string, error) {
	content, err := fs.ReadFile(a.web, name)
	if err != nil {
		return "", err
	}
	return a.add(name, content), nil
}

func (a assets) style(name string) (string, error) {
	content, err := bundle.Bundle(a.web, name, a.file)
	return a.add(name, content), err
}

func (a assets) script(name string) (string, error) {
	content, err := bundle.Bundle(a.web, name, a.file)
	return a.add(strings.TrimSuffix(name, ".ts")+".js", content), err
}

// Tick is a mark on the scale of a meter.
type Tick struct {
	Number int
	Y      float64
	Long   bool
}

// ticks makes a scale of 120 pixels that begins 12 pixels from the top.
func ticks(from, to, step int) (list []Tick) {
	for n := from; n <= to; n += step {
		list = append(list, Tick{n, 132 - 120*float64(n-from)/float64(to-from), n%10 == 0})
	}
	return list
}

// Box is a box with a name in it, in the drawing of who calls whom.
type Box struct {
	Text    string
	X, Y, W int
	TX, TY  int
}

func callers() (list []Box) {
	for _, b := range []Box{{Text: "You"}, {Text: "keyhole", X: 360, W: 192}, {Text: "glove", X: 744}, {Text: "The glovebox", X: 1080}, {Text: "lookout", X: 744, Y: 120}, {Text: "Everything else", X: 1080, Y: 120}} {
		if b.W == 0 {
			b.W = 168
		}
		b.Y += 12
		b.TX, b.TY = b.X+b.W/2, b.Y+25
		list = append(list, b)
	}
	return list
}
