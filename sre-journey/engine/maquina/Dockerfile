# A máquina que o jogador recebe: um Ubuntu de verdade, com as ferramentas
# de rede e de processo que as fases pedem. Nada aqui é simulado.
FROM ubuntu:24.04

RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      bash-completion ca-certificates curl iproute2 iputils-ping procps \
      tcpdump python3 less vim-tiny nano netcat-openbsd dnsutils kmod golang-go \
 && rm -rf /var/lib/apt/lists/*

# O servidor de linguagem do Go (gopls): o editor do jogo fala com ele por
# dentro da máquina, onde o código está. Versão fixa, compilada com o Go da
# imagem (GOTOOLCHAIN=local: sem baixar outro Go), e o cache de build some.
RUN GOTOOLCHAIN=local GOBIN=/usr/local/bin go install golang.org/x/tools/gopls@v0.16.2 \
 && rm -rf /root/go /root/.cache

COPY bashrc /root/.bashrc
COPY motd /etc/motd

WORKDIR /root
# O processo 1 só mantém a máquina ligada; quem trabalha é o jogador.
CMD ["sleep", "infinity"]
