# Limites da cidade, dos distritos e das represas, em metros (UTM 23S).
# Os rios saem das divisas entre distritos, que seguem o leito do Tietê, do Pinheiros e do Tamanduateí.
# Dados: GeoSampa, CC BY-SA 4.0, na cópia de github.com/vmvaz1935/bairros-sp (pasta dados/camadas).
import warnings; warnings.filterwarnings('ignore')
import os
import json,math,re,sys
from shapely.geometry import shape,LineString,MultiLineString,Polygon,MultiPolygon,Point
from shapely.ops import unary_union,linemerge,transform
AQUI=os.path.dirname(os.path.abspath(__file__))
B=os.environ.get('CAMADAS_SP',os.path.join(AQUI,'../../../bairros-sp/dados/camadas'))+'/'
src=open(os.path.join(AQUI,'../gerar-mapas.py'),encoding='utf-8').read()
i=src.index('def latlng_utm'); j=src.index('def dp('); exec(src[i:j])
def proj(g): return transform(lambda x,y,z=None:(lambda r:([a for a,b in r],[b for a,b in r]))([latlng_utm(b,a) for a,b in zip(x,y)]) if hasattr(x,'__len__') else latlng_utm(y,x),g)
D={}
for f in json.load(open(B+'distritos.geojson'))['features']: D[f['properties']['nome']]=proj(shape(f['geometry'])).buffer(0)
REP=unary_union([proj(shape(f['geometry'])).buffer(0) for f in json.load(open(B+'represas.geojson'))['features']])
CID=unary_union([d.buffer(8) for d in D.values()]).buffer(-8)
def junta(As,Bs,tol=14):
    out=[]
    a=unary_union([D[x] for x in As]); b=unary_union([D[x] for x in Bs])
    return a.boundary.intersection(b.buffer(tol))
