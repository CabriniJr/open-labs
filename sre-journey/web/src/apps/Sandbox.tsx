// 🧪 A sandbox: uma máquina livre, sem objetivo, relógio ou estrela. Mesma
// imagem das fases (Go, gopls, nano), com internet, e o /root guardado num
// volume seu: o que você escrever continua lá na próxima vez.
import { useEffect, useRef, useState } from 'react';
import { api } from '../world';
import { Split } from './Split';
import { Editor, type EditorCmd } from './Editor';
import { Term } from './Terminals';
import './xp/xp.css';

export function Sandbox() {
  const [estado, setEstado] = useState<'ligando' | 'ok' | 'erro'>('ligando');
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [geracao, setGeracao] = useState(0);
  const [confirmar, setConfirmar] = useState(false);
  const cmd = useRef<EditorCmd | null>(null);

  const ligar = (como: 'ligar' | 'zerar') => {
    setEstado('ligando'); setConfirmar(false);
    api.sandbox(como).then(() => { setEstado('ok'); setGeracao((g) => g + 1); }).catch((e) => { setErro(String(e.message || e)); setEstado('erro'); });
  };
  useEffect(() => { ligar('ligar'); }, []);

  return (
    <div className="xpapp sbx">
      <div className="sbx-barra">
        <b>🧪 Sandbox</b>
        <span className="xp-dim">máquina livre: sem objetivo, sem relógio. Tem internet, e o <code>/root</code> fica guardado.</span>
        <span className="sbx-esp" />
        <button className="xpbtn" disabled={estado !== 'ok'} onClick={() => cmd.current?.newFile()}>Novo arquivo</button>
        <button className="xpbtn" disabled={estado !== 'ok'} onClick={() => cmd.current?.save()}>Gravar</button>
        {confirmar
          ? <><span className="sbx-aviso">Apagar tudo do /root?</span><button className="xpbtn" onClick={() => ligar('zerar')}>Sim, zerar</button><button className="xpbtn" onClick={() => setConfirmar(false)}>Não</button></>
          : <button className="xpbtn" disabled={estado === 'ligando'} onClick={() => setConfirmar(true)} title="Apaga o /root da sandbox e começa do zero">Zerar a sandbox</button>}
      </div>
      {estado === 'ligando' && <div className="xp-empty"><p>Ligando a sandbox…</p></div>}
      {estado === 'erro' && <div className="xp-empty"><div className="xp-groupbox"><div className="xp-groupbox-t">A sandbox não ligou</div><p className="xp-err">{erro}</p><button className="xpbtn" onClick={() => ligar('ligar')}>Tentar de novo</button></div></div>}
      {estado === 'ok' && (
        <div className="xp-work">
          <Split dir="h" initial={0.42}>
            <Editor key={`ed-${geracao}`} nodes={['sandbox']} cmd={cmd} onMsg={setMsg} pronto />
            <div className="sbx-term"><Term key={`t-${geracao}`} node="sandbox" visible /></div>
          </Split>
        </div>
      )}
      <div className="sbx-status">{msg || 'Pronto'}</div>
    </div>
  );
}
