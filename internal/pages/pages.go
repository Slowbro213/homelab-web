// Package pages makes the site out of its texts, look and scripts.
package pages

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"maps"
	"path"
	"slices"
	"strings"

	"github.com/Slowbro213/homelab-web/internal/bundle"
	"github.com/Slowbro213/homelab-web/internal/hosting"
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
		"asset": a.file, "style": a.style, "script": a.script, "note": note,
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
	// Browsers may keep these forever. One rule for the whole folder would also make them
	// remember that a file is missing, which can happen in the middle of a release.
	for _, name := range slices.Sorted(maps.Keys(a.files)) {
		if strings.HasPrefix(name, "assets/") {
			a.files["_headers"] = fmt.Appendf(a.files["_headers"], "\n/%s\n  Cache-Control: public, max-age=31536000, immutable\n", name)
		}
	}
	return a.files, nil
}

// note is the address of a published note about the homelab.
func note(name string) string {
	return "https://thanaspapa.com/homelab/" + name
}

// assets are files whose names change with their content.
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
