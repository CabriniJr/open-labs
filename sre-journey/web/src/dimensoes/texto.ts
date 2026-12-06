// Textos e ícones dos objetos do Kubernetes, compartilhados pelas vistas.
import type { KubeObj } from '../world';
import type { Saude } from './modelo';

export const SAUDE_ICONE: Record<Saude, string> = {
  healthy: 'M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.3c0 5.1-7 9.4-7 9.4z',
  progressing: 'M12 4.5a7.5 7.5 0 1 1-7.5 7.5',
  degraded: 'M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.3c0 5.1-7 9.4-7 9.4z M12.5 8l-2 4 3 1.5-1.5 4',
  missing: 'M9.3 9.2a2.8 2.8 0 1 1 3.8 2.6c-.7.3-1.1.8-1.1 1.6v.6 M12 17.2v.3',
  old: 'M12 4.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15z M12 8.5v3.8l2.6 1.6',
  terminating: 'M7.5 7.5l9 9 M16.5 7.5l-9 9',
  done: 'M6 12.5l4 4 8-9',
};
export const SAUDE_NOME: Record<Saude, string> = {
  healthy: 'Healthy', progressing: 'Progressing', degraded: 'Degraded', missing: 'Missing', old: 'histórico', terminating: 'Terminating', done: 'Completed',
};

/** nome comprido perde o meio, não o fim (o sufixo do Pod é o que distingue) */
export function curto(s: string, n: number) {
  if (s.length <= n) return s;
  const fim = Math.ceil((n - 1) / 2), ini = n - 1 - fim;
  return s.slice(0, ini) + '…' + s.slice(-fim);
}

export function linhaDe(o: KubeObj): string {
  switch (o.kind) {
    case 'Pod': return `${o.status}${o.restarts ? ` · ↻${o.restarts}` : ''}${o.ip ? ` · ${o.ip}` : ''}`;
    case 'Deployment': return `${o.ready}/${o.desired} prontas`;
    case 'ReplicaSet': return o.desired === 0 ? `rev ${o.revision ?? '?'} · 0 réplicas` : `rev ${o.revision ?? '?'} · ${o.ready}/${o.desired}`;
    case 'Service': return `${o.status} · ${o.ip ?? ''}${o.ports?.length ? ':' + o.ports.join(',') : ''}`;
    case 'Namespace': return o.status || 'Active';
  }
  return o.status;
}

