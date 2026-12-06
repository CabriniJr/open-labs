import { buddy, useBuddy, type CanecaId, type ChapeuId, type OutfitId } from '../buddy/store';
import { PixelMarcao } from '../buddy/pixel';
import { ITEMS, MEDALS, OUTFIT_INFO, itemUnlocked, outfitUnlocked, useMedals, type Item, type Medal } from '../game/medals';
import { useCareer } from '../game/career';

// Conquistas e coletáveis: as medalhas, e as roupas do Marcão que elas
// destravam. Secretas aparecem como ??? até alguém fazer a besteira.
export function Conquistas() {
  const md = useMedals();
  const st = useBuddy();
  const career = useCareer();
  const got = MEDALS.filter((m) => m.id in md.got).length;
  const items = ITEMS.filter((i) => i.medal);
  const itemsGot = items.filter((i) => itemUnlocked(i, md.got)).length;
  return (
    <div className="cq">
      <div className="cq-head">
        <div>
          <div className="cq-title">Conquistas e coletáveis</div>
          <div className="cq-sub">{got} de {MEDALS.length} conquistas · {itemsGot} de {items.length} itens{career ? ` · ${career.rank} · ${career.stars}★` : ''}</div>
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
        <legend>Itens do Marcão</legend>
        <p className="cq-hint">Uns saem de conquistas; outros estão <b>escondidos em arquivos</b> nas máquinas das fases. Quem procura com <code>ls -a</code> e lê com <code>cat</code> leva.</p>
        <div className="cq-items">
          {ITEMS.map((it) => {
            const ok = itemUnlocked(it, md.got);
            const on = (it.slot === 'caneca' ? st.caneca : st.chapeu) === it.id;
            const medal = MEDALS.find((m) => m.id === it.medal);
            return (
              <div key={it.slot + it.id} className={`cq-item${ok ? '' : ' locked'}${on ? ' on' : ''}`}>
                <div className="cq-stage"><ItemPreview it={it} size={56} /></div>
                <div>
                  <b>{ok || !it.onde ? it.nome : '???'}</b>
                  <small>{ok ? it.desc : it.onde ? `Item ${it.onde}.` : `Ganhe "${medal?.nome}".`}</small>
                  <button className="xpbtn" disabled={!ok || on} onClick={() => { if (it.slot === 'caneca') buddy.caneca(it.id as CanecaId); else buddy.chapeu(it.id as ChapeuId); }}>
                    {on ? 'Usando' : ok ? 'Usar' : '🔒'}
                  </button>
                </div>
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
  if (md.itemToast && !md.toast) return <ItemToast it={md.itemToast.item} k={md.itemToast.k} />;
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

function ItemToast({ it, k }: { it: Item; k: number }) {
  return (
    <div className="cq-toast item" key={k} role="status">
      <span className="cq-item-icon"><ItemPreview it={it} size={48} /></span>
      <div>
        <small>Item encontrado</small>
        <b>{it.nome}</b>
        <span>{it.desc}</span>
        <span className="cq-reward">Já dá pra usar: clique no Marcão, “Trocar de roupa…”</span>
      </div>
    </div>
  );
}

/** Prévia de um item: recorta o Marcão em volta da caneca ou da cabeça. */
export function ItemPreview({ it, size = 48 }: { it: Item; size?: number }) {
  // janela em pixels do sprite (40x44): caneca no canto direito, cabeça no topo
  const [x0, y0, w] = it.slot === 'caneca' ? [27, 31, 11] : [7, 0, 26];
  const sc = size / w;
  const look = it.slot === 'caneca' ? { caneca: it.id as CanecaId } : { chapeu: it.id as ChapeuId };
  return (
    <span className="ip" style={{ width: size, height: size }}>
      <span style={{ left: -x0 * sc, top: -y0 * sc }}><PixelMarcao mood="idle" talking={false} outfit="moletom" scale={sc} still look={look} /></span>
    </span>
  );
}
