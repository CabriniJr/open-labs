import { buddy, useBuddy, type OutfitId } from '../buddy/store';
import { PixelMarcao } from '../buddy/pixel';
import { MEDALS, OUTFIT_INFO, outfitUnlocked, useMedals, type Medal } from '../game/medals';
import { useCareer } from '../game/career';

// Conquistas e coletáveis: as medalhas, e as roupas do Marcão que elas
// destravam. Secretas aparecem como ??? até alguém fazer a besteira.
export function Conquistas() {
  const md = useMedals();
  const st = useBuddy();
  const career = useCareer();
  const got = MEDALS.filter((m) => m.id in md.got).length;
  return (
    <div className="cq">
      <div className="cq-head">
        <div>
          <div className="cq-title">Conquistas e coletáveis</div>
          <div className="cq-sub">{got} de {MEDALS.length} conquistas{career ? ` · ${career.rank} · ${career.stars}★` : ''}</div>
        </div>
        <div className="cq-bar"><i style={{ width: `${(got / MEDALS.length) * 100}%` }} /></div>
      </div>

      <fieldset className="cq-box">
        <legend>Guarda-roupa do Marcão</legend>
        <div className="cq-outfits">
          {(Object.keys(OUTFIT_INFO) as OutfitId[]).map((o) => {
            const ok = outfitUnlocked(o, md.got);
            const info = OUTFIT_INFO[o];
            const medal = MEDALS.find((m) => m.id === info.medal);
            return (
              <div key={o} className={`cq-outfit${ok ? '' : ' locked'}${st.outfit === o ? ' on' : ''}`}>
                <div className="cq-stage"><PixelMarcao mood={ok ? 'smug' : 'idle'} talking={false} outfit={o} scale={2} still /></div>
                <b>{info.nome}</b>
                <small>{ok ? info.desc : medal?.futura ? `Chega no ${medal.futura}: ${medal.desc}` : `Ganhe "${medal?.nome}": ${medal?.desc}`}</small>
                <button className="xpbtn" disabled={!ok || st.outfit === o} onClick={() => { buddy.outfit(o); buddy.say({ text: 'Roupa nova. Me sinto um Staff Engineer. Pena que o salário não mudou.', mood: 'wave' }); }}>
                  {st.outfit === o ? 'Vestindo' : ok ? 'Vestir' : '🔒 Trancada'}
                </button>
              </div>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="cq-box">
        <legend>Conquistas</legend>
        <div className="cq-grid">{MEDALS.map((m) => <MedalCard key={m.id} m={m} at={md.got[m.id]} />)}</div>
      </fieldset>
    </div>
  );
}

export function MedalBadge({ m, on, size = 44 }: { m: Medal; on: boolean; size?: number }) {
  return (
    <span className={`cq-medal ${m.tier}${on ? '' : ' off'}`} style={{ width: size, height: size, fontSize: size * (m.glyph.length > 3 ? 0.22 : 0.3) }}>
      <span>{on || !m.secreta ? m.glyph : '?'}</span>
    </span>
  );
}

function MedalCard({ m, at }: { m: Medal; at?: number }) {
  const on = at !== undefined;
  const hidden = m.secreta && !on;
  return (
    <div className={`cq-card${on ? ' on' : ''}`} title={on ? `Ganha em ${new Date(at! * 1000).toLocaleString('pt-BR')}` : ''}>
      <MedalBadge m={m} on={on} />
      <div>
        <b>{hidden ? '???' : m.nome}</b>
        <small>{hidden ? 'Conquista secreta. Faça besteira para descobrir.' : m.desc}</small>
        {m.roupa && <small className="cq-reward">Recompensa: {OUTFIT_INFO[m.roupa].nome}</small>}
        {m.futura && !on && <small className="cq-reward">Chega no {m.futura}</small>}
      </div>
    </div>
  );
}

/** A notificação de conquista desbloqueada, por cima de tudo. */
export function MedalToast() {
  const md = useMedals();
  if (!md.toast) return null;
  const m = md.toast.medal;
  return (
    <div className="cq-toast" key={md.toast.k} role="status">
      <MedalBadge m={m} on size={48} />
      <div>
        <small>Conquista desbloqueada</small>
        <b>{m.nome}</b>
        <span>{m.desc}</span>
        {m.roupa && <span className="cq-reward">Nova roupa: {OUTFIT_INFO[m.roupa].nome}</span>}
      </div>
    </div>
  );
}
