// Ícones desenhados à mão no espírito dos ícones de desktop do começo dos anos
// 2000: contorno escuro, duas tonalidades, um brilho. Desenho próprio.
type P = { s?: number };
const svg = (s: number, children: React.ReactNode) => (
  <svg width={s} height={s} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none', display: 'block' }}>{children}</svg>
);

export const IFolder = ({ s = 16 }: P) => svg(s, <>
  <path d="M1.5 3h4.2l1.4 1.4h7.4v9.1H1.5z" fill="#d9a83a" stroke="#8a6512" strokeWidth=".9" />
  <path d="M1.5 6.2h13v7.3h-13z" fill="#ffd866" stroke="#8a6512" strokeWidth=".9" />
  <path d="M2.3 7h11.4" stroke="#fff3c4" strokeWidth=".9" />
</>);

export const IFolderUp = ({ s = 16 }: P) => svg(s, <>
  <path d="M1.5 3h4.2l1.4 1.4h7.4v9.1H1.5z" fill="#d9a83a" stroke="#8a6512" strokeWidth=".9" />
  <path d="M1.5 6.2h13v7.3h-13z" fill="#ffd866" stroke="#8a6512" strokeWidth=".9" />
  <path d="M8 12V8.2M6.2 9.9 8 8.1l1.8 1.8" stroke="#2f7d1f" strokeWidth="1.4" fill="none" />
</>);

export const IFile = ({ s = 16 }: P) => svg(s, <>
  <path d="M3 1.5h6.5L13 5v9.5H3z" fill="#fff" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M9.5 1.5V5H13" fill="#dfe6ef" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M5 7.5h6M5 9.5h6M5 11.5h4" stroke="#9fb0c4" strokeWidth=".9" />
</>);

export const IFileCode = ({ s = 16 }: P) => svg(s, <>
  <path d="M3 1.5h6.5L13 5v9.5H3z" fill="#fff" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M9.5 1.5V5H13" fill="#dfe6ef" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M6.6 8 5 9.8l1.6 1.8M9.4 8 11 9.8l-1.6 1.8" stroke="#1d5fd1" strokeWidth="1.1" fill="none" />
</>);

export const INew = ({ s = 16 }: P) => svg(s, <>
  <path d="M3 2.5h6l3 3v9H3z" fill="#fff" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M9 2.5v3h3" fill="#dfe6ef" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="m12.2.6.6 1.6 1.7.1-1.3 1.1.4 1.6-1.4-.9-1.4.9.4-1.6-1.3-1.1 1.7-.1z" fill="#ffd21f" stroke="#b07d00" strokeWidth=".5" />
</>);

export const ISave = ({ s = 16 }: P) => svg(s, <>
  <path d="M1.8 1.8h11l1.4 1.4v11H1.8z" fill="#3c6ccf" stroke="#1d3b84" strokeWidth=".9" />
  <path d="M4 1.8h7v4.4H4z" fill="#e9eef7" stroke="#1d3b84" strokeWidth=".7" />
  <path d="M9 2.6h1.3v2.8H9z" fill="#3c6ccf" />
  <path d="M3.6 8.6h8.8v5.6H3.6z" fill="#fff" stroke="#1d3b84" strokeWidth=".7" />
  <path d="M5 10.4h6M5 12.2h6" stroke="#b9c6dc" strokeWidth=".8" />
</>);

export const IBook = ({ s = 16 }: P) => svg(s, <>
  <path d="M2 2.6c2-.6 4-.4 6 .9v10.6c-2-1.3-4-1.5-6-.9z" fill="#fff" stroke="#1d3b84" strokeWidth=".8" />
  <path d="M14 2.6c-2-.6-4-.4-6 .9v10.6c2-1.3 4-1.5 6-.9z" fill="#e9eef7" stroke="#1d3b84" strokeWidth=".8" />
  <path d="M3.4 5.2c1.2-.2 2.4 0 3.4.5M3.4 7.2c1.2-.2 2.4 0 3.4.5M9.2 5.7c1-.5 2.2-.7 3.4-.5" stroke="#7d9ad8" strokeWidth=".7" fill="none" />
</>);

export const IBulb = ({ s = 16 }: P) => svg(s, <>
  <path d="M8 1.3a4.6 4.6 0 0 0-2.7 8.3c.6.5.9 1.1.9 1.8h3.6c0-.7.3-1.3.9-1.8A4.6 4.6 0 0 0 8 1.3z" fill="#fff07a" stroke="#a67c00" strokeWidth=".9" />
  <path d="M6.6 3.4a2.8 2.8 0 0 0-1.4 2.4" stroke="#fff" strokeWidth="1" fill="none" />
  <path d="M6.2 11.6h3.6v1.4H6.2zM6.6 13h2.8v1.2H6.6z" fill="#b8c0cc" stroke="#5f6874" strokeWidth=".7" />
</>);

export const IGlobe = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8" r="6.4" fill="#3d8be8" stroke="#1d4e9c" strokeWidth=".9" />
  <path d="M4.2 4.6c1.6.4 2 1.6 1.4 2.6-.6 1-.2 2 .9 2.4.9.4.8 1.8.2 2.8M9.5 2.3c-.3 1.2.4 1.8 1.4 1.9 1.1.1 1.4 1.3.8 2.2-.5.8.2 1.8 1.4 1.9" stroke="#7fd36b" strokeWidth="1.5" fill="none" />
  <path d="M4.6 3.6a5 5 0 0 1 3-1.2" stroke="#fff" strokeOpacity=".7" strokeWidth=".9" fill="none" />
</>);

export const IRefresh = ({ s = 16 }: P) => svg(s, <>
  <path d="M12.8 6.2A5 5 0 1 0 13 9.6" stroke="#2f8c2f" strokeWidth="2" fill="none" />
  <path d="m10.4 5.6 3.4.7.2-3.5z" fill="#2f8c2f" stroke="#1b5c1b" strokeWidth=".6" />
</>);

export const IMap = ({ s = 16 }: P) => svg(s, <>
  <path d="m1.5 3.5 4-1.5 5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5z" fill="#f3e6b8" stroke="#8a6f2e" strokeWidth=".9" />
  <path d="M5.5 2v10.5M10.5 3.5V14" stroke="#c9b37a" strokeWidth=".8" />
  <path d="M3.4 9.6c1.4-2 3.2-.4 4.6-2.2 1.2-1.6 2.6-1.4 4.4-3" stroke="#c4322d" strokeWidth="1" strokeDasharray="1.4 1" fill="none" />
</>);

export const IComputer = ({ s = 16 }: P) => svg(s, <>
  <path d="M1.5 2.2h13v8.6h-13z" fill="#d7dbe2" stroke="#4f5866" strokeWidth=".9" />
  <path d="M2.6 3.2h10.8v6.6H2.6z" fill="#2363d8" />
  <path d="M3.2 3.8h5.4" stroke="#7fb0ff" strokeWidth=".9" />
  <path d="M6 10.8h4l.8 2.2H5.2z" fill="#b5bbc6" stroke="#4f5866" strokeWidth=".7" />
  <path d="M3.6 13h8.8v1.2H3.6z" fill="#d7dbe2" stroke="#4f5866" strokeWidth=".7" />
</>);

export const IServer = ({ s = 16 }: P) => svg(s, <>
  <path d="M4 1.5h8v13H4z" fill="#3a4658" stroke="#1c2330" strokeWidth=".9" />
  <path d="M5 3.2h6M5 5.2h6M5 7.2h6" stroke="#6d7d94" strokeWidth=".9" />
  <circle cx="6" cy="12" r=".9" fill="#3ef0c0" />
  <circle cx="8.4" cy="12" r=".9" fill="#6aa8ff" />
</>);

export const ITerminal = ({ s = 16 }: P) => svg(s, <>
  <path d="M1.5 2.5h13v11h-13z" fill="#111" stroke="#4f5866" strokeWidth=".9" />
  <path d="M1.5 2.5h13v2h-13z" fill="#2a5fd6" />
  <path d="m3.6 7 2 1.6-2 1.6M7 10.6h4" stroke="#c0c0c0" strokeWidth="1" fill="none" />
</>);

export const IList = ({ s = 16 }: P) => svg(s, <>
  <path d="M2 2h12v12H2z" fill="#fff" stroke="#6b7a8c" strokeWidth=".9" />
  <path d="M4 5h1.2M4 8h1.2M4 11h1.2" stroke="#2f8c2f" strokeWidth="1.4" />
  <path d="M6.6 5H12M6.6 8H12M6.6 11H12" stroke="#7f8ea3" strokeWidth=".9" />
</>);

export const IFlag = ({ s = 16 }: P) => svg(s, <>
  <path d="M3.2 1.5v13" stroke="#5f6874" strokeWidth="1.2" />
  <path d="M3.8 2.2c2.4-1 4 1 6.4 0 1-.4 1.8-.4 2.6 0v6c-.8-.4-1.6-.4-2.6 0-2.4 1-4-1-6.4 0z" fill="#e8483d" stroke="#8f1d16" strokeWidth=".8" />
</>);

export const ICheck = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8" r="6.3" fill="#3faa3f" stroke="#1d6b1d" strokeWidth=".9" />
  <path d="m4.8 8.2 2.2 2.2 4.2-4.6" stroke="#fff" strokeWidth="1.6" fill="none" />
</>);

export const IError = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8" r="6.3" fill="#e0412f" stroke="#8f1d16" strokeWidth=".9" />
  <path d="m5.5 5.5 5 5m0-5-5 5" stroke="#fff" strokeWidth="1.6" />
</>);

export const IInfo = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8" r="6.3" fill="#3d7fe0" stroke="#1d4e9c" strokeWidth=".9" />
  <path d="M8 7v4.4" stroke="#fff" strokeWidth="1.7" />
  <circle cx="8" cy="4.9" r="1" fill="#fff" />
</>);

export const IPlug = ({ s = 16 }: P) => svg(s, <>
  <path d="M5 1.8v3M11 1.8v3" stroke="#5f6874" strokeWidth="1.4" />
  <path d="M3.4 4.8h9.2v2.6a4.6 4.6 0 0 1-9.2 0z" fill="#ffc83c" stroke="#9a6a00" strokeWidth=".9" />
  <path d="M8 12v2.6" stroke="#5f6874" strokeWidth="1.6" />
</>);

export const ILock = ({ s = 16 }: P) => svg(s, <>
  <path d="M5 7V5a3 3 0 0 1 6 0v2" stroke="#7a828e" strokeWidth="1.5" fill="none" />
  <path d="M3.5 7h9v7h-9z" fill="#ffcf4a" stroke="#9a6a00" strokeWidth=".9" />
  <circle cx="8" cy="10.2" r="1" fill="#7a5200" />
</>);

export const IClock = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8.6" r="5.8" fill="#fff" stroke="#4f5866" strokeWidth="1" />
  <path d="M8 5.4v3.4l2.2 1.4" stroke="#1d3b84" strokeWidth="1.2" fill="none" />
  <path d="M6.6 1.6h2.8" stroke="#4f5866" strokeWidth="1.4" />
</>);

export const IHelp = ({ s = 16 }: P) => svg(s, <>
  <circle cx="8" cy="8" r="6.3" fill="#3d7fe0" stroke="#1d4e9c" strokeWidth=".9" />
  <path d="M6 6.2a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.4" stroke="#fff" strokeWidth="1.5" fill="none" />
  <circle cx="8" cy="11.6" r=".95" fill="#fff" />
</>);
