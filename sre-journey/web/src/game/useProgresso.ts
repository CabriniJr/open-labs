// Recarrega o /api/progresso quando uma fase começa/termina ou chega XP.
import { useEffect, useState } from 'react';
import { api, useWorld, world, type Progresso } from '../world';

export function useProgresso(): Progresso | null {
  const snap = useWorld();
  const [p, setP] = useState<Progresso | null>(null);
  const [n, setN] = useState(0);
  const chave = snap.level ? `${snap.level.id}:${snap.level.completed}` : '';
  useEffect(() => world.onEvent((e) => { if (e.kind === 'xp') setN((x) => x + 1); }), []);
  useEffect(() => { api.progresso().then(setP).catch(() => {}); }, [chave, n]);
  return p;
}
