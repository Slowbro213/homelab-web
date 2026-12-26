// Command site builds the website, and shows it on this computer while it's being
// made.
package main

import (
	"errors"
	"flag"
	"fmt"
	"log"
	"maps"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/Slowbro213/homelab-web/internal/hosting"
	"github.com/Slowbro213/homelab-web/internal/pages"
)

const usage = `usage:
  site build [-out dist]
  site serve [-dir dist] [-addr localhost:8080] [-keyhole http://localhost:8082] [-lamps http://localhost:8083]`

func main() {
	log.SetFlags(0)
	if len(os.Args) < 2 {
		log.Fatal(usage)
	}
	var err error
	switch os.Args[1] {
	case "build":
		err = build(os.Args[2:])
	case "serve":
		err = serve(os.Args[2:])
	default:
		err = errors.New(usage)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func assemble() (hosting.Files, error) {
	files, err := pages.Build(pages.Sources{Content: os.DirFS("content"), Web: os.DirFS("web"), Protocol: os.DirFS("protocol")})
	if err != nil {
		return nil, fmt.Errorf("the site was not built:\n%w", err)
	}
	return files, nil
}

func build(args []string) error {
	flags := flag.NewFlagSet("build", flag.ExitOnError)
	out := flags.String("out", "dist", "folder to write the site to, emptied first")
	flags.Parse(args)

	files, err := assemble()
	if err != nil {
		return err
	}
	if err := os.RemoveAll(*out); err != nil {
		return err
	}
	size := 0
	for name, content := range files {
		target := filepath.Join(*out, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		if err := os.WriteFile(target, content, 0o644); err != nil {
			return err
		}
		size += len(content)
	}
	log.Printf("%d files, %d KB", len(files), size/1000)
	return nil
}

func serve(args []string) error {
	flags := flag.NewFlagSet("serve", flag.ExitOnError)
	dir := flags.String("dir", "", "folder with the built site. Without it, the site is built anew whenever somebody opens it")
	addr := flags.String("addr", "localhost:8080", "address to listen on")
	keyhole := flags.String("keyhole", "", "address of keyhole. Without it, the homelab can't be reached")
	lamps := flags.String("lamps", "", "address of the lamps, and of what can be woken up")
	flags.Parse(args)

	get := assemble
	if *dir != "" {
		files, err := hosting.Read(os.DirFS(*dir))
		if err != nil {
			return err
		}
		get = func() (hosting.Files, error) { return files, nil }
	}
	site, err := local(get, "http://"+*addr, *keyhole, *lamps)
	if err != nil {
		return err
	}
	log.Printf("http://%s", *addr)
	return http.ListenAndServe(*addr, site)
}

var keyholeServer, wakeServer = regexp.MustCompile(`data-keyhole="[^"]*"`), regexp.MustCompile(`data-wake="[^"]*"`)

// local serves the site with the servers it's given, or none. Whoever tries it out
// this way never gets to the real homelab by accident, and never wakes anything up.
func local(get func() (hosting.Files, error), address, keyhole, lamps string) (http.Handler, error) {
	mux := http.NewServeMux()
	lab := ""
	if keyhole != "" {
		server, err := proxy("keyhole", keyhole)
		if err != nil {
			return nil, err
		}
		lab = "/keyhole"
		mux.Handle(lab+"/", http.StripPrefix(lab, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			// Browsers only name the site that asks when it's another one.
			r.Header.Set("Origin", address)
			server.ServeHTTP(w, r)
		})))
	}
	if lamps != "" {
		server, err := proxy("lamps", lamps)
		if err != nil {
			return nil, err
		}
		mux.Handle("GET "+lab+"/lamp", http.StripPrefix(lab, server))
		mux.Handle("GET /wake/", server)
		// Cloudflare answers this one itself, from wherever it's nearest.
		mux.HandleFunc("GET /cdn-cgi/trace", func(w http.ResponseWriter, _ *http.Request) {
			time.Sleep(12 * time.Millisecond)
			w.Header().Set("Cache-Control", "no-store")
			fmt.Fprint(w, "h=localhost\ncolo=MXP\nhttp=http/3\nloc=AL\ntls=TLSv1.3\n")
		})
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		files, err := get()
		if err != nil {
			log.Print(err)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		files = maps.Clone(files)
		for name, content := range files {
			if strings.HasSuffix(name, ".html") {
				content = keyholeServer.ReplaceAll(content, []byte(`data-keyhole="`+lab+`"`))
				files[name] = wakeServer.ReplaceAll(content, []byte(`data-wake="/wake/"`))
			}
		}
		files.Handler().ServeHTTP(w, r)
	})
	return mux, nil
}

func proxy(name, address string) (http.Handler, error) {
	server, err := url.Parse(address)
	if err != nil || server.Host == "" {
		return nil, fmt.Errorf("-%s should be like http://localhost:8082, not %q", name, address)
	}
	return &httputil.ReverseProxy{Rewrite: func(r *httputil.ProxyRequest) { r.SetURL(server) }}, nil
}
