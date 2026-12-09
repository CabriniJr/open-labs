// Edita o vídeo bruto do showcase: acelera os trechos de espera (máquinas e
// cluster subindo, o alerta disparando, o Argo sincronizando) e grava um MP4
// que qualquer PC abre. As esperas vêm do esperas.json que o showcase escreve.
//
// Uso: node showcase/editar.cjs [pasta]   (padrão: showcase/saida)
// Precisa do ffmpeg.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const pasta = path.resolve(process.argv[2] || path.join(__dirname, 'saida'));
const bruto = path.join(pasta, 'showcase-bruto.webm');
const saida = path.join(pasta, 'sre-journey-showcase.mp4');
const ACELERA = 10;   // espera longa passa 10x mais rápido
const MINIMO = 6;     // espera mais curta que isso fica como está (s)
const SOBRA = 1.5;    // segundos normais no começo e no fim de cada espera

const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', bruto]).toString().trim());
const esperas = JSON.parse(fs.readFileSync(path.join(pasta, 'esperas.json'), 'utf8'))
  .filter((e) => e.fim - e.ini >= MINIMO + 2 * SOBRA)
  .map((e) => ({ ...e, ini: e.ini + SOBRA, fim: Math.min(dur, e.fim - SOBRA) }))
  .sort((a, b) => a.ini - b.ini);

// trechos: [ini, fim, velocidade, rótulo]
const trechos = [];
let t = 0;
for (const e of esperas) {
  if (e.ini > t) trechos.push([t, e.ini, 1]);
  trechos.push([e.ini, e.fim, ACELERA, e.rotulo]);
  t = e.fim;
}
if (t < dur) trechos.push([t, dur, 1]);

// x264 quando o ffmpeg tem (melhor por bit); o ffmpeg do Fedora só traz o
// OpenH264, que não tem -crf: aí vai por taxa fixa
const temX264 = execFileSync('ffmpeg', ['-hide_banner', '-encoders']).toString().includes('libx264');
const codec = temX264 ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '22'] : ['-c:v', 'libopenh264', '-b:v', '2500k'];

const fonte = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf'].find((f) => fs.existsSync(f));
// um trecho por vez (cortar tudo num filtro só decodifica o vídeo inteiro uma
// vez por trecho e estoura a memória), depois junta sem recodificar
const tmp = fs.mkdtempSync(path.join(pasta, 'trechos-'));
const lista = trechos.map(([a, z, v, r], i) => {
  let f = `setpts=(PTS-STARTPTS)/${v},fps=30`;
  if (v > 1 && fonte) f += `,drawtext=fontfile=${fonte}:text='⏩ ${v}x  ${r.replace(/[':]/g, '')}':x=24:y=h-th-24:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=10`;
  const out = path.join(tmp, `${String(i).padStart(3, '0')}.mp4`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-threads', '2', '-ss', a.toFixed(3), '-to', z.toFixed(3), '-i', bruto, '-an', '-vf', f,
    ...codec, '-pix_fmt', 'yuv420p', out], { stdio: 'inherit' });
  return `file '${out}'`;
});
fs.writeFileSync(path.join(tmp, 'lista.txt'), lista.join('\n') + '\n');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'lista.txt'), '-c', 'copy', '-movflags', '+faststart', saida], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true });
const final = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', saida]).toString().trim());
console.log(`${saida}\n  bruto ${Math.round(dur)} s → final ${Math.round(final)} s (${esperas.length} esperas aceleradas ${ACELERA}x)`);
