// Package bundle joins the site's scripts and styles into small files for browsers.
package bundle

import (
	"errors"
	"fmt"
	"io/fs"
	"path"
	"strings"

	"github.com/evanw/esbuild/pkg/api"
)

var loaders = map[string]api.Loader{".ts": api.LoaderTS, ".css": api.LoaderCSS, ".json": api.LoaderJSON}

// Bundle joins a file with everything it imports. Types are dropped without being
// checked: "npm run types" does that. A url() in a style goes through address, which
// says where that file will be online.
func Bundle(files fs.FS, entry string, address func(name string) (string, error)) ([]byte, error) {
	result := api.Build(api.BuildOptions{
		EntryPoints:       []string{entry},
		Bundle:            true,
		Format:            api.FormatIIFE,
		Target:            api.ES2022,
		Charset:           api.CharsetUTF8,
		LegalComments:     api.LegalCommentsNone,
		MinifySyntax:      true,
		MinifyWhitespace:  true,
		MinifyIdentifiers: true,
		TsconfigRaw:       "{}", // not the settings of whichever folder this runs in
		Plugins:           []api.Plugin{from(files, address)},
	})
	var problems []error
	for _, m := range result.Errors {
		where := entry
		if m.Location != nil {
			where = fmt.Sprintf("%s:%d", strings.TrimPrefix(m.Location.File, "site:"), m.Location.Line)
		}
		problems = append(problems, fmt.Errorf("%s: %s", where, m.Text))
	}
	if len(problems) > 0 {
		return nil, errors.Join(problems...)
	}
	return result.OutputFiles[0].Contents, nil
}

// from makes esbuild read from files and nowhere else.
func from(files fs.FS, address func(string) (string, error)) api.Plugin {
	return api.Plugin{Name: "files", Setup: func(build api.PluginBuild) {
		build.OnResolve(api.OnResolveOptions{Filter: ".*"}, func(args api.OnResolveArgs) (api.OnResolveResult, error) {
			name := path.Clean(args.Path) // it comes with ./ if there's such a file right here
			if args.Kind != api.ResolveEntryPoint {
				if !strings.HasPrefix(args.Path, ".") {
					return api.OnResolveResult{}, fmt.Errorf("%s isn't one of the site's own files", name)
				}
				name = path.Join(path.Dir(args.Importer), name)
			}
			if _, err := fs.Stat(files, name); err != nil {
				return api.OnResolveResult{}, err
			}
			if args.Kind == api.ResolveCSSURLToken {
				online, err := address(name)
				return api.OnResolveResult{Path: online, External: true}, err
			}
			return api.OnResolveResult{Path: name, Namespace: "site"}, nil
		})
		build.OnLoad(api.OnLoadOptions{Filter: ".*", Namespace: "site"}, func(args api.OnLoadArgs) (api.OnLoadResult, error) {
			loader, ok := loaders[path.Ext(args.Path)]
			if !ok {
				return api.OnLoadResult{}, fmt.Errorf("can't bundle %s", args.Path)
			}
			content, err := fs.ReadFile(files, args.Path)
			text := string(content)
			return api.OnLoadResult{Contents: &text, Loader: loader}, err
		})
	}}
}
