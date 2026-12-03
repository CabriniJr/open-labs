import { useWorld } from '../world';
import { useShell } from '../desktop/Desktop';

export function LevelDone() {
  const l = useWorld().level;
  const shell = useShell();
  if (!l) return null;
  return (
    <div className="done">
      <div className="done-row">
        <div className="done-ico">🏆</div>
        <div>
          <div className="done-stars">{'★'.repeat(l.stars)}<span>{'★'.repeat(3 - l.stars)}</span></div>
          <p><b>{l.titulo}</b> concluída.</p>
          <p>{l.conclusao}</p>
          <p className="dim">★ concluir · ★ sem dicas · ★ em até {Math.round(l.tempoMax / 60)} min</p>
          {l.desbloqueia && <p>🔓 Próxima: <i>{l.desbloqueia}</i></p>}
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => { shell.close('concluida'); shell.open('niveis'); }}>Níveis</button>
        <button className="xpbtn" autoFocus onClick={() => shell.close('concluida')}>OK</button>
      </div>
    </div>
  );
}
