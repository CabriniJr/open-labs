set -e
rm -f /etc/dpkg/dpkg.cfg.d/excludes
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
  bash-completion ca-certificates curl iproute2 procps python3 less vim-tiny nano netcat-openbsd \
  dnsutils sudo bzip2 xz-utils zip unzip file tree man-db manpages git golang-go iputils-ping
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --reinstall --no-install-recommends \
  coreutils bash grep sed tar gzip findutils util-linux procps passwd login less dpkg apt base-files
if [ -f /usr/bin/man.REAL ]; then rm -f /usr/bin/man && dpkg-divert --quiet --remove --rename /usr/bin/man; fi
mandb -q || true
mkdir -p /var/lib/sj && touch /var/lib/sj/historico && chmod 1777 /var/lib/sj && chmod 666 /var/lib/sj/historico
cat /sjfiles/bash.bashrc.sj >> /etc/bash.bashrc
cp /sjfiles/bashrc /root/.bashrc; cp /sjfiles/motd /etc/motd
echo "nameserver 1.1.1.1" > /etc/resolv.conf
# o primeiro go build compila a biblioteca padrão (18 s no celular): o cache
# vai pronto no pacote, e os tours de Go compilam em 1 a 2 s
mkdir -p /tmp/aquece && cd /tmp/aquece && cat > main.go <<'GO'
package main

import ("bufio"; "encoding/json"; "errors"; "flag"; "fmt"; "io"; "log"; "math/rand"; "net/http"; "net/url"; "os"; "os/exec"; "sort"; "strconv"; "strings"; "sync"; "time")

var _ = []any{bufio.NewReader, json.Marshal, errors.New, flag.Parse, io.Copy, rand.Intn, url.Parse, exec.Command, sort.Ints, strconv.Itoa, sync.Mutex{}, http.ListenAndServe, log.Print, strings.ToUpper, time.Now, os.Exit}

func main() { fmt.Println("ok") }
GO
go build -o m main.go && go vet main.go && cd / && rm -rf /tmp/aquece /root/go
apt-get clean; rm -rf /var/lib/apt/lists/* /var/cache/debconf/*-old
echo ROOTFS-OK
