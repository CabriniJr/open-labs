# SRE Journey no celular (Android, arm64)

As fases de **uma máquina só** (o tutorial do terminal e a certificação
LEP-1) rodam no próprio celular, offline. Cada máquina é um Ubuntu 24.04 em
**proot** (root de mentira, sem container e sem root no aparelho), com o
agente do engine dentro fazendo o papel do `docker exec`
(`engine/proot.go`, `engine/agente.go`). A UI é a mesma do jogo em modo
`?celular`: em pé, com teclado embutido (Esc, Tab, Ctrl/Alt presos, setas,
símbolos do shell, `^C ^D ^R ^L ^O ^X` e os comandos que a aula mandou
anotar).

Fases com k3s, systemd, várias máquinas ou downloads continuam só no PC.

## Montar

1. **O Ubuntu das máquinas** (uma vez, no próprio celular via `adb`): abrir o
   `ubuntu-base-24.04.5-base-arm64.tar.gz` oficial (sha256 `a91d5a93…05914f2`)
   numa pasta, rodar `ubuntu-rootfs.sh` dentro dela pelo proot (instala os
   mesmos pacotes da imagem do PC, o bashrc e o motd do jogo), trocar os links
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
- O Android não deixa fazer hardlink: o pacote do Ubuntu não tem nenhum, e
  quem tiver vira cópia na extração.
