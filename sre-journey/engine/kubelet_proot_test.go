package main

import (
	"reflect"
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

type mapas struct {
	cm  map[string]map[string]string
	sec map[string]map[string][]byte
}

func (m mapas) configMap(ns, nome string) (map[string]string, bool) {
	d, ok := m.cm[ns+"/"+nome]
	return d, ok
}
func (m mapas) secret(ns, nome string) (map[string][]byte, bool) {
	d, ok := m.sec[ns+"/"+nome]
	return d, ok
}

func TestSpecDoPod(t *testing.T) {
	img := configImagem{Entrypoint: []string{"/entry.sh"}, Cmd: []string{"nginx"}, Env: []string{"PATH=/usr/bin", "A=imagem"}, WorkingDir: "/srv"}
	m := mapas{cm: map[string]map[string]string{"loja/site": {"COR": "azul"}}, sec: map[string]map[string][]byte{"loja/db": {"senha": []byte("123")}}}
	pod := &corev1.Pod{ObjectMeta: metav1.ObjectMeta{Namespace: "loja", Name: "web-1"}, Spec: corev1.PodSpec{Containers: []corev1.Container{{
		Name: "site", Image: "busybox",
		Env: []corev1.EnvVar{
			{Name: "A", Value: "pod"},
			{Name: "COR", ValueFrom: &corev1.EnvVarSource{ConfigMapKeyRef: &corev1.ConfigMapKeySelector{LocalObjectReference: corev1.LocalObjectReference{Name: "site"}, Key: "COR"}}},
			{Name: "SENHA", ValueFrom: &corev1.EnvVarSource{SecretKeyRef: &corev1.SecretKeySelector{LocalObjectReference: corev1.LocalObjectReference{Name: "db"}, Key: "senha"}}},
		},
	}}}}

	s, pre := specDoPod(pod, "/img", img, m)
	if pre.Razao != "" {
		t.Fatalf("erro inesperado: %+v", pre)
	}
	if !reflect.DeepEqual(s.Argv, []string{"/entry.sh", "nginx"}) || s.Dir != "/srv" || s.Raiz != "/img" {
		t.Errorf("spec = %+v", s)
	}
	quer := []string{"PATH=/usr/bin", "A=pod", "COR=azul", "SENHA=123", "HOSTNAME=web-1"}
	if !reflect.DeepEqual(s.Env, quer) {
		t.Errorf("env = %v, quer %v", s.Env, quer)
	}

	// command troca o entrypoint e zera o Cmd da imagem; args troca só o Cmd
	pod.Spec.Containers[0].Command = []string{"python3"}
	pod.Spec.Containers[0].Args = []string{"-m", "http.server"}
	s, _ = specDoPod(pod, "/img", img, m)
	if !reflect.DeepEqual(s.Argv, []string{"python3", "-m", "http.server"}) {
		t.Errorf("argv = %v", s.Argv)
	}
	pod.Spec.Containers[0].Command = nil
	s, _ = specDoPod(pod, "/img", img, m)
	if !reflect.DeepEqual(s.Argv, []string{"/entry.sh", "-m", "http.server"}) {
		t.Errorf("só args: argv = %v", s.Argv)
	}

	// ConfigMap que não existe: o Pod não sobe, como no kubelet
	pod.Spec.Containers[0].Env[1].ValueFrom.ConfigMapKeyRef.Name = "nao-tem"
	if _, pre := specDoPod(pod, "/img", img, m); pre.Razao != "CreateContainerConfigError" {
		t.Errorf("pre = %+v", pre)
	}

	// imagem sem nada para rodar e Pod sem command
	if _, pre := specDoPod(&corev1.Pod{Spec: corev1.PodSpec{Containers: []corev1.Container{{Name: "x"}}}}, "/img", configImagem{}, m); pre.Razao != "CreateContainerError" {
		t.Errorf("sem argv: pre = %+v", pre)
	}
}
