// Certificações: trilhas fora do tycoon. O mesmo fluxo de ensino (aula com o
// Marcão, desafio, prova) mais fundo que a campanha. Passar na prova dá o
// diploma, aura e conhecimento.
import { useEffect, useRef, useState } from 'react';
import { CERT_W, CERT_H, pintarCertificado, pngDoCertificado } from './certificado';
import { api, useWorld, type CertInfo, type Certificacoes as Certs, type PassoCert } from '../world';
import { useShell } from '../desktop/Desktop';
import { proximoPasso } from '../game/certificacoes';
import './certificacoes.css';

const PAPEL: Record<PassoCert['papel'], { ico: string; nome: string; dica: string }> = {
  aula: { ico: '🧑‍🏫', nome: 'Aula (PDI)', dica: 'em par com o Marcão, sem relógio' },
  desafio: { ico: '🧩', nome: 'Desafio', dica: 'relógio, dicas e estrelas' },
  prova: { ico: '🎓', nome: 'Prova', dica: 'sem dica, sem cola, Livro fechado' },
};

function Diploma({ c }: { c: CertInfo }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const ctx = cv.current?.getContext('2d'); if (ctx) pintarCertificado(ctx, c, c.obtida); }, [c]);
  const baixar = () => { const a = document.createElement('a'); a.href = pngDoCertificado(c); a.download = `certificado-${c.id}.png`; a.click(); };
  return (
    <div className={`ct-diploma${c.obtida ? '' : ' trancado'}`}>
      <canvas ref={cv} width={CERT_W} height={CERT_H} className="ct-pixel" aria-label={c.obtida ? `Certificado ${c.titulo}` : 'Certificado ainda trancado'} />
      <div className="ct-dip-txt">
        {c.obtida ? <>
          <small>{c.emissor} certifica que você domina</small>
          <b>{c.titulo}</b>
          <span>+{c.aura} de aura{c.habilita?.length ? ` · conhecimento: ${c.habilita.join(', ')}` : ''}</span>
          <span className="ct-acoes">
            <button className="xpbtn" onClick={baixar}>⬇ Baixar PNG</button>
            <small>e o quadro já está na sua loja do canto (🏢 Empresa · Decorar)</small>
          </span>
        </> : <>
          <small>o que você ganha passando na prova</small>
          <b>Certificado {c.sigla}</b>
          <span>+{c.aura} de aura · o quadro para pendurar no seu canto</span>
        </>}
      </div>
    </div>
  );
}

export function Certificacoes() {
  const [d, setD] = useState<Certs | null>(null);
  const shell = useShell();
  const snap = useWorld();
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => { api.certificacoes().then(setD).catch(() => setD({ certificacoes: [], aura: 0 })); }, [chave]);
  if (!d) return <div className="ct"><p className="dim">Carregando…</p></div>;
  const jogar = (id: string) => { shell.close('certificacoes'); shell.open('faculdade', id); };
  return (
    <div className="ct">
      <header className="ct-topo">
        <div>
          <h2>🎓 Certificações</h2>
          <p>Trilhas fora do emprego, mais fundas que a campanha: aula com o Marcão, desafio e prova. Passou na prova, ganhou o certificado.</p>
        </div>
        <div className="ct-aura" title="a soma das suas certificações"><b>{d.aura}</b><small>de aura</small></div>
      </header>
      {d.certificacoes.map((c) => {
        const prox = proximoPasso(c);
        return (
          <section key={c.id} className={`ct-card${c.obtida ? ' obtida' : ''}`}>
            <div className="ct-cab">
              <span className="ct-sigla">{c.sigla}</span>
              <div className="ct-tit"><b>{c.titulo}</b><small>{c.emissor} · +{c.aura} de aura</small></div>
              {prox && <button className="xpbtn primary" onClick={() => jogar(prox.id)}>{prox.estrelas ? 'Refazer a prova' : `Jogar: ${PAPEL[prox.papel].nome}`} ▶</button>}
            </div>
            <p className="ct-desc">{c.descricao}</p>
            <ol className="ct-passos">
              {c.passos.map((p) => (
                <li key={p.id} className={`${p.estrelas ? 'feito' : ''}${p.aberta ? '' : ' trancado'}`} title={PAPEL[p.papel].dica}>
                  <span className="ct-ico">{p.aberta ? PAPEL[p.papel].ico : '🔒'}</span>
                  <span className="ct-papel">{PAPEL[p.papel].nome}{p.papel === 'prova' && p.tempoMax ? ` · ${Math.round(p.tempoMax / 60)} min` : ''}</span>
                  <span className="ct-ptit">{p.titulo}</span>
                  <span className="ct-est">{p.papel === 'aula' ? (p.estrelas ? '✓' : '') : '★'.repeat(p.estrelas) + '☆'.repeat(3 - p.estrelas)}</span>
                  {p.aberta && <button className="linkbtn" onClick={() => jogar(p.id)}>{p.estrelas ? 'rever' : 'abrir'}</button>}
                </li>
              ))}
            </ol>
            <Diploma c={c} />
            {!c.obtida && <p className="dim ct-rodape">A prova certifica quem termina sem dica e dentro do tempo. Fora do tempo, dá para refazer.</p>}
          </section>
        );
      })}
      {!d.certificacoes.length && <p className="dim">Nenhuma certificação por aqui ainda.</p>}
    </div>
  );
}
