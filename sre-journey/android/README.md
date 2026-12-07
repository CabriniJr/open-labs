# SRE Journey no celular (Android, arm64)

O **Ato 0 (Linux e Go)** e a certificação **LEP-1** rodam no próprio
celular, offline. Cada máquina é um Ubuntu 24.04 em **proot** (root de
mentira, sem container e sem root no aparelho), com o agente do engine
dentro fazendo o papel do `docker exec` (`engine/proot.go`,
`engine/agente.go`). A UI é a do jogo em modo `?celular`, em pé
(`web/src/celular`): os níveis em cartões, o Livro em formato de livro (com
as figuras e os marca-textos), o monitor de fósforo verde com o som das
teclas, uma aba por máquina e o navegador do jogo, e um teclado embutido
(Esc, Tab, Ctrl/Alt presos, setas, símbolos do shell, `^C ^D ^R ^L` e os comandos
que a aula mandou anotar). Edita-se no terminal (nano): os atalhos dele
(`^O`, `^X`, `^W`, `^K`) são o Ctrl da barra seguido da letra.

Duas máquinas na mesma fase funcionam: o proot não tem rede própria, mas o
`127.0.0.0/8` inteiro é do aparelho, então cada máquina ouve no seu
`127.77.0.x` e acha a outra pelo `/etc/hosts`. Ficam só no PC: k3s,
systemd, downloads e as fases que o proot não ensina direito (`soNoPC`:
permissões, porque o root é de mentira; endereço e ping; o container por
dentro).

## Montar

1. **O Ubuntu das máquinas** (uma vez, no próprio celular via `adb`): abrir o
   `ubuntu-base-24.04.5-base-arm64.tar.gz` oficial (sha256 `a91d5a93…05914f2`)
   numa pasta, rodar `ubuntu-rootfs.sh` dentro dela pelo proot (instala os
   mesmos pacotes da imagem do PC, o Go com o cache de build aquecido, o
   bashrc e o motd do jogo; confira no fim que nenhum pacote faltou), trocar os links
   `.l2s.*` do proot por cópias e empacotar com `tar czf sjroot.tgz`.
2. **O APK**: `UBUNTU=/caminho/sjroot.tgz make apk` → `bin/sre-journey.apk`.
   Sem Gradle: aapt2, javac, d8, zipalign e apksigner do Android SDK
   (`ANDROID_HOME`, padrão `~/.local/android-sdk`, com `platforms/android-36`
   e `build-tools`). O proot e as libs vêm do repositório do Termux,
   conferidos pelo sha256.
3. `adb install -r bin/sre-journey.apk`

## Por que assim

- **targetSdk 28**: a partir do 29 o Android não deixa executar binários que
  moram na pasta de dados do app, e o Ubuntu inteiro mora lá (mesmo motivo
  do Termux). O engine, o proot e o loader vão como `lib/arm64-v8a/lib*.so`,
  que é o que o Android deixa executar.
- O engine roda num **serviço em primeiro plano** com wake lock: a tela
  apaga no metrô e as máquinas continuam vivas. A notificação tem
  "Desligar".
- O Go (`/usr/lib/go-*`) não é copiado em cada máquina: o proot monta o do
  Ubuntu limpo. A cópia de uma máquina leva ~1 s.
- `e2e/celular.cjs` joga as fases pela UI em pé, com o motor do celular pelo
  cabo (`adb forward tcp:7780 tcp:7778`).
- O Android não deixa fazer hardlink: o pacote do Ubuntu não tem nenhum, e
  quem tiver vira cópia na extração.
