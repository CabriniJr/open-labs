// SRE Journey — a engine.
//
// Sobe as máquinas de cada fase como containers reais, liga os terminais da UI
// a shells de verdade, observa o que acontece (processos, portas, pacotes) e
// confere os objetivos no estado real. A UI só desenha o que a engine vê.
package main

import (
	"context"
	"embed"
	"flag"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)

//go:embed all:ui
var uiFS embed.FS

//go:embed niveis/*.yaml
var levelsFS embed.FS

func main() {
	addr := flag.String("addr", "127.0.0.1:7777", "onde a UI fica disponível (só local por padrão)")
	sock := flag.String("docker", "/var/run/docker.sock", "socket do Docker")
	image := flag.String("imagem", "sre-journey/node:0.1", "imagem das máquinas")
	niveis := flag.String("niveis", "", "pasta com fases .yaml (padrão: as embutidas)")
	unlock := flag.Bool("tudo-liberado", false, "destranca todas as fases (para autores de fase)")
	memMax := flag.Int("memoria-max-mb", 6144, "teto de RAM para as máquinas do jogo (padrão cabe num notebook de 16 GB)")
	wall := flag.String("papel-de-parede", "", "imagem sua para o fundo do desktop (fica só na sua máquina)")
	clean := flag.Bool("limpar", false, "remove as máquinas e a rede do jogo e sai")
	flag.Parse()

	var lfs fs.FS
	if *niveis != "" {
		lfs = os.DirFS(*niveis)
	} else {
		lfs, _ = fs.Sub(levelsFS, "niveis")
	}
	levels, err := LoadLevels(lfs)
	if err != nil {
		log.Fatalf("fases: %v", err)
	}

	d := NewDocker(*sock)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	if err := d.Ping(ctx); err != nil {
		log.Fatalf("o Docker não respondeu em %s: %v", *sock, err)
	}
	cancel()

	if *clean {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := d.RemoveLabeled(ctx); err != nil {
			log.Fatal(err)
		}
		if err := d.RemoveNetwork(ctx, netName); err != nil {
			log.Fatal(err)
		}
		log.Print("máquinas e rede do SRE Journey removidas")
		return
	}

	home, _ := os.UserHomeDir()
	g := NewGame(d, *image, levels, filepath.Join(home, ".sre-journey", "progresso.json"), *unlock, *memMax)

	sub, _ := fs.Sub(uiFS, "ui/dist")
	ui := http.FileServer(http.FS(sub))
	if _, err := fs.Stat(sub, "index.html"); err != nil {
		ui = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			http.Error(w, "a UI ainda não foi compilada: rode `make web`", http.StatusServiceUnavailable)
		})
	}

	srv := &http.Server{Addr: *addr, Handler: withWallpaper(NewServer(g, ui, *addr), *wall), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		sig := make(chan os.Signal, 1)
		signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
		<-sig
		log.Print("desligando: removendo as máquinas do jogo…")
		g.Stop()
		_ = srv.Close()
	}()
	log.Printf("SRE Journey em http://%s  (%d fases)", *addr, len(levels))
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

func withWallpaper(s *Server, path string) *Server {
	if path != "" {
		if _, err := os.Stat(path); err != nil {
			log.Printf("papel de parede ignorado: %v", err)
			return s
		}
	}
	s.Wallpaper = path
	return s
}
