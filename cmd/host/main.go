// Command host serves the built site in the homelab, behind Cloudflare. It's the
// only program in the image, and all it does is hand out the files it was given.
package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/hosting"
)

func main() {
	log.SetFlags(0)
	dir := flag.String("dir", "/site", "folder with the built site")
	previous := flag.String("previous", "", "folder with the site before this one, whose assets stay available")
	addr := flag.String("addr", ":8080", "address to listen on")
	flag.Parse()
	if err := run(*dir, *previous, *addr); err != nil {
		log.Fatal(err)
	}
}

func run(dir, previous, addr string) error {
	files, err := hosting.Read(os.DirFS(dir))
	if err != nil {
		return err
	}
	if files["index.html"] == nil || files["404.html"] == nil || files["_headers"] == nil {
		return errors.New(dir + " has no built site")
	}
	if previous != "" {
		old, err := hosting.Read(os.DirFS(previous))
		if err != nil {
			return err
		}
		keepAssets(files, old)
	}

	server := &http.Server{
		Addr: addr, Handler: files.Handler(),
		ReadHeaderTimeout: 10 * time.Second, WriteTimeout: 5 * time.Minute, IdleTimeout: 2 * time.Minute,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	log.Printf("serving %d files on %s", len(files), addr)
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	// Kubernetes stops sending visitors here at the same moment, but not at once.
	time.Sleep(5 * time.Second)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	return server.Shutdown(ctx)
}

// keepAssets adds what only the previous site had under /assets/. Someone who opened
// a page just before a release, or got it from a cache, still needs its files.
func keepAssets(files, previous hosting.Files) {
	for name, content := range previous {
		if _, ok := files[name]; !ok && strings.HasPrefix(name, "assets/") {
			files[name] = content
		}
	}
}
