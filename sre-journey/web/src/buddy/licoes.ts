// O que o Marcão ensina sobre cada sintoma de incidente: o raciocínio, não só o botão.
import type { Line } from './store';

export const LICAO: Record<string, Line[]> = {
  bug: [
    { text: 'Pedido voltando **500** logo depois de um deploy? Quase sempre é o deploy.', mood: 'think' },
    { text: 'Primeiro **mitiga**: rollback, volta a versão que funcionava. Investigar o bug é depois, com prod de pé. Canário teria pegado isso numa fatia pequena.', mood: 'point' },
  ],
  memoria: [
    { text: 'Capacidade que **derrete com as horas** e volta quando reinicia: memória crescendo sem parar. Vazamento.', mood: 'think' },
    { text: 'Reiniciar segura agora. De vez, é `resources.limits` (o kubelet mata e recria antes do Node sofrer) e achar o vazamento no profile.', mood: 'point' },
  ],
  dependencia: [
    { text: 'O seu serviço está ok, quem está lento é o **gateway de pagamento**. Cada pedido fica esperando ele e prende tudo.', mood: 'think' },
    { text: 'Circuit breaker: depois de N falhas, para de chamar e responde rápido ("tenta de novo já já"). Falha rápida é melhor que fila infinita.', mood: 'point' },
  ],
};

export function licaoDoSintoma(texto: string): Line[] | null {
  if (/500|deploy/i.test(texto)) return LICAO.bug;
  if (/derrete|mem/i.test(texto)) return LICAO.memoria;
  if (/vendas|gateway|pagamento|reputa|aura/i.test(texto)) return LICAO.dependencia;
  return null;
}

