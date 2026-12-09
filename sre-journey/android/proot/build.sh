#!/usr/bin/env bash
# Monta o proot do Termux com a extensão port_map (portas privadas por Pod).
#
#   android/proot/build.sh <fonte-do-proot> <saída> [talloc-include] [talloc-lib]
#
# O fonte (github.com/termux/proot, commit em PROOT_COMMIT) fica intocado:
# copiamos para <saída>/src, pomos port_map.c em extension/port_map e ligamos
# a extensão ao "-p" quando $PROOT_PORTAS existe. CC, CFLAGS e LDFLAGS vêm do
# ambiente (no tablet: gcc do Ubuntu do proot com LDFLAGS=-static).
set -euo pipefail

PROOT_COMMIT=v5.1.107.104  # o mesmo do .deb do Termux que o APK usava
AQUI=$(cd "$(dirname "$0")" && pwd)
FONTE=$1
SAIDA=$2
TINC=${3:-}
TLIB=${4:-}

rm -rf "$SAIDA/src"
mkdir -p "$SAIDA"
git -C "$FONTE" archive --format=tar "$PROOT_COMMIT" src | tar -x -C "$SAIDA"
S=$SAIDA/src

mkdir -p "$S/extension/port_map"
cp "$AQUI/port_map.c" "$S/extension/port_map/port_map.c"

python3 - "$S" <<'EOF'
import sys, pathlib
s = pathlib.Path(sys.argv[1])
def troca(arq, velho, novo):
    p = s / arq
    t = p.read_text()
    assert t.count(velho) == 1, (arq, velho)
    p.write_text(t.replace(velho, novo))
# o clang do NDK recusa strcmp/memset sem o include (o do Termux deixava)
p = s / 'extension/ashmem_memfd/ashmem_memfd.c'
p.write_text('#include <string.h>\n' + p.read_text())
troca('GNUmakefile', '\textension/port_switch/port_switch.o \\\n',
      '\textension/port_switch/port_switch.o \\\n\textension/port_map/port_map.o \\\n')
troca('extension/extension.h',
      'extern int port_switch_callback(Extension *extension, ExtensionEvent event, intptr_t d1, intptr_t d2);\n',
      'extern int port_switch_callback(Extension *extension, ExtensionEvent event, intptr_t d1, intptr_t d2);\n'
      'extern int port_map_callback(Extension *extension, ExtensionEvent event, intptr_t d1, intptr_t d2);\n')
troca('cli/proot.c',
      '        (void) initialize_extension(tracee, port_switch_callback, NULL);\n',
      '        if (getenv("PROOT_PORTAS") != NULL)\n'
      '                (void) initialize_extension(tracee, port_map_callback, NULL);\n'
      '        else\n'
      '                (void) initialize_extension(tracee, port_switch_callback, NULL);\n')
EOF

EXTRA_CFLAGS=${TINC:+-I$TINC}
EXTRA_LDFLAGS=${TLIB:+-L$TLIB}
# pelo ambiente, não pela linha do make: lá eles apagariam o "+= -ltalloc"
CFLAGS="${CFLAGS:-} $EXTRA_CFLAGS" LDFLAGS="${LDFLAGS:-} $EXTRA_LDFLAGS" \
	make -C "$S" -j"$(nproc)" ${MAKE_ARGS:-} proot
cp "$S/proot" "$SAIDA/proot"
cp "$S/loader/loader" "$SAIDA/loader"
echo "ok: $SAIDA/proot e $SAIDA/loader"
