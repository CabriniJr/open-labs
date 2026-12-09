#!/usr/bin/env bash
# Monta o APK do SRE Journey para celular (arm64), sem Gradle:
# aapt2 → javac → d8 → zip → zipalign → apksigner.
#
# Precisa de: JDK (17+), Android SDK com platforms/android-36 e build-tools
# (ANDROID_HOME), o NDK (ANDROID_HOME/ndk/*, para o proot), Go, e o Ubuntu das máquinas já montado (UBUNTU=...tgz, ver
# ubuntu-rootfs.sh). O proot e as bibliotecas dele vêm do repositório do
# Termux, conferidos pelo sha256.
#
#   UBUNTU=/caminho/sjroot.tgz ./build.sh        → bin/sre-journey.apk
set -euo pipefail
cd "$(dirname "$0")"
AQUI=$PWD
ANDROID_HOME=${ANDROID_HOME:-$HOME/.local/android-sdk}
BT=${BUILD_TOOLS:-$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)}
JAR=$ANDROID_HOME/platforms/android-36/android.jar
UBUNTU=${UBUNTU:?diga onde está o Ubuntu: UBUNTU=/caminho/sjroot.tgz}
OUT=$AQUI/../bin
W=$AQUI/../bin/android-build
TERMUX=https://packages.termux.dev/apt/termux-main/pool/main

rm -rf "$W"; mkdir -p "$W"/{deb,lib/arm64-v8a,assets,classes,dex} "$OUT"

# 1. o proot do Termux (bionic, roda no Android sem root), com a port_map
baixa() { # url sha256 destino
  local cache=$HOME/.cache/sre-journey/${3##*/}
  mkdir -p "${cache%/*}"
  [ -f "$cache" ] || curl -fsSL "$1" -o "$cache"
  echo "$2  $cache" | sha256sum -c --quiet
  cp "$cache" "$3"
}
baixa $TERMUX/libt/libtalloc/libtalloc_2.5.0_aarch64.deb 556591f43bb773ad8777e1a29522640866a55f95dab71914418b94a8c58ad5a7 "$W/deb/talloc.deb"
baixa $TERMUX/liba/libandroid-shmem/libandroid-shmem_0.7_aarch64.deb 0da3a24d558b93c92bcf8d611e0826a99ff96e396b148e6cdf33b47c47c57ff6 "$W/deb/shmem.deb"
for d in "$W"/deb/*.deb; do
  x=$W/deb/x-$(basename "$d" .deb); mkdir -p "$x"
  (cd "$x" && ar x "$d" && tar xf data.tar.*)
done
T=$W/deb/x-talloc/data/data/com.termux/files/usr
S=$W/deb/x-shmem/data/data/com.termux/files/usr
L=$W/lib/arm64-v8a
# O Android só instala (e deixa executar) o que está em lib/<abi>/lib*.so.
# O proot sai do fonte do Termux (mesma versão do .deb) com a nossa
# extensão port_map, que dá a cada Pod as próprias portas (android/proot).
PROOT_SRC=${PROOT_SRC:-$HOME/.cache/sre-journey/termux-proot}
[ -d "$PROOT_SRC" ] || git clone -q https://github.com/termux/proot "$PROOT_SRC"
git -C "$PROOT_SRC" rev-parse -q --verify v5.1.107.104 >/dev/null || git -C "$PROOT_SRC" fetch -q --tags
NDK=${NDK:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
NDKB=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin
mkdir -p "$W/proot-lib"
ln -sf "$T/lib/libtalloc.so.2.5.0" "$W/proot-lib/libtalloc.so"
ln -sf "$S/lib/libandroid-shmem.so" "$W/proot-lib/libandroid-shmem.so"
CC=$NDKB/aarch64-linux-android24-clang OBJCOPY=$NDKB/llvm-objcopy OBJDUMP=$NDKB/llvm-objdump \
  CFLAGS="-I$S/include -DARG_MAX=131072 -DVERSION=\\\"5.1.107.104-sj\\\"" \
  MAKE_ARGS="PROOT_WITH_LIBANDROID_SHMEM=true PROOT_UNBUNDLE_LOADER=/data/data/com.termux/files/usr/libexec/proot" \
  "$AQUI/proot/build.sh" "$PROOT_SRC" "$W/proot" "$T/include" "$W/proot-lib" >"$W/proot.log" 2>&1 \
  || { tail -20 "$W/proot.log"; exit 1; }
cp "$W/proot/proot" "$L/libproot.so"
cp "$W/proot/loader" "$L/libproot-loader.so"
cp "$T/lib/libtalloc.so.2.5.0" "$L/libtalloc.so"
cp "$S/lib/libandroid-shmem.so" "$L/libandroid-shmem.so"
# o proot pede libtalloc.so.2: troca o nome no próprio ELF (mesmo tamanho, sobram \0)
python3 - "$L/libproot.so" "$L/libtalloc.so" <<'EOF'
import sys
for f in sys.argv[1:]:
    b = open(f, 'rb').read()
    n = b.count(b'libtalloc.so.2\0')
    assert n >= 1, f
    assert len(b'libtalloc.so.2\0') == len(b'libtalloc.so\0\0\0')
    open(f, 'wb').write(b.replace(b'libtalloc.so.2\0', b'libtalloc.so\0\0\0'))
EOF

# 2. o engine (com a UI embutida), estático, para arm64
(cd ../web && npm run build >/dev/null)
(cd ../engine && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o "$L/libsjengine.so" .)

# o control plane das fases de cluster: o k3s arm64 roda dentro do proot
# (o Android só executa binário da pasta de bibliotecas: vira libk3s.so)
baixa https://github.com/k3s-io/k3s/releases/download/v1.31.4%2Bk3s1/k3s-arm64 \
  eff4cc82c8c057bd2dc432025b933616637dcf3df91e9e06720d9208743640d3 "$L/libk3s.so"
chmod 755 "$L/libk3s.so"

# 3. o Ubuntu das máquinas, sem compressão extra no APK (já é .tgz)
cp "$UBUNTU" "$W/assets/ubuntu.tgz"

# 4. recursos, Java, dex
"$BT/aapt2" compile --dir res -o "$W/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o "$W/base.apk" --java "$W/gen" "$W/res.zip" \
  -A "$W/assets" -0 tgz --min-sdk-version 26 --target-sdk-version 28 --debug-mode
javac -source 17 -target 17 -nowarn -cp "$JAR" -d "$W/classes" $(find src "$W/gen" -name '*.java') 2>&1 | grep -v "^warning\|^Note\|^1 warning" || true
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$W/dex" $(find "$W/classes" -name '*.class')

# 5. junta, alinha e assina (chave de depuração local)
(cd "$W/dex" && zip -q "$W/base.apk" classes.dex)
(cd "$W" && zip -q -0 -r base.apk lib)
"$BT/zipalign" -f -p 16 "$W/base.apk" "$W/alinhado.apk"
KS=$HOME/.android/debug.keystore
[ -f "$KS" ] || { mkdir -p "${KS%/*}"; keytool -genkeypair -keystore "$KS" -storepass android -alias androiddebugkey -keypass android \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1; }
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --out "$OUT/sre-journey.apk" "$W/alinhado.apk"
ls -la "$OUT/sre-journey.apk"
