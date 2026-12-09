package main

// statusDoPodProot: o que o kubectl mostra para um Pod do kubelet em proot.
// É aqui que moram os estados que as fases ensinam (CrashLoopBackOff,
// ErrImagePull, CreateContainerConfigError, OOMKilled).

import (
	"strconv"
	"time"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

// erroPre: o Pod nem subiu (imagem que não baixa, ConfigMap que falta).
type erroPre struct{ Razao, Msg string }

// motivoDoCodigo: 137 é SIGKILL; no nosso kubelet só o limite de memória mata
// com SIGKILL, então vira OOMKilled, como no kubelet de verdade.
func motivoDoCodigo(c int) string {
	switch c {
	case 0:
		return "Completed"
	case 137:
		return "OOMKilled"
	default:
		return "Error"
	}
}

func statusDoPodProot(pod *corev1.Pod, pre erroPre, e EstadoPod, apagando bool) corev1.PodStatus {
	c := pod.Spec.Containers[0]
	cs := corev1.ContainerStatus{Name: c.Name, Image: c.Image, ImageID: "sj://" + c.Image, RestartCount: int32(e.Reinicios)}
	st := corev1.PodStatus{HostIP: "127.0.0.1", HostIPs: []corev1.HostIP{{IP: "127.0.0.1"}},
		PodIP: "127.0.0.1", PodIPs: []corev1.PodIP{{IP: "127.0.0.1"}}}
	if pod.Status.StartTime != nil {
		st.StartTime = pod.Status.StartTime
	} else {
		agora := metav1.NewTime(time.Now())
		st.StartTime = &agora
	}
	terminou := func() *corev1.ContainerStateTerminated {
		return &corev1.ContainerStateTerminated{ExitCode: int32(e.UltimoCodigo), Reason: motivoDoCodigo(e.UltimoCodigo),
			StartedAt: metav1.NewTime(e.Inicio), FinishedAt: metav1.NewTime(e.Fim)}
	}
	falso := false
	cs.Started = &falso
	switch {
	case pre.Razao != "":
		st.Phase = corev1.PodPending
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: pre.Razao, Message: pre.Msg}
	case e.Rodando:
		st.Phase = corev1.PodRunning
		verdade := true
		cs.Ready, cs.Started = true, &verdade
		cs.State.Running = &corev1.ContainerStateRunning{StartedAt: metav1.NewTime(e.Inicio)}
		if e.Reinicios > 0 {
			cs.LastTerminationState.Terminated = terminou()
		}
	case e.EmBackoff:
		st.Phase = corev1.PodRunning
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: "CrashLoopBackOff",
			Message: "back-off restarting failed container " + c.Name + " in pod " + pod.Name}
		cs.LastTerminationState.Terminated = terminou()
	case e.Terminou:
		st.Phase = corev1.PodFailed
		if e.UltimoCodigo == 0 {
			st.Phase = corev1.PodSucceeded
		}
		cs.State.Terminated = terminou()
	default:
		st.Phase = corev1.PodPending
		cs.State.Waiting = &corev1.ContainerStateWaiting{Reason: "ContainerCreating"}
	}
	if e.PID != 0 {
		cs.ContainerID = "proot://" + strconv.Itoa(e.PID)
	}
	st.ContainerStatuses = []corev1.ContainerStatus{cs}
	cond := func(t corev1.PodConditionType, ok bool) corev1.PodCondition {
		s := corev1.ConditionFalse
		if ok {
			s = corev1.ConditionTrue
		}
		return corev1.PodCondition{Type: t, Status: s, LastTransitionTime: metav1.NewTime(e.Inicio)}
	}
	st.Conditions = []corev1.PodCondition{
		cond(corev1.PodScheduled, true), cond(corev1.PodInitialized, true),
		cond(corev1.ContainersReady, cs.Ready), cond(corev1.PodReady, cs.Ready && !apagando),
	}
	return st
}
