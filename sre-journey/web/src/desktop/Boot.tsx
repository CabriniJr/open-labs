// A intro: você aperta o botão de ligar (o navegador só deixa tocar som
// depois de um clique), passa o BIOS, o logo com a barra correndo, os
// créditos rapidinho e a tela de boas-vindas com o acorde. Depois o desktop
// monta, ícone por ícone, e o Marcão entra. Clique ou Esc pula para o fim.
import { useEffect, useRef, useState } from 'react';
import { acordeDeLigar, plim, tocarMusica } from '../som/som';
import { setEstadoMusica } from '../som/estado';
import { trilhaLigada } from '../som/Player';
import { useOnline, useWorld } from '../world';
import { diagAuto } from '../diag';

type Etapa = 'desligado' | 'bios' | 'logo' | 'creditos' | 'usuarios' | 'bemvindo' | 'fim';
type Usuario = { id: string; nome: string; avatar: string; estrelas: number; fases: number; ultimo: number };
const INTRO_KEY = 'sj-intro'; // "curta": do botão direto para a escolha de usuário

const CREDITOS = [
  ['um jogo de', 'CabriniJr'],
  ['escrito junto com', 'Claude'],
  ['Marcão', 'como ele mesmo'],
  ['feito com', 'Go · React · Docker · k3s'],
];

export function Boot({ onLogin, onFim }: { onLogin: () => void; onFim: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>('desligado');
  const [cred, setCred] = useState(0);
  const [bios, setBios] = useState<string[]>([]);
  const online = useOnline();
  const snap = useWorld();
  const timers = useRef<number[]>([]);
  const depois = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const [usuarios, setUsuarios] = useState<Usuario[] | null>(null);
  const [avatares, setAvatares] = useState<string[]>([]);
  const [quem, setQuem] = useState<Usuario | null>(null);
  const carregarUsuarios = () => fetch('/api/usuarios').then((r) => r.json()).then((d) => { setUsuarios(d.usuarios); setAvatares(d.avatares); }).catch(() => setUsuarios([]));

  const telaUsuarios = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setEtapa('usuarios');
    void carregarUsuarios();
  };

  // escolheu: a engine troca de save, o acorde toca, e o desktop monta embaixo
  const entrar = async (u: Usuario) => {
    const r = await fetch(`/api/usuarios/${u.id}/entrar`, { method: 'POST' }).catch(() => null);
    if (!r?.ok) return;
    setQuem(u);
    setEtapa('bemvindo');
    acordeDeLigar();
    depois(1700, onLogin);
    depois(2600, () => {
      setEtapa('fim');
      // fora dos timers da intro: ela desmonta antes da trilha entrar
      if (trilhaLigada()) window.setTimeout(() => { tocarMusica(); setEstadoMusica({ trilha: true }); }, 1800);
      depois(450, onFim);
    });
  };

  const ligar = () => {
    plim(-12);
    if (localStorage.getItem(INTRO_KEY) === 'curta') return telaUsuarios();
    setEtapa('bios');
    const linhas = [
      'SRE Journey BIOS v0.1 — (sem copyright, só café)',
      `Memória para as máquinas do jogo: ${snap.memMaxMB || 6144} MB ... OK`,
      `Docker: ${online ? 'respondendo' : 'procurando'} ... OK`,
      'k3s: em espera (chega no Ato 1)',
      'Marcão: acordando ... relutante',
    ];
    linhas.forEach((l, i) => depois(180 + i * 230, () => setBios((b) => [...b, l])));
    depois(1600, () => setEtapa('logo'));
    depois(4700, () => { setEtapa('creditos'); setCred(0); });
    CREDITOS.forEach((_, i) => depois(4700 + i * 650, () => setCred(i)));
    depois(4700 + CREDITOS.length * 650 + 200, telaUsuarios);
  };

  // diagnóstico sem ninguém na janela: liga e entra sozinho
  useEffect(() => { if (diagAuto) { localStorage.setItem(INTRO_KEY, 'curta'); ligar(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const u = diagAuto && usuarios?.find((x) => x.id === diagAuto); if (u && etapa === 'usuarios') void entrar(u); }, [usuarios, etapa]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && (etapa === 'bios' || etapa === 'logo' || etapa === 'creditos')) telaUsuarios(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  const pular = () => { if (etapa === 'bios' || etapa === 'logo' || etapa === 'creditos') telaUsuarios(); };

  return (
    <div className={`boot b-${etapa}`} onClick={pular}>
      {etapa === 'desligado' && (
        <div className="boot-power">
          <button className="boot-btn" onClick={(e) => { e.stopPropagation(); ligar(); }} autoFocus title="Ligar">{/* desenhado: o Android não tem fonte com o ⏻ */}<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M12 3v8" /><path d="M6.3 6.6a8 8 0 1 0 11.4 0" /></svg></button>
          <span>ligar</span>
          <label className="boot-curta" onClick={(e) => e.stopPropagation()}>
            <input type="checkbox" defaultChecked={localStorage.getItem(INTRO_KEY) === 'curta'}
              onChange={(e) => localStorage.setItem(INTRO_KEY, e.target.checked ? 'curta' : 'longa')} /> intro curta
          </label>
        </div>
      )}
      {etapa === 'bios' && <pre className="boot-bios">{bios.join('\n')}<span className="boot-cursor">_</span></pre>}
      {etapa === 'logo' && (
        <div className="boot-logo">
          <div className="boot-marca"><span className="boot-cubo" /><div><b>SRE Journey</b><small>edição datacenter</small></div></div>
          <div className="boot-barra"><i /><i /><i /></div>
          <p className="boot-rodape">carregando as máquinas…</p>
        </div>
      )}
      {etapa === 'creditos' && (
        <div className="boot-creditos" key={cred}>
          <small>{CREDITOS[cred][0]}</small>
          <b>{CREDITOS[cred][1]}</b>
        </div>
      )}
      {etapa === 'usuarios' && (
        <div className="boot-bv">
          <div className="boot-faixa" />
          <div className="boot-us">
            <div className="boot-us-esq">
              <div className="boot-marca"><span className="boot-cubo" /><div><b>SRE Journey</b><small>edição datacenter</small></div></div>
              <p>Para começar, clique no seu usuário</p>
              <small>cada usuário é um save: o progresso, a carreira, as conquistas e as colas de cada um</small>
            </div>
            <div className="boot-us-dir">
              {(usuarios ?? []).map((u) => (
                <button key={u.id} className="boot-u" onClick={() => void entrar(u)}>
                  <span className="boot-av">{u.avatar}</span>
                  <span><b>{u.nome}</b><small>{u.fases ? `${u.fases} fases · ${u.estrelas}★` : 'começando agora'}</small></span>
                </button>
              ))}
              {usuarios && <NovoUsuario avatares={avatares} primeiro={usuarios?.length === 0} onCriou={async (u) => { await carregarUsuarios(); void entrar(u); }} />}
            </div>
          </div>
          <div className="boot-faixa baixo"><span>Depois de entrar, o Marcão vai te ligar. Atende.</span></div>
        </div>
      )}
      {(etapa === 'bemvindo' || etapa === 'fim') && (
        <div className="boot-bv">
          <div className="boot-faixa" />
          <div className="boot-bv-msg"><h1>bem-vindo</h1>{quem && <p>{quem.avatar} {quem.nome} · carregando o seu save…</p>}</div>
          <div className="boot-faixa baixo" />
        </div>
      )}
    </div>
  );
}

function NovoUsuario({ avatares, primeiro, onCriou }: { avatares: string[]; primeiro: boolean; onCriou: (u: Usuario) => void }) {
  const [aberto, setAberto] = useState(primeiro);
  const [nome, setNome] = useState('');
  const [avatar, setAvatar] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => { if (primeiro) setAberto(true); }, [primeiro]);
  if (!aberto) return <button className="boot-u novo" onClick={() => setAberto(true)}><span className="boot-av">＋</span><span><b>Novo usuário</b><small>um save do zero</small></span></button>;
  const criar = async () => {
    setErro('');
    const r = await fetch('/api/usuarios', { method: 'POST', body: JSON.stringify({ nome, avatar: avatar || avatares[0] }) });
    if (!r.ok) return setErro(await r.text());
    const p = await r.json();
    onCriou({ ...p, estrelas: 0, fases: 0 });
  };
  return (
    <form className="boot-novo" onSubmit={(e) => { e.preventDefault(); void criar(); }}>
      <b>{primeiro ? 'Quem vai jogar?' : 'Novo usuário'}</b>
      <div className="boot-avs">{avatares.map((a) => <button type="button" key={a} className={(avatar || avatares[0]) === a ? 'on' : ''} onClick={() => setAvatar(a)}>{a}</button>)}</div>
      <input autoFocus maxLength={24} placeholder="seu nome" value={nome} onChange={(e) => setNome(e.target.value)} />
      {erro && <small className="boot-erro">{erro}</small>}
      <button type="submit" disabled={!nome.trim()}>Criar e entrar ▶</button>
    </form>
  );
}
