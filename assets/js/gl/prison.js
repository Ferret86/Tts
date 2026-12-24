// Rain, sodium lamps and a searchlight that is looking for you.
export default `
const vec2 LAMP=vec2(.10,.232);
float flash(){ return strike(6.5,.5)*(1.-win()); }
float sweep(){ return mix(.95*sin(T*.21)+.35*sin(T*.53+1.),.22*sin(T*1.3)-.1,uDanger*.75); }
float beam(vec2 u,out float dist){ vec2 v=u-LAMP; dist=length(v);
  float a=atan(v.x,-v.y)-sweep(); a=mod(a+PI,2.*PI)-PI;
  float e=smoothstep(.17,.05,abs(a))+.35*smoothstep(.4,.0,abs(a));
  return e*smoothstep(.01,.06,dist)/(1.+dist*dist*3.6); }
vec3 sky(vec2 u){
  float cl=fbm(vec2(u.x*1.5+T*.012,u.y*3.4-T*.005)); float up=max(u.y+.08,0.);
  vec3 c=mix(vec3(.050,.070,.115),vec3(.010,.016,.034),smoothstep(-.05,.6,u.y));
  c+=vec3(.07,.085,.12)*smoothstep(.38,.9,cl)*(.4+.6*smoothstep(.6,.0,u.y));
  c+=vec3(.42,.19,.07)*exp(-up*8.5)*.34;
  c+=vec3(.55,.66,1.)*flash()*(.12+cl*cl*1.6);
  vec3 dawn=mix(vec3(1.05,.50,.22),vec3(.16,.26,.44),smoothstep(-.08,.42,u.y)); dawn+=vec3(.6,.28,.1)*smoothstep(.45,.8,cl)*smoothstep(.5,.0,u.y);
  float a2=atan(u.x+.62,u.y+.2)-(.35*sin(T*.17)); c+=vec3(.20,.25,.33)*smoothstep(.05,.0,abs(a2))*smoothstep(-.1,.0,u.y)*exp(-up*2.)*.5*(1.-win());
  return mix(c,dawn,win()*.95); }
vec3 block(vec2 u,vec3 c,float bright){
  float top=.105+.05*step(abs(u.x+.34),.26)+.026*step(abs(u.x-.42),.16);
  float d=max(abs(u.x+.02)-.86,max(u.y-top,-.2-u.y)); float m=cov(d);
  if(m>0.){ vec3 w=vec3(.026,.031,.043)*(1.+.5*n2(u*vec2(60.,9.)));
    vec2 g=vec2(u.x/.034,(u.y+.004)/.044),id=floor(g),f=fract(g)-.5;
    float lit=step(.63,h21(id+3.)),fl=.75+.25*step(.12,n1(T*9.+h21(id)*90.));
    float pane=smoothstep(.03,.0,box(f,vec2(.22,.27)));
    float bars=smoothstep(.02,.05,abs(fract(f.x*7.+.5)-.5)*.14);
    float ok=step(.012,top-u.y)*step(-.07,u.y);
    w+=pane*bars*ok*(lit*fl*vec3(1.25,.72,.27)*(.45+.8*h21(id+9.))+(1.-lit)*vec3(.03,.045,.07));
    w+=vec3(.05,.06,.085)*smoothstep(.006,.0,abs(u.y-top+.004));
    w+=vec3(.5,.6,.95)*flash()*.10;
    float al=.5+.5*sin(T*7.); w+=vec3(1.,.05,.02)*uDanger*al*exp(-length((u-vec2(-.34,top))*vec2(1.,1.6))*7.)*.55;
    c=mix(c,w,m); }
  float al=.5+.5*sin(T*7.); c+=vec3(1.5,.08,.03)*exp(-length(u-vec2(-.34,.162))*mix(70.,22.,uDanger))*(.35+uDanger*2.*al);
  return c; }
vec3 wall(vec2 u,vec3 c){
  float d=max(u.y+.055,-.175-u.y); float m=cov(d);
  float lx=(fract(u.x/.44+.5)-.5)*.44; 
  float gl=exp(-length(vec2(lx,(u.y+.005)*1.1))*9.);
  if(m>0.){ float s=smoothstep(.004,.0,abs(fract(u.x/.11)-.5)*.11-.0535+.052);
    vec3 w=vec3(.044,.048,.058)*(.65+.55*n2(u*vec2(22.,55.))); w*=.55+.45*smoothstep(.0,.004,abs(fract(u.x/.11)*.11-.002));
    w+=vec3(1.,.52,.18)*gl*.42*(.5+n2(u*vec2(40.,120.))); c=mix(c,w,m); }
  float r=.0175, x=u.x+.003*sin(T); vec2 q=vec2(mod(x,.019)-.0095,u.y+.040);
  float wire=min(abs(length(q)-r),min(abs(length(q-vec2(.019,0.))-r),abs(length(q+vec2(.019,0.))-r)))-.0007;
  c=mix(c,vec3(.10,.115,.14)+vec3(1.,.55,.2)*gl*.8+vec3(.5,.6,.9)*flash()*.5,cov(wire)*.9);
  float post=min(box(vec2(lx,u.y+.02),vec2(.0022,.045)),box(vec2(lx-.008,u.y-.024),vec2(.011,.0022)));
  c=mix(c,vec3(.02),cov(post)); c+=vec3(1.5,.82,.32)*exp(-length(vec2(lx-.016,u.y-.021))*110.)*1.6+vec3(1.,.50,.17)*exp(-length(vec2(lx-.016,(u.y-.021)))*15.)*.38;
  return c; }
vec3 tower(vec2 u,vec3 c){ vec2 q=u-vec2(LAMP.x,0.); float ax=abs(q.x);
  float legs=1e3; float k=mix(.074,.046,clamp((q.y+.17)/.36,0.,1.));
  if(q.y<.19&&q.y>-.19){ legs=abs(ax-k)-.0058; float cell=.09,yy=mod(q.y+.17,cell)/cell; float x1=mix(-k,k,yy); legs=min(legs,min(abs(q.x-x1),abs(q.x+x1))-.0022); legs=min(legs,abs(mod(q.y+.17,cell)-.001)-.0024+step(k,ax)); }
  float deck=box(q-vec2(0.,.192),vec2(.094,.0055)), cab=box(q-vec2(0.,.236),vec2(.062,.037));
  float roof=max(abs(q.y-.287)-.017,ax-.088+(q.y-.270)*1.7), mast=box(q-vec2(.03,.33),vec2(.0014,.032));
  float rail=min(box(vec2(ax,q.y)-vec2(0.,.216),vec2(.092,.0012)),max(abs(q.y-.204)-.012,abs(mod(ax,.018)-.009)-.0009+step(.092,ax)));
  float d=min(min(min(legs,deck),min(cab,roof)),min(mast,rail));
  vec3 w=vec3(.014,.016,.022)+vec3(.12,.14,.19)*smoothstep(.012,.0,-d)*.35+vec3(.5,.6,.95)*flash()*.06;
  float gls=cov(box(q-vec2(0.,.242),vec2(.054,.020)))*smoothstep(.0,.0025,abs(mod(q.x+.054,.027)-.0135)-.0008+.0016);
  w=mix(w,vec3(1.35,.83,.36)*(.55+.45*smoothstep(.27,.22,q.y)),gls*.85);
  float man=min(length(q-vec2(.018,.245))-.0075,box(q-vec2(.018,.229),vec2(.0085,.011))); w=mix(w,vec3(.02),cov(man));
  c=mix(c,w,cov(d)); c+=vec3(1.4,.1,.05)*exp(-length(q-vec2(.03,.363))*150.)*(.5+.5*sin(T*3.)); return c; }
vec3 world(vec2 u){ vec3 c=sky(u);
  float m1=-.02+.21*ridge(u.x*1.4,3.)-.03; c=mix(c,mix(vec3(.020,.028,.048),vec3(.35,.21,.17),win()*.8),cov(u.y-m1));
  c=block(u,c,1.); float ds; float b=beam(u,ds)*(1.-win()*.8);
  float haze=.55+.8*fbm3(u*vec2(5.,7.)+vec2(T*.12,T*.3));
  c+=vec3(.62,.76,1.)*b*haze*.38;
  c=wall(u,c); c=tower(u,c);
  c+=vec3(.75,.87,1.1)*b*haze*.62+vec3(1.4,1.6,1.9)*exp(-ds*42.)*(1.-win()*.7);
  return c; }
float rain(vec2 u){ float r=0.; for(int i=0;i<4;i++){ float f=float(i),s=26.+f*22.; vec2 p=u; p.x+=p.y*(.12+.02*f); p*=vec2(s,1.7+f*.75);
  float id=floor(p.x); p.y+=T*(3.6+f*.5)*(1.+.3*h11(id+f*17.))+h11(id*1.7+f*91.)*20.; float y=fract(p.y),on=step(.52,h21(vec2(id,floor(p.y)+f*13.)));
  r+=on*smoothstep(.42,.0,abs(fract(p.x)-.5))*smoothstep(.55,1.,y)*smoothstep(1.,.98,y)*(1.-f*.16); } return r; }
void main(){ vec2 u=view(); float z=mix(1.18,.74,smoothstep(0.,1.,uProg)); vec2 par=uPointer*vec2(.02,.01);
  u=u/z+vec2(.02,.015)+par; u.y+=uProg*.02;
  float g=-.165; vec3 c;
  if(u.y<g){ float dp=(g-u.y); vec2 r=vec2(u.x,2.*g-u.y+.0);
    float rp=n2(vec2(u.x*20./(1.+dp*4.),u.y*150.+T*2.4))-.5, big=fbm3(vec2(u.x*3.2,u.y*12.));
    r.x+=rp*.012*(1.+dp*3.); r.y+=rp*.075*(.35+dp*3.);
    float pud=smoothstep(.36,.62,big); vec3 rf=world(r);
    c=mix(vec3(.016,.019,.026)*(.6+.8*n2(u*vec2(90.,260.))),rf*.72,mix(.20,.80,pud)); 
    vec2 v=u-LAMP; float hit=LAMP.x+tan(clamp(sweep(),-1.2,1.2))*(LAMP.y-u.y); 
    c+=vec3(.62,.74,.95)*exp(-pow((u.x-hit)/.13,2.))*exp(-pow((dp-.075)/.07,2.))*.55*(1.-win()*.8);
    vec2 sp=vec2(u.x*34./(1.+dp*3.),u.y*110.); float hs=h21(floor(sp)+floor(T*11.)); c+=vec3(.35,.42,.52)*step(.975,hs)*smoothstep(.5,.1,length(fract(sp)-.5))*.5;
  } else c=world(u);
  float ds,b=beam(u,ds); c+=rain(u)*(vec3(.060,.075,.10)+vec3(.55,.68,.9)*b*.9+vec3(.6,.7,1.)*flash()*.5)*(1.-win()*.9);
  // Forest closes in once you are past the wall.
  float f=smoothstep(.45,.95,uProg); if(f>0.){ vec2 q=view()+uPointer*.05; for(int i=0;i<2;i++){ float k=float(i),sx=mix(.95,.42+k*.16,f); float den=6.2-k*1.7,x=(abs(q.x)-sx)*den,id=floor(x),fx=fract(x)-.5+.22*(h11(id*5.+k)-.5);
     float hh=.12+.34*h11(id*3.1+k*7.+step(0.,q.x)*11.); float ty=(q.y+.52)/(hh+.35); float tier=fract(ty*(7.+k)+.15*sin(fx*9.)+abs(fx)*.9); float saw=.40*pow(max(1.-ty,0.),.85)*(.52+.48*(1.-tier))+.012; float t=step(0.,id)*smoothstep(.016,-.016,abs(fx)-saw)*step(ty,1.); c=mix(c,mix(vec3(.008,.012,.016),vec3(.05,.035,.03),win()),t); } }
  // The run starts behind bars.
  float cell=1.-smoothstep(.0,.16,uProg); if(cell>0.){ vec2 q=(gl_FragCoord.xy-.5*uRes)/uRes.y+uPointer*.09; float gap=.235; q.x=q.x*(1.+(1.-cell)*-.55); float x=mod(q.x+gap*.5,gap)-gap*.5; float r=.019;
     float bar=smoothstep(.004,-.004,abs(x)-r); float sh=x/r; vec3 bc=vec3(.012,.014,.019)+vec3(.16,.19,.26)*pow(max(0.,sh),3.)*.8+vec3(.5,.26,.09)*pow(max(0.,-sh),5.)*.5+vec3(.5,.6,.9)*flash()*pow(abs(sh),4.)*.6; c=mix(c,bc,bar*cell); }
  o=vec4(max(c,0.),1.); }`;
