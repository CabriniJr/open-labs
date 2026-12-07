// Máquinas com systemd (tipo: systemd): o systemd é o processo 1, então o
// jogador usa systemctl e journalctl de verdade. Sem --privileged: o
// container ganha só o CAP_SYS_ADMIN, para remontar o cgroup (que o Docker
// monta só de leitura) e o systemd poder criar os dele. Os discos do
// computador continuam fora do alcance (o /dev do container é o de sempre).
package main

import (
	"context"
	"fmt"
	"strings"
	"time"
)

func (n LevelNode) systemd() bool { return n.Tipo == "systemd" }

// o cgroup do Docker vem só de leitura; remonta e passa a vez para o systemd
var systemdCmd = []string{"bash", "-c", "mount -o remount,rw /sys/fs/cgroup && exec /sbin/init"}

func systemdNoHost(host map[string]any) {
	host["Init"] = false // o systemd é o init (o tini do Docker no lugar dele quebraria)
	host["CapAdd"] = []string{"SYS_ADMIN"}
	host["SecurityOpt"] = []string{"label=disable"} // o SELinux do host barra o remount
	host["CgroupnsMode"] = "private"
	host["Tmpfs"] = map[string]string{"/run": "", "/run/lock": ""}
}

// esperarSystemd: os arquivos e o preparo da fase só entram com o systemd de
// pé (o preparo costuma fazer systemctl enable --now).
func (g *Game) esperarSystemd(ctx context.Context, id string) error {
	c, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	for {
		out, _, err := g.docker.Run(c, id, "systemctl", "is-system-running")
		if st := strings.TrimSpace(out); err == nil && (st == "running" || st == "degraded") {
			return nil
		}
		select {
		case <-c.Done():
			return fmt.Errorf("o systemd não subiu em 60 s (último estado: %q)", out)
		case <-time.After(500 * time.Millisecond):
		}
	}
}
