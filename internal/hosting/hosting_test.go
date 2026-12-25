package hosting

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

var site = Files{
	"index.html":         []byte("home"),
	"about.html":         []byte("about"),
	"homelab/index.html": []byte("homelab"),
	"homelab/nixos.html": []byte("nixos"),
	"assets/a.css":       []byte("css"),
	"404.html":           []byte("not found"),
	"_headers": []byte("# comment\n/*\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src 'none'; img-src data:\n" +
		"\n/assets/*\n  ! X-Frame-Options\n  Cache-Control: immutable\n"),
}

func TestFind(t *testing.T) {
	for _, c := range []struct{ address, file, redirect string }{
		{"/", "index.html", ""},
		{"/index.html", "", "/"},
		{"/index", "", "/"},
		{"/about", "about.html", ""},
		{"/about/", "", "/about"},
		{"/about.html", "", "/about"},
		{"/homelab/", "homelab/index.html", ""},
		{"/homelab", "", "/homelab/"},
		{"/homelab/index", "", "/homelab/"},
		{"/homelab/index.html", "", "/homelab/"},
		{"/homelab/nixos", "homelab/nixos.html", ""},
		{"/assets/a.css", "assets/a.css", ""},
		{"/nothing", "", ""},
		{"/nothing/", "", ""},
	} {
		file, redirect := site.Find(c.address)
		if file != c.file || redirect != c.redirect {
			t.Errorf("%s: got %q %q, want %q %q", c.address, file, redirect, c.file, c.redirect)
		}
	}
}

func get(address string) *http.Response {
	w := httptest.NewRecorder()
	site.Handler().ServeHTTP(w, httptest.NewRequest("GET", address, nil))
	return w.Result()
}

func TestHandler(t *testing.T) {
	for _, c := range []struct {
		address string
		status  int
	}{{"/about", 200}, {"/homelab", 307}, {"/nothing", 404}, {"/_headers", 404}} {
		if got := get(c.address).StatusCode; got != c.status {
			t.Errorf("%s: got %d, want %d", c.address, got, c.status)
		}
	}
}

func TestHeaders(t *testing.T) {
	page, asset := get("/about").Header, get("/assets/a.css").Header
	for _, c := range []struct{ name, got, want string }{
		{"page frame", page.Get("X-Frame-Options"), "DENY"},
		{"page policy", page.Get("Content-Security-Policy"), "default-src 'none'; img-src data:"},
		{"page cache", page.Get("Cache-Control"), "public, max-age=0, must-revalidate"},
		{"asset frame", asset.Get("X-Frame-Options"), ""},
		{"asset cache", asset.Get("Cache-Control"), "immutable"},
		{"asset type", asset.Get("Content-Type"), "text/css; charset=utf-8"},
	} {
		if c.got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, c.got, c.want)
		}
	}
}

// What Cloudflare's documentation says about several rules for one address.
func TestHeadersFromSeveralRules(t *testing.T) {
	for name, c := range map[string]struct{ rules, want string }{
		"one":                     {"/*\n  X: a", "a"},
		"twice, joined":           {"/*\n  X: a\n/assets/*\n  X: b", "a, b"},
		"in the pattern's order":  {"/assets/*\n  X: b\n/*\n  X: a", "a, b"},
		"replaced":                {"/*\n  X: a\n/assets/*\n  ! X\n  X: b", "b"},
		"removed before it's set": {"/*\n  X: a\n/assets/*\n  X: b\n  ! X", "b"},
		"only removed":            {"/*\n  X: a\n/assets/*\n  ! X", ""},
		"two blocks are one rule": {"/assets/*\n  X: a\n/assets/*\n  ! X\n  X: b", "a, b"},
		"longer patterns later":   {"/assets/a.*\n  ! X\n  X: c\n/assets/*\n  X: b\n/*\n  X: a", "c"},
		"for something else":      {"/*\n  X: a\n/assets/b.*\n  ! X", "a"},
		"instead of the default":  {"/*\n  X: a\n  Cache-Control: b", "a"},
	} {
		files := Files{"assets/a.css": nil, "_headers": []byte(c.rules)}
		w := httptest.NewRecorder()
		files.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/assets/a.css", nil))
		if got := w.Header().Get("X"); got != c.want {
			t.Errorf("%s: got %q, want %q", name, got, c.want)
		}
		if got := w.Header().Get("Cache-Control"); strings.Contains(c.rules, "Cache-Control") && got != "b" {
			t.Errorf("%s: the default stays as %q", name, got)
		}
	}
}

func TestETag(t *testing.T) {
	first := get("/about")
	tag := first.Header.Get("ETag")
	if tag == "" || tag == get("/").Header.Get("ETag") {
		t.Fatalf("two pages have the ETag %q", tag)
	}
	// Cloudflare marks a tag as weak when it compresses the page.
	for _, asked := range []string{tag, "W/" + tag} {
		r := httptest.NewRequest("GET", "/about", nil)
		r.Header.Set("If-None-Match", asked)
		w := httptest.NewRecorder()
		site.Handler().ServeHTTP(w, r)
		if w.Code != http.StatusNotModified || w.Body.Len() > 0 {
			t.Errorf("%s: got %d with %d bytes, want 304 with none", asked, w.Code, w.Body.Len())
		}
	}
}

// A release can ask for a file from a copy of the site that doesn't have it yet.
// If anyone remembered that answer, the page would stay broken.
func TestMissingIsNotCached(t *testing.T) {
	files := Files{"404.html": []byte("not found"), "_headers": []byte("/*\n  Cloudflare-CDN-Cache-Control: max-age=300\n" +
		"/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n")}
	w := httptest.NewRecorder()
	files.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/assets/new.js", nil))
	if w.Code != 404 || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Cloudflare-CDN-Cache-Control") != "" {
		t.Errorf("got %d with %v", w.Code, w.Header())
	}
}
