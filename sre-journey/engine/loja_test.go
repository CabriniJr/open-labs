package main

import "testing"

func TestLojaCompraDescontaEGuarda(t *testing.T) {
	e := NovaEco()
	e.Caixa = 100
	if err := e.Comprar("planta"); err != nil {
		t.Fatal(err)
	}
	if e.Caixa != 60 || e.Itens["planta"] != 1 {
		t.Fatalf("caixa %v itens %v", e.Caixa, e.Itens)
	}
	if err := e.Comprar("rack-1u"); err == nil {
		t.Fatal("comprou sem dinheiro")
	}
	if err := e.Comprar("nao-existe"); err == nil {
		t.Fatal("comprou item que não existe")
	}
	if ult := e.Extrato[len(e.Extrato)-1]; ult.Valor != -40 {
		t.Fatalf("extrato: %+v", ult)
	}
}

func TestLojaDecorarSoComOQueTemECabe(t *testing.T) {
	e := NovaEco()
	e.Caixa = 1000
	_ = e.Comprar("pato")
	if err := e.Decorar([]Posto{{ID: "pato", X: 2, Y: 3}}); err != nil {
		t.Fatal(err)
	}
	if err := e.Decorar([]Posto{{ID: "pato"}, {ID: "pato", X: 10}}); err == nil {
		t.Fatal("pôs dois patos tendo um")
	}
	if err := e.Decorar([]Posto{{ID: "pato", X: CantoW - 1}}); err == nil {
		t.Fatal("pato fora do canto")
	}
	if err := e.Decorar([]Posto{{ID: "cert:cka"}}); err == nil {
		t.Fatal("quadro de certificado sem a certificação")
	}
	e.Certificados = map[string]float64{"cka": 3}
	if err := e.Decorar([]Posto{{ID: "cert:cka", X: 1, Y: 1}, {ID: "pato", X: 20, Y: 30}}); err != nil {
		t.Fatal(err)
	}
}

func TestLojaSobreviveAoRecomecar(t *testing.T) {
	e := NovaEco()
	e.Caixa = 100
	_ = e.Comprar("cacto")
	_ = e.Decorar([]Posto{{ID: "cacto", X: 1, Y: 1}})
	n := e.Recomecar()
	if n.Itens["cacto"] != 1 || len(n.Decor) != 1 {
		t.Fatalf("perdeu a loja no recomeço: %v %v", n.Itens, n.Decor)
	}
}

func TestCatalogoDaLojaCabeNoCanto(t *testing.T) {
	vistos := map[string]bool{}
	for _, it := range catalogoLoja {
		if vistos[it.ID] || it.ID == "" || it.Preco <= 0 || it.W <= 0 || it.H <= 0 || it.W > CantoW || it.H > CantoH {
			t.Fatalf("item inválido: %+v", it)
		}
		vistos[it.ID] = true
	}
}
