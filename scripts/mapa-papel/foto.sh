#!/usr/bin/env bash
# Mapa de São Paulo em papel recortado (topo da home do portal). Desenho segundo a skill papercraft: folhas com
# espessura, papel fosco, uma luz de lado, sombra macia e fibra discreta. O fundo sai transparente, só com a sombra.
#   pip install shapely cairocffi scipy pillow
#   gcc -O3 -march=native -ffast-math -fopenmp papel.c -o papel -lm
#   CAMADAS_SP=CAMINHO/bairros-sp/dados/camadas python3 camadas.py
#   bash foto.sh 1400 1500 45 24 158 1440 2350 4 grande.png -12    (a imagem do site; depois recorte e salve em WebP)
# foto.sh OW OH pitch fov dist cx cy ss saida az
read W H E <<< $(python3 -c "import json;m=json.load(open('meta.json'));print(m['W'],m['H'],m['ESC']*1000)")
./papel $W $H $E $1 $2 $3 $4 $5 $6 $7 $8 o.raw ${10:-0} && python3 - $1 $2 $9 <<'P'
import sys,numpy as np
from PIL import Image
w,h,o=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
im=Image.frombytes('RGBA',(w,h),open('o.raw','rb').read()); im.save(o)
bg=Image.new('RGBA',(w,h)); 
a=np.linspace(0,1,h)[:,None,None]; s=np.array([[[46,56,76,255]]]); e=np.array([[[94,109,136,255]]]); g=(s+(e-s)*a).repeat(w,1).astype(np.uint8)
Image.alpha_composite(Image.fromarray(g,'RGBA'),im).convert('RGB').save(o.replace('.png','-fundo.jpg'),quality=88)
P
