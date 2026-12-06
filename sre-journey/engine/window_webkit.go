//go:build desktop

package main

/*
#cgo pkg-config: webkit2gtk-4.1
#include <string.h>
#include <webkit2/webkit2.h>

// O WebKit trava a página perto de 60 qps ("PreferPageRenderingUpdatesNear60FPS")
// mesmo em monitor de 90, 144 ou 165 Hz. Desligado, o requestAnimationFrame segue
// o monitor. Devolve 1 se achou a opção.
static int sj_soltar_60(void *janela) {
	GtkWidget *w = gtk_bin_get_child(GTK_BIN(janela));
	if (!w || !WEBKIT_IS_WEB_VIEW(w)) return 0;
	WebKitSettings *s = webkit_web_view_get_settings(WEBKIT_WEB_VIEW(w));
	webkit_settings_set_hardware_acceleration_policy(s, WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS);
	WebKitFeatureList *l = webkit_settings_get_all_features();
	int achou = 0;
	for (gsize i = 0; i < webkit_feature_list_get_length(l); i++) {
		WebKitFeature *f = webkit_feature_list_get(l, i);
		if (strcmp(webkit_feature_get_identifier(f), "PreferPageRenderingUpdatesNear60FPS") == 0) {
			webkit_settings_set_feature_enabled(s, f, FALSE);
			achou = 1;
		}
	}
	webkit_feature_list_unref(l);
	return achou;
}

// Abre maximizada: a mesma tela de 1366x820 cortava num notebook de 768 de
// altura e ficava pequena num monitor grande.
static void sj_maximizar(void *janela) { gtk_window_maximize(GTK_WINDOW(janela)); }
*/
import "C"

import (
	"log"
	"os"
	"unsafe"
)

// soltarQuadros tira o teto de 60 qps do WebKit (SJ_60QPS=1 mantém o teto).
func soltarQuadros(janela unsafe.Pointer) {
	if os.Getenv("SJ_60QPS") == "1" || janela == nil {
		return
	}
	if C.sj_soltar_60(janela) == 0 {
		log.Println("janela: não achei a opção de 60 qps do WebKit; fica como está")
	}
}

// maximizar abre a janela ocupando a tela (SJ_JANELA=normal mantém 1366x820).
func maximizar(janela unsafe.Pointer) {
	if os.Getenv("SJ_JANELA") == "normal" || janela == nil {
		return
	}
	C.sj_maximizar(janela)
}
