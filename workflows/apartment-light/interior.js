// Illustrative interior. Direct-light visibility is geometric. Indirect light,
// materials, outdoor view, night exposure and tone mapping are approximations.
const fragmentSource = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 res,tablePos;
uniform vec3 sun,moon;
uniform float phase, shift, pan;
uniform int camera, timber, plaster;
uniform bool blockOn, lampOn, filled;
const float W=${plan.half}, H=${plan.height}, D=${plan.depth};
const float S=${plan.sill}, T=${plan.head}, X=${plan.windowHalf};
const float BAR=${plan.bar}, M=${plan.mullion};
const float FRONT=${plan.gap.toFixed(1)}, TOP=${plan.roof.toFixed(1)}, SPAN=${plan.obstacleHalf.toFixed(1)};
const vec3 up=vec3(0,1,0);
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float day,night;
vec3 skyColor(vec3 v){
  float h=clamp(v.y,0.,1.);
  vec3 c=mix(vec3(.61,.75,.91),vec3(.09,.37,.78),sqrt(h));
  vec3 sunset=mix(vec3(1.,.58,.3),vec3(.26,.35,.67),sqrt(h)*1.7);
  c=mix(max(sunset,vec3(.16)),c,smoothstep(-.06,.32,sun.y));
  c=mix(vec3(.013,.027,.065)+vec3(.052,.061,.083)*exp(-h*5.),c*1.9,day);
  float sunDot=max(dot(sun,v),0.), moonDot=max(dot(moon,v),0.);
  c+=day*vec3(1.,.77,.5)*(pow(sunDot,24.)+.8*pow(sunDot,250.));
  c+=night*phase*vec3(.48,.62,1.)*(.24*pow(moonDot,150.)+2.*smoothstep(.999979,.999995,moonDot));
  return c;
}
vec3 exterior(vec3 p,vec3 v){
  vec3 c=skyColor(v);
  vec2 q=p.xy-v.xy*(FRONT+p.z)/v.z;
  if(blockOn&&abs(q.x)<SPAN&&q.y<TOP){
    vec2 idx=vec2(q.x/3.5,(TOP-q.y)/2.9);
    vec2 f=fract(idx);float r=hash(floor(idx));
    c=mix(vec3(.068,.088,.12),vec3(.73,.69,.6),day);
    if(f.x<.027||f.y<.07)c*=.59;
    if(abs(f.x-.5)<.36&&abs(f.y-.51)<.32){
      c=mix(vec3(.026,.043,.093),vec3(.24,.36,.45),day)*(.67+.7*r);
      if(r>.56)c+=night*vec3(.93,.55,.24)*r;
      if(abs(f.x-.5)<.009||abs(f.y-.36)<.013)c*=.43;
    }
    return c;
  }
  vec2 a=p.xy-v.xy*(100.+p.z)/v.z;
  float hills=3.+12.*noise(vec2(a.x*.023,5.))+1.7*noise(vec2(a.x*.23,7.))+.52*noise(vec2(a.x*2.5,8.));
  if(a.y<hills)c=mix(vec3(.026,.049,.084),vec3(.43,.586,.68),day);
  for(int i=0;i<3;i++){
    float k=float(i);
    vec2 b=a*vec2(.055,.065)+vec2(7.23*k,.4*k);
    float level=hash(vec2(floor(b.x),6.+k))*2.-.38-.62*k;
    if(b.y<level&&fract(b.x)<.69){
      vec2 t=vec2(b.x*7.,b.y*5.);
      float r=hash(floor(t)+k);
      c=mix(vec3(.024,.036,.068),mix(vec3(.38,.468,.54),vec3(.93,.91,.82),fract(b.x)>.16?.7:.13),day)*(1.-.093*k);
      c*=.94+.06*hash(vec2(floor(t.x),.11));
      if(fract(t.x)<.64&&fract(t.y)<.48&&level-b.y>.1){
        c*=vec3(.453,.565,.62)+.29*r;
        if(fract(t.x)<.09||fract(t.y)<.078)c*=.72;
        if(r>.72)c+=vec3(.91,.5,.17)*r*night;
      }
    }
  }
  for(int i=0;i<3;i++){
    vec2 t=a*(.96+float(i)*.18)+vec2(7.8*float(i),3.*float(i));
    float f=noise(t*.38)+.66*noise(t*1.1)+.35*noise(t*3.9);
    float crown=-17.-6.*float(i)-6.*noise(vec2(t.x*.1,2.5))+3.8*f;
    if(t.y<crown){
      vec3 leaves=(vec3(.042,.11,.046)+f*vec3(.129,.174,.049))*(.84+.16*sin(t.x*.81)+.09*sin(t.y*1.42));
      c=mix(vec3(.011,.021,.034),leaves+.14/(float(i)+1.),day);
    }
  }
  return c;
}
// Primary ray / box intersections. A small normal bevel catches the highlights.
vec3 O,V,I,N;
float best,ident;
void box(vec3 lo,vec3 hi,float id,float rad){
  vec3 a=(lo-O)*I,b=(hi-O)*I, near=min(a,b),far=max(a,b);
  float u=max(near.x,max(near.y,near.z));
  float end=min(far.x,min(far.y,far.z));
  if(u<=0.0001||u>=best||u>end)return;
  vec3 p=O+V*u;
  rad=max(.00001,min(rad,.499*min(hi.x-lo.x,min(hi.y-lo.y,hi.z-lo.z))));
  vec3 q=p-clamp(p,lo+rad,hi-rad);
  if(rad>.015){
    for(int k=0;k<10;k++){
      float dist=length(q)-rad;
      if(dist<.0004)break;
      u+=dist;
      if(u>end||u>=best)return;
      p=O+V*u;q=p-clamp(p,lo+rad,hi-rad);
    }
    if(length(q)>rad+.001)return;
  }
  N=normalize(q);best=u;ident=id;
}
void sphere(vec3 center,vec3 radii,float id){
  vec3 o=(O-center)/radii,d=V/radii;
  float a=dot(d,d),b=dot(o,d),disc=b*b-a*(dot(o,o)-1.);
  if(disc<0.)return;
  float u=(-b-sqrt(disc))/a;
  if(u<=.0001||u>=best)return;
  best=u;ident=id;N=normalize((o+u*d)/radii);
}
void scene(){
  best=100.;ident=0.;
  box(vec3(-W,-.14,0),vec3(W,0,D),1.,.001);
  box(vec3(-W-.13,0,0),vec3(-W,H,D),2.,.001);
  box(vec3(W,0,0),vec3(W+.13,H,D),2.,.001);
  box(vec3(-W,0,D),vec3(W,H,D+.1),2.,.001);
  if(camera!=2)box(vec3(-W,H,0),vec3(W,H+.14,D),3.,.001);
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    float x=s*(W-.011);
    box(vec3(x-.011,0,0),vec3(x+.011,.085,D),4.,.004);
    float k=s*(X+W)*.5;
    box(vec3(k-(W-X)*.5,0,-.12),vec3(k+(W-X)*.5,H,0),2.,.004);
    x=s*(X+.032);
    box(vec3(x-.032,S-.04,-.055),vec3(x+.032,T+.04,.045),5.,.003);
    x=s*M;
    box(vec3(x-BAR,S,-.001),vec3(x+BAR,T,.001),5.,.0006);
    x=s*(X+.315);
    box(vec3(x-.262,.018,.078),vec3(x+.262,H,.224),6.,.03);
  }
  box(vec3(-X,0,-.1),vec3(X,S,0),2.,.003);
  box(vec3(-X,T,-.1),vec3(X,H,0),2.,.003);
  box(vec3(-X-.065,S-.058,-.005),vec3(X+.065,S,.07),5.,.005);
  box(vec3(-X-.065,T,-.005),vec3(X+.065,T+.057,.07),5.,.005);
  box(vec3(-X-.12,.113,0),vec3(X+.12,S-.055,.12),4.,.008);
  if(!filled)return;
  // The sofa slides along the west wall of the base layout.
  float z=shift;
  box(vec3(1.735,.068,z+.05),vec3(2.64,.205,z+2.75),8.,.01);
  box(vec3(1.68,.157,z),vec3(2.697,.33,z+2.8),9.,.043);
  box(vec3(2.473,.32,z),vec3(2.697,.846,z+2.8),9.,.067);
  for(int i=0;i<3;i++){
    float j=z+.194+.807*float(i);
    box(vec3(1.677,.339,j),vec3(2.45,.485,j+.796),10.,.058);
    box(vec3(2.268,.49,j),vec3(2.47,.902,j+.796),10.,.091);
  }
  for(int i=0;i<2;i++){
    float j=z+float(i)*2.62;
    box(vec3(1.68,.315,j),vec3(2.56,.66,j+.18),9.,.05);
    j=z+.24+float(i)*1.89;
    box(vec3(2.006,.483,j),vec3(2.294,.864,j+.433),i==0?11.:12.,.13);
  }
  box(vec3(-.64,0,1.24),vec3(2.05,.015,4.02),13.,.005);
  vec3 offset=vec3(tablePos.x,0.,tablePos.y);
  O-=offset;
  box(vec3(.045,.305,1.99),vec3(1.052,.38,3.34),7.,.025);
  for(int i=0;i<2;i++){
    float j=2.12+float(i)*.98;
    box(vec3(.185,.015,j),vec3(.912,.305,j+.136),8.,.007);
  }
  box(vec3(.366,.38,2.3),vec3(.777,.42,2.63),12.,.005);
  box(vec3(.392,.42,2.32),vec3(.743,.456,2.66),4.,.004);
  box(vec3(.401,.456,2.33),vec3(.732,.462,2.67),11.,.002);
  sphere(vec3(.62,.478,2.99),vec3(.132,.13,.132),16.);
  sphere(vec3(.62,.59,2.99),vec3(.058,.096,.058),16.);
  sphere(vec3(.62,.678,2.99),vec3(.049,.015,.049),16.);
  sphere(vec3(.62,.688,2.99),vec3(.032,.007,.032),5.);
  O+=offset;
  box(vec3(-2.75,0,.97),vec3(-2.33,.43,4.08),7.,.009);
  box(vec3(-2.75,.43,.95),vec3(-2.31,.47,4.1),8.,.006);
  box(vec3(-2.794,.715,1.39),vec3(-2.738,1.926,3.53),5.,.01);
  box(vec3(-2.737,.735,1.41),vec3(-2.732,1.906,3.51),14.,.002);
  box(vec3(2.733,1.093,1.67),vec3(2.79,2.086,3.34),8.,.008);
  box(vec3(2.725,1.119,1.696),vec3(2.734,2.06,3.314),15.,.003);
}
bool cuts(vec3 a,vec3 inv,vec3 lo,vec3 hi){
  vec3 f=(lo-a)*inv,g=(hi-a)*inv,h=min(f,g),k=max(f,g);
  return max(.001,max(h.x,max(h.y,h.z)))<min(k.x,min(k.y,k.z));
}
bool ballShadow(vec3 a,vec3 v,vec3 c,float r){
  vec3 d=c-a;
  float t=dot(d,v);
  return t>.001&&dot(d,d)-t*t<r*r;
}
float direct(vec3 p,vec3 v){
  if(v.z>=-.0001||v.y<=0.||p.z<=0.)return 0.;
  vec3 q=p-v*(p.z/v.z);
  float edge=min(min(X-abs(q.x),min(q.y-S,T-q.y)),abs(abs(q.x)-M)-BAR);
  float r=.003+.00465*length(q-p);
  float w=smoothstep(-r,r,edge);
  if(blockOn){
    vec3 e=q-v*(FRONT/v.z);
    w*=smoothstep(-.11,.11,max(e.y-TOP,abs(e.x)-SPAN));
  }
  if(w<=.001||!filled)return w;
  vec3 inv=1./(v+vec3(.000001));
  vec3 local=p-vec3(tablePos.x,0,tablePos.y);
  if(cuts(p,inv,vec3(1.68,.15,shift),vec3(2.69,.484,shift+2.8))
    ||cuts(p,inv,vec3(2.27,.48,shift),vec3(2.69,.9,shift+2.8))
    ||cuts(local,inv,vec3(.045,.305,1.99),vec3(1.052,.38,3.34))
    ||cuts(local,inv,vec3(.185,.015,2.12),vec3(.912,.305,2.256))
    ||cuts(local,inv,vec3(.185,.015,3.10),vec3(.912,.305,3.236))
    ||cuts(local,inv,vec3(.366,.38,2.3),vec3(.777,.456,2.66))
    ||ballShadow(local,v,vec3(.62,.478,2.99),.131)
    ||ballShadow(local,v,vec3(.62,.611,2.99),.056)
    ||cuts(p,inv,vec3(-2.75,0,.97),vec3(-2.33,.47,4.08)))return 0.;
  return w;
}
float aoBox(vec2 p,vec2 lo,vec2 hi,float fade){
  return exp(-length(max(max(lo-p,p-hi),0.))/fade);
}
vec3 wood(vec2 p,bool dark){
  float row=floor(p.x/.168);
  vec2 u=vec2(p.x/.168,p.y/1.69+hash(vec2(7.,row)));
  float k=hash(floor(u));
  vec2 e=min(fract(u),1.-fract(u));
  float seam=smoothstep(0.,.0017,min(e.x*.168,e.y*1.69));
  vec2 v=vec2(p.x*48.+11.*k,p.y*1.1);
  v.x+=noise(v*.42)*1.25;
  float f=noise(v)+.43*noise(v*vec2(3.8,1.5))+.15*sin(v.x*7.);
  return (dark?vec3(.242,.112,.052):vec3(.603,.404,.227))*(.68+.24*k+.245*f)*(.68+.32*seam);
}
vec3 material(vec3 p){
  if(ident==1.){
    if(timber!=2)return wood(p.xz,timber==1);
    vec2 f=abs(fract(p.xz/.8)-.5);
    return vec3(.596,.558,.515)*(.94+.06*noise(p.xz*14.))*(1.-.31*smoothstep(.496,.5,max(f.x,f.y)));
  }
  if(ident==2.)return plaster==0?vec3(.85,.807,.74):plaster==1?vec3(.345,.454,.369):vec3(.52,.45,.392);
  if(ident==3.||ident==4.)return vec3(.88,.852,.793);
  if(ident==5.)return vec3(.052,.057,.059);
  if(ident==6.)return vec3(.937,.895,.83)*(.7+.145*cos(p.x*52.+p.y*.64)+.055*cos(p.x*110.));
  if(ident==7.)return wood(p.xz-(p.x> -2.30?tablePos:vec2(0.))+p.y*.1,true);
  if(ident==8.)return vec3(.14,.073,.039);
  if(ident==9.)return vec3(.579,.49,.389);
  if(ident==10.)return vec3(.77,.672,.558);
  if(ident==11.)return vec3(.171,.27,.238);
  if(ident==12.)return vec3(.54,.199,.089);
  if(ident==13.){
    vec2 e=min(p.xz-vec2(-.64,1.24),vec2(2.05,4.02)-p.xz);
    float d=min(e.x,e.y);
    return vec3(.66,.578,.475)*(.89+.105*sin(360.*p.x)*sin(320.*p.z))*(abs(d-.109)<.012||abs(d-.144)<.004?.49:1.);
  }
  if(ident==14.)return vec3(.021,.028,.032)+.08*(1.-smoothstep(1.,2.,p.z));
  if(ident==16.)return vec3(.61,.665,.52);
  if(ident==15.){
    vec2 q=p.zy-vec2(2.505,1.59);
    if(abs(q.x)>.728||abs(q.y)>.39)return vec3(.94,.896,.8);
    if(q.y<-.186+.096*sin(q.x*4.5+.5))return vec3(.091,.2,.168);
    if(q.y<.041+.101*sin(q.x*5.2-1.))return vec3(.403,.502,.418);
    if(length(q-vec2(-.25,.116))<.163)return vec3(.761,.271,.13);
    return vec3(.89,.758,.56);
  }
  return vec3(.8);
}
vec3 render(vec2 uv){
  float aspect=res.x/res.y;
  vec2 a=(uv*2.-1.)*vec2(aspect,1.);
  if(camera==2){
    O=vec3(a.x*2.88,3.8,2.6+a.y*2.88);
    V=vec3(.000001,-1.,.000001);
    if(abs(O.x)>W+.08||O.z<-.06||O.z>D+.08)return vec3(.172,.207,.197);
  }else{
    O=camera==0?vec3(-1.445,1.52,4.968):vec3(1.404,1.29,4.755);
    float yaw=(camera==0?.405:-.488)+pan;
    vec3 f=normalize(vec3(sin(yaw),camera==0?-.185:-.154,-cos(yaw)));
    vec3 right=normalize(cross(f,up));
    V=normalize(f+(.945/max(aspect,1.35))*(a.x*right+a.y*cross(right,f)));
  }
  I=1./(V+vec3(1e-8));
  scene();
  if(ident==0.)return exterior(O,V);
  vec3 p=O+V*best;
  vec3 albedo=material(p);
  float grain=hash(floor(uv*res));
  if(ident>=9.&&ident<=13.)albedo*=.91+.18*grain;
  float occ=1.-.25*exp(-7.*p.z);
  if(ident==1.||ident==13.){
    occ*=1.-.33*exp(-8.*(W-abs(p.x)));
    if(filled){
      occ*=1.-.81*aoBox(p.xz,vec2(1.765,shift+.07),vec2(2.67,shift+2.73),.126);
      occ*=1.-.49*aoBox(p.xz-tablePos,vec2(.138,2.1),vec2(.97,3.22),.158);
      occ*=1.-.72*aoBox(p.xz,vec2(-2.77,.98),vec2(-2.36,4.08),.11);
    }
  }
  if(ident==2.){
    occ*=1.-.32*exp(-p.y*9.)-.25*exp((p.y-H)*7.);
    if(filled&&p.x>2.77)occ*=1.-.55*aoBox(p.zy,vec2(shift,.1),vec2(shift+2.8,.85),.18);
  }
  if(ident>=9.&&ident<=12.)occ*=.66+.34*smoothstep(.26,.68,p.y);
  if(ident==10.){
    float seam=abs(fract((p.z-shift-.194)/.807)-.5);
    occ*=1.-.27*smoothstep(.42,.5,seam);
    occ*=1.-.29*exp(-20.*abs(p.y-.496))*smoothstep(2.12,2.31,p.x);
  }
  if(ident==7.&&p.y>.37){
    vec2 t=p.xz-tablePos;
    occ*=1.-.68*aoBox(t,vec2(.36,2.30),vec2(.78,2.63),.037);
    occ*=1.-.65*exp(-length(t-vec2(.62,2.99))*14.);
  }
  vec3 toWindow=vec3(0,1.45,-.82)-p;
  float skyFactor=(.29+.83*max(dot(N,normalize(toWindow)),0.))/(1.+.135*dot(toWindow,toWindow));
  if(ident==6.)skyFactor+=.17;
  vec3 bounced=vec3(.27,.232,.192);
  vec3 ambient=(bounced+skyFactor*vec3(.93,1.09,1.33))*(blockOn?.67:1.)*(.35+.65*sqrt(max(0.,sun.y)));
  vec3 light=mix(vec3(.015,.026,.061)*(.63+skyFactor),ambient,day);
  if(lampOn){
    vec3 l=vec3(.02,2.35,2.56)-p;
    light+=vec3(1.,.69,.382)*(.42+max(dot(N,normalize(l)),0.)*2.8/(1.+dot(l,l)*.63));
    if(ident==3.&&abs(p.x)<.52&&abs(p.z-2.56)<.34)light+=vec3(6.,5.,3.9);
  }else if(ident==3.&&abs(p.x)<.52&&abs(p.z-2.56)<.34)light*=1.18;
  light*=occ;
  float s=direct(p+.002*N,sun)*max(0.,dot(N,sun));
  float m=direct(p+.002*N,moon)*max(0.,dot(N,moon));
  light+=s*mix(vec3(4.,1.63,.51),vec3(4.6,4.08,3.29),smoothstep(.045,.54,sun.y))*smoothstep(0.,.18,sun.y);
  light+=m*vec3(.115,.19,.323)*phase*phase*night*(lampOn?.08:1.);
  vec3 result=light*albedo;
  if(ident==1.||ident==14.||ident==7.){
    vec3 v=reflect(V,N);
    vec3 q=p-v*p.z/min(v.z,-.0001);
    float k=(1.-smoothstep(X-.1,X+.45,abs(q.x)))*smoothstep(S-.32,S+.15,q.y)*(1.-smoothstep(T-.14,T+.56,q.y));
    if(v.z<0.)result+=k*(.027+.19*pow(1.-max(dot(-V,N),0.),4.))*(.16+day)*vec3(.88,.924,1.);
  }
  if(ident==15.)result*=.98+.04*grain;
  return result;
}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  day=smoothstep(-.135,.102,sun.y);night=1.-day;
  vec3 c=render(uv)*(1.-.21*dot(uv-.5,uv-.5));
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  color=vec4(pow(clamp(c,0.,1.),vec3(.454545)),1.);
}`;
