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
	"net"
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
	image := flag.String("imagem", "sre-journey/node:0.3", "imagem das máquinas")
	niveis := flag.String("niveis", "", "pasta com fases .yaml (padrão: as embutidas)")
	unlock := flag.Bool("tudo-liberado", false, "destranca todas as fases (para autores de fase)")
	memMax := flag.Int("memoria-max-mb", 6144, "teto de RAM para as máquinas do jogo (padrão cabe num notebook de 16 GB)")
	wall := flag.String("papel-de-parede", "", "imagem sua para o fundo do desktop (fica só na sua máquina)")
	window := flag.Bool("janela", hasWindow, "abre o jogo numa janela própria (só no binário make desktop)")
	devtools := flag.Bool("devtools", false, "com -janela: liga o inspetor do WebKit")
	diagFlag := flag.String("diag", "", "mede o desempenho da UI e escreve no log (auto:<usuario> pula a intro)")
	flag.Int64Var(&sementePlantao, "plantao-semente", 0, "uso de teste (e2e): semente fixa do plantão e a solução no /api/plantao")
	clean := flag.Bool("limpar", false, "remove as máquinas e a rede do jogo e sai")
	agenteAddr := flag.String("agente", "", "uso interno: roda como o agente de dentro da máquina proot")
	prootDados := flag.String("proot", "", "modo celular: máquinas em proot, com os dados nesta pasta (sem Docker)")
	prootBin := flag.String("proot-bin", "", "modo celular: o binário do proot")
	prootLoader := flag.String("proot-loader", "", "modo celular: o loader do proot")
	prootLib := flag.String("proot-lib", "", "modo celular: a pasta das bibliotecas do proot")
	prootK3s := flag.String("proot-k3s", "", "modo celular: o binário do k3s (liga as fases de cluster)")
	prootPacote := flag.String("proot-ubuntu", "", "modo celular: o pacote .tgz do Ubuntu das máquinas")
	flag.Parse()

	if *agenteAddr != "" {
		log.Fatal(rodarAgente(*agenteAddr))
	}

	var lfs fs.FS
	if *niveis != "" {
		lfs = os.DirFS(*niveis)
	} else {
		lfs, _ = fs.Sub(levelsFS, "niveis")
	}
	textoDoCelular = *prootDados != ""
	levels, err := LoadLevels(lfs)
	if err != nil {
		log.Fatalf("fases: %v", err)
	}

	var maq Maquinas
	home, _ := os.UserHomeDir()
	if *prootDados != "" {
		eu, _ := os.Executable()
		pr := &Proot{Bin: *prootBin, Loader: *prootLoader, Lib: *prootLib, Dados: *prootDados,
			Raiz: filepath.Join(*prootDados, "ubuntu"), Agente: eu, K3s: *prootK3s}
		celularComK3s = *prootK3s != ""
		dnsDoAndroid()
		if err := extrairUbuntu(*prootPacote, pr.Raiz); err != nil {
			log.Fatalf("abrindo o Ubuntu das máquinas: %v", err)
		}
		levels = soNoCelular(levels)
		maq, home = pr, *prootDados
		log.Printf("modo celular: %d fases que rodam em proot", len(levels))
	}
	d := NewDocker(*sock)
	if maq == nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		if err := d.Ping(ctx); err != nil {
			log.Fatalf("o Docker não respondeu em %s: %v", *sock, err)
		}
		cancel()
		maq = d
	}

	if *clean {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := d.RemoveLabeled(ctx); err != nil {
			log.Fatal(err)
		}
		// o container do prod sai (para soltar a rede); o volume, com tudo o
		// que foi feito nele, fica
		if err := d.RemoveNamed(ctx, prodNome); err != nil {
			log.Fatal(err)
		}
		if err := d.RemoveNetwork(ctx, netName); err != nil {
			log.Fatal(err)
		}
		log.Print("máquinas e rede do SRE Journey removidas")
		return
	}

	g := NewGame(maq, *image, levels, filepath.Join(home, ".sre-journey", "progresso.json"), *unlock, *memMax)

	sub, _ := fs.Sub(uiFS, "ui/dist")
	ui := http.FileServer(http.FS(sub))
	if _, err := fs.Stat(sub, "index.html"); err != nil {
		ui = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			http.Error(w, "a UI ainda não foi compilada: rode `make web`", http.StatusServiceUnavailable)
		})
	}

	srv := &http.Server{Addr: *addr, Handler: withWallpaper(NewServer(g, ui, *addr), *wall), ReadHeaderTimeout: 10 * time.Second}
	shutdown := func() {
		log.Print("desligando: removendo as máquinas do jogo…")
		g.Stop()
		_ = srv.Close()
	}
	go func() {
		sig := make(chan os.Signal, 1)
		signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
		<-sig
		shutdown()
		os.Exit(0)
	}()

	if *window && !hasWindow {
		log.Print("este binário não tem janela nativa (compile com make desktop); seguindo no navegador")
	}
	if !*window || !hasWindow {
		log.Printf("SRE Journey em http://%s  (%d fases)", *addr, len(levels))
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatal(err)
		}
		return
	}

	// Janela nativa: o servidor continua só em 127.0.0.1 (os terminais e o 3D
	// falam com ele por WebSocket) e a janela ocupa a thread principal.
	ln, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	go func() {
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()
	log.Printf("SRE Journey na janela (%d fases)", len(levels))
	u := "http://" + ln.Addr().String() + "/"
	if *diagFlag != "" {
		u += "?diag=" + *diagFlag
	}
	openWindow(u, *devtools)
	shutdown()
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
