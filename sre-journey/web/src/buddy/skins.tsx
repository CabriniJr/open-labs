// Os visuais do Marcão. Todos têm as mesmas peças com as mesmas classes, e o
// buddy.css as anima: .bd-all (corpo), .bd-head, .bd-eyes (piscar),
// .bd-mo/.bd-mc (boca aberta/fechada, alternam enquanto fala), .bd-arm (acena,
// aponta, comemora; gira a partir do ombro), mais os balõezinhos de humor.
// Desenhos próprios, sem copiar nenhum assistente de verdade.
import type { ReactNode } from 'react';
import type { SkinId } from './store';

export type Skin = { id: SkinId; name: string; title: string; pitch: number; hello: string; draw: () => ReactNode };

const Mood = () => (
  <g>
    <g className="bd-dots"><circle cx="94" cy="26" r="3" /><circle cx="103" cy="18" r="4" /><circle cx="113" cy="9" r="5" /></g>
    <g className="bd-zz"><text x="92" y="30">z</text><text x="101" y="20">z</text><text x="110" y="10">Z</text></g>
    <g className="bd-excl"><text x="96" y="34">!</text></g>
    <g className="bd-spark"><path d="M14 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" /><path d="M104 46 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" /></g>
  </g>
);
const Shadow = () => <ellipse cx="60" cy="136" rx="32" ry="4" fill="#0003" />;

function Marcao() {
  const skin = '#f1c27d';
  return (
    <>
      <Shadow />
      <g className="bd-all">
        {/* moletom */}
        <path d="M22 140 Q22 101 60 97 Q98 101 98 140Z" fill="#56657a" />
        <path d="M42 100 Q60 114 78 100" stroke="#3f4b5c" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M54 108 v12 M66 108 v12" stroke="#d9dee6" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="44" y="124" width="32" height="12" rx="4" fill="#4b596c" />
        {/* crachá */}
        <path d="M47 101 L64 119 L73 101" stroke="#c0392b" strokeWidth="1.6" fill="none" />
        <rect x="58" y="117" width="13" height="16" rx="1.5" fill="#fff" stroke="#9aa3ae" />
        <rect x="60" y="120" width="9" height="3" fill="#0b4fd8" />
        {/* braço com a caneca */}
        <rect x="83" y="104" width="13" height="24" rx="6" fill="#56657a" />
        <rect x="80" y="112" width="15" height="15" rx="2.5" fill="#fff" stroke="#c0392b" strokeWidth="1.5" />
        <path d="M95 115 q6 0 6 5 t-6 5" stroke="#c0392b" strokeWidth="2" fill="none" />
        <g className="bd-steam" stroke="#fff" strokeWidth="1.5" fill="none" opacity=".8"><path d="M84 108 q-3 -4 0 -8 t0 -8" /><path d="M90 108 q-3 -4 0 -8 t0 -8" /></g>
        <circle cx="88" cy="127" r="5.5" fill={skin} />
        {/* braço que acena */}
        <g className="bd-arm" style={{ transformOrigin: '33px 105px' }}>
          <rect x="26" y="102" width="14" height="26" rx="7" fill="#56657a" />
          <circle cx="33" cy="130" r="6" fill={skin} />
        </g>
        <g className="bd-head" style={{ transformOrigin: '60px 96px' }}>
          <circle cx="33" cy="62" r="6" fill={skin} /><circle cx="87" cy="62" r="6" fill={skin} />
          <ellipse cx="60" cy="58" rx="27" ry="31" fill={skin} />
          <path d="M33 54 Q31 25 60 25 Q89 25 87 54 Q82 37 60 38 Q40 38 33 54Z" fill="#3b2a1e" />
          <path d="M33 62 Q35 94 60 94 Q85 94 87 62 Q81 77 60 77 Q39 77 33 62Z" fill="#4a3424" />
          <path d="M49 74 Q60 69 71 74 Q60 77 49 74Z" fill="#4a3424" />
          <path d="M41 47 l12 -2 M67 45 l12 2" stroke="#3b2a1e" strokeWidth="2.6" strokeLinecap="round" />
          <g className="bd-eyes"><circle cx="48" cy="58" r="2.7" fill="#1d1d1d" /><circle cx="72" cy="58" r="2.7" fill="#1d1d1d" /></g>
          <g stroke="#1d1d1d" strokeWidth="2.4" fill="#ffffff26"><circle cx="48" cy="58" r="8.5" /><circle cx="72" cy="58" r="8.5" /></g>
          <path d="M56.5 57 q3.5 -3 7 0" stroke="#1d1d1d" strokeWidth="2.2" fill="none" />
          <path className="bd-mc" d="M53 82 Q60 86 67 82" stroke="#2a1a10" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse className="bd-mo" cx="60" cy="83" rx="6.5" ry="5" fill="#5a1f1f" />
        </g>
      </g>
      <Mood />
    </>
  );
}

function Cachorro() {
  const fur = '#c98b4f', dark = '#5b3a1e', white = '#fff4e6';
  return (
    <>
      <Shadow />
      <g className="bd-all">
        <path className="bd-tail" style={{ transformOrigin: '88px 124px' }} d="M86 126 Q108 116 104 92" stroke={fur} strokeWidth="7" fill="none" strokeLinecap="round" />
        <circle cx="104" cy="92" r="4" fill={white} />
        <ellipse cx="60" cy="117" rx="31" ry="24" fill={fur} />
        <ellipse cx="60" cy="120" rx="16" ry="18" fill={white} />
        <ellipse cx="80" cy="136" rx="10" ry="5" fill={white} />
        <path d="M38 98 Q60 108 82 98" stroke="#c0392b" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="60" cy="106" r="4.5" fill="#f2c230" stroke="#b8901c" />
        <g className="bd-arm" style={{ transformOrigin: '38px 104px' }}>
          <rect x="31" y="101" width="13" height="27" rx="6.5" fill={fur} />
          <ellipse cx="37.5" cy="129" rx="7.5" ry="5.5" fill={white} />
        </g>
        <g className="bd-head" style={{ transformOrigin: '60px 96px' }}>
          <ellipse cx="60" cy="62" rx="27" ry="25" fill={fur} />
          <path d="M55 38 Q60 34 65 38 L67 66 Q60 70 53 66Z" fill={white} />
          <ellipse cx="60" cy="77" rx="15" ry="11" fill={white} />
          <path d="M37 45 Q19 52 24 86 Q33 93 40 78 Q43 60 37 45Z" fill={dark} />
          <path d="M83 45 Q101 52 96 86 Q87 93 80 78 Q77 60 83 45Z" fill={dark} />
          <g className="bd-eyes">
            <circle cx="49" cy="60" r="3.6" fill="#222" /><circle cx="71" cy="60" r="3.6" fill="#222" />
            <circle cx="50.2" cy="58.8" r="1.1" fill="#fff" /><circle cx="72.2" cy="58.8" r="1.1" fill="#fff" />
          </g>
          <ellipse cx="60" cy="71" rx="5.5" ry="3.8" fill="#222" />
          <path className="bd-mc" d="M54 80 Q60 85 66 80" stroke="#222" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <g className="bd-mo"><path d="M53 79 Q60 92 67 79Z" fill="#5a1f1f" /><ellipse cx="60" cy="86" rx="4" ry="4" fill="#e0607a" /></g>
          {/* headset de plantão */}
          <path d="M34 58 Q60 22 86 58" stroke="#333" strokeWidth="4" fill="none" />
          <rect x="28" y="52" width="9" height="14" rx="3" fill="#333" /><rect x="83" y="52" width="9" height="14" rx="3" fill="#333" />
          <path d="M33 66 Q36 84 48 84" stroke="#333" strokeWidth="2" fill="none" /><circle cx="49" cy="84" r="2.6" fill="#333" />
        </g>
      </g>
      <Mood />
    </>
  );
}

function Macaco() {
  const fur = '#6b4423', face = '#f0c9a0';
  return (
    <>
      <Shadow />
      <g className="bd-all">
        <path d="M30 128 Q8 124 12 104 Q16 90 26 98" stroke={fur} strokeWidth="5" fill="none" strokeLinecap="round" />
        {/* camisa florida de quem está de plantão no feriado */}
        <path d="M24 140 Q24 102 60 98 Q96 102 96 140Z" fill="#1fa39a" />
        <g fill="#f7d046"><circle cx="40" cy="120" r="3" /><circle cx="78" cy="128" r="3" /><circle cx="66" cy="112" r="2.4" /></g>
        <g fill="#f06a8a"><circle cx="50" cy="132" r="2.6" /><circle cx="84" cy="114" r="2.4" /></g>
        <path d="M48 100 L60 114 L72 100" fill={face} />
        {/* banana */}
        <path d="M84 132 Q104 124 100 100 Q98 96 95 100 Q96 118 82 124Z" fill="#f4d03f" stroke="#c9a227" strokeWidth="1.2" />
        <circle cx="86" cy="127" r="6" fill={face} />
        <g className="bd-arm" style={{ transformOrigin: '34px 105px' }}>
          <rect x="27" y="102" width="13" height="26" rx="6.5" fill={fur} />
          <circle cx="33.5" cy="130" r="6" fill={face} />
        </g>
        <g className="bd-head" style={{ transformOrigin: '60px 96px' }}>
          <circle cx="30" cy="60" r="11" fill={fur} /><circle cx="90" cy="60" r="11" fill={fur} />
          <circle cx="30" cy="60" r="6" fill="#e8b98f" /><circle cx="90" cy="60" r="6" fill="#e8b98f" />
          <circle cx="60" cy="58" r="29" fill={fur} />
          <path d="M48 31 l4 -9 4 8 4 -10 4 10 4 -8 3 9Z" fill={fur} />
          <path d="M60 46 Q74 37 80 51 Q86 67 76 81 Q68 91 60 91 Q52 91 44 81 Q34 67 40 51 Q46 37 60 46Z" fill={face} />
          {/* óculos escuros na testa */}
          <g fill="#1d1d1d"><rect x="41" y="33" width="15" height="8" rx="3" /><rect x="64" y="33" width="15" height="8" rx="3" /></g>
          <path d="M56 37 h8" stroke="#1d1d1d" strokeWidth="2" />
          <g className="bd-eyes">
            <circle cx="51" cy="58" r="3.6" fill="#2a1a10" /><circle cx="69" cy="58" r="3.6" fill="#2a1a10" />
            <circle cx="52.2" cy="56.8" r="1.1" fill="#fff" /><circle cx="70.2" cy="56.8" r="1.1" fill="#fff" />
          </g>
          <path d="M45 50 l9 -2 M66 48 l9 2" stroke={fur} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="57" cy="68" r="1.4" fill="#5a3a20" /><circle cx="63" cy="68" r="1.4" fill="#5a3a20" />
          <path className="bd-mc" d="M47 76 Q60 85 73 76" stroke="#5a3a20" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <g className="bd-mo"><path d="M47 75 Q60 94 73 75Z" fill="#4a1414" /><rect x="52" y="75" width="16" height="4" rx="1" fill="#fff" /></g>
        </g>
      </g>
      <Mood />
    </>
  );
}

function Polvo() {
  const body = '#b65fcf', lite = '#d38fe6';
  return (
    <>
      <Shadow />
      <g className="bd-all">
        <g className="bd-tent" stroke={body} strokeWidth="9" fill="none" strokeLinecap="round">
          <path d="M44 104 Q40 122 30 134" /><path d="M54 106 Q54 124 48 136" /><path d="M66 106 Q66 124 72 136" /><path d="M76 104 Q80 122 90 134" />
        </g>
        {/* tentáculo com a caneca */}
        <path d="M86 98 Q96 106 92 118" stroke={body} strokeWidth="9" fill="none" strokeLinecap="round" />
        <rect x="84" y="114" width="15" height="15" rx="2.5" fill="#fff" stroke="#0b4fd8" strokeWidth="1.5" />
        <path d="M99 117 q6 0 6 5 t-6 5" stroke="#0b4fd8" strokeWidth="2" fill="none" />
        <g className="bd-arm" style={{ transformOrigin: '36px 100px' }}>
          <path d="M36 98 Q26 110 32 128" stroke={body} strokeWidth="9" fill="none" strokeLinecap="round" />
          <circle cx="32" cy="129" r="3" fill={lite} />
        </g>
        <g className="bd-head" style={{ transformOrigin: '60px 100px' }}>
          <ellipse cx="60" cy="68" rx="32" ry="38" fill={body} />
          <g fill={lite}><circle cx="44" cy="48" r="4" /><circle cx="78" cy="56" r="3" /><circle cx="70" cy="42" r="2.4" /></g>
          {/* gorro */}
          <path d="M31 50 Q33 22 60 22 Q87 22 89 50Z" fill="#c0392b" />
          <rect x="29" y="46" width="62" height="9" rx="4" fill="#e74c3c" />
          <circle cx="60" cy="20" r="6" fill="#f5f5f5" />
          <g className="bd-eyes">
            <ellipse cx="48" cy="70" rx="8" ry="9" fill="#fff" /><ellipse cx="72" cy="70" rx="8" ry="9" fill="#fff" />
            <circle cx="49" cy="71" r="4" fill="#1d1d1d" /><circle cx="71" cy="71" r="4" fill="#1d1d1d" />
          </g>
          <path className="bd-mc" d="M54 88 Q60 92 66 88" stroke="#5a1f5f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <ellipse className="bd-mo" cx="60" cy="89" rx="5" ry="4.5" fill="#5a1f5f" />
        </g>
      </g>
      <Mood />
    </>
  );
}

export const SKINS: Skin[] = [
  { id: 'marcao', name: 'Marcão', title: 'o sênior original', pitch: 0.75, hello: 'De volta ao uniforme: barba, óculos e café. Nessa ordem.', draw: Marcao },
  { id: 'cachorro', name: 'Bug', title: 'cão de guarda do plantão', pitch: 1.5, hello: 'Au! Quer dizer… você já olhou os logs?', draw: Cachorro },
  { id: 'macaco', name: 'Chico', title: 'macaco do suporte', pitch: 1.3, hello: 'Uh uh, ah ah! Deploy na sexta é que nem casca de banana: alguém escorrega.', draw: Macaco },
  { id: 'polvo', name: 'Pol', title: 'polvo multitarefa', pitch: 1.05, hello: 'Oito braços, oito terminais. Isso sim é paralelismo.', draw: Polvo },
];
export const skinOf = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0];

export function SkinSvg({ id, className }: { id: SkinId; className?: string }) {
  const S = skinOf(id).draw;
  return <svg viewBox="0 0 120 140" className={className} aria-hidden><S /></svg>;
}
