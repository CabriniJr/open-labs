package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCompletarGrupos(t *testing.T) {
	f := filepath.Join(t.TempDir(), "group")
	os.WriteFile(f, []byte("root:x:0:\nusers:x:100:"), 0o644)
	completarGrupos(f, []int{0, 3003, 9997, 3003})
	completarGrupos(f, []int{3003}) // de novo: não duplica
	b, _ := os.ReadFile(f)
	want := "root:x:0:\nusers:x:100:\nandroid_3003:x:3003:\nandroid_9997:x:9997:\n"
	if string(b) != want {
		t.Fatalf("got %q", b)
	}
}
