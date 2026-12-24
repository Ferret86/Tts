// A theatre-lit room with a clock for a heart. Danger pulls the walls in.
export default `
float gear(vec2 p,float r,float n,float a){ p=rot(a)*p; float l=length(p),t=atan(p.y,p.x); float tooth=smoothstep(-.35,.35,sin(t*n))*r*.13; float d=l-(r*.92+tooth);
  float sp=abs(mod(t+PI/5.,2.*PI/5.)-PI/5.)*l; float hole=max(max(r*.30-l,l-r*.70),-(sp-r*.09)); hole=max(max(r*.30-l,l-r*.70),r*.09-sp); d=max(d,-hole); return max(d,r*.10-l); }
vec3 brass(vec2 p,float a,float d,float lum){ float t=atan(p.y,p.x); float s=.5+.5*sin(t*2.+a*.3+length(p)*9.); vec3 c=mix(vec3(.20,.10,.03),vec3(1.05,.66,.25),s*s)*lum; c+=vec3(1.3,.95,.5)*smoothstep(.012,.0,abs(d+.008))*.5*lum; return c; }
float flick(float s){ return .78+.22*n1(T*7.+s*31.)-.12*n1(T*23.+s*7.); }
vec3 clock(vec2 p,vec3 bg){ float R=.60; float l=length(p); vec3 c=bg; float lum=1.;
  c*=mix(.35,1.,smoothstep(.0,.16,l-R));
  if(l<R+.085){ vec3 in_=vec3(.055,.022,.012)*(1.+.8*(1.-l/R)); float a=T*.35;
    vec4 G[6]=vec4[6](vec4(-.20,.16,.235,15.),vec4(.165,-.045,.205,13.),vec4(.215,.31,.150,10.),vec4(-.075,-.29,.185,12.),vec4(-.40,-.13,.140,9.),vec4(.36,-.32,.140,9.));
    for(int i=0;i<6;i++){ vec4 g=G[i]; float dir=mod(float(i),2.)<.5?1.:-1.; vec2 q=p-g.xy; float d=gear(q,g.z,g.w,dir*a*(.235/g.z)); float sh=smoothstep(.05,-.01,gear(q+vec2(-.018,.024),g.z,g.w,dir*a*(.235/g.z))); in_*=1.-.55*sh; in_=mix(in_,brass(q,dir*a,d,.34+.10*float(i%3)),smoothstep(.004,-.004,d)); }
    float dial=smoothstep(.0,.01,l-.435)*smoothstep(R,R-.01,l); vec3 iv=vec3(.96,.83,.60)*(.72+.14*n2(p*14.))*(.75+.5*smoothstep(-.6,.6,p.y)); in_=mix(in_,iv,dial*.96);
    float t=atan(p.x,p.y); float h=abs(mod(t+PI/12.,PI/6.)-PI/12.)*l, m=abs(mod(t+PI/60.,PI/30.)-PI/60.)*l; float q4=abs(mod(t+PI/4.,PI/2.)-PI/4.)*l;
    float nums=max(smoothstep(.011,.007,h)*smoothstep(.0,.004,l-.468)*smoothstep(.0,.004,.560-l),smoothstep(.0035,.0015,m)*smoothstep(.0,.003,l-.570)*smoothstep(.0,.003,.588-l));
    nums=max(nums,smoothstep(.027,.022,q4)*smoothstep(.009,.013,abs(q4-.0))*smoothstep(.0,.004,l-.468)*smoothstep(.0,.004,.560-l));
    in_=mix(in_,vec3(.05,.02,.012),nums*dial);
    float mn=uProg*2.*PI, hr=-(1.-uProg)*PI/6.; mn+=.012*sin(T*12.)*uDanger; vec2 dm=vec2(sin(mn),cos(mn)),dh=vec2(sin(hr),cos(hr));
    float H1=seg(p,-dm*.10,dm*.53)-mix(.013,.005,clamp(dot(p,dm)/.53,0.,1.)), H2=seg(p,-dh*.08,dh*.36)-mix(.021,.009,clamp(dot(p,dh)/.36,0.,1.)); H2=min(H2,length(p-dh*.30)-.028); float s2=seg(p,vec2(0.),vec2(sin(floor(T)*PI/30.),cos(floor(T)*PI/30.))*.5)-.0022;
    float sh=min(H1,H2); vec2 pp=p+vec2(-.012,.016); in_*=1.-.45*smoothstep(.03,-.0,min(seg(pp,-dm*.10,dm*.53),seg(pp,-dh*.08,dh*.36))-.01);
    in_=mix(in_,vec3(.035,.018,.014)+vec3(.55,.32,.12)*smoothstep(.006,.0,abs(sh+.004))*.7,smoothstep(.003,-.003,sh)); in_=mix(in_,vec3(.72,.04,.02),smoothstep(.002,-.002,s2)); in_=mix(in_,brass(p,0.,l-.035,.95),smoothstep(.003,-.003,l-.034));
    in_+=vec3(.9,.85,.8)*.05*smoothstep(.25,.0,abs(p.x+p.y*.7-.12))*smoothstep(R,R-.03,l);
    float rim=smoothstep(.006,-.006,abs(l-R-.040)-.040); vec3 rc=vec3(.95,.57,.21)*(.30+.85*pow(.5+.5*sin((l-R)*75.-1.2),2.))*(.62+.55*sin(t*3.+1.)*.5+.3*smoothstep(-.6,.6,p.y)); in_=mix(in_,rc,rim);
    c=mix(c,in_,smoothstep(.004,-.004,l-R-.082)); }
  return c; }
float damask(vec2 p){ p.x+=.5*mod(floor(p.y),2.); vec2 f=fract(p)-.5; f.x=abs(f.x); float a=length(f*vec2(1.,.72))-.25-.07*cos(atan(f.y,f.x)*4.); float b=abs(length(f-vec2(.16,.18))-.09)-.02; float s=abs(length(f-vec2(.14,-.2))-.10)-.018; return smoothstep(.02,-.02,min(abs(a)-.028,min(b,s))); }
vec3 surf(vec3 ro,vec3 rd,float W,out float tt,out int id,out vec3 pos){ const float H=.86,Z=4.0; float tx=((rd.x>0.?W:-W)-ro.x)/rd.x, ty=((rd.y>0.?H:-H)-ro.y)/rd.y, tz=(Z-ro.z)/rd.z; tt=min(tx,min(ty,tz)); pos=ro+rd*tt; vec3 al; 
  if(tt==tz){ id=0; vec2 p=pos.xy; float fold=.5+.5*sin(p.x*34.+sin(p.x*9.+p.y*.8)*1.5); al=mix(vec3(.085,.010,.014),vec3(.44,.045,.042),fold*fold); al*=.7+.3*smoothstep(-1.,.2,p.y); al=clock(p-vec2(0.,.10),al*.9); }
  else if(tt==tx){ id=1; vec2 p=vec2(pos.z,pos.y); if(p.y<-.28){ vec2 f=vec2(fract(p.x/.62)-.5,(p.y+.58)/.6); float fr=box(f*vec2(.62,.6),vec2(.235,.19)); al=vec3(.150,.060,.026)*(.6+.8*n2(p*vec2(5.,70.))); al*=.45+.55*smoothstep(.0,.012,abs(fr)); al+=vec3(.30,.13,.05)*smoothstep(.01,.0,abs(fr-.008))*.5; if(p.y>-.305) al=vec3(.34,.16,.06); }
     else { float dm=damask(p*vec2(3.4,2.7)); al=mix(vec3(.050,.080,.076),vec3(.135,.180,.150),dm); vec2 f=vec2((fract(p.x/1.24+.5)-.5)*1.24,p.y-.20); float fr=length(f/vec2(.235,.315))-1.; if(fr<.16){ al=fr>0.?vec3(.80,.48,.17)*(.35+.9*pow(.5+.5*sin(fr*38.),2.)):vec3(.045,.032,.026)*(1.+.5*n2(f*30.)); if(fr<0.){ vec2 g=f-vec2(0.,.055); float hd=length(g*vec2(1.28,.98))-.078; float hair=length((g-vec2(.0,.022))*vec2(1.12,1.))-.090; float nk=box(f-vec2(0.,-.055),vec2(.024,.040)); float bd=max(length((f-vec2(0.,-.30))*vec2(.98,1.))-.205,-.32-f.y); float side=smoothstep(.075,-.06,f.x-.25*f.y); al+=vec3(.13,.075,.035)*exp(-length(f-vec2(-.05,.08))*6.); al=mix(al,vec3(.030,.018,.020)+vec3(.09,.04,.03)*side,smoothstep(.008,-.008,min(bd,hair))); al=mix(al,vec3(.52,.40,.30)*.55,smoothstep(.006,-.006,max(bd,abs(f.x)-.030+(f.y+.10)*-.28))*step(f.y,-.07)); al=mix(al,vec3(.56,.36,.24)*(.16+.95*side),smoothstep(.006,-.006,min(hd,nk))); vec2 e=g-vec2(uPointer.x*.008,.004); float ex=abs(e.x)-.028; al*=1.-.78*smoothstep(.020,.004,length(vec2(ex,e.y)*vec2(.8,1.25))); al*=1.-.5*smoothstep(.006,.0,abs(e.y+.052))*step(abs(e.x),.020); al*=1.-.35*smoothstep(.007,.0,abs(e.x-.004))*step(abs(e.y+.018),.016); al+=vec3(2.4,.62,.14)*exp(-length(vec2(ex,e.y))*150.)*(.16+2.2*uDanger); } } } }
  else if(rd.y>0.){ id=2; vec2 f=abs(fract(pos.xz*vec2(1.6,1.2))-.5); al=vec3(.085,.040,.022)*(.35+.65*smoothstep(.02,.07,.5-max(f.x,f.y))); }
  else { id=3; vec2 q=pos.xz*2.4; float ch=mod(floor(q.x+.5)+floor(q.y),2.); float vein=smoothstep(.06,.0,abs(fbm3(pos.xz*7.)-.5)); al=mix(vec3(.030,.018,.017)+vein*.05,vec3(.50,.40,.30)-vein*.12,ch); vec2 f=abs(fract(q+vec2(.5,0.))-.5); al*=smoothstep(.0,.018,.5-max(f.x,f.y)); }
  return al; }
vec3 light(vec3 p,int id,float W){ vec3 ch=vec3(0.,.52,2.35); float d=length(p-ch); vec3 l=vec3(1.35,.70,.28)*flick(1.)/(.35+d*d*.75); 
  for(int i=0;i<3;i++){ float z=.62+1.24*float(i); vec3 a=vec3(W-.07,.10,z),b=vec3(-W+.07,.10,z); float f=flick(float(i)+3.); l+=vec3(1.1,.50,.17)*f*(.10/(.05+dot(p-a,p-a))+.10/(.05+dot(p-b,p-b)))*.55; }
  l=mix(l,l*vec3(1.05,.30,.22)+vec3(.25,.0,.0)*(.5+.5*sin(T*5.)),uDanger*.7); l+=vec3(.9,.8,.62)*win()*(.7+.5*p.z/4.); return l+vec3(.030,.022,.032); }
void main(){ vec2 u=view(); float W=mix(1.24,.80,uDanger*.85+dead()*.4); vec3 ro=vec3(uPointer*vec2(.10,.05),mix(-.35,1.05,uProg)); vec3 rd=normalize(vec3(u.x-uPointer.x*.03,u.y-.02,1.02)); rd.xy*=rot(.006*sin(T*.4)+.02*uDanger*sin(T*1.7));
  float t; int id; vec3 p; vec3 al=surf(ro,rd,W,t,id,p); vec3 c=al*light(p,id,W);
  if(id==3){ vec3 r=vec3(rd.x,-rd.y,rd.z); float t2; int i2; vec3 p2; vec3 a2=surf(p+vec3(0.,.001,0.),r,W,t2,i2,p2); float fr=.10+.55*pow(1.-abs(rd.y),4.); c=c*.75+a2*light(p2,i2,W)*fr; }
  if(id==0&&length(p.xy-vec2(0.,.1))<.5) c+=al*.12;
  c*=.55+.45*smoothstep(.0,.3,min(W-abs(p.x)+(id==1?.3:0.),.86-abs(p.y)+(id>1?.3:0.)));
  // chandelier and sconces
  for(int i=0;i<9;i++){ float a=float(i)/9.*2.*PI+T*.05; vec3 q=vec3(cos(a)*.40,.55,2.35+sin(a)*.40)-ro; vec2 s=q.xy/q.z*1.02+vec2(uPointer.x*.03,.02); float sz=1./q.z; vec2 v=(u-s)/sz; c+=vec3(1.8,.95,.36)*flick(float(i))*(exp(-length((v-vec2(0.,.02))*vec2(1.7,.8))*46.)*1.6+exp(-length(v)*9.)*.10); c=mix(c,vec3(.55,.42,.28),smoothstep(.006,.003,box(v+vec2(0.,.035),vec2(.007,.030)))*.9); }
  { vec3 q=vec3(0.,.50,2.35)-ro; float sz=1./q.z; vec2 v=(u-q.xy/q.z*1.02-vec2(uPointer.x*.03,.02))/sz; float arm=min(abs(length(v*vec2(1.,3.6))-.40)-.010,box(v-vec2(0.,.24),vec2(.006,.22))); arm=min(arm,length(v*vec2(1.,.8)+vec2(0.,.02))-.045); c=mix(c,vec3(.50,.28,.09)*(.6+.5*sin(v.x*40.)),smoothstep(.005,-.003,arm)*.92); }
  for(int k=0;k<2;k++) for(int i=0;i<3;i++){ float s=k==0?1.:-1.; vec3 q=vec3(s*(W-.07),.10,.62+1.24*float(i))-ro; if(q.z<.25) continue; vec2 v=(u-q.xy/q.z*1.02-vec2(uPointer.x*.03,.02))*q.z; c+=vec3(1.9,.92,.32)*flick(float(i)+3.+float(k)*5.)*(exp(-length((v-vec2(0.,.03))*vec2(1.6,.75))*42.)*1.8+exp(-length(v)*7.)*.13); c=mix(c,vec3(.42,.23,.08),smoothstep(.006,.0,min(box(v+vec2(0.,.045),vec2(.010,.035)),box(v+vec2(0.,.085),vec2(.032,.007))))); }
  // dust in the light
  for(int i=0;i<3;i++){ float k=float(i); vec2 q=u*(5.+k*4.)+vec2(T*.05*(k+1.),-T*.07)+k*9.; vec2 id2=floor(q); vec2 f=fract(q)-.5-.35*vec2(sin(T*.5+h21(id2)*20.),cos(T*.4+h21(id2+4.)*20.)); c+=vec3(1.,.62,.28)*smoothstep(.035,.0,length(f))*step(.6,h21(id2+k))*.42*smoothstep(.75,.1,length(u-vec2(0.,.12))); }
  c+=vec3(1.3,1.0,.62)*win()*exp(-length((u-vec2(0.,.03))*vec2(1.,.8))*3.2)*.50;
  o=vec4(max(c,0.),1.); }`;
