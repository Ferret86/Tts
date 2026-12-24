// Shared GLSL for every world: uniforms, noise, distance helpers.
export const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;

export const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes, uPointer, uShift;
uniform float uTime, uProg, uDanger, uEnd, uZoom;
out vec4 o;
#define PI 3.14159265
#define T uTime
float win(){ return clamp(uEnd,0.,1.); }
float dead(){ return clamp(-uEnd,0.,1.); }
float px(){ return 1.3/uRes.y/uZoom; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h11(i),h11(i+1.),f); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
const mat2 M2=mat2(.8,.6,-.6,.8);
float fbm3(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*n2(p); p=M2*p*2.03; a*=.5; } return s/.875; }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=M2*p*2.03; a*=.5; } return s/.97; }
float ridge(float x,float s){ return n1(x+s)*.55+n1(x*2.3+s*1.7)*.27+n1(x*5.1+s)*.12+n1(x*13.+s)*.06; }
float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
float cov(float d){ float w=px(); return smoothstep(w,-w,d); }
vec2 view(){ return ((gl_FragCoord.xy-.5*uRes)/uRes.y-uShift)/uZoom; }
float strike(float period,float chance){ float s=floor(T/period),f=fract(T/period)*period;
  return step(1.-chance,h11(s*7.13))*exp(-f*7.)*(.65+.35*sin(f*70.)); }
`;

export const COPY = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uRes,uDir; uniform float uCut; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec3 c=vec3(0.);
  float w[5]=float[5](.227,.1946,.1216,.054,.0162);
  for(int i=-4;i<=4;i++){ vec3 s=texture(uTex,uv+uDir*float(i)).rgb;
    if(uCut>0.) s*=smoothstep(uCut,uCut+.45,max(s.r,max(s.g,s.b)));
    c+=s*w[abs(i)]; }
  o=vec4(c,1.); }`;

// Final grade: bloom, lens aberration, danger pulse, death and survival looks, grain.
export const GRADE = `#version 300 es
precision highp float;
uniform sampler2D uTex,uBloom; uniform vec2 uRes,uShift; uniform float uTime,uDanger,uEnd,uFade,uPulse,uDim; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes, c=uv-.5; float dead=clamp(-uEnd,0.,1.), live=clamp(uEnd,0.,1.);
  float r2=dot(c,c);
  float ab=(.0012+.006*uDanger*uPulse+.014*dead*(1.-dead)*4.)*(.4+r2*3.);
  vec2 d=c*ab;
  vec2 w=uv; w.x+=dead*(1.-dead)*.05*(h(vec2(floor(uv.y*60.),floor(uTime*24.)))-.5);
  vec3 col=vec3(texture(uTex,w+d).r,texture(uTex,w).g,texture(uTex,w-d).b);
  col+=texture(uBloom,uv).rgb*(.85+.3*live);
  float l=dot(col,vec3(.3,.59,.11));
  col=mix(col,vec3(l*1.05,l*.10,l*.07)*1.15,dead*.92);
  col*=1.-.38*dead;
  col=mix(col,col*vec3(1.05,1.0,.94)+vec3(.02,.014,.006),live);
  col=1.-exp(-col*1.55);
  col=pow(col,vec3(.88));
  float vig=smoothstep(1.05,.18,length(c*vec2(1.05,1.15)));
  col*=mix(.42,1.,vig);
  col+=vec3(.42,.02,.01)*uDanger*uPulse*smoothstep(.12,.62,r2*1.6)*(1.-dead);
  col+=(h(gl_FragCoord.xy+fract(uTime)*317.)-.5)*.045;
  col*=uDim*uFade;
  o=vec4(col,1.); }`;
