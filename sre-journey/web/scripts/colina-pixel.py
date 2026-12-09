#!/usr/bin/env python3
"""Gera o papel de parede em pixel art: céu, nuvens e uma colina.

Desenho próprio do SRE Journey. A imagem é pequena (320x200) e a página
amplia com `image-rendering: pixelated`, então cada pixel daqui vira um
bloco na tela. Paleta curta, céu com dithering ordenado (Bayer 4x4), nuvens
em blocos com sombra embaixo e a colina em faixas com flores.

    python3 web/scripts/colina-pixel.py web/src/desktop/colina-pixel.png
"""
import math
import random
import sys

from PIL import Image

W, H = 320, 200
random.seed(7)  # o mesmo desenho toda vez

CEU = [(28, 84, 214), (40, 104, 230), (58, 126, 238), (86, 150, 242), (122, 176, 246), (166, 204, 250)]
NUVEM, NUVEM_SOMBRA, NUVEM_BRILHO = (246, 250, 255), (200, 220, 246), (255, 255, 255)
GRAMA = [(150, 214, 70), (118, 194, 48), (88, 168, 34), (64, 140, 26), (46, 112, 20)]
FUNDO = [(92, 170, 120), (74, 150, 106)]  # morros distantes, azulados pela distância
FLORES = [(255, 236, 120), (255, 255, 255), (250, 150, 170)]

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def ceu(img):
    px = img.load()
    for y in range(H):
        t = y / (H * 0.78) * (len(CEU) - 1)
        for x in range(W):
            limiar = (BAYER[y % 4][x % 4] + 0.5) / 16
            i = int(t) + (1 if (t - int(t)) > limiar else 0)
            px[x, y] = CEU[min(i, len(CEU) - 1)]


def nuvem(img, cx, cy, larg, alt):
    """Uma nuvem de blocos: vários círculos com o miolo branco, a base em
    sombra e um brilho no topo."""
    px = img.load()
    bolhas = [(cx + random.randint(-larg // 2, larg // 2), cy + random.randint(-alt // 3, alt // 4),
               random.randint(alt // 2, alt)) for _ in range(7)]
    bolhas.append((cx, cy, alt))
    dentro = set()
    for bx, by, r in bolhas:
        for y in range(by - r, by + r + 1):
            for x in range(bx - r, bx + r + 1):
                if (x - bx) ** 2 + ((y - by) * 1.4) ** 2 <= r * r and y <= cy + alt // 2:
                    dentro.add((x, y))
    for x, y in dentro:
        if 0 <= x < W and 0 <= y < H:
            cor = NUVEM
            if (x, y + 2) not in dentro:
                cor = NUVEM_SOMBRA
            elif (x, y - 2) not in dentro:
                cor = NUVEM_BRILHO
            px[x, y] = cor


def morro(img, base, amp, freq, fase, cores, sulcos=False, flores=0):
    px = img.load()
    topo = [int(base - amp * math.sin(x / W * math.pi * freq + fase)) for x in range(W)]
    for x in range(W):
        for y in range(max(0, topo[x]), H):
            d = y - topo[x]
            faixa = min(len(cores) - 1, d // (6 if sulcos else 14))
            # a borda do topo um tom mais claro, como luz batendo
            if d < 2 and sulcos:
                faixa = 0
            elif sulcos:
                faixa = min(len(cores) - 1, 1 + (d + (x // 9) % 3) // 16)
            px[x, y] = cores[faixa]
    for _ in range(flores):
        x = random.randrange(W)
        y = random.randrange(topo[x] + 4, H)
        px[x, y] = random.choice(FLORES)
    return topo


def main(saida):
    img = Image.new('RGB', (W, H))
    ceu(img)
    nuvem(img, 64, 40, 34, 11)
    nuvem(img, 196, 26, 46, 13)
    nuvem(img, 282, 58, 24, 8)
    nuvem(img, 132, 74, 18, 6)
    morro(img, 150, 18, 2.2, 0.6, FUNDO)
    morro(img, 168, 34, 1.0, 0.25, GRAMA, sulcos=True, flores=90)
    img.save(saida, optimize=True)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'colina-pixel.png')
