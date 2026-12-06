// O juiz confere o resultado, não a receita. Um aluno que cria o arquivo com
// touch e escreve depois, que digita `cd projetos && cat notas.txt` numa linha
// só ou que põe sudo na frente fez o que a fase pediu. Daqui saem três coisas:
//
//   - o histórico que os objetivos `historico` leem vem expandido: cada linha
//     vale inteira e também cada pedaço dela (separado por &&, || e ;), sem
//     sudo, time, nohup e env na frente;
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
	"strings"
	"time"
)

// histArquivo: o histórico da máquina inteira, de todos os usuários (a imagem
// grava cada comando aqui, pelo /etc/bash.bashrc). Quem faz `su - ana` continua
// sendo visto pelo juiz. Imagens antigas só têm o do root.
const histArquivo = "/var/lib/sj/historico"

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
	rePrefixo = regexp.MustCompile(`^\s*(?:sudo(?:\s+-[ugCDhpRT]\s*\S+|\s+-\S+)*|time|nohup|command|env(?:\s+\w+=\S*)*)\s+`)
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
	g.mu.Lock()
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
