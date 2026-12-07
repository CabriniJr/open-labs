# A máquina que o jogador recebe: um Ubuntu de verdade, com as ferramentas
# de rede e de processo que as fases pedem. Nada aqui é simulado.
FROM ubuntu:24.04

# A imagem oficial vem "minimizada" (sem páginas de manual nem /usr/share/doc).
# Aqui não: o `man` e o copyright dos pacotes fazem parte do que se ensina.
RUN rm -f /etc/dpkg/dpkg.cfg.d/excludes \
 && apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      bash-completion ca-certificates curl iproute2 iputils-ping procps \
      tcpdump python3 less vim-tiny nano netcat-openbsd dnsutils kmod golang-go \
      systemd systemd-sysv dbus openssh-client openssh-server sudo \
      bzip2 xz-utils zip unzip file tree man-db manpages git \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --reinstall --no-install-recommends \
      coreutils bash grep sed tar gzip findutils util-linux mount procps passwd login \
      iproute2 iputils-ping less dpkg apt base-files \
 && if [ -f /usr/bin/man.REAL ]; then rm -f /usr/bin/man && dpkg-divert --quiet --remove --rename /usr/bin/man; fi \
 && mandb -q \
 && rm -rf /var/lib/apt/lists/*

# O servidor de linguagem do Go (gopls): o editor do jogo fala com ele por
# dentro da máquina, onde o código está. Versão fixa, compilada com o Go da
# imagem (GOTOOLCHAIN=local: sem baixar outro Go), e o cache de build some.
RUN GOTOOLCHAIN=local GOBIN=/usr/local/bin go install golang.org/x/tools/gopls@v0.16.2 \
 && rm -rf /root/go /root/.cache

# systemd: só as máquinas `tipo: systemd` sobem com ele como processo 1. Nas
# outras ele fica instalado e parado. Os serviços que o Ubuntu liga sozinho e
# que não fazem sentido num container ficam mascarados.
RUN systemctl mask systemd-udevd.service systemd-udev-trigger.service systemd-modules-load.service \
      systemd-remount-fs.service getty.target console-getty.service systemd-logind.service 2>/dev/null; \
    mkdir -p /run/sshd

# O juiz lê o histórico da máquina inteira (de qualquer usuário, inclusive
# depois de um `su - ana`) num arquivo só.
RUN mkdir -p /var/lib/sj && touch /var/lib/sj/historico && chmod 1777 /var/lib/sj && chmod 666 /var/lib/sj/historico
COPY bash.bashrc.sj /etc/bash.bashrc.sj
RUN cat /etc/bash.bashrc.sj >> /etc/bash.bashrc && rm /etc/bash.bashrc.sj

COPY bashrc /root/.bashrc
COPY motd /etc/motd

WORKDIR /root
# O processo 1 só mantém a máquina ligada; quem trabalha é o jogador.
CMD ["sleep", "infinity"]
