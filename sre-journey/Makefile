IMAGE ?= sre-journey/node:0.1

.PHONY: run image web engine test clean

## sobe tudo: imagem das máquinas, UI, engine — e abre em http://127.0.0.1:7777
run: image web engine
	./bin/sre-journey $(ARGS)

## a imagem real das máquinas (Ubuntu + ferramentas de rede e processo)
image:
	docker build -t $(IMAGE) images/node

## a UI (Vite) compilada para dentro da engine (go:embed)
web:
	cd web && npm ci && npm run build

engine:
	cd engine && go build -o ../bin/sre-journey .

test:
	cd engine && go vet ./... && go test ./...
	cd web && npm run typecheck

## remove as máquinas e a rede do jogo (só o que tem o label sre-journey)
clean: engine
	./bin/sre-journey -limpar
