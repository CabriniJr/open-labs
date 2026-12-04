package main

import (
	"embed"
	"fmt"
)

// Anexos: arquivos que várias fases usam (o emissor OTLP da loja, um span de
// exemplo). Moram em engine/anexos e a fase os põe numa máquina com
// `anexos: {maquina: {destino: otel/emissor.py}}`, sem copiar o conteúdo
// em cada YAML.
//
//go:embed anexos
var anexosFS embed.FS

func anexo(nome string) (string, error) {
	b, err := anexosFS.ReadFile("anexos/" + nome)
	if err != nil {
		return "", fmt.Errorf("anexo %q não existe em engine/anexos", nome)
	}
	return string(b), nil
}
