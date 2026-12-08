// 🚨 Plantão relâmpago: incidente curto sorteado entre o que você já viu.
import { useEffect, useState } from 'react';
import { api, type PlantaoInfo } from '../world';
import { useShell } from '../desktop/Desktop';

export function Plantao() {
  const [i, setI] = useState<PlantaoInfo | null>(null);
  const [erro, setErro] = useState('');
  const shell = useShell();
  useEffect(() => { api.plantao().then(setI).catch(() => {}); }, []);
  const comecar = () => api.comecarPlantao().then(() => { shell.open('workspace'); shell.close('plantao'); shell.close('niveis'); }).catch((e: Error) => setErro(e.message));
  if (!i) return <div className="plt">carregando…</div>;
  return (
    <div className="plt">
      <h2>🚨 Plantão relâmpago</h2>
      <p>{i.vencidas ? `${i.vencidas} ${i.vencidas === 1 ? 'revisão vencendo' : 'revisões vencendo'}.` : 'Nada vencido: dá para treinar o que você já viu.'}</p>
      <p className="plt-dia">{i.pagosHoje}/{i.porDia} plantões pagam XP hoje. Depois disso eles ainda contam para o domínio.</p>
      {i.sugerido ? <button className="plt-bt" onClick={comecar}>Atender o plantão</button> : <p>Nada para revisar ainda: faça a próxima fase do capítulo.</p>}
      {erro && <p className="plt-erro">{erro}</p>}
    </div>
  );
}
