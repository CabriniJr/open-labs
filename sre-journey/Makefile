IMAGE ?= sre-journey/node:0.3

.PHONY: run play image web engine desktop apk test clean

## sobe tudo: imagem das máquinas, UI, engine — e abre em http://127.0.0.1:7777
run: image web engine
	./bin/sre-journey $(ARGS)

## a imagem real das máquinas (Ubuntu + ferramentas de rede e processo)
image:
	docker build -t $(IMAGE) engine/maquina

## a UI (Vite) compilada para dentro da engine (go:embed)
web:
	cd web && npm ci && npm run build

## a janela nativa (WebKitGTK). Precisa de libwebkit2gtk-4.1-dev e libgtk-3-dev.
## Distros novas só têm a webkit2gtk-4.1: a ponte em engine/pkgconfig resolve.
WEBKIT_PC := $(shell pkg-config --exists webkit2gtk-4.0 || echo $(CURDIR)/engine/pkgconfig)
desktop:
	cd engine && PKG_CONFIG_PATH=$(WEBKIT_PC):$$PKG_CONFIG_PATH go build -tags desktop -o ../bin/sre-journey-desktop .

## o jogo de verdade: abre na janela própria
play: image web desktop
	./bin/sre-journey-desktop $(ARGS)

## o app do Android (arm64): as fases de uma máquina em proot, com o teclado
## embutido. UBUNTU= aponta o Ubuntu das máquinas (android/ubuntu-rootfs.sh).
apk:
	./android/build.sh

engine:
	cd engine && go build -o ../bin/sre-journey .

test:
	cd engine && go vet ./... && go test ./...
	cd web && npm run typecheck && npm test

## remove as máquinas e a rede do jogo (só o que tem o label sre-journey)
clean: engine
	./bin/sre-journey -limpar
