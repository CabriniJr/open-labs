package main

import (
	"math"
	"math/rand"
	"testing"
)

func TestCustoDosComandos(t *testing.T) {
	for cmd, h := range map[string]float64{
		"kubectl get pods":                   CustoMinimoAcao,
		"kubectl logs api-7d9 --previous":    CustoMinimoAcao,
		"kubectl apply -f loja.yaml":         1,
		"sudo docker build -t loja:v2 .":     1,
		"curl -s http://loja/":               0.25,
		"kubectl rollout undo deploy/api":    0.5,
		"kubectl port-forward svc/loja 8080": 0.25,
		"vim app.py":                         1.0 / 6,
		"echo 'ok' > /srv/index.html":        1.0 / 6,
		"systemctl restart nginx":            0.25,
		"sj deploy loja":                     2,
		"apt-get install -y python3":         0.5,
		"ls -la":                             CustoMinimoAcao,
	} {
		if a := custoDe(cmd); math.Abs(a.Horas-h) > 1e-9 {
			t.Errorf("%q: %v (%s), queria %v", cmd, a.Horas, a.Nome, h)
		}
	}
}

func TestTrabalharViraODia(t *testing.T) {
	e := NovaEco()
	rng := rand.New(rand.NewSource(1))
	e.Trabalhar(6, rng)
	if e.HorasRestantes() < 1.99 || e.HorasRestantes() > 2.01 || e.Caixa != CaixaInicial {
		t.Fatalf("restam %v caixa %v", e.HorasRestantes(), e.Caixa)
	}
	e.Trabalhar(3, rng) // passa das 8: virou o dia, saiu o custo de vida
	if int(e.Dia) != 1 || e.Caixa != CaixaInicial-CustoTutorial {
		t.Fatalf("dia %v caixa %v", e.Dia, e.Caixa)
	}
	if fmtHoras(5.0/60) != "5 min" || fmtHoras(1) != "1h" || fmtHoras(1.5) != "1h30" {
		t.Fatal(fmtHoras(1.5))
	}
}
