// Fotografa o relevo de papel: câmera em perspectiva, luz principal larga (sombra macia), luz do ambiente com oclusão
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}v3;
static int W,H; static float *Z,*C; static uint8_t *ID; static float cel; // metros por célula
static inline float hz(float x,float y){int i=(int)x,j=(int)y; if(i<0||j<0||i>=W||j>=H)return 0; return Z[(size_t)j*W+i];}
static inline uint32_t hs(uint32_t x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;}
static inline float rnd(uint32_t*s){*s=*s*1664525u+1013904223u; return (hs(*s)>>8)*(1.f/16777216.f);}
static float vn(float x,float y,uint32_t k){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
#define R(a,b) ((hs((uint32_t)(a)*73856093u^(uint32_t)(b)*19349663u^k)&0xffff)/65535.f)
 return (R(i,j)*(1-u)+R(i+1,j)*u)*(1-v)+(R(i,j+1)*(1-u)+R(i+1,j+1)*u)*v;}
static float lin(float c){return c<=.04045f?c/12.92f:powf((c+.055f)/1.055f,2.4f);}
static float srg(float c){c=c<0?0:c;return c<=.0031308f?c*12.92f:1.055f*powf(c,1/2.4f)-.055f;}
static float zmax;
static int livre(v3 p,v3 d,float maxd){ // p em células (x,y) e metros (z); d unitário em metros
  float hl=sqrtf(d.x*d.x+d.y*d.y); if(hl<1e-4)return 1; float sx=d.x/hl,sy=d.y/hl,sz=d.z/hl*cel; // passo de 1 célula
  float t=.8f,step=1.f; float lim=maxd/cel; while(t<lim){float z=p.z+sz*t; if(z>zmax)return 1; if(hz(p.x+sx*t,p.y+sy*t)>z)return 0; t+=step; if(t>24)step=1.6f;} return 1;}
int main(int n,char**a){
  // papel W H esc OW OH pitch fov distKm cxKm cyKm ss out
  W=atoi(a[1]);H=atoi(a[2]);cel=1000.f/atof(a[3]);int OW=atoi(a[4]),OH=atoi(a[5]);float pit=atof(a[6])*M_PI/180,fov=atof(a[7])*M_PI/180,dist=atof(a[8])*1000,cx=atof(a[9]),cy=atof(a[10]);int ss=atoi(a[11]);float az=n>13?atof(a[13]):0;
  size_t N=(size_t)W*H; Z=malloc(N*4);C=malloc(N*12);ID=malloc(N); FILE*f;
  f=fopen("H.bin","rb");fread(Z,4,N,f);fclose(f);f=fopen("A.bin","rb");fread(C,12,N,f);fclose(f);f=fopen("ID.bin","rb");fread(ID,1,N,f);fclose(f);
  zmax=0;for(size_t i=0;i<N;i++)if(Z[i]>zmax)zmax=Z[i]; zmax+=1;
  // câmera olha para (cx,cy) do mapa, do sul para o norte (y do mapa cresce para o sul)
  float ca=cosf(az*M_PI/180),sa=sinf(az*M_PI/180);
  v3 fw={-sa*cosf(pit),-ca*cosf(pit),-sinf(pit)}, rt={ca,-sa,0}, up={-sa*sinf(pit),-ca*sinf(pit),cosf(pit)};
  v3 eye={cx*cel-fw.x*dist,cy*cel-fw.y*dist,-fw.z*dist};
  float el=46*M_PI/180, azl=218*M_PI/180; // luz do alto, à esquerda
  v3 L={cosf(azl)*cosf(el),sinf(azl)*cosf(el),sinf(el)}; // x para leste, y para sul
  v3 t1={-sinf(azl),cosf(azl),0}, t2={-cosf(azl)*sinf(el),-sinf(azl)*sinf(el),cosf(el)};
  float key[3]={2.62f,2.63f,2.66f}, amb[3]={.64f,.71f,.88f}, leak[3]={.045f,.07f,.14f};
  float *O=calloc((size_t)OW*OH*4,4); float th=tanf(fov/2);
  #pragma omp parallel for schedule(dynamic,8)
  for(int py=0;py<OH;py++)for(int px=0;px<OW;px++){ float acc[4]={0,0,0,0};
   for(int s=0;s<ss*ss;s++){ uint32_t sd=hs(px*7919u+py*104729u*3u+s*31u);
    float u=((px+(s%ss+rnd(&sd))/ss)/OW*2-1)*th*OW/OH, v=(1-(py+(s/ss+rnd(&sd))/ss)/OH*2)*th;
    v3 d={fw.x+rt.x*u+up.x*v,fw.y+rt.y*u+up.y*v,fw.z+rt.z*u+up.z*v}; float dl=sqrtf(d.x*d.x+d.y*d.y+d.z*d.z);d.x/=dl;d.y/=dl;d.z/=dl;
    if(d.z>-.02f)continue; float t=(zmax-eye.z)/d.z; v3 p={(eye.x+d.x*t)/cel,(eye.y+d.y*t)/cel,zmax};
    float hl=sqrtf(d.x*d.x+d.y*d.y); float sx=d.x/hl*.5f,sy=d.y/hl*.5f,sz=d.z/hl*cel*.5f; int wall=0; float h=0;
    // desce até encostar numa folha
    int k=0; h=hz(p.x,p.y); while(p.z>h&&p.z>0&&k<4000){ p.x+=sx;p.y+=sy;p.z+=sz;h=hz(p.x,p.y);k++; }
    if(p.z<0)p.z=0;
    float ph=hz(p.x-sx,p.y-sy); if(h>ph+1&&h-p.z>-sz*1.05f){wall=1;}
    int i=p.x,j=p.y; int fora=(i<1||j<1||i>=W-1||j>=H-1); size_t q=fora?0:(size_t)j*W+i; int id=fora?0:ID[q]; float al[3]={.2f,.25f,.35f};
    v3 nn={0,0,1}; v3 o=p;
    if(id){al[0]=C[q*3];al[1]=C[q*3+1];al[2]=C[q*3+2];}
    // fibra presa à folha, girada por peça
    float an=id*2.399f, X=(p.x*cosf(an)-p.y*sinf(an)),Y=(p.x*sinf(an)+p.y*cosf(an)); uint32_t kk=id*977u;
    float fib=(vn(X*.055f,Y*.055f,kk)-.5f)*.075f+(vn(X*.42f,Y*.42f,kk+1)-.5f)*.07f+(vn(X*1.1f,Y*.16f,kk+2)-.5f)*.055f;
    if(wall){ // lateral cortada: folhas empilhadas
      float dx=hz(p.x-1.5f,p.y)-hz(p.x+1.5f,p.y),dy=hz(p.x,p.y-1.5f)-hz(p.x,p.y+1.5f);float m=sqrtf(dx*dx+dy*dy)+1e-3; nn=(v3){dx/m,dy/m,0};
      float fr=p.z/150.f; fr-=floorf(fr); float ris=fr<.16f?.62f:(fr>.86f?1.12f:.92f); for(int c=0;c<3;c++)al[c]=al[c]*ris*(.86f)+.035f;
      o.x=p.x-sx*2.2f;o.y=p.y-sy*2.2f;
    } else { o.z=h+2; float e=2.2f; 
      float cr1=vn(p.x*.03f+id*3.1f,p.y*.03f,kk+7)-vn(p.x*.03f+id*3.1f+.12f,p.y*.03f,kk+7), cr2=vn(p.x*.03f+id*3.1f,p.y*.03f,kk+7)-vn(p.x*.03f+id*3.1f,p.y*.03f+.12f,kk+7);
      nn=(v3){cr1*.55f,cr2*.55f,1}; float m=sqrtf(nn.x*nn.x+nn.y*nn.y+1);nn.x/=m;nn.y/=m;nn.z/=m;
      if(id){ float hl2=h-hz(p.x+L.x*e*1.4f,p.y+L.y*e*1.4f), hd=h-hz(p.x-L.x*e,p.y-L.y*e);
        if(hl2>60)for(int c=0;c<3;c++)al[c]+=(1-al[c])*.42f; else if(hd>60)for(int c=0;c<3;c++)al[c]*=.86f; }
      if(id)for(int c=0;c<3;c++)al[c]*=1+fib; }
    float vis=0; int ns=9; for(int r=0;r<ns;r++){float a1=6.2832f*(r+rnd(&sd))/ns, rr=.085f*sqrtf((((r*4)%ns)+rnd(&sd))/ns); float c1=cosf(a1)*rr,s1=sinf(a1)*rr;
      v3 l={L.x+t1.x*c1+t2.x*s1,L.y+t1.y*c1+t2.y*s1,L.z+t1.z*c1+t2.z*s1}; vis+=livre(o,l,4200);} vis/=ns;
    float ao=0; int na=9; for(int r=0;r<na;r++){float a1=6.2832f*(r+rnd(&sd))/na, r2=(((r*2)%na)+rnd(&sd))/na, rr=sqrtf(r2); v3 l={cosf(a1)*rr,sinf(a1)*rr,sqrtf(1-r2)};
      if(wall){float dt=l.x*nn.x+l.y*nn.y; if(dt<0){l.x-=2*dt*nn.x;l.y-=2*dt*nn.y;}} ao+=livre(o,l,2600);} ao/=na;
    float nl=nn.x*L.x+nn.y*L.y+nn.z*L.z; float fr=(nl+.3f)/1.3f; if(fr<0)fr=0;
    if(!id){ // mesa transparente: guarda só a sombra
      float so=1-(.30f*ao+.70f*vis); float aa=so*.62f; acc[3]+=aa; acc[0]+=.012f*aa;acc[1]+=.017f*aa;acc[2]+=.035f*aa; continue; }
    for(int c=0;c<3;c++){ float ir=fr*key[c]*(leak[c]+(1-leak[c])*vis)*.36f+amb[c]*(.25f+.75f*ao)*.36f; acc[c]+=lin(al[c]>1?1:al[c])*ir; } acc[3]+=1;
   } for(int c=0;c<4;c++)O[((size_t)py*OW+px)*4+c]=acc[c]/(ss*ss); }
  f=fopen(a[12],"wb"); uint8_t*B=malloc((size_t)OW*OH*4); for(size_t i=0;i<(size_t)OW*OH;i++){float al=O[i*4+3];for(int c=0;c<3;c++){float x=al>1e-4?O[i*4+c]/al:0; x=x>.72f?.72f+.28f*(1-expf(-(x-.72f)/.28f)):x; x=srg(x);B[i*4+c]=(uint8_t)(fminf(1,x)*255+.5f);}B[i*4+3]=(uint8_t)(fminf(1,al)*255+.5f);} fwrite(B,1,(size_t)OW*OH*4,f);fclose(f);return 0;}
