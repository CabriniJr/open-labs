import { useEffect, useRef, useState, type ReactNode } from 'react';

// ---------- barra de menus ----------

export type MenuEntry = { label: string; shortcut?: string; icon?: ReactNode; onClick?: () => void; disabled?: boolean; checked?: boolean } | 'sep';
export type MenuDef = { label: string; key: string; entries: MenuEntry[] };

export function MenuBar({ menus }: { menus: MenuDef[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    addEventListener('pointerdown', close, true);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', close, true); removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="xp-menubar" ref={ref}>
      {menus.map((m) => (
        <div key={m.label} className="xp-menu">
          <button className={`xp-menu-btn${open === m.label ? ' open' : ''}`}
            onClick={() => setOpen(open === m.label ? null : m.label)}
            onPointerEnter={() => open && setOpen(m.label)}>
            {underline(m.label, m.key)}
          </button>
          {open === m.label && (
            <div className="xp-dropdown" role="menu">
              {m.entries.map((e, i) => e === 'sep'
                ? <div key={i} className="xp-sep" />
                : (
                  <button key={i} role="menuitem" className="xp-item" disabled={e.disabled}
                    onClick={() => { setOpen(null); e.onClick?.(); }}>
                    <span className="xp-item-ico">{e.checked ? '✓' : e.icon}</span>
                    <span className="xp-item-l">{e.label}</span>
                    <span className="xp-item-k">{e.shortcut}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function underline(label: string, key: string) {
  const i = label.toLowerCase().indexOf(key.toLowerCase());
  if (i < 0) return label;
  return <>{label.slice(0, i)}<u>{label[i]}</u>{label.slice(i + 1)}</>;
}

// ---------- barra de ferramentas ----------

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="xp-toolbar">{children}</div>;
}
export function ToolSep() { return <span className="xp-tool-sep" />; }
export function ToolButton({ icon, label, title, onClick, disabled, pressed }: { icon: ReactNode; label?: string; title?: string; onClick?: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button className={`xp-tool${pressed ? ' pressed' : ''}`} title={title ?? label} onClick={onClick} disabled={disabled}>
      {icon}{label && <span>{label}</span>}
    </button>
  );
}

// ---------- painel de tarefas ----------

export function TaskGroup({ title, icon, special, children, defaultOpen = true }: { title: string; icon?: ReactNode; special?: boolean; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`xp-tg${special ? ' special' : ''}`}>
      <button className="xp-tg-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {icon && <span className="xp-tg-ico">{icon}</span>}
        <span className="xp-tg-title">{title}</span>
        <span className={`xp-tg-chev${open ? '' : ' closed'}`} />
      </button>
      <div className={`xp-tg-body${open ? '' : ' closed'}`}><div>{children}</div></div>
    </section>
  );
}

export function TaskLink({ icon, children, onClick, disabled }: { icon: ReactNode; children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button className="xp-tlink" onClick={onClick} disabled={disabled}>
      {icon}<span>{children}</span>
    </button>
  );
}

// ---------- barra de progresso em blocos ----------

export function Progress({ value, marquee, warn }: { value?: number; marquee?: boolean; warn?: boolean }) {
  return (
    <div className={`xp-progress${marquee ? ' marquee' : ''}${warn ? ' warn' : ''}`} role="progressbar" aria-valuenow={value}>
      <i style={marquee ? undefined : { width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} />
    </div>
  );
}

// ---------- barra de status ----------

export function StatusBar({ children }: { children: ReactNode }) {
  return <div className="xp-statusbar">{children}</div>;
}
export function StatusPane({ children, grow, title }: { children: ReactNode; grow?: boolean; title?: string }) {
  return <span className={`xp-spane${grow ? ' grow' : ''}`} title={title}>{children}</span>;
}
