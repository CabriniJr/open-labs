import type { CertInfo, PassoCert } from '../world';

/** O passo que a pessoa deve jogar agora: o primeiro aberto e não feito; com a trilha feita e sem diploma, a prova de novo. */
export function proximoPasso(c: CertInfo): PassoCert | undefined {
  return c.passos.find((p) => p.aberta && p.estrelas === 0) ?? (c.obtida ? undefined : c.passos.find((p) => p.papel === 'prova' && p.aberta));
}
