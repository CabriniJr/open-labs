#!/usr/bin/env python3
"""Gera os sprites em pixel art do Marcão (personagem original do SRE Journey).

Cada camada é uma grade 40x44 de letras da paleta ('.' = transparente). O
cliente compõe as camadas por quadro, troca as cores da roupa e desenha o
contorno preto automaticamente. Rodar:

    python3 tools/sprites.py            # escreve src/buddy/sprites.gen.ts
    python3 tools/sprites.py --png out.png   # folha de prévia (precisa de Pillow)
"""
import json
import math
import sys

W, H = 40, 44
CX = 20


def blank():
    return [['.'] * W for _ in range(H)]


def put(g, x, y, c):
    if 0 <= x < W and 0 <= y < H:
        g[y][x] = c


def rect(g, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(g, x, y, c)


def ellipse(g, cx, cy, rx, ry, c, half=None):
    for y in range(H):
        for x in range(W):
            dx, dy = (x - cx) / rx, (y - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                if half == 'bottom' and y < cy:
                    continue
                if half == 'top' and y > cy:
                    continue
                put(g, x, y, c)


def line(g, x0, y0, x1, y1, w, c):
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    r = w / 2
    for i in range(n + 1):
        t = i / n
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        for yy in range(int(y - r) - 1, int(y + r) + 2):
            for xx in range(int(x - r) - 1, int(x + r) + 2):
                if (xx + .5 - x - .5) ** 2 + (yy + .5 - y - .5) ** 2 <= r * r:
                    put(g, xx, yy, c)


def rows(g):
    return [''.join(r) for r in g]


L = {}

# ---------- corpo (roupa: C principal, c sombra, D detalhe, Z acento) ----------
g = blank()
rect(g, 17, 22, 23, 26, 's')                      # pescoço
for y in range(26, H):                             # tronco em trapézio
    t = (y - 26) / (H - 26)
    half = int(9 + 7 * min(1, t * 1.6))
    rect(g, CX - half, y, CX + half - 1, y, 'C')
ellipse(g, 11.5, 29, 3.2, 3, 'C'); ellipse(g, 28.5, 29, 3.2, 3, 'C')   # ombros
for y in range(32, H):                             # sombra lateral
    put(g, CX - 9 - min(7, (y - 26) // 2), y, 'c'); put(g, CX + 8 + min(7, (y - 26) // 2), y, 'c')
ellipse(g, CX - .5, 26.5, 6, 2.6, 'c')            # gola do capuz
rect(g, 18, 26, 22, 26, 's')
line(g, 17.5, 28, 17.5, 32, 1, 'D'); line(g, 22.5, 28, 22.5, 32, 1, 'D')   # cordões
rect(g, 13, 38, 27, 42, 'c'); rect(g, 14, 39, 26, 42, 'C'); rect(g, 14, 38, 26, 38, 'c')  # bolso
L['body'] = rows(g)

g = blank()                                        # crachá
line(g, 16, 27, 23, 34, 1, 'Z'); line(g, 26, 27, 25, 34, 1, 'Z')
rect(g, 22, 34, 26, 38, 'w'); rect(g, 22, 35, 26, 35, 'u')
L['badge'] = rows(g)

# ---------- cabeça ----------
g = blank()
ellipse(g, 11.6, 14, 1.8, 2.4, 'S'); ellipse(g, 28.4, 14, 1.8, 2.4, 'S')   # orelhas
put(g, 12, 14, 's'); put(g, 28, 14, 's')
ellipse(g, CX - .5, 13, 8.2, 10, 'S')
for y in range(6, 20):                              # sombra do rosto
    put(g, 27, y, 's')
L['head'] = rows(g)

g = blank()                                         # cabelo
ellipse(g, CX - .5, 9, 8.6, 6.2, 'H', half='top')
rect(g, 12, 7, 13, 11, 'H'); rect(g, 26, 7, 27, 11, 'H')
rect(g, 14, 8, 25, 8, 'H')
for x in (15, 18, 21, 24):
    put(g, x, 9, 'H')
put(g, 16, 4, 'h'); put(g, 17, 4, 'h'); put(g, 18, 3, 'h')
L['hair'] = rows(g)

g = blank()                                         # barba
ellipse(g, CX - .5, 16.5, 8.6, 8.4, 'B', half='bottom')
rect(g, 12, 13, 13, 17, 'B'); rect(g, 26, 13, 27, 17, 'B')
for x in range(13, 27):
    if (x * 7) % 3 == 0:
        put(g, x, 24, 'b')
put(g, 14, 22, 'b'); put(g, 25, 22, 'b'); put(g, 19, 24, 'b'); put(g, 21, 23, 'b')
rect(g, 16, 18, 23, 18, 'B')                        # bigode
rect(g, 17, 17, 22, 17, 'B')
L['beard'] = rows(g)

g = blank()                                         # óculos
for x0 in (13, 22):
    rect(g, x0, 11, x0 + 5, 15, 'F')
    rect(g, x0 + 1, 12, x0 + 4, 14, 'l')
rect(g, 18, 12, 21, 12, 'F')
put(g, 12, 12, 'F'); put(g, 28, 12, 'F')
put(g, 14, 12, 'w'); put(g, 23, 12, 'w')            # brilho
L['glasses'] = rows(g)

# olhos (dentro das lentes) e sobrancelhas
def eyes(kind):
    g = blank()
    if kind == 'open':
        rect(g, 15, 13, 16, 14, 'E'); rect(g, 24, 13, 25, 14, 'E')
        rect(g, 14, 9, 17, 9, 'H'); rect(g, 23, 9, 26, 9, 'H')
    elif kind == 'closed':
        rect(g, 14, 14, 17, 14, 'E'); rect(g, 23, 14, 26, 14, 'E')
        rect(g, 14, 10, 17, 10, 'H'); rect(g, 23, 10, 26, 10, 'H')
    elif kind == 'wide':
        rect(g, 15, 12, 16, 14, 'E'); rect(g, 24, 12, 25, 14, 'E')
        rect(g, 14, 8, 17, 8, 'H'); rect(g, 23, 8, 26, 8, 'H')
    elif kind == 'smug':                            # uma sobrancelha lá em cima
        rect(g, 14, 13, 17, 13, 'E'); rect(g, 24, 13, 25, 14, 'E')
        rect(g, 14, 10, 17, 10, 'H'); rect(g, 23, 8, 24, 8, 'H'); rect(g, 25, 7, 26, 7, 'H')
    elif kind == 'up':                              # pensando
        rect(g, 16, 12, 17, 12, 'E'); rect(g, 25, 12, 26, 12, 'E')
        rect(g, 14, 9, 17, 9, 'H'); rect(g, 23, 8, 26, 8, 'H')
    elif kind == 'happy':
        put(g, 14, 14, 'E'); rect(g, 15, 13, 16, 13, 'E'); put(g, 17, 14, 'E')
        put(g, 23, 14, 'E'); rect(g, 24, 13, 25, 13, 'E'); put(g, 26, 14, 'E')
        rect(g, 14, 9, 17, 9, 'H'); rect(g, 23, 9, 26, 9, 'H')
    elif kind == 'roll':                            # revirando os olhos
        rect(g, 15, 12, 16, 12, 'E'); rect(g, 24, 12, 25, 12, 'E')
        rect(g, 14, 10, 17, 10, 'H'); rect(g, 23, 10, 26, 10, 'H')
    elif kind.startswith('olha_'):                  # seguindo o mouse: 8 direções
        d = kind[5:]
        dx = -1 if 'e' in d else 1 if 'd' in d else 0   # e(squerda) / d(ireita)
        dy = -1 if 'c' in d else 1 if 'b' in d else 0   # c(ima) / b(aixo)
        rect(g, 15 + dx, 13 + dy, 16 + dx, 13 + dy + (0 if dy else 1), 'E'); rect(g, 24 + dx, 13 + dy, 25 + dx, 13 + dy + (0 if dy else 1), 'E')
        rect(g, 14, 9 + (1 if dy > 0 else 0) - (1 if dy < 0 else 0), 17, 9 + (1 if dy > 0 else 0) - (1 if dy < 0 else 0), 'H')
        rect(g, 23, 9 + (1 if dy > 0 else 0) - (1 if dy < 0 else 0), 26, 9 + (1 if dy > 0 else 0) - (1 if dy < 0 else 0), 'H')
    return rows(g)


for k in ('olha_c', 'olha_b', 'olha_e', 'olha_d', 'olha_ce', 'olha_cd', 'olha_be', 'olha_bd'):
    L['eyes_' + k] = eyes(k)

for k in ('open', 'closed', 'wide', 'smug', 'up', 'happy', 'roll'):
    L['eyes_' + k] = eyes(k)


def mouth(kind):
    g = blank()
    if kind == 'closed':
        rect(g, 18, 20, 21, 20, 'M')
    elif kind == 'smirk':
        rect(g, 18, 20, 21, 20, 'M'); put(g, 22, 19, 'M')
    elif kind == 'open':
        rect(g, 18, 20, 21, 21, 'M'); rect(g, 19, 21, 20, 21, 't')
    elif kind == 'big':
        rect(g, 17, 19, 22, 22, 'M'); rect(g, 18, 19, 21, 19, 'T'); rect(g, 18, 22, 21, 22, 't')
    elif kind == 'o':
        rect(g, 19, 19, 20, 21, 'M')
    elif kind == 'flat':
        rect(g, 17, 20, 22, 20, 'M')
    return rows(g)


for k in ('closed', 'smirk', 'open', 'big', 'o', 'flat'):
    L['mouth_' + k] = mouth(k)

# ---------- braços ----------
# o braço da caneca (lado direito da tela) fica parado; o outro anima
g = blank()
line(g, 30, 29, 33, 37, 4.2, 'C')
ellipse(g, 32.5, 38.5, 1.8, 1.6, 'S')
rect(g, 29, 34, 33, 40, 'X'); rect(g, 29, 36, 33, 36, 'x')
put(g, 34, 35, 'X'); put(g, 35, 36, 'X'); put(g, 35, 37, 'X'); put(g, 34, 38, 'X')
L['mug'] = rows(g)


def arm(sx, sy, hx, hy, ex=None, ey=None):
    g = blank()
    # manga com borda escura, para não sumir na frente do moletom
    if ex is None:
        line(g, sx, sy, hx, hy, 5.4, 'c'); line(g, sx, sy, hx, hy, 3.4, 'C')
    else:
        line(g, sx, sy, ex, ey, 5.4, 'c'); line(g, ex, ey, hx, hy, 4.8, 'c')
        line(g, sx, sy, ex, ey, 3.4, 'C'); line(g, ex, ey, hx, hy, 2.8, 'C')
    ellipse(g, hx, hy, 2, 2, 'S')
    return rows(g)


L['arm_down'] = arm(10, 29, 8, 40)
L['arm_wave1'] = arm(10, 29, 4, 16, 6, 24)
L['arm_wave2'] = arm(10, 29, 8, 14, 6, 24)
L['arm_up'] = arm(10, 29, 7, 6, 7, 18)
L['arm_point'] = arm(10, 29, 2, 20, 5, 26)
L['arm_chin'] = arm(10, 29, 17, 22, 11, 33)
L['arm_palm'] = arm(10, 29, 17, 13, 10, 24)        # facepalm: a mão no rosto
g = blank()                                         # braços cruzados (sem caneca)
line(g, 11, 30, 27, 35, 5.4, 'c'); line(g, 11, 30, 27, 35, 3.4, 'C')
line(g, 29, 30, 13, 35, 5.4, 'c'); line(g, 29, 30, 13, 35, 3.4, 'C')
ellipse(g, 27.5, 35, 1.9, 1.7, 'S'); ellipse(g, 12.5, 35, 1.9, 1.7, 'S')
L['arm_crossed'] = rows(g)

# ---------- acessórios ----------
g = blank()                                         # capacete de astronauta
for y in range(H):
    for x in range(W):
        d = math.hypot((x - 19.5) / 12.5, (y - 13.5) / 13)
        if .9 <= d <= 1.0:
            put(g, x, y, 'v')
put(g, 11, 6, 'w'); put(g, 12, 5, 'w'); put(g, 10, 8, 'w')
rect(g, 10, 24, 29, 26, 'D')
L['helmet'] = rows(g)

g = blank()                                         # gola levantada da jaqueta
line(g, 14, 25, 17, 30, 2.4, 'D'); line(g, 26, 25, 23, 30, 2.4, 'D')
rect(g, 19, 30, 20, 43, 'Z')
L['collar'] = rows(g)

g = blank()                                         # pager de plantão
rect(g, 27, 39, 31, 42, 'D'); rect(g, 28, 40, 30, 40, 'Z')
L['pager'] = rows(g)

g = blank()                                         # remendo da missão (astronauta)
ellipse(g, 15, 34, 2.4, 2.4, 'D'); put(g, 15, 34, 'Z')
L['patch'] = rows(g)


# ---------- reações ----------
for k, fn in {
    'squint': lambda g: (rect(g, 14, 13, 17, 13, 'E'), rect(g, 23, 13, 26, 13, 'E'), rect(g, 14, 10, 17, 11, 'H'), rect(g, 23, 10, 26, 11, 'H')),
    'angry': lambda g: (rect(g, 15, 13, 16, 14, 'E'), rect(g, 24, 13, 25, 14, 'E'),
                        line(g, 13.5, 8.5, 17.5, 10.5, 1.4, 'H'), line(g, 26.5, 8.5, 22.5, 10.5, 1.4, 'H')),
    'tired': lambda g: (rect(g, 15, 14, 16, 14, 'E'), rect(g, 24, 14, 25, 14, 'E'), rect(g, 14, 13, 17, 13, 's'), rect(g, 23, 13, 26, 13, 's'),
                        rect(g, 14, 10, 17, 10, 'H'), rect(g, 23, 10, 26, 10, 'H')),
    'down': lambda g: (rect(g, 14, 14, 15, 14, 'E'), rect(g, 23, 14, 24, 14, 'E'), rect(g, 14, 10, 17, 10, 'H'), rect(g, 23, 10, 26, 10, 'H')),
}.items():
    g = blank(); fn(g); L['eyes_' + k] = rows(g)

g = blank(); rect(g, 17, 19, 22, 21, 'M'); rect(g, 17, 20, 22, 20, 'T'); put(g, 19, 19, 'T'); put(g, 21, 21, 'T')
L['mouth_grit'] = rows(g)
g = blank(); ellipse(g, 19.5, 20.5, 3, 2.6, 'M'); rect(g, 18, 21, 21, 22, 't')
L['mouth_yawn'] = rows(g)

g = blank()                                         # veia de raiva na testa
for x, y in ((24, 4), (25, 5), (26, 4), (25, 3), (25, 6), (23, 5), (27, 5)):
    put(g, x, y, 'R')
put(g, 25, 5, 'S')
L['vein'] = rows(g)
for i, pts in enumerate([((8, 3), (9, 2), (10, 3), (30, 2), (31, 1), (32, 2)), ((7, 1), (8, 0), (9, 1), (31, 3), (32, 2), (33, 3))]):
    g = blank()                                     # fumaça saindo da cabeça
    for x, y in pts:
        rect(g, x, y, x + 1, y + 1, 'g')
    L['steam%d' % (i + 1)] = rows(g)
g = blank(); put(g, 29, 8, 'v'); rect(g, 28, 9, 30, 10, 'v'); put(g, 29, 11, 'v')   # gota de suor
L['sweat'] = rows(g)

L['arm_watch'] = arm(10, 29, 15, 26, 9, 34)          # olhando o relógio
g = blank(); rect(g, 14, 25, 16, 26, 'Z'); L['watch'] = rows(g)
g = blank()                                          # caneca na boca (café nervoso)
line(g, 30, 29, 26, 24, 5.4, 'c'); line(g, 30, 29, 26, 24, 3.4, 'C')
rect(g, 18, 18, 23, 23, 'X'); rect(g, 18, 20, 23, 20, 'x'); put(g, 24, 19, 'X'); put(g, 25, 20, 'X'); put(g, 24, 22, 'X')
ellipse(g, 25.5, 23, 1.8, 1.6, 'S')
L['mug_drink'] = rows(g)
g = blank()                                          # lupa de auditor
line(g, 10, 29, 9, 22, 5.4, 'c'); line(g, 10, 29, 9, 22, 3.4, 'C')
line(g, 10, 21, 13, 17, 1.6, 'F')
for y in range(H):
    for x in range(W):
        d = math.hypot(x - 15.5, y - 13.5)
        if 3.2 <= d <= 4.4: put(g, x, y, 'F')
        elif d < 3.2 and g[y][x] == '.': pass
ellipse(g, 9.5, 21.5, 1.9, 1.7, 'S')
L['arm_magnify'] = rows(g)
g = blank()
for y in range(H):
    for x in range(W):
        if math.hypot(x - 15.5, y - 13.5) < 3.2: put(g, x, y, 'v')
L['lens'] = rows(g)

# ---------- idle: os tiques dele quando ninguém está olhando ----------
for k, fn in {
    'left': lambda g: (rect(g, 14, 13, 15, 14, 'E'), rect(g, 23, 13, 24, 14, 'E'), rect(g, 14, 9, 17, 9, 'H'), rect(g, 23, 9, 26, 9, 'H')),
    'right': lambda g: (rect(g, 16, 13, 17, 14, 'E'), rect(g, 25, 13, 26, 14, 'E'), rect(g, 14, 9, 17, 9, 'H'), rect(g, 23, 9, 26, 9, 'H')),
    'wink': lambda g: (rect(g, 14, 14, 17, 14, 'E'), rect(g, 24, 13, 25, 14, 'E'), rect(g, 14, 10, 17, 10, 'H'), rect(g, 23, 8, 26, 8, 'H')),
}.items():
    g = blank(); fn(g); L['eyes_' + k] = rows(g)


def hand_arm(sx, sy, ex, ey, hx, hy, r=2.0):
    """Braço com cotovelo e mão; devolve a grade para acrescentar dedos."""
    g = blank()
    line(g, sx, sy, ex, ey, 5.4, 'c'); line(g, ex, ey, hx, hy, 4.8, 'c')
    line(g, sx, sy, ex, ey, 3.4, 'C'); line(g, ex, ey, hx, hy, 2.8, 'C')
    ellipse(g, hx, hy, r, r, 'S')
    return g


g = hand_arm(10, 29, 12, 21, 19.5, 13.5, 1.7)          # empurrando os óculos no nariz
rect(g, 19, 11, 20, 12, 'S')
L['arm_glasses'] = rows(g)
for i, hy in enumerate((20.5, 22.5)):                 # coçando a barba
    g = hand_arm(10, 29, 9, 33, 15, hy, 1.9)
    for x in (13, 15, 17): put(g, x, int(hy) - 2 + (x + i) % 2, 's')
    L['arm_scratch%d' % (i + 1)] = rows(g)
g = hand_arm(10, 29, 8, 37, 16, 33, 1.9)              # olhando o celular
L['arm_phone'] = rows(g)
g = blank(); rect(g, 14, 27, 18, 33, 'F'); rect(g, 15, 28, 17, 31, 'l'); put(g, 16, 32, 'g')
L['phone'] = rows(g)
g = blank(); rect(g, 15, 28, 17, 31, 'u'); put(g, 16, 29, 'w')   # notificação acendendo
L['phone_lit'] = rows(g)
g = blank()                                           # espreguiçando: o outro braço também sobe
line(g, 30, 29, 33, 18, 5.4, 'c'); line(g, 33, 18, 32, 6, 4.8, 'c')
line(g, 30, 29, 33, 18, 3.4, 'C'); line(g, 33, 18, 32, 6, 2.8, 'C')
ellipse(g, 32, 6, 2, 2, 'S')
L['arm_stretch_r'] = rows(g)

# ---------- explicando: mão aberta, dedo pra cima, contando nos dedos ----------
g = hand_arm(10, 29, 5, 34, 3, 27, 2.4)                # palma aberta para o lado
for x in (1, 2, 3, 4): put(g, x, 24, 'S')
put(g, 0, 26, 'S'); put(g, 0, 27, 'S')
L['arm_open'] = rows(g)
g = hand_arm(10, 29, 5, 25, 5, 18, 1.9)                # "presta atenção": indicador pra cima
rect(g, 5, 13, 5, 16, 'S'); put(g, 4, 14, 's')
L['arm_index'] = rows(g)
for n in (1, 2, 3):                                    # contando: um, dois, três
    g = hand_arm(10, 29, 7, 37, 13, 31, 2.0)
    for k in range(n):
        rect(g, 11 + k * 2, 27, 11 + k * 2, 29, 'S')
    L['arm_count%d' % n] = rows(g)

# ---------- bronca: punho sacudindo, dedo na sua cara, batendo o pé ----------
for i, (hx, hy) in enumerate(((5, 9), (8, 11))):
    g = hand_arm(10, 29, 6, 20, hx, hy, 2.3)
    rect(g, hx - 1, hy - 1, hx + 1, hy - 1, 's'); put(g, hx - 2, hy, 's')
    L['arm_fist%d' % (i + 1)] = rows(g)
for i, (hx, hy) in enumerate(((1, 19), (3, 22))):
    g = hand_arm(10, 29, 5, 27, hx + 2, hy, 1.9)
    line(g, hx + 1, hy, hx - 1, hy - 1, 1.2, 'S')
    L['arm_jab%d' % (i + 1)] = rows(g)
g = blank()                                            # poeira do pé batendo
for cx, cy, r in ((4, 42, 1.8), (8, 43, 1.4), (35, 42, 1.8), (31, 43, 1.4)):
    ellipse(g, cx, cy, r, r * .8, 'g')
L['puff'] = rows(g)

# ---------- lip sync: bocas para as vogais ----------
g = blank(); rect(g, 17, 20, 22, 21, 'M'); rect(g, 18, 20, 21, 20, 'T')   # "e", "i"
L['mouth_ee'] = rows(g)
g = blank(); rect(g, 18, 20, 21, 20, 'M'); put(g, 17, 20, 'M'); put(g, 22, 20, 'M'); put(g, 18, 21, 'M'); put(g, 21, 21, 'M')  # "m", "b", "p" apertado
L['mouth_press'] = rows(g)

# ---------- coletáveis: o que vai na cabeça ----------
g = blank()                                            # headset do war room
for y in range(H):
    for x in range(W):
        d = math.hypot((x - 19.5) / 9.6, (y - 9.5) / 7.4)
        if .92 <= d <= 1.06 and y <= 10: put(g, x, y, 'P')
rect(g, 9, 11, 12, 17, 'P'); rect(g, 10, 12, 11, 16, 'p')
rect(g, 27, 11, 30, 17, 'P'); rect(g, 28, 12, 29, 16, 'p')
line(g, 11, 17, 16, 21, 1.1, 'P'); rect(g, 16, 20, 17, 21, 'p')
L['hat_headset'] = rows(g)
g = blank()                                            # gorro de lã
ellipse(g, 19.5, 7, 9.4, 6.5, 'P', half='top')
rect(g, 10, 6, 29, 8, 'p')
for x in range(11, 29, 2): put(g, x, 7, 'P')
ellipse(g, 19.5, 0.6, 1.8, 1.4, 'p')
L['hat_gorro'] = rows(g)
g = blank()                                            # boné virado para trás
ellipse(g, 19.5, 7, 9, 5.6, 'P', half='top')
rect(g, 10, 6, 29, 7, 'P')
rect(g, 26, 6, 32, 7, 'p'); rect(g, 18, 2, 21, 3, 'p')
L['hat_bone'] = rows(g)
g = blank()                                            # coroa de papel (de festa da firma)
for x in range(11, 29):
    top = 1 + (2 if (x - 11) % 6 in (0, 1, 5) else 0) * 0
    rect(g, x, 4 if (x - 11) % 6 in (2, 3) else 6, x, 8, 'P')
rect(g, 11, 8, 28, 8, 'p'); put(g, 14, 6, 'p'); put(g, 20, 6, 'p'); put(g, 26, 6, 'p')
L['hat_coroa'] = rows(g)

# ---------- rodada de animações: joinha, ombros, rindo, tonto, dança, digitando ----------
def arm_r(sx, sy, ex, ey, hx, hy, r=2.0):
    """O braço da caneca (direita da tela), quando ele larga a caneca."""
    return hand_arm(sx, sy, ex, ey, hx, hy, r)


g = hand_arm(10, 29, 4, 31, 4, 23, 2.1)               # joinha: punho fechado, polegar pra cima
rect(g, 4, 18, 5, 21, 'S'); rect(g, 3, 23, 5, 23, 's'); rect(g, 3, 25, 5, 25, 's')
L['arm_thumb'] = rows(g)
g = hand_arm(10, 29, 4, 32, 3, 26, 2.2)               # dando de ombros: palma pra cima dos dois lados
rect(g, 0, 24, 5, 24, 'S')
L['arm_shrug'] = rows(g)
g = arm_r(30, 29, 36, 32, 37, 26, 2.2)
rect(g, 35, 24, 39, 24, 'S')
L['arm_shrug_r'] = rows(g)
L['arm_r_down'] = rows(arm_r(30, 29, 32, 36, 31, 40, 2.0))   # o braço direito sem caneca, parado
L['arm_r_wave'] = rows(arm_r(30, 29, 34, 22, 36, 14, 2.0))   # o direito acenando (dança)
for i, (ly, ry) in enumerate(((40, 41), (41, 40))):   # digitando no notebook: as mãos alternam
    g = hand_arm(10, 29, 9, 37, 15, ly, 1.9)
    g2 = arm_r(30, 29, 31, 37, 25, ry, 1.9)
    for y in range(H):
        for x in range(W):
            if g2[y][x] != '.': g[y][x] = g2[y][x]
    L['arm_type%d' % (i + 1)] = rows(g)

# teclando junto com o jogador, como os pets de live: as mãos esperam em cima
# da tampa do notebook; a cada tecla uma desce atrás da tampa e a outra sobe
# (a tampa cobre da linha 31 para baixo; no alto a mão vai para fora do rosto;
# a batida desce a mão com força até a borda da tampa, à vista)
MAO_E = {'cima': (8.5, 18.5), 'pronta': (11.5, 25.5), 'baixo': (13.5, 30)}
def maos(e, d):
    (ex, ey), (dx, dy) = MAO_E[e], MAO_E[d]
    g = hand_arm(10, 29, 6, 35, ex, ey, 1.9)
    g2 = arm_r(30, 29, 34, 35, 40 - dx, dy, 1.9)
    for y in range(H):
        for x in range(W):
            if g2[y][x] != '.': g[y][x] = g2[y][x]
    return rows(g)
L['arm_tecla'] = maos('pronta', 'pronta')
L['arm_tecla_e'] = maos('baixo', 'cima')
L['arm_tecla_d'] = maos('cima', 'baixo')

for k, fn in {
    # rindo: > <
    'laugh': lambda g: (rect(g, 14, 12, 15, 12, 'E'), rect(g, 16, 13, 17, 13, 'E'), rect(g, 14, 14, 15, 14, 'E'),
                        rect(g, 25, 12, 26, 12, 'E'), rect(g, 23, 13, 24, 13, 'E'), rect(g, 25, 14, 26, 14, 'E'),
                        rect(g, 14, 9, 17, 9, 'H'), rect(g, 23, 9, 26, 9, 'H')),
    # tonto: espiral nas lentes
    'spiral': lambda g: ([put(g, x, y, 'E') for cx in (15, 24) for x, y in ((cx, 12), (cx + 1, 12), (cx + 2, 13), (cx + 1, 14), (cx, 14), (cx - 1, 13), (cx + 1, 13))],
                         rect(g, 14, 9, 17, 9, 'H'), rect(g, 23, 9, 26, 9, 'H')),
    # triste: sobrancelhas caídas para fora
    'sad': lambda g: (rect(g, 15, 13, 16, 14, 'E'), rect(g, 24, 13, 25, 14, 'E'),
                      line(g, 13.5, 9.6, 17.5, 7.6, 1.2, 'H'), line(g, 26.5, 9.6, 22.5, 7.6, 1.2, 'H')),
}.items():
    g = blank(); fn(g); L['eyes_' + k] = rows(g)

g = blank(); rect(g, 18, 20, 21, 20, 'M'); put(g, 17, 21, 'M'); put(g, 22, 21, 'M')   # boca triste
L['mouth_sad'] = rows(g)
g = blank(); rect(g, 17, 19, 22, 22, 'M'); rect(g, 18, 19, 21, 19, 'T'); rect(g, 18, 21, 21, 22, 't')  # gargalhada
L['mouth_laugh'] = rows(g)
g = blank(); rect(g, 11, 16, 13, 17, 'Q'); rect(g, 26, 16, 28, 17, 'Q')   # vermelho na bochecha
L['blush'] = rows(g)
for i, dy in enumerate((0, 2)):                        # lágrimas de rir
    g = blank(); rect(g, 12, 16 + dy, 12, 17 + dy, 'v'); rect(g, 27, 16 + dy, 27, 17 + dy, 'v')
    L['tears%d' % (i + 1)] = rows(g)


# ---------- caras de desenho animado (por cima dos óculos) ----------
g = blank()                                            # olhos saltando das lentes
for cx in (15.5, 24.5):
    ellipse(g, cx, 12.5, 3.4, 3.9, 'w')
    rect(g, int(cx) - 0, 12, int(cx) + 1, 14, 'E')
    put(g, int(cx) + 1, 12, 'w')
rect(g, 13, 6, 17, 6, 'H'); rect(g, 23, 6, 27, 6, 'H')   # sobrancelhas lá em cima
L['eyes_pop'] = rows(g)
g = blank()                                            # olhos de coração
for x0 in (13, 22):
    rect(g, x0 + 1, 11, x0 + 2, 11, 'R'); rect(g, x0 + 4, 11, x0 + 5, 11, 'R')
    rect(g, x0, 12, x0 + 6, 13, 'R'); rect(g, x0 + 1, 14, x0 + 5, 14, 'R'); rect(g, x0 + 2, 15, x0 + 4, 15, 'R'); put(g, x0 + 3, 16, 'R')
    put(g, x0 + 1, 12, 'w')
rect(g, 14, 8, 17, 8, 'H'); rect(g, 23, 8, 26, 8, 'H')
L['eyes_heart'] = rows(g)
g = blank()                                            # olhos de estrela
for cx in (15, 25):
    rect(g, cx, 10, cx, 16, 'Y'); rect(g, cx - 3, 13, cx + 3, 13, 'Y')
    rect(g, cx - 1, 11, cx + 1, 15, 'Y'); rect(g, cx - 2, 12, cx + 2, 14, 'Y')
    put(g, cx, 13, 'y')
rect(g, 14, 8, 17, 8, 'H'); rect(g, 23, 8, 26, 8, 'H')
L['eyes_star'] = rows(g)
g = blank()                                            # queixo no chão
rect(g, 17, 19, 22, 27, 'M'); rect(g, 16, 20, 23, 26, 'M')
rect(g, 17, 19, 22, 19, 'T'); rect(g, 17, 24, 22, 26, 't')
L['mouth_jaw'] = rows(g)
g = blank()                                            # sorrisão de orelha a orelha
rect(g, 15, 19, 24, 19, 'M'); rect(g, 15, 20, 24, 21, 'T'); rect(g, 16, 22, 23, 22, 'M')
put(g, 14, 18, 'M'); put(g, 25, 18, 'M')
for x in (17, 20, 23): put(g, x, 20, 'g'); put(g, x, 21, 'g')
L['mouth_grin'] = rows(g)
g = blank()                                            # boca tremida (nervoso, tonto)
for i, x in enumerate(range(16, 24)): put(g, x, 20 + (i % 2), 'M')
L['mouth_wavy'] = rows(g)
g = blank()                                            # "!" de susto em cima da cabeça
rect(g, 32, 0, 34, 4, 'Y'); rect(g, 33, 0, 33, 4, 'y'); rect(g, 32, 6, 34, 7, 'Y')
L['bang'] = rows(g)
g = blank()                                            # gota de suor de anime
rect(g, 29, 5, 29, 5, 'v'); rect(g, 28, 6, 30, 7, 'v'); rect(g, 28, 8, 30, 8, 'v'); rect(g, 29, 9, 29, 9, 'v'); put(g, 28, 6, 'w')
L['drop'] = rows(g)

# ---------- o container de entrada ----------
def box(open_doors=False, part='all'):
    g = blank()
    if part in ('all', 'back'):
        rect(g, 5, 20, 34, 43, 'O')
        for x in range(7, 34, 3):
            rect(g, x, 22, x, 42, 'o')
        rect(g, 5, 20, 34, 21, 'o'); rect(g, 5, 42, 34, 43, 'o')
        if open_doors:
            rect(g, 7, 22, 32, 41, 'k')
            rect(g, 0, 21, 5, 42, 'O'); rect(g, 34, 21, 39, 42, 'O')
            for x in (1, 3, 36, 38): rect(g, x, 23, x, 40, 'o')
        else:
            rect(g, 19, 22, 20, 41, 'o')
            rect(g, 16, 28, 16, 34, 'F'); rect(g, 23, 28, 23, 34, 'F')
            rect(g, 9, 24, 13, 26, 'w')          # etiqueta
    if part == 'front':
        rect(g, 5, 34, 34, 43, 'O')
        for x in range(7, 34, 3): rect(g, x, 35, x, 42, 'o')
        rect(g, 5, 34, 34, 35, 'o'); rect(g, 5, 42, 34, 43, 'o')
        rect(g, 0, 33, 5, 42, 'O'); rect(g, 34, 33, 39, 42, 'O')
    return rows(g)

L['box_closed'] = box()
L['box_open'] = box(True)
L['box_front'] = box(True, 'front')
g = blank()
for cx, cy, r in ((3, 41, 2.6), (7, 43, 2), (36, 41, 2.6), (32, 43, 2), (1, 38, 1.5), (38, 38, 1.5)):
    ellipse(g, cx, cy, r, r * .8, 'g')
L['dust'] = rows(g)

PALETTE = {
    'S': '#f2bd8f', 's': '#d4935f', 'H': '#3a2414', 'h': '#6b4a2e', 'B': '#4b2d18', 'b': '#2b190c',
    'E': '#120c08', 'w': '#ffffff', 'l': '#cfeaff', 'F': '#17120f', 'M': '#7a1e1e', 't': '#d65a5a',
    'T': '#ffffff', 'r': '#c0392b', 'u': '#0b4fd8', 'v': '#9fd3ff', 'Q': '#ef8a8a',
    'R': '#e0262a', 'g': '#d9d9d9', 'O': '#e07a1f', 'o': '#a8540f', 'k': '#2a1a10',
    'X': '#ffffff', 'x': '#c0392b', 'P': '#2b2f36', 'p': '#555b66',
    'Y': '#ffd23f', 'y': '#e89a00',
}
# coletáveis: a cor da caneca (X corpo, x faixa) e do chapéu (P, p)
CANECAS = {
    'padrao': {'X': '#ffffff', 'x': '#c0392b'},
    'esquecida': {'X': '#3e8e57', 'x': '#e8f5e9'},
    'campeao': {'X': '#e3b23c', 'x': '#7a5512'},
    'manual': {'X': '#2e6fd8', 'x': '#ffffff'},
    'pinguim': {'X': '#1d1f24', 'x': '#f2c230'},
}
CHAPEUS = {
    'headset': {'P': '#2b2f36', 'p': '#d23b3b'},
    'gorro': {'P': '#b3332f', 'p': '#f1ece0'},
    'bone': {'P': '#2a5bb8', 'p': '#f1ece0'},
    'coroa': {'P': '#f2c230', 'p': '#c0392b'},
}
OUTFITS = {
    'moletom': {'C': '#5a6b82', 'c': '#44526a', 'D': '#d9dee6', 'Z': '#c0392b'},
    'plantao': {'C': '#26292f', 'c': '#17191d', 'D': '#3d4148', 'Z': '#e74c3c'},
    'dourada': {'C': '#e3b23c', 'c': '#b07f22', 'D': '#fff1b0', 'Z': '#7a5512'},
    'astronauta': {'C': '#eef1f5', 'c': '#b9c2cf', 'D': '#2e6fd8', 'Z': '#d23b3b'},
}

if __name__ == '__main__':
    if '--png' in sys.argv:
        from PIL import Image
        out = sys.argv[sys.argv.index('--png') + 1]
        combos = [
            ('moletom', ['body', 'badge', 'mug', 'arm_down', 'head', 'hair', 'beard', 'eyes_open', 'glasses', 'mouth_smirk']),
            ('moletom', ['body', 'badge', 'mug', 'arm_wave1', 'head', 'hair', 'beard', 'eyes_happy', 'glasses', 'mouth_big']),
            ('moletom', ['body', 'badge', 'arm_crossed', 'head', 'hair', 'beard', 'eyes_smug', 'glasses', 'mouth_smirk']),
            ('moletom', ['body', 'badge', 'mug', 'head', 'hair', 'beard', 'eyes_closed', 'glasses', 'mouth_flat', 'arm_palm']),
            ('plantao', ['body', 'pager', 'mug', 'arm_chin', 'head', 'hair', 'beard', 'eyes_up', 'glasses', 'mouth_o']),
            ('dourada', ['body', 'collar', 'mug', 'arm_up', 'head', 'hair', 'beard', 'eyes_happy', 'glasses', 'mouth_big']),
            ('moletom', ['body', 'badge', 'arm_crossed', 'head', 'hair', 'beard', 'eyes_angry', 'glasses', 'mouth_grit', 'vein', 'steam1']),
            ('moletom', ['body', 'badge', 'head', 'hair', 'beard', 'eyes_squint', 'glasses', 'mouth_flat', 'arm_magnify', 'lens']),
            ('moletom', ['body', 'badge', 'arm_watch', 'watch', 'head', 'hair', 'beard', 'eyes_down', 'glasses', 'mouth_flat']),
            ('moletom', ['body', 'badge', 'arm_down', 'head', 'hair', 'beard', 'eyes_closed', 'glasses', 'mouth_yawn', 'mug_drink']),
            ('moletom', ['box_closed', 'dust']),
            ('moletom', ['box_open', 'body', 'badge', 'mug', 'arm_wave1', 'head', 'hair', 'beard', 'eyes_happy', 'glasses', 'mouth_big', 'box_front']),
            ('astronauta', ['body', 'patch', 'mug', 'arm_point', 'head', 'hair', 'beard', 'eyes_wide', 'glasses', 'mouth_open', 'helmet']),
        ]
        if '--rodada' in sys.argv:
            face = lambda e, m: ['head', 'hair', 'beard', 'glasses', 'eyes_' + e, 'mouth_' + m]
            b = ['body', 'badge']
            combos = [
                ('moletom', b + ['mug', 'arm_thumb'] + face('happy', 'smirk')),
                ('moletom', b + ['arm_shrug', 'arm_shrug_r'] + face('up', 'flat')),
                ('moletom', b + ['mug', 'arm_down'] + face('laugh', 'laugh') + ['tears1']),
                ('moletom', b + ['mug', 'arm_down'] + face('spiral', 'o')),
                ('moletom', b + ['arm_wave1', 'arm_r_down'] + face('happy', 'big')),
                ('moletom', b + ['arm_down', 'arm_r_wave'] + face('happy', 'big')),
                ('moletom', b + ['arm_type1'] + face('down', 'flat')),
                ('moletom', b + ['mug', 'arm_down'] + face('happy', 'smirk') + ['blush']),
                ('moletom', b + ['mug', 'arm_down'] + face('sad', 'sad')),
            ]
        if '--cartoon' in sys.argv:
            face = lambda e, m: ['head', 'hair', 'beard', 'glasses', 'eyes_' + e, 'mouth_' + m]
            b = ['body', 'badge']
            combos = [
                ('moletom', b + ['arm_up'] + face('pop', 'jaw') + ['bang']),
                ('moletom', b + ['mug', 'arm_down'] + face('heart', 'smirk') + ['blush']),
                ('moletom', b + ['arm_up'] + face('star', 'grin')),
                ('moletom', b + ['mug', 'arm_down'] + face('spiral', 'wavy') + ['drop']),
                ('moletom', b + ['mug', 'arm_palm'] + face('closed', 'wavy') + ['drop']),
            ]
        if '--novos' in sys.argv:
            base = ['body', 'badge']
            face = lambda e, m: ['head', 'hair', 'beard', 'glasses', 'eyes_' + e, 'mouth_' + m]
            combos = [
                ('moletom', base + ['mug'] + face('left', 'smirk') + ['arm_glasses']),
                ('moletom', base + ['mug'] + face('down', 'flat') + ['arm_scratch1']),
                ('moletom', base + ['mug', 'arm_phone', 'phone', 'phone_lit'] + face('down', 'smirk')),
                ('moletom', base + ['arm_up', 'arm_stretch_r'] + face('closed', 'yawn')),
                ('moletom', base + ['mug', 'arm_open'] + face('open', 'big')),
                ('moletom', base + ['mug', 'arm_index'] + face('wide', 'ee')),
                ('moletom', base + ['mug', 'arm_count3'] + face('open', 'o')),
                ('moletom', base + ['mug', 'arm_fist1'] + face('angry', 'grit') + ['vein']),
                ('moletom', base + ['arm_jab1', 'puff'] + face('angry', 'big') + ['vein', 'steam1']),
                ('moletom', base + ['mug'] + face('wink', 'smirk') + ['hat_headset']),
                ('plantao', ['body', 'pager', 'mug'] + face('open', 'press') + ['hat_gorro']),
                ('dourada', ['body', 'collar', 'mug'] + face('happy', 'big') + ['hat_coroa']),
                ('moletom', base + ['mug'] + face('right', 'smirk') + ['hat_bone']),
            ]
        S = 6
        img = Image.new('RGBA', (W * S * len(combos), H * S), (58, 110, 165, 255))
        for i, (o, layers) in enumerate(combos):
            pal = {**PALETTE, **OUTFITS[o], **(CHAPEUS['headset'] if 'hat_headset' in layers else CHAPEUS['gorro'] if 'hat_gorro' in layers else CHAPEUS['coroa'] if 'hat_coroa' in layers else CHAPEUS['bone']), **(CANECAS['esquecida'] if 'hat_bone' in layers else {})}
            grid = blank()
            for name in layers:
                for y, r in enumerate(L[name]):
                    for x, ch in enumerate(r):
                        if ch != '.':
                            grid[y][x] = ch
            for y in range(H):                     # contorno automático
                for x in range(W):
                    if grid[y][x] == '.' and any(0 <= x + dx < W and 0 <= y + dy < H and grid[y + dy][x + dx] not in '.K'
                                                 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                        grid[y][x] = 'K'
            for y in range(H):
                for x in range(W):
                    ch = grid[y][x]
                    if ch == '.':
                        continue
                    col = '#140c08' if ch == 'K' else pal[ch]
                    rgb = tuple(int(col[k:k + 2], 16) for k in (1, 3, 5))
                    for yy in range(S):
                        for xx in range(S):
                            img.putpixel((i * W * S + x * S + xx, y * S + yy), rgb + (255,))
        img.save(out)
    else:
        with open('src/buddy/sprites.gen.ts', 'w') as f:
            f.write('// Gerado por tools/sprites.py. Não edite à mão.\n')
            f.write(f'export const W = {W}, H = {H};\n')
            f.write('export const LAYERS: Record<string, string[]> = ' + json.dumps(L, indent=0) + ';\n')
            f.write('export const PALETTE: Record<string, string> = ' + json.dumps(PALETTE) + ';\n')
            f.write('export const OUTFITS: Record<string, Record<string, string>> = ' + json.dumps(OUTFITS) + ';\n')
            f.write('export const CANECAS: Record<string, Record<string, string>> = ' + json.dumps(CANECAS) + ';\n')
            f.write('export const CHAPEUS: Record<string, Record<string, string>> = ' + json.dumps(CHAPEUS) + ';\n')
