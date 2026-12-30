// How it looks: shaders, river scenery, raft, crew, spray and rain. The play is in game.js.
const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
if (!self.THREE) { $('start').textContent = 'Could not load the 3D library. Reload to retry.'; throw Error('three.js missing'); }
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('start').textContent = 'This browser has no WebGL, which the game needs'; throw e; }
const { clamp, lerp, smooth, noise } = makeRiver(COURSES[0]);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(74, 1, .06, 900);
scene.fog = new THREE.FogExp2(0xffffff, .004);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const rivers = COURSES.map(makeRiver); let R = rivers[1];
const SUN = V(-.72, .62, -.3).normalize();

/* ---------- shaders ---------- */
const col = h => new THREE.Color(h);
const U = { t: { value: 0 }, sun: { value: SUN }, sunC: { value: V(1, 1, 1) }, amb: { value: V(.4, .5, .6) }, haze: { value: col('#fff') }, sky: { value: col('#48c') }, fogD: { value: .004 },
  deep: { value: col('#000') }, shallow: { value: col('#000') }, r0: { value: col('#000') }, r1: { value: col('#000') }, r2: { value: col('#000') }, soil: { value: col('#000') }, grass: { value: col('#000') }, snow: { value: 0 }, bands: { value: 1 }, ridge: { value: .1 }, over: { value: 0 }, lava: { value: 0 }, night: { value: 0 }, aurora: { value: 0 }, flash: { value: 0 }, cloud: { value: col('#fff') }, simT: { value: null }, ride: { value: new THREE.Vector3() }, simB: { value: Water.box }, farT: { value: null }, farB: { value: Far.box }, nT: { value: null }, rT: { value: null }, moss: { value: 0 }, refT: { value: null }, refM: { value: new THREE.Matrix4() }, refP: { value: new THREE.Vector4(0, 1, 0, 0) }, refOn: { value: 0 }, opT: { value: null }, opZ: { value: null }, opP: { value: new THREE.Vector4() }, opOn: { value: 0 }, murk: { value: 1 } };
for (const [w, name] of [[Water, 'simT'], [Far, 'farT']]) { const x = w.tex = U[name].value = new THREE.DataTexture(w.half, w.W, w.H, THREE.RGBAFormat, THREE.HalfFloatType); x.wrapT = THREE.RepeatWrapping; x.minFilter = x.magFilter = THREE.LinearFilter;
  const n = U.nT.value = new THREE.DataTexture(bakeWater(), 256, 256); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.anisotropy = 4; n.needsUpdate = true;
  const k = U.rT.value = new THREE.DataTexture(bakeStone(), 256, 256); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.magFilter = THREE.LinearFilter; k.minFilter = THREE.LinearMipmapLinearFilter; k.generateMipmaps = true; k.anisotropy = 4; k.needsUpdate = true; }
const COMMON = `uniform vec3 cloud;uniform float over,aurora,flash,lava,night,t,fogD,snow,bands,ridge;uniform vec3 sun,sunC,amb,haze,sky,deep,shallow,r0,r1,r2,soil,grass;
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}
float wv(float x,float p){float q=p+.9*sin(x*.31+t*.33)+.55*sin(t*.6-x*.17);return .5*(sin(q)-.28*cos(2.*q))*(1.+.22*sin(t*.9+p*.3))+.27*sin(x*.9+p*.73+t*1.7)+.18*sin(x*1.3-p*2.+t*2.3);}
// physically based light: GGX highlights from the sun, and a sky-to-ground reflection that gets sharper as a surface gets smoother
vec3 pbr(vec3 c,vec3 n,vec3 v,float ro,float ao,float sh){vec3 h=normalize(sun+v);float nl=max(dot(n,sun),0.),nv=clamp(dot(n,v),.04,1.),nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(v,h),0.,1.),a=ro*ro,a2=a*a,q=nh*nh*(a2-1.)+1.,k=(ro+1.)*(ro+1.)*.125;
 float D=a2/(3.1416*q*q),G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.),F=.04+.96*pow(1.-vh,5.);vec3 r=reflect(-v,n);
 vec3 env=mix(mix(r1*amb*.6,haze,smoothstep(-.35-ro*.3,.1+ro*.3,r.y)),mix(sky,haze,over*.6),smoothstep(.1,.9,r.y)*(1.-ro*.5));vec4 e=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(e.x*e.x,exp2(-9.28*nv))*e.x+e.y;vec2 ab=vec2(-1.04,1.04)*a4+e.zw;
 return c*(amb*(.62+.38*n.y)*ao+sunC*nl*sh+r1*.1*(1.-n.y)*ao)+sunC*nl*sh*min(D*G,24.)*F*2.2+env*(.04*ab.x+ab.y)*ao;}
vec3 fogged(vec3 c,float d){float f=1.-exp(-fogD*fogD*d*d);return mix(c,haze,f);}`;
// camera grade: a little less colour under cloud
const END = '\ngl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.59,.11))),gl_FragColor.rgb,1.-.16*over);\n#include <colorspace_fragment>\n}';
const shader = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: COMMON + vs, fragmentShader: COMMON + fs + END, ...o });

// stone seen from three sides and blended: xyz = slope, w = brightness; crack comes back separately
const STONE = `uniform sampler2D rT;uniform float moss;vec4 stone(vec3 p,vec3 b,out float crack){vec4 x=texture2D(rT,p.zy),y=texture2D(rT,p.xz),z=texture2D(rT,p.xy);crack=x.a*b.x+y.a*b.y+z.a*b.z;
 return vec4(b.y*(y.g-.502)+b.z*(z.g-.502),b.x*(x.b-.502)+b.z*(z.b-.502),b.x*(x.g-.502)+b.y*(y.b-.502),x.r*b.x+y.r*b.y+z.r*b.z);}`;
const stoneF = `${STONE}varying vec3 w,vn,tint,o;varying float vl,id;void main(){
 float d=length(cameraPosition-w),near=1.-smoothstep(14.,45.,d),k0,k1=0.;vec3 n=normalize(vn),g=n,b=pow(abs(n),vec3(5.));b/=b.x+b.y+b.z;vec3 p=w+id*17.;
 vec4 A=stone(p*.3,b,k0),B=vec4(0,0,0,.5);if(near>0.)B=stone(p*1.45+.3,b,k1);n=normalize(n-A.xyz*1.7-B.xyz*1.5*near);
 float h=A.w*.65+B.w*.35;vec3 c=tint*mix(.62,1.38,smoothstep(.22,.74,h));
 float lay=ns(vec2(dot(w,vec3(.25,1.,.2))*(3.+4.*id)+A.w*2.,id*40.));c*=mix(1.,.72+.56*lay,.25+.4*step(.55,id)); // some rocks are layered
 c=mix(c,tint*1.45+.05,smoothstep(.9,.97,ns(vec2(dot(p,vec3(.7,.5,-.6))*1.6+A.w*1.4,2.)))*step(.6,fract(id*7.))*.7); // a pale vein
 c*=1.-.62*max(k0*.9,k1*.5*near);
 float dry=smoothstep(.12,.6,vl+(A.w-.5)*.5),spot=smoothstep(.56,.68,ns(p.xz*2.3+p.y)*.6+B.w*.45);c=mix(c,vec3(.52,.54,.44),spot*dry*.38*moss); // lichen
 float m=moss*smoothstep(.45,.85,g.y+(A.w-.5)*1.1+(fract(id*13.)-.62)*.8)*smoothstep(.35,.9,vl);c=mix(c,mix(grass,vec3(.13,.17,.05),.45)*(.55+.9*B.w),m*.88);n=normalize(mix(n,g,m*.5));
 float wet=1.-smoothstep(.05,.5,vl+(A.w-.5)*.6);c*=1.-.55*wet;c=mix(c,c*vec3(.8,.92,.72),wet*moss);c=mix(c,c*1.25+.03,smoothstep(.09,.0,abs(vl-.5-(A.w-.5)*.35))*.45); // dark where the river wets it, a pale line above
 float ao=mix(.42,1.,smoothstep(-.55,.25,o.y))*(.75+.25*smoothstep(.2,.6,h));vec3 v=normalize(cameraPosition-w);
 c=pbr(c,n,v,mix(.94-.3*h*(1.-m),.2,wet*(1.-m)),ao,mix(.6,1.,ao));
 c+=lava*vec3(1.4,.3,.04)*smoothstep(.35,.9,k0)*step(.45,id)*smoothstep(.2,.6,vl)*(.7+.3*sin(t*1.4+id*20.));
 gl_FragColor=vec4(fogged(c,d),1.);`;
// boulders: the water level at each one travels in an unused corner of its matrix
const stoneMat = shader(`varying vec3 w,vn,tint,o;varying float vl,id;void main(){mat4 M=instanceMatrix;float wl=M[0].w;M[0].w=0.;vec4 q=M*vec4(position,1.);w=q.xyz;vl=w.y-wl;o=position;id=fract(M[3].x*.37+M[3].z*.13);
 mat3 R=mat3(M);vn=R*(normal/vec3(dot(R[0],R[0]),dot(R[1],R[1]),dot(R[2],R[2])));tint=instanceColor;gl_Position=projectionMatrix*viewMatrix*q;}`,
stoneF);
const rockMat = shader(`attribute float wl;varying vec3 w,vn;varying float vl;void main(){w=position;vn=normal;vl=position.y-wl;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
`${STONE}varying vec3 w,vn;varying float vl;void main(){
 vec3 fn=normalize(vn);float d=length(cameraPosition-w);
 vec2 side=vec2(w.x*.6+w.z,w.y);float near=1.-smoothstep(30.,110.,d);
 float g=fb(side*.45),g2=fb(side*2.1+w.xz);
 vec3 tb=pow(abs(fn),vec3(4.));tb/=tb.x+tb.y+tb.z;float ck,ck2;vec4 S=stone(w*.11,tb,ck),S2=vec4(0.,0.,0.,.5);float cl2=1.-smoothstep(12.,60.,d);ck2=0.;if(d<140.)S2=stone(w*.55+.4,tb,ck2); // fine grain only where it can be seen
 vec3 n=normalize(fn-S.xyz*1.3-S2.xyz*1.5*cl2+near*.5*vec3(g2-.5,(g-.5)*.8,near>0.?fb(side*1.7+20.)-.5:0.));
 float y=w.y*.42+fb(w.xz*.05)*3.;float b=ns(vec2(y,3.)),b2=ns(vec2(y*4.3,9.));
 vec3 c=mix(r0,r1,smoothstep(.25,.6,mix(g,b,bands)));c=mix(c,r2,smoothstep(.62,.8,mix(g2,b,bands))*.8);c*=.8+.3*mix(g2,b2,.5*bands+.2);
 c*=mix(.72,1.26,smoothstep(.25,.72,S.w*.6+S2.w*.4))*(1.-.3*ck)*(1.-.35*ck2*cl2);
 float streak=smoothstep(.55,.8,fb(vec2((w.x+w.z)*.35,w.y*.03)));c*=1.-.42*streak*(1.-smoothstep(.4,.7,fn.y));
 float flatn=smoothstep(.62,.86,fn.y+(g-.5)*.2);
 if(flatn>0.){vec3 gr=mix(soil,grass,smoothstep(.35,.62,fb(w.xz*.22)+.12*(1.-bands)));gr*=.75+.5*(d<150.?fb(w.xz*2.3):.5);
 c=mix(c,gr,flatn*smoothstep(.15,.9,vl));}
 float sn=snow*smoothstep(20.,38.,vl+14.*g)*smoothstep(.3,.62,fn.y+g*.25);c=mix(c,vec3(.86,.9,.96),sn);
 float hot=0.;if(lava>0.){float v=fb(side*vec2(.13,.09)+3.);hot=lava*(1.-smoothstep(.0,.028,abs(v-.5)))*(1.-flatn)*smoothstep(1.,3.,vl)*(.7+.3*sin(t*1.3+w.z*.2))+lava*.12*(1.-smoothstep(.0,.13,abs(v-.5)))*(1.-flatn);}
 float wet=1.-smoothstep(.1,.9,vl+g*.4);c*=1.-.52*wet;
 float ao=mix(.62,1.,smoothstep(-.5,16.,vl));
 c=pbr(c,n,normalize(cameraPosition-w),clamp(mix(.96-.25*S.w*(1.-flatn),.24,wet)-.35*sn,.2,1.),ao,mix(.85,1.,ao));
 c+=vec3(1.5,.34,.05)*hot;
 gl_FragColor=vec4(fogged(c,d),1.);`, { side: THREE.DoubleSide });

// the river bed: cobbles, gravel and sand, seen through the water
const bedMat = shader(`varying vec3 w,vn;void main(){w=position;vn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
`${STONE}varying vec3 w,vn;
vec4 cob(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 g=vec2(0.),id=g;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(x,y),q=o+.15+.7*vec2(h2(i+o),h2(i+o+41.))-f;float l=dot(q,q);if(l<a){b=a;a=l;g=q;id=i+o;}else b=min(b,l);}return vec4(g,sqrt(b)-sqrt(a),h2(id+7.));}
void main(){float d=length(cameraPosition-w);vec2 p=w.xz;float big=fb(p*.13),k;vec4 A=cob(p*2.5+.5*ns(p*2.)),B=cob(p*7.+3.);vec4 S=stone(w*.6,vec3(0.,1.,0.),k);
 float a=smoothstep(.02,.22,A.z)*step(.32,A.w+big*.35),b=smoothstep(.02,.2,B.z);vec3 grit=mix(soil,r1,.35)*(.55+.7*S.w);
 vec3 cb=mix(r0,r2,B.w)*(.45+.75*B.w)*(.5+.6*b),ca=mix(mix(r0,r1,A.w),vec3(.42,.41,.38),.35)*(.5+.75*A.w);
 vec3 c=mix(mix(grit,cb,b*smoothstep(.3,.5,big+.1)),ca*(.65+.7*S.w),a);c=mix(c,c*vec3(.62,.72,.38),.45*smoothstep(.4,.7,fb(p*.5+4.)));
 vec2 sl=a*A.xy*1.1+(1.-a)*b*B.xy*.9;vec3 n=normalize(normalize(vn)+vec3(-sl.x,0.,-sl.y)*.9-S.xyz*.8);
 c*=mix(.45,1.,max(a,b*.8));c=pbr(c,n,normalize(cameraPosition-w),.7,1.,1.);gl_FragColor=vec4(fogged(c,d),1.);`);

// The water. A = wave height, F = foam, v = [current across, current down, slope across, slope down], dep = depth, ph and wk = standing-wave phase and its rate.
// Height, foam and current all come from the live simulation in water.js: the fine tank around you (simT), then the coarse one to the horizon (farT).
// Behind you, and in the last few metres of view, it blends into the stand-in waves.
// aC = middle of the river here, and how fast it shifts sideways; simB = first and last simulated metre, 1 / width and 1 / length of the grid.
const waterMat = shader(`attribute float aA,aF;attribute vec4 aV;attribute vec3 aP;attribute vec2 aC;uniform sampler2D simT,farT;uniform vec4 simB,farB;varying vec2 mid;varying vec3 w;varying float A,F,ph,wk,dep;varying vec4 v;
void main(){w=position;A=aA;F=aF;v=aV;ph=aP.x;wk=aP.y;dep=aP.z;mid=aC;float s=-w.z,k=smoothstep(simB.x,simB.x+4.,s)*(1.-smoothstep(simB.y-22.,simB.y,s));
 float kf=smoothstep(farB.x,farB.x+8.,s)*(1.-smoothstep(farB.y-60.,farB.y,s)),d=k<1.?A*wv(w.x,ph):0.;if(kf>0.&&k<1.)d=mix(d,texture2D(farT,vec2((w.x-aC.x)*farB.z+.5,s*farB.w)).r,kf);
 if(k>0.)d=mix(d,texture2D(simT,vec2((w.x-aC.x)*simB.z+.5,s*simB.w)).r,k);w.y+=d;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`uniform sampler2D simT,farT,nT,refT;uniform mat4 refM;uniform vec4 refP;uniform float refOn;uniform vec4 simB,farB;uniform float murk,opOn;uniform sampler2D opT;uniform highp sampler2D opZ;uniform vec4 opP;varying vec2 mid;varying vec3 w;varying float A,F,ph,wk,dep;varying vec4 v;
vec4 fm(vec2 p,vec2 f,vec2 k){float a=fract(t*1.1),b=fract(t*1.1+.5);vec2 q=f/1.1;return mix(texture2D(nT,(p-q*b)*k+vec2(.37,.71)),texture2D(nT,(p-q*a)*k),1.-abs(1.-2.*a));}
void main(){vec2 p=vec2(w.x,-w.z);float d=length(cameraPosition-w);vec3 e=(cameraPosition-w)/d;vec2 f=v.xy;
 // the simulated part
 float in1=smoothstep(simB.x,simB.x+4.,p.y)*(1.-smoothstep(simB.y-22.,simB.y,p.y)),dl=0.;vec2 su=vec2((p.x-mid.x)*simB.z+.5,p.y*simB.w),sg=vec2(0.);float fo=F,in2=smoothstep(farB.x,farB.x+8.,p.y)*(1.-smoothstep(farB.y-60.,farB.y,p.y));
 if(in2>0.&&in1<1.){vec2 sf=vec2((p.x-mid.x)*farB.z+.5,p.y*farB.w),hs=vec2(-mid.y*farB.z,farB.w);vec4 m=texture2D(farT,sf);dl=m.r*in2;sg=in2*(1.-in1)*.5*vec2(texture2D(farT,sf+vec2(farB.z,0.)).r-texture2D(farT,sf-vec2(farB.z,0.)).r,texture2D(farT,sf+hs).r-texture2D(farT,sf-hs).r);fo=mix(F,m.g,in2);f=mix(f,m.ba,in2);}
 if(in1>0.){float hx=.42*simB.z;vec2 hs=vec2(-mid.y*.42*simB.z,.42*simB.w);vec4 m=texture2D(simT,su);dl=mix(dl,m.r,in1);sg+=in1*vec2(texture2D(simT,su+vec2(hx,0.)).r-texture2D(simT,su-vec2(hx,0.)).r,texture2D(simT,su+hs).r-texture2D(simT,su-hs).r)/.84;fo=mix(fo,m.g,in1);f=mix(f,m.ba,in1);}
 // slopes: the waves, the simulation, then three sizes of ripple carried by the current
 float o=wv(w.x,ph),fa=(1.-in1)*(1.-in2),gx=(wv(w.x+.12,ph)-o)/.12*A*fa+v.z,gs=(wv(w.x,ph+.12*wk)-o)/.12*A*fa+v.w;
 float rough=clamp(A*1.5+fo*.35+length(f)*.03,0.,1.),far=1.-smoothstep(20.,150.,d);
 // each size of ripple also travels over the current at its own speed, long ones faster, as real waves do
 vec4 n1=fm(p+t*vec2(.9,.55),f,vec2(.115,.1)),n2=fm(p.yx+7.-t*vec2(.3,-.55),f.yx,vec2(.31,.34)),n3=fm(p+3.+t*vec2(-.28,.2),f,vec2(1.05,.95));
 vec2 rp=(n1.ba-.5)*(.35+1.25*rough)+(n2.ab-.5)*(.4+1.*rough)*(.35+.65*far)+(n3.ba-.5)*(.3+.6*rough)*far*far;
 vec3 n=normalize(vec3(-gx-sg.x-rp.x,1.,gs+sg.y+rp.y));
 float nv=clamp(dot(n,e),0.,1.),fr=.02+.98*pow(1.-clamp(dot(normalize(mix(n,vec3(0.,1.,0.),.35*(1.-rough))),e),0.,1.),5.);fr*=1.-.45*rough*smoothstep(10.,90.,d);
 // what it mirrors: sky with its clouds, and the banks
 vec3 r=reflect(-e,n);r.y=abs(r.y);
 vec3 cliff=mix(r0,r1,.5)*(amb*.7+sunC*.42*smoothstep(-.3,.5,r.x));cliff=mix(cliff,shallow*amb,.35);cliff=mix(cliff,grass*.42*(amb+sunC*.2),.55*over+.15);
 float cl=texture2D(nT,r.xz/(r.y+.25)*.11+t*.0006).r;vec3 sk=mix(haze,sky,smoothstep(.1,.75,r.y));sk=mix(sk,cloud,smoothstep(.5,.75,cl)*.6*(1.-night));sk=mix(sk,vec3(.74,.77,.79)*(.72+.5*cl),over*.85);
 vec3 refl=mix(cliff,sk,smoothstep(.2,.5,r.y+.3*(texture2D(nT,vec2(atan(r.x,-r.z)*1.3,.3)).r-.5)));
 // the real mirror image, drawn by post.js: bent by the ripples, softer where the water is rough, fading out where the river leaves the mirror's plane
 if(refOn>0.){float off=abs(dot(refP.xyz,w)+refP.w),k=refOn*(1.-smoothstep(.7,2.6,off))*(1.-smoothstep(120.,210.,d));if(k>0.){vec4 q=refM*vec4(w-refP.xyz*(dot(refP.xyz,w)+refP.w)*.8,1.);vec2 ru=q.xy/q.w+vec2(-n.x,n.z)*(.03+.22/(1.+d*.12));vec2 ed=min(ru,1.-ru);k*=smoothstep(-.02,.05,min(ed.x,ed.y));refl=mix(refl,textureLod(refT,clamp(ru,.002,.998),1.2+rough*3.4*far).rgb,k*.94);}}
 // what you see through it: light fades with depth, red first; where it is shallow and clear the stones show
 float thick=dep*(1.+.7/max(nv,.35)),edge=1.;vec3 clear=vec3(0.);
 // the scene under the water, already drawn: bent by the surface, and dimmed by the metres of water the light really crossed
 if(opOn>0.){vec2 sc=gl_FragCoord.xy*opP.xy;float zf=1./gl_FragCoord.w,k=d/zf,t0=(opP.z/(opP.w-texture2D(opZ,sc).r)-zf)*k;vec2 sl=(-vec2(gx,-gs)-vec2(sg.x,-sg.y)-vec2(1.,-1.)*((n1.ba-.5)*(.5+rough)+(n2.ab-.5)*.3))*.8,so=(viewMatrix*vec4(sl.x,0.,sl.y,0.)).xy*vec2(opP.x/opP.y,1.)*.24*clamp(t0,0.,1.6)/(d+.4);
  float t1=(opP.z/(opP.w-texture2D(opZ,sc+so).r)-zf)*k;if(t1<.02){so*=0.;t1=t0;}clear=min(texture2D(opT,sc+so).rgb,vec3(3.));thick=clamp(t1,0.,25.);edge=smoothstep(.0,.16,t0);fo+=.55*(1.-smoothstep(.02,.34,t0))*smoothstep(.15,1.2,length(f)+rough);}
 float path=thick*(1.+.8*e.y)*murk*(1.+2.2*fo);vec3 T=opOn>0.?exp(-path*vec3(.62,.27,.25)):exp(-path*vec3(1.5,.92,.85));
 vec2 bp=p-e.xz*vec2(1.,-1.)/max(e.y,.3)*dep*.5+n.xz*dep*.35;vec4 b1=texture2D(nT,bp*.11),b2=texture2D(nT,bp*.29+.4);
 vec3 bed=mix(mix(soil,r1,.55),r2,b1.r*.8)*(.35+.9*b2.r)*(1.-.6*smoothstep(.45,.75,b1.g));
 float caus=pow(texture2D(nT,bp*.2+n.xz*.12+t*.02).g,3.)*2.2*(1.-over);
 vec3 lit=amb*.8+sunC*.55;float crest=mix(smoothstep(.1,1.,o)*A,smoothstep(.08,.7,dl)*.6,in1)+min(dot(sg,sg),1.)*.25;
 float thin=clamp(crest*1.1,0.,1.)*(.4+.6*max(dot(e.xz,-sun.xz),0.)); // light glows through the thin tops of waves
 vec3 body=mix(deep,shallow,clamp(.12+.45*fo+.3*(n1.r-.5)+.12*gs,0.,.8))*lit+shallow*sunC*thin*.5+shallow*amb*thin*.25;
 vec3 c=mix(body,opOn>0.?clear*(1.+caus*exp(-thick*.6)):bed*lit*(1.+caus),T);
 c=mix(c,refl,clamp(fr,0.,1.)*mix(.35,1.,edge));if(opOn>0.)c=mix(clear*mix(1.,.72,edge),c,edge);
 float sp=clamp(dot(r,sun),0.,1.);c+=sunC*(pow(sp,520.)*5.+pow(sp,70.)*.14)*(1.-over)*(1.-min(fo,1.))*edge;
 // foam: streaks and nets where it is thin, solid white where water breaks
 float st=smoothstep(.25,.9,-v.w);vec4 l1=fm(p+1.7,f*mix(1.,1.5,st),mix(vec2(.17,.1),vec2(.3,.045),st)),l2=fm(p+5.,f,vec2(.55,.34));
 float net=l1.g*.62+l2.g*.38,fine=mix(.5,n3.g,far),near=1.-smoothstep(9.,34.,d);
 float cov=clamp(fo*(.46+.8*n1.r)+min(crest,.8)*.42*smoothstep(.12,.5,A)+st*.4,0.,1.25);
 // up close the net breaks up into bubbles; old foam thins to a lace, fresh foam is a thick white mat
 vec4 bb=near>0.&&cov>.08?fm(p+n3.r*.05,f,vec2(2.3,1.9)):vec4(.5);float bub=mix(.5,bb.g,near);
 float hgt=net+.2*fine+.14*(bub-.5),foam=smoothstep(.96-cov*.95,1.14-cov*.7,hgt),milk=smoothstep(.2,1.,cov)*.42; // milk = bubbles under the surface
 c=mix(c,mix(shallow,vec3(.8,.88,.86),.55)*lit,milk);
 // the mat has a thickness: lit on the side towards the sun, shaded in its gaps and along its edges
 float rim=1.-smoothstep(0.,.55,foam),bump=dot((n1.ba+n2.ab*1.3+n3.ba*1.2-1.75)*vec2(1.,1.)+(bb.ba-.5)*near*1.5,normalize(sun.xz+1e-4)*vec2(-1.,1.));
 c*=1.-.3*smoothstep(0.,.25,foam)*rim;
 vec3 fc=vec3(.95,.975,.97)*(amb*.98+sunC*(.22+.5*max(dot(n,sun),0.)))*(.44+.36*net+.3*fine+.26*bub*near+.13*(1.-near))*(1.+clamp(bump*.35,-.22,.22));
 c=mix(c,min(fc,vec3(1.05)),clamp(foam*(.76+.36*fine),0.,.97));
 gl_FragColor=vec4(fogged(c,d),1.);`);

const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 40, 24), shader(`varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position.z=gl_Position.w*.999999;}`,
`varying vec3 w;void main(){vec3 d=normalize(w);float y=max(d.y,0.);vec3 c=mix(haze,sky,smoothstep(0.,.62,y));
 vec2 q=d.xz/(y+.18);float cl=smoothstep(.5,.78,fb(q*1.1+t*.004)+.25*fb(q*3.6))*smoothstep(.03,.25,y);if(night>0.){vec2 g=vec2(atan(d.x,-d.z)*60.,d.y*70.);vec2 id=floor(g);float r=h2(id+3.);float k=smoothstep(.2,.0,length(fract(g)-.5-.5*(vec2(h2(id+11.),h2(id+27.))-.5)));c+=night*k*step(.86,r)*(.5+.5*sin(t*2.+r*400.))*smoothstep(.05,.3,y);
  float md=dot(d,normalize(sun));c=mix(c,vec3(.95,.96,.88)*(.85+.2*fb(d.xy*60.)),night*smoothstep(.9988,.99895,md));}
 c=mix(c,cloud,cl*.75*(1.-.45*night));c=mix(c,vec3(.74,.77,.79)*(.8+.34*fb(q*.7+t*.006)),over*(.93-.25*smoothstep(.5,1.,y)));c+=flash*vec3(.42,.47,.6)*(.35+cl);
 if(aurora>0.){float z=atan(d.x,-d.z);for(float i=0.;i<2.;i++){float b=.2+i*.17+.07*sin(z*(2.3+i)+t*.12+i*2.)+.09*(ns(vec2(z*3.+t*.06,i*9.))-.5),k=smoothstep(b-.035,b+.02,y)*exp(-max(y-b,0.)*(6.+i*2.));c+=aurora*k*(.45+.75*ns(vec2(z*34.+t*.25,i*5.)))*(.35+.8*ns(vec2(z*2.2-t*.04,i+4.)))*mix(vec3(.12,.85,.5),vec3(.5,.22,.8),smoothstep(.03,.32,y-b));}}
 float s=max(dot(d,sun),0.);c+=(1.-over)*sunC*(pow(s,900.)*3.*(1.-night)+pow(s,14.)*.16);
 float az=atan(d.x,-d.z);float rd=ridge*(.35+.55*ns(vec2(az*3.+9.,1.))+.35*ns(vec2(az*9.,4.))+.13*ns(vec2(az*31.,7.)));
 float m=1.-smoothstep(rd-.003,rd+.003,d.y);vec3 mc=mix(r0*.8,vec3(.82,.88,.96),snow*smoothstep(.35,.62,d.y/ridge+.3*ns(vec2(az*40.,d.y*50.))));mc*=.6+.45*ns(vec2(az*22.+d.y*18.,2.));
 c=mix(c,mix(mc,haze,clamp(.3+fogD*50.,.5,1.)),m);gl_FragColor=vec4(c,1.);`, { side: THREE.BackSide, depthWrite: false }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x8a6a4a, 1.7), sunL = new THREE.DirectionalLight(0xffeac8, 3);
sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024); sunL.shadow.bias = -.0012; sunL.shadow.normalBias = .02;
Object.assign(sunL.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); scene.add(hemi, sunL, sunL.target);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, ...o });

/* ---------- geometry helpers ---------- */
function merge(parts) { // [geometry, colour, or nothing to keep its own]
  const L = parts.map(([g0, c]) => [g0.index ? g0.toNonIndexed() : g0, c]), n = L.reduce((a, [g]) => a + g.attributes.position.count, 0) * 3, pos = new Float32Array(n), nor = new Float32Array(n), cl = new Float32Array(n); let at = 0;
  for (const [g, c] of L) { const m = g.attributes.position.count * 3; pos.set(g.attributes.position.array.subarray(0, m), at); nor.set(g.attributes.normal.array.subarray(0, m), at); if (!c) cl.set(g.attributes.color.array.subarray(0, m), at); else { const k = col(c); for (let i = 0; i < m; i += 3) { cl[at + i] = k.r; cl[at + i + 1] = k.g; cl[at + i + 2] = k.b; } } at += m; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); return g;
}
const frond = a => { const g = new THREE.PlaneGeometry(.62, 3, 2, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getY(i) + 1.5) / 3, x = p.getX(i) * (1 - u * .8) * (.4 + u * 1.6 > 1 ? 1 : .4 + u * 1.6); p.setXYZ(i, x, 6 + 1.1 * u - 2.4 * u * u - Math.abs(x) * .5, u * 2.6); } g.computeVertexNormals(); return g.rotateY(a); };
const PALM_FAR = merge([[new THREE.CylinderGeometry(.11, .19, 6.1, 7).translate(0, 3, 0), '#8a7355'], ...[...Array(10)].map((_, i) => [frond(i * .628 + (i % 2) * .15), i % 2 ? '#4f9a35' : '#3d8230']), [new THREE.IcosahedronGeometry(.2, 1).translate(.15, 5.85, .1), '#6b4a2a']]);
const CACTUS_FAR = merge([[2.9, .27, 0, 1.5], [.75, .17, .8, 2.2], [.6, .16, -.75, 1.65]].map(([h, r, x, y]) => [new THREE.CapsuleGeometry(r, h, 5, 9).translate(x, y, 0), '#5d8a4c']).concat([[.42, 1.72], [-.4, 1.25]].map(([x, y]) => [new THREE.CapsuleGeometry(.15, .5, 4, 8).rotateZ(1.57).translate(x, y, 0), '#4f7a42'])));
// up close: a ringed, leaning trunk and fronds made of separate leaflets
const leafy = (a, droop, len, tint) => { const P = [], n = 19, S = u => [1.15 * Math.sin(u * 1.9) * (1 - droop * .5) - droop * 2.7 * u * u, len * (u - .12 * u * u)], dir = V(Math.sin(a), 0, Math.cos(a)), sd = V(Math.cos(a), 0, -Math.sin(a)), pt = (u, x, dy = 0) => { const [y, r] = S(u); return [dir.x * r + sd.x * x, 5.95 + y + dy, dir.z * r + sd.z * x]; };
  for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n, w = .035 * (1 - u) + .008; P.push(...pt(u, -w), ...pt(u, w), ...pt(v, 0)); if (i < 2) continue; const l = .62 * Math.sin(Math.PI * (.1 + .86 * u)) ** .7; for (const q of [-1, 1]) { P.push(...pt(u, 0), ...pt(u + .035, 0), ...pt(Math.min(1, u + .09), q * l * .6, -.05 * l)); P.push(...pt(u, 0), ...pt(Math.min(1, u + .09), q * l * .6, -.05 * l), ...pt(Math.min(1.02, u + .14), q * l, -.42 * l)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); return [g, tint]; };
const PALM = (() => { const pr = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pr.push(new THREE.Vector2(.2 - .09 * u + .1 * Math.max(0, .12 - u) * 6 + (i % 2 ? .014 : 0), u * 6)); } const tr = new THREE.LatheGeometry(pr, 12);
  return merge([[tr, '#8a7355'], ...[...Array(17)].map((_, i) => leafy(i * 2.4, i < 6 ? .15 : i < 12 ? .55 : .95, 2.9 - (i > 11 ? .3 : 0), ['#4f9a35', '#3d8230', '#5aa53a'][i % 3])), ...[0, 1, 2, 3, 4].map(i => [new THREE.SphereGeometry(.13, 9, 6).scale(1, 1.15, 1).translate(Math.sin(i * 1.3) * .2, 5.78 - (i % 2) * .08, Math.cos(i * 1.3) * .2), i % 2 ? '#6b4a2a' : '#7d8a3a'])]); })();
// ribbed columns with paler edges
const ribbed = (r, h, x, y, rot = 0) => { const n = 26, m = 48, P = [], I = [], C = [], c = col('#5d8a4c'), e = col('#93b070'), k = col(); for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const u = i / n, a = j / m * 2 * Math.PI, rib = Math.abs(Math.cos(a * 6)), H = h + 2 * r, yy = u * H, cap = yy < r ? Math.sqrt(Math.max(0, 1 - (1 - yy / r) ** 2)) : yy > H - r ? Math.sqrt(Math.max(0, 1 - ((yy - H + r) / r) ** 2)) : 1, q = r * cap * (.84 + .2 * rib); P.push(Math.sin(a) * q, yy - H / 2, Math.cos(a) * q); k.copy(c).lerp(e, rib ** 6 * .8).multiplyScalar(.6 + .45 * rib); C.push(k.r, k.g, k.b); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; I.push(a, b, a + m, b, b + m, a + m); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return [g.rotateZ(rot).translate(x, y, 0)]; };
const CACTUS = merge([ribbed(.27, 2.9, 0, 1.5), ribbed(.17, .75, .8, 2.2), ribbed(.16, .6, -.75, 1.65), ribbed(.15, .5, .42, 1.72, 1.57), ribbed(.15, .5, -.4, 1.25, 1.57)]);
const plant = new THREE.MeshStandardMaterial({ vertexColors: true, side: 2, roughness: .72 });

// trees made of leaf and needle sprays; the picture is drawn here: leaves on the left half, a conifer bough on the right
const rnd1 = (k => () => { k = (k * 16807) % 2147483647; return k / 2147483647; })(77);
const leafTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), g = v => `rgb(${v},${v},${v})`;
  for (let i = 0; i < 420; i++) { const a = rnd1() * 6.3, r = 116 * Math.sqrt(rnd1()) * (.72 + .28 * Math.sin(a * 5 + 1)); x.fillStyle = g(120 + 135 * (i / 420) * (.5 + .5 * rnd1()) | 0); x.beginPath(); x.ellipse(128 + r * Math.cos(a), 128 + r * Math.sin(a), 5 + rnd1() * 6, 3 + rnd1() * 3, rnd1() * 6.3, 0, 7); x.fill(); }
  x.lineCap = 'round'; for (let i = 0; i < 900; i++) { const u = rnd1(), px = 384, py = 246 - u * 236, l = (1 - u * .8) * (40 + 70 * rnd1()), q = rnd1() < .5 ? -1 : 1; x.strokeStyle = g(130 + 120 * rnd1() * (i / 520) | 0); x.lineWidth = 3 + rnd1() * 3; x.beginPath(); x.moveTo(px + q * l * rnd1() * .5, py); x.lineTo(px + q * l, py - 12 - 22 * rnd1()); x.stroke(); }
  x.fillStyle = '#fff'; x.fillRect(0, 0, 12, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, side: 2, map: leafTex, alphaTest: .3, roughness: .92, envMapIntensity: .7 });
foliage.onBeforeCompile = s => { s.uniforms.t = U.t; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{float yy=position.y,ph=0.;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;\n#endif\nfloat gust=.6+.4*sin(t*.37+ph*.3);transformed.x+=(sin(t*1.25+ph)*.0032*yy*yy+sin(t*4.3+ph+position.z*4.+yy*2.)*.018*step(.3,yy))*gust;transformed.z+=(cos(t*.98+ph*1.3)*.0024*yy*yy+cos(t*3.7+ph+position.x*4.)*.014*step(.3,yy))*gust;}'); // wind
  s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.15;reflectedLight.indirectSpecular*=.2;reflectedLight.indirectDiffuse*=.8;'); s.uniforms.sun = U.sun; s.uniforms.sunC = U.sunC; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sun,sunC;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec3 sv=normalize((viewMatrix*vec4(sun,0.)).xyz);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.1,1.25,.5)*sunC*pow(max(dot(-normalize(vViewPosition),sv),0.),3.)*.2;}').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; // light both faces of a leaf alike
function tree(h, r, sprays) { // sprays: [x, y, z, size, half of the picture, yaw, tilt, shade]
  const P = [], N = [], C = [], T = [], tr = new THREE.CylinderGeometry(r * .3, r, h, 12, 4).translate(0, h / 2, 0).toNonIndexed(), k = col('#4c4034');
  P.push(...tr.attributes.position.array); N.push(...tr.attributes.normal.array); for (let i = 0; i < tr.attributes.position.count; i++) { C.push(k.r, k.g, k.b); T.push(.01, .985); }
  const v = V(0, 0, 0), e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const [x, y, z, s, half, yaw, tilt, sh] of sprays) { e.set(tilt, yaw, 0); const o = half ? .5 : 0;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * s * (half ? .62 : 1), half ? (b + 1) * s : b * s, 0).applyEuler(e); P.push(x + v.x, y + v.y, z + v.z); const n = V(x + v.x, (y + v.y - h * .55) * .7 + 1, z + v.z).normalize(); N.push(n.x, n.y, n.z); C.push(sh, sh, sh); T.push(o + (a * .485 + .5) * .5, b * .475 + .5 - (half ? 0 : .015)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.sprays = sprays; return g; }
const FIR = tree(7.6, .15, [...Array(126)].map((_, i) => { const u = i / 125, a = i * 2.4; return [0, 1.1 + u * 5.9, 0, .24 + (1 - u) * .74, 1, a, 1.8 - u * .55 + rnd1() * .3, .75 + .35 * rnd1() + .25 * u]; }));
const LEAFY = tree(4.6, .16, [...Array(78)].map(() => { const a = rnd1() * 6.3, y = rnd1(), r = 1.75 * Math.sin(Math.PI * (.14 + .8 * y)) * (.45 + .55 * rnd1()); return [Math.cos(a) * r, 1.5 + y * 4.1, Math.sin(a) * r, .46 + rnd1() * .34, 0, rnd1() * 6.3, (rnd1() - .5) * 1.4, .55 + .5 * y * (.6 + .4 * rnd1())]; }));
const SHRUB = tree(.5, .04, [...Array(18)].map((_, i) => [(rnd1() - .5) * 1.1, .3 + rnd1() * .5, (rnd1() - .5) * 1.1, .32 + rnd1() * .2, 0, i * 1.3, (rnd1() - .5), .6 + rnd1() * .4]));
// the same trees with half the sprays, each larger, for the far distance
const thin = (h, r, a) => tree(h, r, a.filter((_, i) => i % 3 === 0).map(q => { q = [...q]; q[3] *= 1.55; return q; }));
const LITE = new Map([[PALM, PALM_FAR], [CACTUS, CACTUS_FAR], [FIR, thin(7.6, .15, FIR.sprays)], [LEAFY, thin(4.6, .16, LEAFY.sprays)]]);
// boulders that line the banks
const STONES = [1, 2, 3, 4].map(q => [boulder(q, 6), boulder(q, 1)]), BIG = [5, 6, 7].map(q => boulder(q, 17, .92)), BIG_FAR = [5, 6, 7].map(q => boulder(q, 5, .92));

/* ---------- build a river ---------- */
let world = null, chunks = [], bagObjs = [];
const OFF = [-6, -3.5, -2, -1, -.3, .3, 1.2, 2.4, 4, 6, 8, 10.5, 13, 15.5, 18, 21, 24, 27, 30, 34, 38, 43, 49, 56, 64, 74, 86, 102, 125, 160];
const FINE = OFF.flatMap((v, i) => i < OFF.length - 1 && v < 60 ? [v, (v + OFF[i + 1]) / 2] : [v]); // twice as many points across, near the river
const bankPoint = (R, side, d, s, out, k) => { const m = Math.min(1.6, Math.max(0, d) * .3); out[k] = R.cx(s) + side * (R.width(s) / 2 + d + (noise(s * .23, d * .4 + side * 7) - .5) * m); out[k + 1] = R.elev(s) + R.land(side, d, s); };
// light from the whole sky, for the PBR materials
const pm = new THREE.PMREMGenerator(renderer), dome = new THREE.Scene(); let envRT = null;
function light() { dome.add(sky); const old = envRT; envRT = pm.fromScene(dome, .03, .1, 1000); scene.add(sky); scene.environment = envRT.texture; old?.dispose(); }
function build(river) {
  if (world) { scene.remove(world); world.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
  R = river; world = new THREE.Group(); scene.add(world); chunks = []; bagObjs = [];
  const d = R.def, L = d.look, set = (k, h) => U[k].value.set(h);
  set('deep', L.deep); set('shallow', L.shallow); ['r0', 'r1', 'r2'].forEach((k, i) => set(k, L.rock[i])); set('soil', L.soil); set('grass', L.grass);
  const forest = d.shape !== 'canyon' && !d.tree && !d.lava && !d.night, over = L.over ?? (d.night || d.lava ? 0 : forest ? .92 : d.tree === 'cactus' ? .25 : .55), mix = (k, h, a) => U[k].value.lerp(col(h), a); U.over.value = over;
  mix('deep', d.shape === 'alpine' ? '#5f8a84' : '#44574b', over * .75); mix('shallow', d.shape === 'alpine' ? '#a9cbc4' : '#8fa89c', over * .75); if (forest) { mix('grass', '#46512c', .6); mix('soil', '#6b6350', .5); } set('sky', L.sky); set('haze', L.haze);
  mix('haze', '#c3cbcc', over * .8); mix('sky', '#aeb8bb', over * .9); U.sunC.value.set(...L.sun).multiplyScalar(1 - .68 * over); U.amb.value.set(...L.amb).lerp(V(.52, .55, .56), over * .8).multiplyScalar(1 + .3 * over); R.amb = U.amb.value.clone(); U.snow.value = d.snow; U.moss.value = forest ? 1 : d.shape === 'canyon' || d.lava ? 0 : .7; U.murk.value = L.murk ?? (d.tree === 'amazon' ? 4 : d.shape === 'alpine' ? .55 : .85); U.lava.value = d.lava || 0; U.night.value = d.night || 0; U.aurora.value = d.aurora || 0; U.flash.value = 0; rain.visible = !!d.rain; set('cloud', L.cloud || '#fffbf5'); SUN.set(...(L.dir || [-.72, .62, -.3])).normalize(); sunL.intensity = 3 * (L.light || 1) * (1 - .72 * over); hemi.intensity = 1.7 * (L.light || 1) * (1 + .4 * over); U.ridge.value = d.ridge; U.bands.value = d.shape === 'canyon' ? 1 : .15; U.fogD.value = scene.fog.density = d.fog; scene.fog.color.copy(U.haze.value);
  sunL.color.setRGB(...L.sun.map(v => v / 1.3)); hemi.groundColor.set(L.rock[1]); hemi.intensity *= .3; light(); Nature.plant(R, d); Post.river(d);
  const add = (geo, m, order, s) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; o.userData.own = 1; geo.computeBoundingSphere(); world.add(o); chunks.push({ o, s }); };
  const grid = (rows, cols, flip) => { const ix = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, c = a + cols, e = c + 1; flip ? ix.push(a, c, b, b, c, e) : ix.push(a, b, c, b, e, c); } return ix; };
  // the same points with fewer triangles, for when it is far away
  const lod = (g, ix, swap) => { const f = new THREE.BufferGeometry(); for (const k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(ix); f.boundingSphere = g.boundingSphere; Object.assign(chunks.at(-1), { near: g, far: f, swap }); };
  const CH = 60, cols = Math.min(76, Math.ceil(R.wMax / .55)) + 1;
  for (let s0 = R.S0; s0 < R.S1 - CH; s0 += CH) {
    // water
    const rows = CH + 1, n = rows * cols, pos = new Float32Array(n * 3), aA = new Float32Array(n), aF = new Float32Array(n), aV = new Float32Array(n * 4), aP = new Float32Array(n * 3), aC = new Float32Array(n * 2);
    for (let i = 0; i < rows; i++) { const s = s0 + i, w = R.width(s) * .54, c = R.cx(s); for (let j = 0; j < cols; j++) { const q = i * cols + j, x = c + (j / (cols - 1) * 2 - 1) * w;
      pos.set([x, R.base(x, s), -s], q * 3); aA[q] = R.amp(x, s); aF[q] = R.foam(x, s); const f = R.stream(x, s); aC[q * 2] = c; aC[q * 2 + 1] = R.cdx(s); aV[q * 4] = f[0]; aV[q * 4 + 1] = f[1]; aP.set([R.phase(s), R.wk(s), R.depth(x, s)], q * 3); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = i * cols + j, y = q => pos[q * 3 + 1], a = Math.max(0, i - 1) * cols + j, b = Math.min(rows - 1, i + 1) * cols + j, l = i * cols + Math.max(0, j - 1), r = i * cols + Math.min(cols - 1, j + 1);
      aV[q * 4 + 2] = (y(r) - y(l)) / (pos[r * 3] - pos[l * 3]); aV[q * 4 + 3] = (y(b) - y(a)) / ((b - a) / cols); }
    // rows half a metre apart: the ones in between are averages, and the simulation moves them all
    const rows2 = rows * 2 - 1, twice = (a, z) => { const o = new Float32Array(rows2 * cols * z), w = cols * z; for (let i = 0; i < rows; i++) { o.set(a.subarray(i * w, i * w + w), i * 2 * w); if (i) for (let k = 0; k < w; k++) o[(i * 2 - 1) * w + k] = (a[(i - 1) * w + k] + a[i * w + k]) / 2; } return o; };
    const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['aA', aA, 1], ['aF', aF, 1], ['aV', aV, 4], ['aC', aC, 2], ['aP', aP, 3]]) g.setAttribute(k, new THREE.BufferAttribute(twice(a, z), z)); g.setIndex(grid(rows2, cols));
    const thinIx = []; for (const k of grid(rows, cols)) thinIx.push((k / cols | 0) * 2 * cols + k % cols); add(g, waterMat, 3, s0); lod(g, thinIx, 70); chunks.at(-1).o.onBeforeRender = Post.see;
    // the banks, with a point every metre and a half along, and smooth shading that carries on into the next stretch
    { const ST = 1.5, tr = CH / ST + 1, m = FINE.length, P = new Float32Array(tr * m * 6), N = new Float32Array(tr * m * 6), W = new Float32Array(tr * m * 2), near = [], far = [], T = new Float32Array((tr + 2) * m * 3), one = [0, 0]; let at = 0;
      for (const side of [-1, 1]) { const o = at;
        for (let i = -1; i <= tr; i++) { const s = s0 + i * ST; for (let j = 0; j < m; j++) { bankPoint(R, side, FINE[j], s, one, 0); T.set([one[0], one[1], -s], ((i + 1) * m + j) * 3); } }
        for (let i = 0; i < tr; i++) { const e = R.elev(s0 + i * ST); for (let j = 0; j < m; j++, at++) { const q = (i + 1) * m + j, a = (q - m) * 3, b = (q + m) * 3, c = (j ? q - 1 : q) * 3, f = (j < m - 1 ? q + 1 : q) * 3, ux = T[b] - T[a], uy = T[b + 1] - T[a + 1], uz = T[b + 2] - T[a + 2], vx = T[f] - T[c], vy = T[f + 1] - T[c + 1], vz = T[f + 2] - T[c + 2];
            P.set(T.subarray(q * 3, q * 3 + 3), at * 3); W[at] = e; let nx = uz * vy - uy * vz, ny = ux * vz - uz * vx, nz = uy * vx - ux * vy; if (ny < 0) nx = -nx, ny = -ny, nz = -nz; const l = Math.hypot(nx, ny, nz) || 1; N.set([nx / l, ny / l, nz / l], at * 3); } }
        for (const k of grid(tr, m, side < 0)) near.push(o + k); for (let i = 0; i < tr - 1; i += 2) for (const k of grid(2, m, side < 0)) far.push(o + (i + (k >= m ? 2 : 0)) * m + k % m); }
      const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(P, 3)); h.setAttribute('normal', new THREE.BufferAttribute(N, 3)); h.setAttribute('wl', new THREE.BufferAttribute(W, 1)); h.setIndex(near); add(h, rockMat, 0, s0); lod(h, far, 150); }
    // the bed under the water: the same one the simulation runs over
    { const br = CH + 1, bc = Math.min(64, Math.ceil(R.wMax)) + 1, P = new Float32Array(br * bc * 3), N = new Float32Array(br * bc * 3); for (let i = 0; i < br; i++) { const s = s0 + i, w = R.width(s) / 2 + .4, c = R.cx(s), e = R.elev(s); for (let j = 0; j < bc; j++) { const x = c + (j / (bc - 1) * 2 - 1) * w; P.set([x, Math.min(e - .04, R.bed(x, s)), -s], (i * bc + j) * 3); } }
      for (let i = 0; i < br; i++) for (let j = 0; j < bc; j++) { const q = i * bc + j, a = Math.max(0, i - 1) * bc + j, b = Math.min(br - 1, i + 1) * bc + j, l = i * bc + Math.max(0, j - 1), r = i * bc + Math.min(bc - 1, j + 1), nx = -(P[r * 3 + 1] - P[l * 3 + 1]) / (P[r * 3] - P[l * 3]), nz = (P[b * 3 + 1] - P[a * 3 + 1]) / ((b - a) / bc), k = 1 / Math.hypot(nx, 1, nz); N.set([nx * k, k, nz * k], q * 3); }
      const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(P, 3)); h.setAttribute('normal', new THREE.BufferAttribute(N, 3)); h.setIndex(grid(br, bc)); add(h, bedMat, 0, s0); chunks.at(-1).reach = 75; chunks.at(-1).o.material.side = 2; }
    // plants
    const wild = d.tree === 'amazon', sets = [[wild ? LEAFY : FIR, []], [{ palm: PALM, amazon: PALM, cactus: CACTUS }[d.tree] || LEAFY, []], [SHRUB, []]], thick = wild || forest || d.night && d.shape !== 'canyon', olive = col('#59663a'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = V(0, 1, 0);
    let k = s0 * 31 + d.seed; const rn = () => { const v = Math.sin(++k * 91.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 64 * d.trees * (thick ? 1.9 : 1); i++) { const side = rn() < .5 ? -1 : 1, s = s0 + rn() * CH, dd = 1.6 + 7 * R.inner(side, s) + rn() ** (thick ? 2.1 : 1.5) * (d.shape === 'valley' || d.shape === 'alpine' ? 90 : R.bench(s) + 14), y = R.land(side, dd, s), sl = Math.abs(R.land(side, dd + 1.2, s) - y);
      if (sl > (d.shape === 'alpine' ? 1.6 : 1) || y > 34 && d.snow) continue; const broad = rn() < (thick ? .25 + d.gold * .6 : d.gold), small = rn() < (thick ? .22 : .35) || dd < 2.6; const z = small ? .7 + rn() * .9 : (.75 + rn() * .8) * (wild && !broad ? 2.5 : thick ? 1.7 : 1);
      const leaf = d.leaf ? rn() < .7 : rn() < d.gold * .55;
      const c = small ? col(L.grass).lerp(olive, .4).multiplyScalar(.7 + rn() * .5) : broad && !d.tree ? (leaf ? col((d.leaf || ['#c09a3c', '#8f9a42'])[rn() < .6 ? 0 : 1]) : col('#6a7d44')).multiplyScalar(.75 + rn() * .4) : broad ? col('#ffffff').multiplyScalar(.75 + rn() * .4) : col(wild ? ['#4c7a30', '#5f9038', '#3d6a34'][rn() * 3 | 0] : d.lava ? '#4a3a34' : rn() < .5 ? '#4f6a42' : '#5f7850').multiplyScalar(.75 + rn() * .5);
      M.compose(V(R.cx(s) + side * (R.width(s) / 2 + dd), R.elev(s) + y - .25, -s), Q.setFromAxisAngle(up, rn() * 6.3), V(z, z * (.85 + rn() * .35), z)); sets[small ? 2 : broad ? 1 : 0][1].push([M.clone(), c]); }
    for (const [geo, list] of sets) if (list.length) { const o = new THREE.InstancedMesh(geo, geo.attributes.uv ? foliage : plant, list.length); list.forEach(([m, c], i) => { o.setMatrixAt(i, m); o.setColorAt(i, c); }); o.computeBoundingSphere(); world.add(o); chunks.push(LITE.has(geo) ? { o, s: s0, near: geo, far: LITE.get(geo), swap: geo === PALM || geo === CACTUS ? 40 : 95 } : { o, s: s0 }); }
  }
  // the rocks in the river, then boulders along both banks, thicker on gravel bars
  const level = (o, wl) => { o.computeBoundingSphere(); wl.forEach((v, i) => { o.instanceMatrix.array[i * 16 + 3] = v; }); world.add(o); }; // see stoneMat
  BIG.forEach((geo, q) => { for (let s0 = R.S0; s0 < R.S1; s0 += CH) { const list = R.rocks.filter((r, i) => i % 3 === q && r.s >= s0 && r.s < s0 + CH); if (!list.length) continue; const o = new THREE.InstancedMesh(geo, stoneMat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
      list.forEach((r, i) => { const f = noise(r.s * 3.1, r.x), k = r.r * 1.03; o.setMatrixAt(i, M.compose(V(r.x, R.elev(r.s) - .25, -r.s), Q.setFromAxisAngle(V(0, 1, 0), r.rot * 6.3), V(k, r.h + .45, k))); o.setColorAt(i, (forest ? col('#85888a').lerp(col('#8a7a66'), f * .6) : col(L.rock[1]).lerp(col(L.rock[f < .5 ? 0 : 2]), .45)).multiplyScalar(.72 + f * .3)); });
      level(o, list.map(r => R.elev(r.s))); chunks.push({ o, s: s0, near: geo, far: BIG_FAR[q], swap: 75 }); } });
  for (let s0 = R.S0; s0 < R.S1 - CH; s0 += CH) { let k = s0 * 17 + d.seed; const rn = () => { const v = Math.sin(++k * 78.2) * 43758.5; return v - Math.floor(v); }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    for (const [geo, far] of STONES) { const n = d.tree === 'amazon' ? 7 : 35, wl = [], o = new THREE.InstancedMesh(geo, stoneMat, n); for (let i = 0; i < n; i++) { const side = rn() < .5 ? -1 : 1, s = s0 + rn() * CH, bar = R.inner(side, s), dd = .1 + rn() ** 1.6 * (d.shape === 'gorge' ? Math.min(3.4, R.bench(s) * .5) : 3.4 + 7 * bar), z = (.28 + rn() ** 2.4 * 1.25) * (1 - .35 * bar);
        M.compose(V(R.cx(s) + side * (R.width(s) / 2 + dd), R.elev(s) + R.land(side, dd, s) + z * .12, -s), Q.setFromEuler(E.set(rn() * .5, rn() * 6.3, rn() * .5)), V(z * (.8 + rn() * .6), z, z)); o.setMatrixAt(i, M); wl.push(R.elev(s));
        o.setColorAt(i, (forest ? col(rn() < .16 ? '#a88968' : '#8d8f8a') : col(L.rock[rn() * 3 | 0]).lerp(col('#8d8f8a'), d.lava ? 0 : .2)).multiplyScalar(.55 + rn() * .5)); }
      level(o, wl); chunks.push({ o, s: s0, near: geo, far }); } }
  for (const b of R.bags) { const o = new THREE.Mesh(BAG, bagMat); o.position.set(b.x, 0, -b.s); world.add(o); bagObjs.push({ ...b, o, done: false }); }
  // take-out banner
  { const s = R.FINISH, w = R.width(s) / 2 + 2, e = R.elev(s), c = R.cx(s), cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#ffc81f'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#1d1a05'; x.font = '800 92px "National Park",sans-serif'; x.textAlign = 'center'; x.fillText('Take-out', 512, 96);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 1.5, 24), 2.4), new THREE.MeshBasicMaterial({ map: tx, side: 2 })); b.position.set(c, e + 6.4, -s); world.add(b);
    limb(world.add(new THREE.Mesh(CYL, ropeMat)).children.at(-1), V(c - w - 3, e + 7.6, -s), V(c + w + 3, e + 7.6, -s), .05); for (const q of [-1, 1]) limb(world.add(new THREE.Mesh(CYL, mat('#6a4a30'))).children.at(-1), V(c + q * (w + 3), e - 1, -s), V(c + q * (w + 3), e + 8, -s), .16); }
}
const CYL = new THREE.CylinderGeometry(1, 1, 1, 24), Y = V(0, 1, 0), tmp = V(0, 0, 0), ropeMat = mat('#f1ead8');
function limb(m, a, b, r) { tmp.subVectors(b, a); const l = tmp.length() || .01; m.position.copy(a).addScaledVector(tmp, .5); m.quaternion.setFromUnitVectors(Y, tmp.divideScalar(l)); m.scale.set(r, l, r); return m; }
const BAG = merge([[new THREE.CapsuleGeometry(.3, .6, 12, 32).rotateZ(1.57).translate(0, .15, 0), '#ff7a1f'], [new THREE.TorusGeometry(.31, .035, 6, 14).rotateY(1.57).translate(.22, .15, 0), '#22312f'], [new THREE.TorusGeometry(.31, .035, 6, 14).rotateY(1.57).translate(-.22, .15, 0), '#22312f']]), bagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 });

/* ---------- raft and people ---------- */
const raft = new THREE.Group(); raft.rotation.order = 'YXZ'; scene.add(raft);
const shadowy = o => { o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
{ const pts = [], n = 28; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** .5 * .8, z = Math.sign(s) * Math.abs(s) ** .62 * 2.05; pts.push(V(x, .2 + .34 * smooth(1.2, 2.1, Math.abs(z)), z)); }
  const curve = new THREE.CatmullRomCurve3(pts, true), yel = mat('#e4e0d2', { roughness: .36 }), grey = mat('#8f999c', { roughness: .42 }), dark = mat('#23282b', { roughness: .7 }), rope = [];
  raft.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 260, .275, 40, true), yel));
  for (let i = 0; i < 12; i++) { const u = i / 12, p = curve.getPointAt(u), q = curve.getTangentAt(u), b = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .045, 40, 1, true), dark); b.position.copy(p); b.quaternion.setFromUnitVectors(Y, q); raft.add(b); }
  for (let i = 0; i < 48; i++) { const p = curve.getPointAt(i / 48); rope.push(V(p.x * 1.2, p.y + .2 - (i % 4 ? .07 : 0), p.z * 1.075)); }
  raft.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope, true), 384, .017, 10, true), ropeMat));
  for (const z of [-.72, .42, 1.2]) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(.215, 1.2, 14, 36).rotateZ(Math.PI / 2), grey), b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .045, 36, 1, true).rotateZ(Math.PI / 2), dark); t.position.set(0, .25, z); b.position.copy(t.position); raft.add(t, b); }
  const fl = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, 3.9), mat('#b9c0c0', { roughness: .85 })); fl.position.y = .06; raft.add(fl);
  for (let i = -3; i < 4; i++) { const r = new THREE.Mesh(new THREE.CapsuleGeometry(.05, 3.3, 8, 18).rotateX(Math.PI / 2), mat('#c8cdcb', { roughness: .85 })); r.position.set(i * .2, .08, 0); raft.add(r); }
  for (const q of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, .05, .85), mat('#5a6b70', { roughness: .85 })); w.position.set(0, .28, q * 1.95); w.rotation.x = -q * .62; raft.add(w); }
  shadowy(raft);
  // an invisible lid, so river water never shows inside the raft
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x * 1.08, p.z * 1.03))), lid = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, side: 2 })); lid.position.y = .4; lid.renderOrder = 2; raft.add(lid); }

// people: sculpted parts merged into a few meshes each. They face -z; y 0 is the seat.
const bone = (a, b, ra, rb, seg = 22) => { const d = V(0, 0, 0).subVectors(b, a), l = d.length(); return new THREE.CylinderGeometry(rb, ra, l, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.divideScalar(l))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, r < .03 ? 12 : 22, r < .03 ? 9 : 16).scale(sx, sy, sz).translate(x, y, z);
const tube = (pts, r, seg = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg * 2, r, r < .01 ? 8 : 12);
const turned = (prof, seg = 44, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len);
const shadeOf = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const DARK = '#1d2326', cloth = People.dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: 2 })), gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .38, clearcoat: 1, clearcoatRoughness: .08, side: 2 });
// a sleeve, one unit long along y: folds that bunch at the elbow, a darker patch there, and a snug cuff
const sleeveGeo = lower => { const n = 48, m = 30, P = [], C = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const u = i / n, a = j / m * 2 * Math.PI, bend = lower ? 1 - u : u, near = bend ** 3, cuff = lower && u > .84, back = Math.max(0, Math.cos(a));
    let r = lower ? 1.12 - .32 * smooth(.25, .85, u) : 1.22 - .2 * u - .1 * smooth(.12, 0, u); if (cuff) r = .82 + .03 * Math.sin((u - .84) / .16 * Math.PI); else r += .05 * near * Math.sin(u * 46 + Math.sin(a * 2 + 1) * 1.7) + .028 * Math.sin(u * 17 + a * 2 + Math.sin(a) * 2) * (1 - near * .5) + (lower ? .05 * smooth(.72, .8, u) : 0);
    P.push(Math.sin(a) * r, u - .5, Math.cos(a) * r); const k = cuff ? .14 : lower && u > .79 ? .55 : bend > .74 && back > .1 ? .45 : 1; C.push(k, k, k); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
const UPPER = sleeveGeo(false), LOWER = sleeveGeo(true);
// a paddle blade: narrow at the shaft (y down), a rib down the middle, slightly cupped
const BLADE = (() => { const n = 18, m = 16, P = [], C = [], I = [], hue = col('#f0dc1e'), dark = col('#20282c'), pale = col('#fff6c4'); for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const u = i / n, a = j / m * 2 * Math.PI, w = .018 + .092 * smooth(0, .42, u) * Math.sqrt(Math.max(0, 1 - (Math.max(0, u - .62) / .38) ** 3.2)) + .002, x = Math.sin(a) * w; P.push(x, (u - .5) * .54, Math.cos(a) * (.0065 + .013 * Math.exp(-((x / .014) ** 2)) * (1 - smooth(.25, .85, u))) * (i === n ? .3 : 1) - x * x * 1.3); const k = i < 3 || i === 9 || i === 10 ? dark : i === 11 ? pale : hue; C.push(k.r, k.g, k.b); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; })();
// a hand closed round a bar along y, wrist towards +z; q is which hand
const fist = q => merge([[ball(0, 0, .036, .043, .95, 1.05, .62), '#ffffff'], [bone(V(0, 0, .035), V(0, -.004, .085), .03, .027), '#ffffff'], ...[-.034, -.012, .011, .033].map((y, i) => [tube([...Array(6)].map((_, k) => { const a = (.25 + k * .82) * q, r = .034 - k * .0012; return V(Math.sin(a) * r, y + (i - 1.5) * .0006 * k, Math.cos(a) * r + .004); }), .0112 - Math.abs(i - 1.3) * .0009, 12), '#ffffff']), [tube([V(-q * .018, .018, .05), V(-q * .038, .03, .022), V(-q * .036, .04, -.008), V(-q * .014, .042, -.032)], .0125, 10), '#ffffff'], [ball(-q * .014, .042, -.032, .0125), '#ffffff']]);
const palmOpen = q => merge([[ball(0, 0, 0, .05, .85, .42, 1), '#ffffff'], ...[-.03, -.01, .01, .03].map((x, i) => [bone(V(x * .9, 0, -.035), V(x * 1.35, -.006, -.105 - .012 * (1.5 - Math.abs(i - 1.5))), .0125, .0095, 8), '#ffffff']), [bone(V(-q * .03, 0, .01), V(-q * .072, -.004, -.038), .0135, .01, 8), '#ffffff']]);
const FIST = [fist(1), fist(-1)], HB = new THREE.Matrix4(), hx_ = V(0, 0, 0), hz_ = V(0, 0, 0), tx_ = V(0, 0, 0);
function rig(sleeve, r, skin = '#c98f68') { const g = new THREE.Group(), sk = People.dress(mat(skin, { roughness: .58, vertexColors: true }), true), cl = People.dress(new THREE.MeshStandardMaterial({ color: sleeve, roughness: .78, vertexColors: true, side: 2 }), false, `vec3(${r},.3,${r})`), plain = mat(sleeve, { roughness: .78 }), patch = mat(shadeOf(sleeve, .45), { roughness: .85 }), shaft = new THREE.Mesh(CYL, mat('#2b7fa6', { roughness: .4 })), blade = new THREE.Mesh(BLADE, mat('#ffffff', { roughness: .38, vertexColors: true, side: 2 })), grip = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .1, 8, 18).rotateZ(1.57), mat('#f0dc1e'));
  const arms = [0, 1].map(i => ({ up: new THREE.Mesh(UPPER, cl), lo: new THREE.Mesh(LOWER, cl), el: new THREE.Mesh(new THREE.SphereGeometry(r * .99, 26, 18), patch), sh: new THREE.Mesh(new THREE.SphereGeometry(r * 1.2, 28, 20), plain), h: new THREE.Mesh(FIST[i], sk) }));
  for (const a of arms) { a.h.scale.setScalar(r / .05 * 1.06); g.add(a.up, a.lo, a.el, a.sh, a.h); } g.add(shaft, blade, grip); const T = V(0, .3, -.3), B = V(.6, .2, -.6);
  const blade2 = blade.clone(); blade2.visible = false; g.add(blade2); g.blades = [blade, blade2];
  // a kayak paddle: a blade at both ends, l and r are where the ends point
  // eased twice, so hands speed up and slow down instead of starting with a jerk
  const T1 = T.clone(), B1 = B.clone(), ease = (t, b, k) => { k = 1 - (1 - k) ** 2; T1.lerp(t, k); B1.lerp(b, k); T.lerp(T1, k); B.lerp(B1, k); };
  g.oar = (l, b, k, sh) => { grip.visible = false; blade2.visible = true; ease(l, b, k); const c = T.clone().add(B).multiplyScalar(.5), dir = B.clone().sub(T).normalize(), H = 1.02, end = q => c.clone().addScaledVector(dir, q * H); limb(shaft, end(-1), end(1), .016); blade.position.copy(end(1.08)); blade2.position.copy(end(-1.08)); blade.quaternion.copy(shaft.quaternion); blade2.quaternion.copy(shaft.quaternion); blade2.rotateZ(Math.PI); hands([[0, c.clone().addScaledVector(dir, -.31), dir], [1, c.clone().addScaledVector(dir, .31), dir]], sh); };
  g.pose = (t, b, k, sh) => { grip.visible = true; blade2.visible = false; ease(t, b, k); const dir = V(0, 0, 0).subVectors(B, T), l = dir.length(); dir.divideScalar(l); limb(shaft, T, B, .016); blade.position.copy(B).addScaledVector(dir, .12); blade.quaternion.copy(shaft.quaternion); grip.position.copy(T); grip.quaternion.copy(shaft.quaternion); tx_.set(1, 0, 0).applyQuaternion(shaft.quaternion);
    const lowHand = T.clone().addScaledVector(dir, Math.min(.62, l * .55)); const right = b.x > t.x;
    hands([[right ? 0 : 1, T, tx_], [right ? 1 : 0, lowHand, dir]], sh); };
  const hands = (list, sh) => { list.forEach(([i, h, ax]) => { const a = arms[i], s = sh[i], e = s.clone().lerp(h, .5); e.y -= .13; e.x += Math.sign(s.x) * .1;
      hz_.subVectors(e, h); hz_.addScaledVector(ax, -hz_.dot(ax)); if (hz_.lengthSq() < 1e-5) hz_.set(0, 0, 1); hz_.normalize(); hx_.crossVectors(ax, hz_); a.h.quaternion.setFromRotationMatrix(HB.makeBasis(hx_, ax, hz_)); a.h.position.copy(h);
      const w = h.clone().addScaledVector(hz_, r * 1.35); limb(a.up, s, e, r); limb(a.lo, e, w, r * .86); a.el.position.copy(e); a.sh.position.copy(s); }); };
  return shadowy(g); }
// legs in a wetsuit, with board shorts to the knee and river shoes
function legsGeo(side, hue = '#26305c') { const out = [], suit = col('#262d33'), pad = col('#3c464d'), main = col(hue), trim = col(hue).lerp(col('#ffffff'), .3); for (const q of [-1, 1]) { const hip = V(q * .082, .045, .02), knee = V(q * .13 - side * .12, .085, -.385), ank = V(q * .13 - side * .2, -.25, -.315), c = new THREE.CatmullRomCurve3([hip, hip.clone().lerp(knee, .5).add(V(0, .012, 0)), knee, knee.clone().lerp(ank, .5).add(V(0, 0, .012)), ank]);
    const loft = (u0, u1, n, rad, tint) => { const P = [], C = [], I = [], m = 18; for (let i = 0; i <= n; i++) { const v = i / n, u = lerp(u0, u1, v), p = c.getPoint(u), t = c.getTangent(u), X = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), N = V(0, 0, 0).crossVectors(X, t); for (let j = 0; j < m; j++) { const a = j / m * 2 * Math.PI, r = rad(u, a, v); p.toArray(P, P.length); const o = P.length - 3; P[o] += (X.x * Math.cos(a) + N.x * Math.sin(a)) * r; P[o + 1] += (X.y * Math.cos(a) + N.y * Math.sin(a)) * r; P[o + 2] += (X.z * Math.cos(a) + N.z * Math.sin(a)) * r; const k = tint(u, a, v); C.push(k.r, k.g, k.b); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, d = a + m, e = b + m; I.push(a, d, b, b, d, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); out.push([g, null]); };
    const front = a => Math.sin(a) < 0 ? -Math.sin(a) : 0; // the shin and kneecap side
    loft(.28, 1, 26, (u, a) => lerp(.082, .063, smooth(.25, .52, u)) + .007 * Math.max(0, Math.sin(a)) * Math.exp(-(((u - .68) / .1) ** 2)) - .023 * smooth(.72, .97, u) + .006 * front(a) * Math.exp(-(((u - .52) / .05) ** 2)) + .0022 * Math.sin(u * 95 + Math.sin(a * 2)) * Math.exp(-(((u - .52) / .1) ** 2)), (u, a) => front(a) > .35 && Math.abs(u - .53) < .07 ? pad : suit);
    loft(0, .43, 18, (u, a, v) => .098 - .008 * v + .004 * Math.sin(a * 4 + u * 14) * v + .003 * Math.sin(u * 42 + a * 2) - (v > .99 ? .012 : 0), (u, a, v) => v > .92 ? trim : main); out.push([ball(hip.x, hip.y, hip.z + .005, .098), hue]);
    // shoe: from the heel (u 0) to the toe, then a sole and a strap
    const shoe = (n, m, f, c) => { const P = [], C = [], I = [], k = col(c); for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const u = i / n, a = j / m * 2 * Math.PI, e = Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 6)), [w, lo, hi] = f(u), x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .7 * w * e, y = lerp(lo, hi, .5 + .5 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .8 * (.3 + .7 * e)); P.push(ank.x + x, ank.y + y, ank.z + lerp(.052, -.165, u)); C.push(k.r, k.g, k.b); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, d = a + m, e = b + m; I.push(a, b, d, b, e, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); out.push([g, null]); };
    const wide = u => .036 + .012 * Math.exp(-(((u - .7) / .28) ** 2)); shoe(14, 14, u => [wide(u), -.066, .028 - .062 * smooth(.3, .85, u)], '#39434a'); shoe(12, 12, u => [wide(u) + .005, -.08 + .008 * smooth(.8, 1, u), -.058], '#c9c3b2');
    out.push([bone(ank.clone().add(V(0, .05, .002)), ank.clone().add(V(0, .005, .002)), .047, .049, 14), '#20272c']); for (const [u, h] of [[-.055, .012], [-.09, -.006]]) out.push([tube([V(ank.x - .045, ank.y - .045, ank.z + u), V(ank.x - .028, ank.y + h, ank.z + u), V(ank.x + .028, ank.y + h, ank.z + u), V(ank.x + .045, ank.y - .045, ank.z + u)], .0065, 12), hue]); } return out; }
const mates = [['Mo', '#2f6fd0', '#26305c', '#b3222e', -1, -1.2, '#f1ead8', '#3f6f9c'], ['Juno', '#e9e4d6', '#1d7a78', '#b3222e', 1, -1.2, '#1d7a78', '#a3483c'], ['Ash', '#3d9a58', '#b3222e', '#e9a21d', -1, -.12, '#f1ead8', '#4d6b46'], ['Bea', '#e3c62b', '#26305c', '#2b3f9c', 1, -.12, '#f1ead8', '#b5762c']].map(([name, h, p, sl, side, z, st, sh], i) => { const g = person(h, p, sl, side, name, st, sh); g.home = V(side * .68, .46, z); g.position.copy(g.home); raft.add(g); return { name, g, side, out: false, ph: i * .08, el: $('c' + i) }; });
const me = rig('#e9a21d', .04); me.position.set(0, .5, 1.45); raft.add(me);
me.legs = new THREE.Mesh(merge(legsGeo(0)), cloth); me.legs.receiveShadow = true; me.add(me.legs);

// water on the camera: a sheet that washes up and drains, then drops that bend the view and run down
const lens = $('lens'), lx = lens.getContext('2d'), mini = document.createElement('canvas'), mx = mini.getContext('2d'); mini.width = 256; mini.height = 160; mx.setTransform(-1, 0, 0, -1, 256, 160);
const bead = document.createElement('canvas'); bead.width = bead.height = 64;
{ const x = bead.getContext('2d'), g = (cx, cy, r, stops) => { const q = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([o, c]) => q.addColorStop(o, c)); x.fillStyle = q; x.fillRect(0, 0, 64, 64); };
  x.beginPath(); x.arc(32, 32, 31, 0, 7); x.clip(); g(32, 35, 33, [[0, '#ffffff10'], [.6, '#ffffff14'], [.86, '#0a2f3328'], [1, '#04181c48']]); g(32, 56, 22, [[0, '#ffffff80'], [1, '#ffffff00']]); g(22, 17, 9, [[0, '#ffffffc0'], [.35, '#ffffff80'], [1, '#ffffff00']]); }
const smear = document.createElement('canvas'); smear.width = smear.height = 64; { const x = smear.getContext('2d'), q = x.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, '#d3dad8a0'); q.addColorStop(.55, '#d3dad870'); q.addColorStop(1, '#d3dad800'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); }
let drips = [], sheet = 0, wet = false;
function wetLens(v) { if (calm) return; const W = lens.width, H = lens.height, m = Math.min(W, H); sheet = Math.min(.95, sheet + v * .5);
  for (let i = Math.round(v * 2.2); i-- && drips.length < 130;) drips.push({ x: Math.random() * W, y: H * Math.random(), r: m * (.045 + .06 * Math.random()), soft: true, v: 0, run: false, wait: 0, life: 1.6 + Math.random() * 2.4, trail: 0 });
  for (let i = Math.round(4 + v * 17); i-- && drips.length < 130;) { const r = m * (.006 + Math.random() ** 3 * (.028 + .022 * Math.min(1.5, v))); drips.push({ x: Math.random() * W, y: H * (1 - Math.random() ** 1.2), r, v: 0, run: r > m * .012 && Math.random() < .6, wait: Math.random() * .7, life: 1 + Math.random() * 2.2, trail: 0 }); } }
function drawLens(dt) {
  if (!drips.length && sheet < .02) { if (wet) lx.clearRect(0, 0, lens.width, lens.height); wet = false; sheet = 0; return; }
  wet = true; const W = lens.width, H = lens.height, a = U.amb.value, s = U.sunC.value, tint = [[.86, a.x + s.x * .5], [.96, a.y + s.y * .5], [.97, a.z + s.z * .5]].map(([k, l]) => Math.min(255, 255 * k * l) | 0).join(',');
  lx.clearRect(0, 0, W, H); mx.drawImage(renderer.domElement, 0, 0, 256, 160); // must follow render() in the same frame
  if (sheet >= .02) { const top = x => H * (1 - sheet * 1.05) + H * .05 * (Math.sin(x * 9 + time * 5) + .6 * Math.sin(x * 23 - time * 7) + .4 * Math.sin(x * 47 + time * 3)) * Math.min(1, sheet * 3), al = Math.min(1, sheet * 1.8);
    lx.save(); lx.beginPath(); lx.moveTo(0, H); for (let i = 0; i <= 48; i++) lx.lineTo(i / 48 * W, top(i / 48)); lx.lineTo(W, H); lx.closePath(); lx.clip(); lx.globalAlpha = al * .4; lx.drawImage(mini, 0, 0, W, H);
    const y0 = H * (1 - sheet * 1.05) - H * .08, g = lx.createLinearGradient(0, y0, 0, H); g.addColorStop(0, `rgba(${tint},.85)`); g.addColorStop(.22, `rgba(${tint},.4)`); g.addColorStop(1, `rgba(${tint},.12)`); lx.globalAlpha = al; lx.fillStyle = g; lx.fillRect(0, y0, W, H - y0); lx.restore(); sheet *= Math.exp(-dt * 2.6); }
  const kept = []; for (const d of drips) { d.life -= dt; if (d.life <= 0 || d.y - d.r > H) continue; kept.push(d);
    if (d.run && (d.wait -= dt) < 0) { d.v = Math.min(H * .9, d.v + H * dt * (.5 + Math.random())); const st = d.v * dt; d.y += st; d.x += (Math.random() - .5) * d.r * .35; if ((d.trail += st) > d.r * 2.2 && kept.length < 130) { d.trail = 0; d.r *= .95; kept.push({ x: d.x, y: d.y - d.r * 1.8, r: d.r * (.2 + Math.random() * .22), v: 0, run: false, wait: 0, life: .5 + Math.random() * .7, trail: 0 }); } }
    if (d.soft) { lx.globalAlpha = Math.min(1, d.life) * .8; lx.drawImage(smear, d.x - d.r, d.y - d.r * 1.25, d.r * 2, d.r * 2.5); continue; }
    const rx = d.r * (.84 + .3 * noise(d.r * 9, 3)), ry = d.r * (1.08 + Math.min(.7, d.v / H * 1.2)); lx.globalAlpha = Math.min(1, d.life * 2);
    if (d.r > 5) { lx.save(); lx.beginPath(); lx.ellipse(d.x, d.y, rx, ry, 0, 0, 7); lx.clip(); const k = 4.5; lx.drawImage(mini, d.x - rx * (1 + clamp(1 - d.x / W, 0, 1) * (k * 2 - 2)), d.y - ry * k, rx * k * 2, ry * k * 2); lx.restore(); }
    lx.drawImage(bead, d.x - rx, d.y - ry, rx * 2, ry * 2); }
  drips = kept; lx.globalAlpha = 1; }

// rain: streaks in a box that travels with the camera
const NR = 700, rnG = new THREE.BufferGeometry(), rnP = new Float32Array(NR * 6), rnE = new Float32Array(NR * 2);
for (let i = 0; i < NR; i++) { const p = [Math.random() * 18, Math.random() * 12, Math.random() * 18]; rnP.set([...p, ...p], i * 6); rnE[i * 2 + 1] = 1; }
rnG.setAttribute('position', new THREE.BufferAttribute(rnP, 3)); rnG.setAttribute('e', new THREE.BufferAttribute(rnE, 1));
const rain = new THREE.LineSegments(rnG, shader(`attribute float e;void main(){vec3 b=vec3(18.,12.,18.),o=vec3(9.,5.,9.),p=mod(position-vec3(t*1.5,t*15.,0.)-cameraPosition+o,b)-o+cameraPosition+e*vec3(.05,.5,0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, `void main(){gl_FragColor=vec4(vec3(.8,.87,.92)*(amb+flash),.34);`, { transparent: true, depthWrite: false }));
rain.frustumCulled = false; rain.renderOrder = 7; rain.visible = false; scene.add(rain);
let bolt = 7;
function weather(dt) { // now and then one soft flash, then thunder
  if (!rain.visible) return; U.flash.value *= Math.exp(-dt * 3.5);
  if ((bolt -= dt) < 0) { bolt = 9 + Math.random() * 9; if (!calm) U.flash.value = .7; if (mode === 'run') setTimeout(() => mode === 'run' && burst(.8, 240, 2.8), 500 + Math.random() * 1200); }
  U.amb.value.copy(R.amb).multiplyScalar(1 + U.flash.value * .9); }
