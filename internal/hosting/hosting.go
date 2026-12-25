// Package hosting answers requests for the built site. The homelab serves it with
// this, links are checked with it, and it shows the site locally. Addresses and the
// _headers file follow the rules of Cloudflare's static hosting.
package hosting

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"net/http"
	"path"
	"slices"
	"strings"
	"time"
)

// Files holds a built site: path without a leading slash, and content.
type Files map[string][]byte

// Read returns everything in a folder.
func Read(dir fs.FS) (Files, error) {
	files := Files{}
	err := fs.WalkDir(dir, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		files[name], err = fs.ReadFile(dir, name)
		return err
	})
	return files, err
}

// Find returns the file shown for an address, or the address it redirects to.
// Both are empty when there is nothing there. These are Cloudflare's rules for
// html_handling "auto-trailing-slash".
func (f Files) Find(address string) (file, redirect string) {
	has := func(name string) bool { _, ok := f[name]; return ok }
	name := strings.TrimPrefix(address, "/")
	folder := strings.TrimSuffix(name, "/")
	switch {
	case name == "" || strings.HasSuffix(name, "/"):
		if has(name + "index.html") {
			return name + "index.html", ""
		}
		if folder != "" && has(folder+".html") {
			return "", "/" + folder
		}
	case strings.HasSuffix(name, ".html") && has(name):
		plain := strings.TrimSuffix(name, ".html")
		if path.Base(plain) == "index" {
			return "", "/" + strings.TrimSuffix(plain, "index")
		}
		return "", "/" + plain
	case has(name):
		return name, ""
	case has(name + ".html"):
		if path.Base(name) == "index" {
			return "", "/" + strings.TrimSuffix(name, "index")
		}
		return name + ".html", ""
	case has(name + "/index.html"):
		return "", "/" + name + "/"
	}
	return "", ""
}

var types = map[string]string{
	".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
	".json": "application/json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".pdf": "application/pdf", ".woff2": "font/woff2",
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
	".wasm": "application/wasm", ".onnx": "application/octet-stream",
}

// Handler serves the site, with the headers from its _headers file.
func (f Files) Handler() http.Handler {
	rules := parseHeaders(string(f["_headers"]))
	tags := make(map[string]string, len(f))
	for name, content := range f {
		sum := sha256.Sum256(content)
		tags[name] = `"` + hex.EncodeToString(sum[:16]) + `"`
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
		ours := map[string]bool{}
		for _, rule := range rules {
			rule.apply(r.URL.Path, w.Header(), ours)
		}
		file, redirect := f.Find(r.URL.Path)
		if redirect != "" {
			http.Redirect(w, r, redirect, http.StatusTemporaryRedirect)
			return
		}
		if file == "" || strings.HasPrefix(file, "_") {
			// Whatever is missing may be there after the next release, so nobody
			// may remember this, also not where files are kept forever.
			w.Header().Del("Cloudflare-CDN-Cache-Control")
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", types[".html"])
			w.WriteHeader(http.StatusNotFound)
			if r.Method != http.MethodHead {
				w.Write(f["404.html"])
			}
			return
		}
		w.Header().Set("Content-Type", types[path.Ext(file)])
		w.Header().Set("ETag", tags[file])
		// This also answers questions about the ETag, and for a part of a file.
		http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(f[file]))
	})
}

// rule is what a _headers file says about some addresses.
type rule struct {
	pattern string // an exact path, or a prefix ending in *
	set     [][2]string
	remove  []string
}

// parseHeaders returns the rules in the order in which Cloudflare applies them:
// that of their patterns, not that of the file. Two blocks with one pattern are
// one rule.
func parseHeaders(text string) []*rule {
	var rules []*rule
	var current *rule
	for line := range strings.Lines(text) {
		trimmed := strings.TrimSpace(line)
		switch {
		case trimmed == "" || strings.HasPrefix(trimmed, "#"):
		case strings.HasPrefix(trimmed, "/"):
			if i := slices.IndexFunc(rules, func(r *rule) bool { return r.pattern == trimmed }); i >= 0 {
				current = rules[i]
				continue
			}
			current = &rule{pattern: trimmed}
			rules = append(rules, current)
		case current == nil:
		case strings.HasPrefix(trimmed, "! "):
			current.remove = append(current.remove, trimmed[2:])
		default:
			name, value, _ := strings.Cut(trimmed, ":")
			current.set = append(current.set, [2]string{name, strings.TrimSpace(value)})
		}
	}
	slices.SortFunc(rules, func(a, b *rule) int { return strings.Compare(a.pattern, b.pattern) })
	return rules
}

// apply changes the headers of an answer. `ours` remembers which ones came from
// a rule: these get a second value, while Cloudflare's own ones are replaced.
func (r *rule) apply(address string, header http.Header, ours map[string]bool) {
	prefix, wildcard := strings.CutSuffix(r.pattern, "*")
	if address != r.pattern && !(wildcard && strings.HasPrefix(address, prefix)) {
		return
	}
	for _, name := range r.remove {
		header.Del(name)
	}
	for _, h := range r.set {
		name, value := http.CanonicalHeaderKey(h[0]), h[1]
		if before := header.Get(name); ours[name] && before != "" {
			value = before + ", " + value
		}
		header.Set(name, value)
		ours[name] = true
	}
}
