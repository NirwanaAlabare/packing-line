package router

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"packing-line/backend/internal/config"
)

func TestBasePath(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	for f, isi := range map[string]string{"index.html": "HALAMAN", "assets/a.js": "ASET"} {
		if err := os.WriteFile(filepath.Join(dir, f), []byte(isi), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	h := New(&config.Config{DBName: "a", DBNameSB: "b", StaticDir: dir}, nil)

	cases := []struct {
		method, path string
		status       int
		want         string // isi balasan, atau tujuan kalau dialihkan
	}{
		{"GET", "/packing-line/", 200, "HALAMAN"},
		{"GET", "/packing-line/login", 200, "HALAMAN"},
		{"GET", "/packing-line/embed/manager", 200, "HALAMAN"},
		{"GET", "/packing-line/assets/a.js", 200, "ASET"},
		{"GET", "/packing-line/api/ping", 200, "pong"},
		{"GET", "/packing-line/api/report/summary", 401, "login"},
		{"GET", "/packing-line/api/tidak-ada", 404, "endpoint"},
		{"GET", "/api/ping", 404, ""},
		{"GET", "/", 404, ""},
		{"GET", "/packing-line", 302, "/packing-line/"},
		{"GET", "/login", 404, ""},
		{"GET", "/packing-linex", 404, ""},
		{"POST", "/login", 404, ""},
	}
	for _, c := range cases {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(c.method, c.path, nil))
		if w.Code != c.status {
			t.Errorf("%s %s: status %d, seharusnya %d", c.method, c.path, w.Code, c.status)
		}
		if c.status == 302 {
			if got := w.Header().Get("Location"); got != c.want {
				t.Errorf("%s: dialihkan ke %q, seharusnya %q", c.path, got, c.want)
			}
		} else if !strings.Contains(w.Body.String(), c.want) {
			t.Errorf("%s: isi %q", c.path, w.Body.String())
		}
	}
}
