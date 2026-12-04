# A máquina que o jogador recebe: um Ubuntu de verdade, com as ferramentas
# de rede e de processo que as fases pedem. Nada aqui é simulado.
FROM ubuntu:24.04

RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      bash-completion ca-certificates curl iproute2 iputils-ping procps \
      tcpdump python3 less vim-tiny nano netcat-openbsd dnsutils kmod golang-go \
 && rm -rf /var/lib/apt/lists/*

COPY bashrc /root/.bashrc
COPY motd /etc/motd

WORKDIR /root
# O processo 1 só mantém a máquina ligada; quem trabalha é o jogador.
CMD ["sleep", "infinity"]
