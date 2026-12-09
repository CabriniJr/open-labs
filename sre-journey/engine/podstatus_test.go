package main

import (
	"testing"
	"time"

	corev1 "k8s.io/api/core/v1"
)

func TestStatusDoPodProot(t *testing.T) {
	agora := time.Now()
	casos := []struct {
		nome     string
		pre      erroPre
		est      EstadoPod
		reinicio corev1.RestartPolicy
		fase     corev1.PodPhase
		razao    string // waiting.reason ou terminated.reason
		pronto   bool
	}{
		{"rodando", erroPre{}, EstadoPod{Existe: true, Rodando: true, Inicio: agora}, "Always", corev1.PodRunning, "", true},
		{"subindo", erroPre{}, EstadoPod{}, "Always", corev1.PodPending, "ContainerCreating", false},
		{"imagem", erroPre{Razao: "ErrImagePull", Msg: "x"}, EstadoPod{}, "Always", corev1.PodPending, "ErrImagePull", false},
		{"config", erroPre{Razao: "CreateContainerConfigError", Msg: `configmap "x" not found`}, EstadoPod{}, "Always", corev1.PodPending, "CreateContainerConfigError", false},
		{"crashloop", erroPre{}, EstadoPod{Existe: true, EmBackoff: true, Terminou: true, Reinicios: 2, UltimoCodigo: 1}, "Always", corev1.PodRunning, "CrashLoopBackOff", false},
		{"oom", erroPre{}, EstadoPod{Existe: true, EmBackoff: true, Terminou: true, Reinicios: 1, UltimoCodigo: 137}, "Always", corev1.PodRunning, "CrashLoopBackOff", false},
		{"completou", erroPre{}, EstadoPod{Existe: true, Terminou: true, UltimoCodigo: 0}, "Never", corev1.PodSucceeded, "Completed", false},
		{"falhou", erroPre{}, EstadoPod{Existe: true, Terminou: true, UltimoCodigo: 2}, "Never", corev1.PodFailed, "Error", false},
	}
	for _, c := range casos {
		pod := &corev1.Pod{Spec: corev1.PodSpec{RestartPolicy: c.reinicio, Containers: []corev1.Container{{Name: "site", Image: "busybox"}}}}
		st := statusDoPodProot(pod, c.pre, c.est, false)
		if st.Phase != c.fase {
			t.Errorf("%s: fase %s, quer %s", c.nome, st.Phase, c.fase)
		}
		cs := st.ContainerStatuses[0]
		razao := ""
		if cs.State.Waiting != nil {
			razao = cs.State.Waiting.Reason
		}
		if cs.State.Terminated != nil {
			razao = cs.State.Terminated.Reason
		}
		if razao != c.razao || cs.Ready != c.pronto {
			t.Errorf("%s: razão %q pronto %v, quer %q %v", c.nome, razao, cs.Ready, c.razao, c.pronto)
		}
		if c.nome == "oom" && (cs.LastTerminationState.Terminated == nil || cs.LastTerminationState.Terminated.Reason != "OOMKilled") {
			t.Errorf("oom: lastState = %+v", cs.LastTerminationState)
		}
		if c.nome == "crashloop" && cs.RestartCount != 2 {
			t.Errorf("crashloop: restarts %d", cs.RestartCount)
		}
	}
}
