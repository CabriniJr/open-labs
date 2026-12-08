// O juiz confere o resultado, não a receita. Um aluno que cria o arquivo com
// touch e escreve depois, que digita `cd projetos && cat notas.txt` numa linha
// só ou que põe sudo na frente fez o que a fase pediu. Daqui saem três coisas:
//
//   - o histórico que os objetivos `historico` leem vem expandido: cada linha
//     vale inteira e também cada pedaço dela (separado por &&, || e ;), sem
//     sudo, time, nohup, timeout N e env na frente;
//   - os checks de estado (`arquivo` com dir/executavel e `pasta`, a pasta
//     onde o terminal está) para os passos que mudam a máquina;
//   - o "quase lá": quando o aluno mexe no arquivo de um passo e o arquivo
//     existe mas ainda não confere, o Marcão diz o que falta, em vez do
//     silêncio.
package main

import (
	"context"
	"fmt"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// histArquivo: o histórico da máquina inteira, de todos os usuários (a imagem
// grava cada comando aqui, pelo /etc/bash.bashrc). Quem faz `su - ana` continua
// sendo visto pelo juiz. Imagens antigas só têm o do root.
const histArquivo = "/var/lib/sj/historico"

// saidasArquivo: o código de saída de cada comando, uma linha por linha do
// histórico (gravadas juntas pelo mesmo gancho). É o que separa acerto de erro
// para a sequência de acertos (o foguinho). Fica num arquivo à parte para o
// juiz continuar lendo o histórico como sempre.
const saidasArquivo = "/var/lib/sj/saidas"

// ganchoSaidas: instalado na máquina quando a fase sobe (a imagem já grava o
// histórico; este redefine o gancho para gravar também o $? de cada comando).
// O ~/.bashrc da imagem refaz o PROMPT_COMMAND depois do /etc/bash.bashrc, então
// ele é ajustado também; se mesmo assim o $? não vier, grava -1 (não se sabe),
// nunca 0: erro contado como acerto seria pior que não contar.
const ganchoSaidas = `touch ` + saidasArquivo + ` && chmod 666 ` + saidasArquivo + ` 2>/dev/null
for f in /root/.bashrc /home/*/.bashrc /etc/skel/.bashrc; do
  [ -f "$f" ] && sed -i "s/^PROMPT_COMMAND='history -a; sj_log'/PROMPT_COMMAND='sj_s=\$?; history -a; sj_log'/" "$f"
done
grep -q 'sj_s=' /etc/bash.bashrc 2>/dev/null || cat >> /etc/bash.bashrc <<'SJ'
# SRE Journey: o código de saída de cada comando, ao lado do histórico
PROMPT_COMMAND='sj_s=$?; history -a; sj_log'
sj_log() {
  local n=$HISTCMD
  if [ -n "${SJ_N:-}" ] && [ "$n" != "$SJ_N" ]; then
    HISTTIMEFORMAT= builtin history 1 | sed -E 's/^ *[0-9]+\*? *//' >> /var/lib/sj/historico 2>/dev/null
    echo "${sj_s:--1}" >> /var/lib/sj/saidas 2>/dev/null
  fi
  SJ_N=$n
  unset sj_s
}
SJ`

// codigosDe: o código de cada um dos últimos n comandos (alinhados pelo fim:
// histórico e saídas crescem juntos). -1 quando não se sabe.
func codigosDe(saidas string, n int) []int {
	var cs []int
	for _, l := range strings.Split(saidas, "\n") {
		if l = strings.TrimSpace(l); l != "" {
			c, err := strconv.Atoi(l)
			if err != nil {
				c = -1
			}
			cs = append(cs, c)
		}
	}
	out := make([]int, n)
	for i := range out {
		k := len(cs) - n + i
		out[i] = -1
		if k >= 0 && k < len(cs) {
			out[i] = cs[k]
		}
	}
	return out
}

func (g *Game) lerHistorico(ctx context.Context, n *node) (string, error) {
	out, code, err := g.docker.Run(ctx, n.id, "bash", "-c", "cat "+histArquivo+" 2>/dev/null || cat /root/.bash_history 2>/dev/null")
	if err != nil {
		return "", err
	}
	if code != 0 { // ainda não existe: histórico vazio
		return "", nil
	}
	return out, nil
}

var (
	reSepara  = regexp.MustCompile(`\s*(?:&&|\|\||;)\s*`)
	rePrefixo = regexp.MustCompile(`^\s*(?:sudo(?:\s+-[ugCDhpRT]\s*\S+|\s+-\S+)*|time|nohup|timeout(?:\s+-[sk]\s*\S+|\s+-\S+)*\s+[\d.]+[smhd]?|command|env(?:\s+\w+=\S*)*)\s+`)
)

// historicoExpandido: cada linha do histórico, mais cada pedaço dela e cada
// um sem o prefixo (sudo, time…). Uma regex com ^…$ casa com o comando onde
// quer que ele esteja na linha.
func historicoExpandido(h string) string {
	var b strings.Builder
	for _, linha := range strings.Split(h, "\n") {
		if strings.TrimSpace(linha) == "" {
			continue
		}
		vistos := map[string]bool{}
		add := func(s string) {
			s = strings.TrimSpace(strings.Trim(strings.TrimSpace(s), "(){}"))
			if s != "" && !vistos[s] {
				vistos[s] = true
				b.WriteString(s)
				b.WriteByte('\n')
			}
		}
		add(linha)
		pedacos := append([]string{linha}, reSepara.Split(linha, -1)...)
		for _, p := range pedacos {
			add(p)
			for s := p; rePrefixo.MatchString(s); {
				s = rePrefixo.ReplaceAllString(s, "")
				add(s)
			}
		}
	}
	return b.String()
}

// historicoConfere: a regex de um objetivo `historico` contra o histórico
// expandido (cada linha é um candidato: ^ e $ valem por linha).
func historicoConfere(h, regex string) bool {
	return regexp.MustCompile("(?m)" + regex).MatchString(historicoExpandido(h))
}

// caminhoNaRoot: caminho relativo de objetivo é relativo ao /root.
func caminhoNaRoot(p string) string {
	if !path.IsAbs(p) {
		return path.Join("/root", p)
	}
	return path.Clean(p)
}

// checarPasta: algum terminal (bash) da máquina está nessa pasta agora.
func (g *Game) checarPasta(ctx context.Context, n *node, caminho string) bool {
	out, _, err := g.docker.Run(ctx, n.id, "bash", "-c", `for p in $(pgrep -x bash); do readlink /proc/$p/cwd; done`)
	if err != nil {
		return false
	}
	alvo := caminhoNaRoot(caminho)
	for _, l := range strings.Split(out, "\n") {
		if strings.TrimSpace(l) == alvo {
			return true
		}
	}
	return false
}

// quaseLa: depois de um comando, olha os passos pendentes que conferem um
// arquivo citado nele. Se o arquivo existe mas ainda não confere, avisa o que
// falta (uma vez por passo e por estado do arquivo).
func (g *Game) quaseLa(ctx context.Context, n *node, cmd string) {
	// espera o checador e os processos da fase (um vigia que escreve o status
	// a cada segundo) alcançarem o comando, sem segurar a leitura do histórico
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(quaseEspera):
		}
		g.quaseAgora(ctx, n, cmd)
	}()
}

// quaseEspera: quanto o "quase" espera antes de olhar; quaseRecente: se um
// passo fechou há menos que isso, o comando era desse passo, e cobrar o
// próximo agora seria atropelar o Marcão.
const (
	quaseEspera  = 2 * time.Second
	quaseRecente = 4 * time.Second
)

func (g *Game) quaseAgora(ctx context.Context, n *node, cmd string) {
	g.mu.Lock()
	for _, t := range g.doneAt {
		if time.Since(t) < quaseRecente {
			g.mu.Unlock()
			return
		}
	}
	l, completed := g.level, g.completed
	var alvos []*Objective
	if l != nil && !completed {
		prox := ""
		if l.emPar() {
			prox = proximoPasso(l, g.done)
		}
		for i := range l.Objetivos {
			o := &l.Objetivos[i]
			c := o.Check
			if g.done[o.ID] || c.Tipo != "arquivo" || c.No != n.spec.Name || c.Ausente {
				continue
			}
			if c.Depois != "" && !g.done[c.Depois] || prox != "" && o.ID != prox {
				continue
			}
			if strings.Contains(cmd, path.Base(c.Caminho)) {
				alvos = append(alvos, o)
			}
		}
	}
	g.mu.Unlock()
	for _, o := range alvos {
		cctx, cancel := context.WithTimeout(ctx, 5*time.Second)
		p := caminhoNaRoot(o.Check.Caminho)
		_, code, err := g.docker.Run(cctx, n.id, "test", "-e", p)
		existe := err == nil && code == 0
		ok := existe && g.check(cctx, o.Check, map[string]string{})
		cancel()
		if !existe || ok {
			continue
		}
		g.emit(Event{Kind: "quase", Node: n.spec.Name, Text: quaseTexto(o)})
	}
}

func quaseTexto(o *Objective) string {
	c := o.Check
	ver := "cat " + c.Caminho
	falta := "ainda não tem o que o passo pede"
	switch {
	case c.Dir:
		falta, ver = "mas é um arquivo, e o passo pede uma pasta", "ls -ld "+c.Caminho
	case c.Executavel:
		falta, ver = "mas ainda não pode ser executado", "ls -l "+c.Caminho
	case c.Modo != "":
		falta, ver = "mas as permissões ainda não são as do passo", "ls -l "+c.Caminho
	}
	return fmt.Sprintf("Quase: o `%s` existe, %s (“%s”). Confere com `%s`.", c.Caminho, falta, o.Texto, ver)
}

// checarChave: no arquivo, a linha `chave=valor` (ou `chave: valor`) tem o
// mesmo valor que a saída do comando (sem espaços nas pontas, sem diferença
// de maiúscula). Sem comando, basta a chave ter algum valor que case a regex.
func (g *Game) checarChave(ctx context.Context, n *node, p string, c Check) bool {
	out, code, err := g.docker.Run(ctx, n.id, "cat", p)
	if err != nil || code != 0 {
		return false
	}
	valor, ok := valorDaChave(out, c.Chave)
	if !ok || valor == "" {
		return false
	}
	if c.Regex != "" && !regexp.MustCompile(c.Regex).MatchString(valor) || c.Sem != "" && regexp.MustCompile(c.Sem).MatchString(valor) {
		return false
	}
	if c.Comando == "" {
		return true
	}
	certo, code, err := g.docker.Run(ctx, n.id, "bash", "-c", c.Comando)
	return err == nil && code == 0 && strings.EqualFold(strings.TrimSpace(certo), valor)
}

var reChave = regexp.MustCompile(`^\s*([\w.-]+)\s*[=:]\s*(.*?)\s*$`)

// valorDaChave: o valor da última linha `chave=…` do texto (aspas em volta saem).
func valorDaChave(texto, chave string) (string, bool) {
	valor, achou := "", false
	for _, l := range strings.Split(texto, "\n") {
		m := reChave.FindStringSubmatch(l)
		if m != nil && strings.EqualFold(m[1], chave) {
			valor, achou = strings.Trim(m[2], `"'`), true
		}
	}
	return valor, achou
}

// checarComando: o juiz roda um teste na máquina (bash -c) e o passo vale
// se ele sai com 0 (e, com regex, se a saída casa). É o jeito de conferir o
// resultado quando ele não é um arquivo só: "as cópias têm a data original",
// "o serviço está habilitado", "a ana está no grupo deploy".
func (g *Game) checarComando(ctx context.Context, n *node, c Check) bool {
	out, code, err := g.docker.Run(ctx, n.id, "bash", "-c", c.Comando)
	if err != nil || code != 0 {
		return false
	}
	return c.Regex == "" || regexp.MustCompile(c.Regex).MatchString(out)
}
