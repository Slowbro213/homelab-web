package main

import (
	"testing"

	"git.thanaspapa.com/thanas-papa/homelab-web/internal/hosting"
)

func TestKeepAssets(t *testing.T) {
	files := hosting.Files{"index.html": []byte("new"), "assets/same.css": []byte("new")}
	keepAssets(files, hosting.Files{"gone.html": []byte("old"), "assets/same.css": []byte("old"), "assets/old.js": []byte("old")})
	if len(files) != 3 || string(files["assets/old.js"]) != "old" || string(files["assets/same.css"]) != "new" {
		t.Errorf("got %q", files)
	}
}
