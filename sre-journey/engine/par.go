// O modo par: a primeira vez de uma ferramenta, com o Marcão do lado. As
// máquinas sobem de verdade (com internet), os objetivos viram passos que
// aparecem um de cada vez, cada um com a fala dele; sem relógio, sem
// estrela, sem custo de horas no tycoon. No fim fica a POC (produz:).
package main

import "fmt"

const ModoPar = "par"

func (l *Level) emPar() bool { return l != nil && l.Modo == ModoPar }

// proximoPasso: o primeiro objetivo ainda não feito ("" = acabou).
func proximoPasso(l *Level, feito map[string]bool) string {
	for _, o := range l.Objetivos {
		if !feito[o.ID] {
			return o.ID
		}
	}
	return ""
}

// validarPar: modo conhecido e, no par, toda etapa com a fala do Marcão.
func validarPar(l *Level) error {
	switch l.Modo {
	case "", ModoPlantao: // o plantão é gerado (plantao.go), não escrito
		return nil
	case ModoPar:
	default:
		return fmt.Errorf("modo %q: use par (ou nada)", l.Modo)
	}
	for _, o := range l.Objetivos {
		if o.Fala == "" {
			return fmt.Errorf("modo par: o passo %s precisa de fala (o que o Marcão pede)", o.ID)
		}
	}
	return nil
}
