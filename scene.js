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
  deep: { value: col('#000') }, shallow: { value: col('#000') }, r0: { value: col('#000') }, r1: { value: col('#000') }, r2: { value: col('#000') }, soil: { value: col('#000') }, grass: { value: col('#000') }, snow: { value: 0 }, bands: { value: 1 }, ridge: { value: .1 }, over: { value: 0 }, lava: { value: 0 }, night: { value: 0 }, aurora: { value: 0 }, flash: { value: 0 }, cloud: { value: col('#fff') }, simT: { value: null }, simB: { value: Water.box }, nT: { value: null }, murk: { value: 1 } };
{ const x = Water.tex = U.simT.value = new THREE.DataTexture(Water.half, Water.W, Water.H, THREE.RGFormat, THREE.HalfFloatType); x.minFilter = x.magFilter = THREE.LinearFilter;
  const n = U.nT.value = new THREE.DataTexture(bakeWater(), 256, 256); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.anisotropy = 4; n.needsUpdate = true; }
const COMMON = `uniform vec3 cloud;uniform float over,aurora,flash,lava,night,t,fogD,snow,bands,ridge;uniform vec3 sun,sunC,amb,haze,sky,deep,shallow,r0,r1,r2,soil,grass;
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}
float wv(float x,float p){float q=p+.9*sin(x*.31+t*.33)+.55*sin(t*.6-x*.17);return .5*(sin(q)-.28*cos(2.*q))*(1.+.22*sin(t*.9+p*.3))+.27*sin(x*.9+p*.73+t*1.7)+.18*sin(x*1.3-p*2.+t*2.3);}
vec3 fogged(vec3 c,float d){float f=1.-exp(-fogD*fogD*d*d);return mix(c,haze,f);}`;
// camera grade: a little less colour under cloud
const END = '\ngl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.59,.11))),gl_FragColor.rgb,1.-.16*over);\n#include <colorspace_fragment>\n}';
const shader = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: COMMON + vs, fragmentShader: COMMON + fs + END, ...o });

const rockMat = shader(`attribute float wl;varying vec3 w;varying float vl;void main(){w=position;vl=position.y-wl;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
`varying vec3 w;varying float vl;void main(){
 vec3 fn=normalize(cross(dFdx(w),dFdy(w)));float d=length(cameraPosition-w);
 vec2 side=vec2(w.x*.6+w.z,w.y);float near=1.-smoothstep(30.,110.,d);
 float g=fb(side*.45),g2=fb(side*2.1+w.xz);
 vec3 n=normalize(fn+near*.9*vec3(g2-.5,(g-.5)*.8,fb(side*1.7+20.)-.5));
 float y=w.y*.42+fb(w.xz*.05)*3.;float b=ns(vec2(y,3.)),b2=ns(vec2(y*4.3,9.));
 vec3 c=mix(r0,r1,smoothstep(.25,.6,mix(g,b,bands)));c=mix(c,r2,smoothstep(.62,.8,mix(g2,b,bands))*.8);c*=.8+.3*mix(g2,b2,.5*bands+.2);
 float streak=smoothstep(.55,.8,fb(vec2((w.x+w.z)*.35,w.y*.03)));c*=1.-.42*streak*(1.-smoothstep(.4,.7,fn.y));
 float flatn=smoothstep(.62,.86,fn.y+(g-.5)*.2);
 vec3 gr=mix(soil,grass,smoothstep(.35,.62,fb(w.xz*.22)+.12*(1.-bands)));gr*=.75+.5*fb(w.xz*2.3);
 c=mix(c,gr,flatn*smoothstep(.15,.9,vl));
 float sn=snow*smoothstep(20.,38.,vl+14.*g)*smoothstep(.3,.62,fn.y+g*.25);c=mix(c,vec3(.86,.9,.96),sn);
 float hot=0.;if(lava>0.){float v=fb(side*vec2(.13,.09)+3.);hot=lava*(1.-smoothstep(.0,.028,abs(v-.5)))*(1.-flatn)*smoothstep(1.,3.,vl)*(.7+.3*sin(t*1.3+w.z*.2))+lava*.12*(1.-smoothstep(.0,.13,abs(v-.5)))*(1.-flatn);}
 float wet=1.-smoothstep(.1,.9,vl+g*.4);c*=1.-.52*wet;
 float ao=mix(.62,1.,smoothstep(-.5,16.,vl));
 vec3 l=amb*(.62+.38*n.y)*ao+sunC*max(dot(n,sun),0.)*mix(.85,1.,ao)+r1*.12*(1.-n.y);
 vec3 h=normalize(sun+normalize(cameraPosition-w));
 c=c*l+wet*sunC*pow(max(dot(n,h),0.),40.)*.5;
 c+=vec3(1.5,.34,.05)*hot;
 gl_FragColor=vec4(fogged(c,d),1.);`, { side: THREE.DoubleSide });

// The water. A = wave height, F = foam, v = [current across, current down, slope across, slope down], dep = depth, ph and wk = standing-wave phase and its rate.
// Close to the raft, height and foam come from the live simulation in water.js.
const waterMat = shader(`attribute float aA,aF;attribute vec4 aV;attribute vec3 aP;uniform sampler2D simT;uniform vec4 simB;varying vec3 w;varying float A,F,ph,wk,dep;varying vec4 v;
void main(){w=position;A=aA;F=aF;v=aV;ph=aP.x;wk=aP.y;dep=aP.z;vec2 u=(vec2(w.x,-w.z)-simB.xy)*simB.zw,q=min(u,1.-u);
 w.y+=A*wv(w.x,ph)+texture2D(simT,clamp(u,0.,1.)).r*smoothstep(.0,.08,min(q.x,q.y));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`uniform sampler2D simT,nT;uniform vec4 simB;uniform float murk;varying vec3 w;varying float A,F,ph,wk,dep;varying vec4 v;
vec4 fm(vec2 p,vec2 f,vec2 k){float a=fract(t*.6),b=fract(t*.6+.5);vec2 q=f/.6;return mix(texture2D(nT,(p-q*b)*k+vec2(.37,.71)),texture2D(nT,(p-q*a)*k),1.-abs(1.-2.*a));}
void main(){vec2 p=vec2(w.x,-w.z);float d=length(cameraPosition-w);vec3 e=(cameraPosition-w)/d;vec2 f=v.xy;
 // the simulated part
 vec2 su=(p-simB.xy)*simB.zw,sq=min(su,1.-su);float in1=smoothstep(.0,.08,min(sq.x,sq.y));vec2 sg=vec2(0.);float fo=F;
 if(in1>0.){vec2 h=simB.zw*.4;vec2 m=texture2D(simT,su).rg;sg=in1*vec2(texture2D(simT,su+vec2(h.x,0)).r-texture2D(simT,su-vec2(h.x,0)).r,texture2D(simT,su+vec2(0,h.y)).r-texture2D(simT,su-vec2(0,h.y)).r)/.8;fo=mix(F,m.g,in1);}
 // slopes: the waves, the simulation, then three sizes of ripple carried by the current
 float o=wv(w.x,ph),gx=(wv(w.x+.12,ph)-o)/.12*A+v.z,gs=(wv(w.x,ph+.12*wk)-o)/.12*A+v.w;
 float rough=clamp(A*1.5+fo*.35+length(f)*.03,0.,1.),far=1.-smoothstep(20.,150.,d);
 vec4 n1=fm(p,f,vec2(.115,.085)),n2=fm(p.yx+7.,f.yx*1.1,vec2(.31,.36)),n3=fm(p+3.,f*1.2,vec2(1.05,.85));
 vec2 rp=(n1.ba-.5)*(.35+1.25*rough)+(n2.ab-.5)*(.4+1.*rough)*(.35+.65*far)+(n3.ba-.5)*(.3+.6*rough)*far*far;
 vec3 n=normalize(vec3(-gx-sg.x-rp.x,1.,gs+sg.y+rp.y));
 float nv=max(dot(n,e),0.),fr=.02+.98*pow(1.-nv,5.);fr*=1.-.45*rough*smoothstep(10.,90.,d);
 // what it mirrors: sky with its clouds, and the banks
 vec3 r=reflect(-e,n);r.y=abs(r.y);
 vec3 cliff=mix(r0,r1,.5)*(amb*.7+sunC*.42*smoothstep(-.3,.5,r.x));cliff=mix(cliff,shallow*amb,.35);cliff=mix(cliff,grass*.42*(amb+sunC*.2),.55*over+.15);
 float cl=texture2D(nT,r.xz/(r.y+.25)*.11+t*.0006).r;vec3 sk=mix(haze,sky,smoothstep(.1,.75,r.y));sk=mix(sk,cloud,smoothstep(.5,.75,cl)*.6*(1.-night));sk=mix(sk,vec3(.74,.77,.79)*(.72+.5*cl),over*.85);
 vec3 refl=mix(cliff,sk,smoothstep(.2,.5,r.y+.3*(texture2D(nT,vec2(atan(r.x,-r.z)*1.3,.3)).r-.5)));
 // what you see through it: light fades with depth, red first; where it is shallow and clear the stones show
 float path=dep*(1.+.7/max(nv,.35))*murk*(1.+1.6*rough);vec3 T=exp(-path*vec3(1.5,.92,.85));
 vec2 bp=p-e.xz*vec2(1.,-1.)/max(e.y,.3)*dep*.5+n.xz*dep*.35;vec4 b1=texture2D(nT,bp*.11),b2=texture2D(nT,bp*.29+.4);
 vec3 bed=mix(mix(soil,r1,.55),r2,b1.r*.8)*(.35+.9*b2.r)*(1.-.6*smoothstep(.45,.75,b1.g));
 float caus=pow(texture2D(nT,bp*.2+n.xz*.12+t*.02).g,3.)*2.2*(1.-over);
 vec3 lit=amb*.8+sunC*.55;float crest=smoothstep(.1,1.,o)*A+max(sg.y*sg.y+sg.x*sg.x,0.)*.4;
 float thin=clamp(crest*1.1,0.,1.)*(.4+.6*max(dot(e.xz,-sun.xz),0.)); // light glows through the thin tops of waves
 vec3 body=mix(deep,shallow,clamp(.12+.45*fo+.3*(n1.r-.5)+.12*gs,0.,.8))*lit+shallow*sunC*thin*.5+shallow*amb*thin*.25;
 vec3 c=mix(body,bed*lit*(1.+caus),T);
 c=mix(c,refl,clamp(fr,0.,1.));
 float sp=max(dot(r,sun),0.);c+=sunC*(pow(sp,380.)*3.2+pow(sp,60.)*.12)*(1.-over)*(1.-min(fo,1.));
 // foam: streaks and nets where it is thin, solid white where water breaks
 float st=smoothstep(.25,.9,-v.w);vec4 l1=fm(p+1.7,f*mix(1.,1.5,st),mix(vec2(.17,.1),vec2(.3,.045),st)),l2=fm(p+5.,f,vec2(.55,.34));
 float net=l1.g*.62+l2.g*.38,fine=mix(.5,n3.g,far);
 float cov=clamp(fo*(.42+.75*n1.r)+min(crest,.8)*.42*smoothstep(.12,.5,A)+st*.4,0.,1.25);
 float foam=smoothstep(.98-cov*.95,1.18-cov*.72,net+.22*fine);float milk=smoothstep(.3,1.1,cov)*.35; // bubbles under the surface
 c=mix(c,mix(shallow,vec3(.8,.88,.86),.55)*lit,milk);
 vec3 fc=vec3(.95,.975,.97)*(amb*.98+sunC*(.22+.5*max(dot(n,sun),0.)))*(.42+.42*net+.42*fine);
 c=mix(c,min(fc,vec3(1.05)),clamp(foam*(.72+.4*fine),0.,.96));
 gl_FragColor=vec4(fogged(c,d),1.);`);

const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 40, 24), shader(`varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
`varying vec3 w;void main(){vec3 d=normalize(w);float y=max(d.y,0.);vec3 c=mix(haze,sky,smoothstep(0.,.62,y));
 vec2 q=d.xz/(y+.18);float cl=smoothstep(.5,.78,fb(q*1.1+t*.004)+.25*fb(q*3.6))*smoothstep(.03,.25,y);if(night>0.){vec2 g=vec2(atan(d.x,-d.z)*60.,d.y*70.);vec2 id=floor(g);float r=h2(id+3.);float k=smoothstep(.2,.0,length(fract(g)-.5-.5*(vec2(h2(id+11.),h2(id+27.))-.5)));c+=night*k*step(.86,r)*(.5+.5*sin(t*2.+r*400.))*smoothstep(.05,.3,y);
  float md=dot(d,normalize(sun));c=mix(c,vec3(.95,.96,.88)*(.85+.2*fb(d.xy*60.)),night*smoothstep(.9988,.99895,md));}
 c=mix(c,cloud,cl*.75*(1.-.45*night));c=mix(c,vec3(.74,.77,.79)*(.8+.34*fb(q*.7+t*.006)),over*(.93-.25*smoothstep(.5,1.,y)));c+=flash*vec3(.42,.47,.6)*(.35+cl);
 if(aurora>0.){float z=atan(d.x,-d.z);for(float i=0.;i<2.;i++){float b=.2+i*.17+.07*sin(z*(2.3+i)+t*.12+i*2.)+.09*(ns(vec2(z*3.+t*.06,i*9.))-.5),k=smoothstep(b-.035,b+.02,y)*exp(-max(y-b,0.)*(6.+i*2.));c+=aurora*k*(.45+.75*ns(vec2(z*34.+t*.25,i*5.)))*(.35+.8*ns(vec2(z*2.2-t*.04,i+4.)))*mix(vec3(.12,.85,.5),vec3(.5,.22,.8),smoothstep(.03,.32,y-b));}}
 float s=max(dot(d,sun),0.);c+=(1.-over)*sunC*(pow(s,900.)*3.*(1.-night)+pow(s,14.)*.16);
 float az=atan(d.x,-d.z);float rd=ridge*(.35+.55*ns(vec2(az*3.+9.,1.))+.35*ns(vec2(az*9.,4.))+.13*ns(vec2(az*31.,7.)));
 float m=1.-smoothstep(rd-.003,rd+.003,d.y);vec3 mc=mix(r0*.8,vec3(.82,.88,.96),snow*smoothstep(.35,.62,d.y/ridge+.3*ns(vec2(az*40.,d.y*50.))));mc*=.6+.45*ns(vec2(az*22.+d.y*18.,2.));
 c=mix(c,mix(mc,haze,.5),m);gl_FragColor=vec4(c,1.);`, { side: THREE.BackSide, depthWrite: false }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x8a6a4a, 1.7), sunL = new THREE.DirectionalLight(0xffeac8, 3);
sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024); sunL.shadow.bias = -.0012; sunL.shadow.normalBias = .02;
Object.assign(sunL.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); scene.add(hemi, sunL, sunL.target);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, ...o });

/* ---------- geometry helpers ---------- */
function merge(parts) { // [geometry, colour, or nothing to keep its own]
  const pos = [], nor = [], cl = [];
  for (const [g0, c] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; const k = c && col(c);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); if (!c) cl.push(...g.attributes.color.array); else for (let i = 0; i < g.attributes.position.count; i++) cl.push(k.r, k.g, k.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); return g;
}
const frond = a => { const g = new THREE.PlaneGeometry(.62, 3, 2, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getY(i) + 1.5) / 3, x = p.getX(i) * (1 - u * .8) * (.4 + u * 1.6 > 1 ? 1 : .4 + u * 1.6); p.setXYZ(i, x, 6 + 1.1 * u - 2.4 * u * u - Math.abs(x) * .5, u * 2.6); } g.computeVertexNormals(); return g.rotateY(a); };
const PALM = merge([[new THREE.CylinderGeometry(.11, .19, 6.1, 7).translate(0, 3, 0), '#8a7355'], ...[...Array(10)].map((_, i) => [frond(i * .628 + (i % 2) * .15), i % 2 ? '#4f9a35' : '#3d8230']), [new THREE.IcosahedronGeometry(.2, 1).translate(.15, 5.85, .1), '#6b4a2a']]);
const CACTUS = merge([[2.9, .27, 0, 1.5], [.75, .17, .8, 2.2], [.6, .16, -.75, 1.65]].map(([h, r, x, y]) => [new THREE.CapsuleGeometry(r, h, 5, 9).translate(x, y, 0), '#5d8a4c']).concat([[.42, 1.72], [-.4, 1.25]].map(([x, y]) => [new THREE.CapsuleGeometry(.15, .5, 4, 8).rotateZ(1.57).translate(x, y, 0), '#4f7a42'])));
const plant = new THREE.MeshLambertMaterial({ vertexColors: true, side: 2 });

// trees made of leaf and needle sprays; the picture is drawn here: leaves on the left half, a conifer bough on the right
const rnd1 = (k => () => { k = (k * 16807) % 2147483647; return k / 2147483647; })(77);
const leafTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), g = v => `rgb(${v},${v},${v})`;
  for (let i = 0; i < 420; i++) { const a = rnd1() * 6.3, r = 116 * Math.sqrt(rnd1()) * (.72 + .28 * Math.sin(a * 5 + 1)); x.fillStyle = g(120 + 135 * (i / 420) * (.5 + .5 * rnd1()) | 0); x.beginPath(); x.ellipse(128 + r * Math.cos(a), 128 + r * Math.sin(a), 5 + rnd1() * 6, 3 + rnd1() * 3, rnd1() * 6.3, 0, 7); x.fill(); }
  x.lineCap = 'round'; for (let i = 0; i < 900; i++) { const u = rnd1(), px = 384, py = 246 - u * 236, l = (1 - u * .8) * (40 + 70 * rnd1()), q = rnd1() < .5 ? -1 : 1; x.strokeStyle = g(130 + 120 * rnd1() * (i / 520) | 0); x.lineWidth = 3 + rnd1() * 3; x.beginPath(); x.moveTo(px + q * l * rnd1() * .5, py); x.lineTo(px + q * l, py - 12 - 22 * rnd1()); x.stroke(); }
  x.fillStyle = '#fff'; x.fillRect(0, 0, 12, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const foliage = new THREE.MeshLambertMaterial({ vertexColors: true, side: 2, map: leafTex, alphaTest: .3 });
foliage.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; // light both faces of a leaf alike
function tree(h, r, sprays) { // sprays: [x, y, z, size, half of the picture, yaw, tilt, shade]
  const P = [], N = [], C = [], T = [], tr = new THREE.CylinderGeometry(r * .3, r, h, 6).translate(0, h / 2, 0).toNonIndexed(), k = col('#4c4034');
  P.push(...tr.attributes.position.array); N.push(...tr.attributes.normal.array); for (let i = 0; i < tr.attributes.position.count; i++) { C.push(k.r, k.g, k.b); T.push(.01, .985); }
  const v = V(0, 0, 0), e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const [x, y, z, s, half, yaw, tilt, sh] of sprays) { e.set(tilt, yaw, 0); const o = half ? .5 : 0;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * s * (half ? .62 : 1), half ? (b + 1) * s : b * s, 0).applyEuler(e); P.push(x + v.x, y + v.y, z + v.z); const n = V(x + v.x, (y + v.y - h * .55) * .7 + 1, z + v.z).normalize(); N.push(n.x, n.y, n.z); C.push(sh, sh, sh); T.push(o + (a * .485 + .5) * .5, b * .475 + .5 - (half ? 0 : .015)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return g; }
const FIR = tree(7.6, .15, [...Array(72)].map((_, i) => { const u = i / 71, a = i * 2.4; return [0, 1.1 + u * 5.9, 0, .26 + (1 - u) * .82, 1, a, 1.8 - u * .55 + rnd1() * .3, .75 + .35 * rnd1() + .25 * u]; }));
const LEAFY = tree(4.6, .16, [...Array(40)].map(() => { const a = rnd1() * 6.3, y = rnd1(), r = 1.75 * Math.sin(Math.PI * (.14 + .8 * y)) * (.45 + .55 * rnd1()); return [Math.cos(a) * r, 1.5 + y * 4.1, Math.sin(a) * r, .6 + rnd1() * .4, 0, rnd1() * 6.3, (rnd1() - .5) * 1.4, .55 + .5 * y * (.6 + .4 * rnd1())]; }));
const SHRUB = tree(.5, .04, [...Array(9)].map((_, i) => [(rnd1() - .5) * 1.1, .3 + rnd1() * .5, (rnd1() - .5) * 1.1, .45 + rnd1() * .25, 0, i * 1.3, (rnd1() - .5), .6 + rnd1() * .4]));
// boulders that line the banks
const STONES = [1, 2, 3].map(q => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = .7 + .5 * noise(x * 1.3 + q * 9, z * 1.3 + y) + .16 * noise(x * 4 + q, z * 4 + y * 3); p.setXYZ(i, x * m * 1.15, y * m * .72, z * m); } g.computeVertexNormals(); return g; });
const stoneMat = new THREE.MeshLambertMaterial({ flatShading: true });

/* ---------- build a river ---------- */
let world = null, chunks = [], bagObjs = [];
const OFF = [-6, -3.5, -2, -1, -.3, .3, 1.2, 2.4, 4, 6, 8, 10.5, 13, 15.5, 18, 21, 24, 27, 30, 34, 38, 43, 49, 56, 64, 74, 86, 102, 125, 160];
function build(river) {
  if (world) { scene.remove(world); world.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
  R = river; world = new THREE.Group(); scene.add(world); chunks = []; bagObjs = [];
  const d = R.def, L = d.look, set = (k, h) => U[k].value.set(h);
  set('deep', L.deep); set('shallow', L.shallow); ['r0', 'r1', 'r2'].forEach((k, i) => set(k, L.rock[i])); set('soil', L.soil); set('grass', L.grass);
  const forest = d.shape !== 'canyon' && !d.tree && !d.lava && !d.night, over = L.over ?? (d.night || d.lava ? 0 : forest ? .92 : d.tree === 'cactus' ? .25 : .55), mix = (k, h, a) => U[k].value.lerp(col(h), a); U.over.value = over;
  mix('deep', d.shape === 'alpine' ? '#5f8a84' : '#44574b', over * .75); mix('shallow', d.shape === 'alpine' ? '#a9cbc4' : '#8fa89c', over * .75); if (forest) { mix('grass', '#46512c', .6); mix('soil', '#6b6350', .5); } set('sky', L.sky); set('haze', L.haze);
  mix('haze', '#c3cbcc', over * .8); mix('sky', '#aeb8bb', over * .9); U.sunC.value.set(...L.sun).multiplyScalar(1 - .68 * over); U.amb.value.set(...L.amb).lerp(V(.52, .55, .56), over * .8).multiplyScalar(1 + .3 * over); R.amb = U.amb.value.clone(); U.snow.value = d.snow; U.murk.value = L.murk ?? (d.tree === 'amazon' ? 4 : d.shape === 'alpine' ? .55 : .85); U.lava.value = d.lava || 0; U.night.value = d.night || 0; U.aurora.value = d.aurora || 0; U.flash.value = 0; rain.visible = !!d.rain; set('cloud', L.cloud || '#fffbf5'); SUN.set(...(L.dir || [-.72, .62, -.3])).normalize(); sunL.intensity = 3 * (L.light || 1) * (1 - .72 * over); hemi.intensity = 1.7 * (L.light || 1) * (1 + .4 * over); U.ridge.value = d.ridge; U.bands.value = d.shape === 'canyon' ? 1 : .15; U.fogD.value = scene.fog.density = d.fog; scene.fog.color.copy(U.haze.value);
  sunL.color.setRGB(...L.sun.map(v => v / 1.3)); hemi.groundColor.set(L.rock[1]);
  const add = (geo, m, order, s) => { const o = new THREE.Mesh(geo, m); o.renderOrder = order; o.userData.own = 1; geo.computeBoundingSphere(); world.add(o); chunks.push({ o, s }); };
  const grid = (rows, cols, flip) => { const ix = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, c = a + cols, e = c + 1; flip ? ix.push(a, c, b, b, c, e) : ix.push(a, b, c, b, e, c); } return ix; };
  const CH = 60, cols = Math.min(76, Math.ceil(R.wMax / .55)) + 1;
  for (let s0 = R.S0; s0 < R.S1 - CH; s0 += CH) {
    // water
    const rows = CH + 1, n = rows * cols, pos = new Float32Array(n * 3), aA = new Float32Array(n), aF = new Float32Array(n), aV = new Float32Array(n * 4), aP = new Float32Array(n * 3);
    for (let i = 0; i < rows; i++) { const s = s0 + i, w = R.width(s) * .54, c = R.cx(s); for (let j = 0; j < cols; j++) { const q = i * cols + j, x = c + (j / (cols - 1) * 2 - 1) * w;
      pos.set([x, R.base(x, s), -s], q * 3); aA[q] = R.amp(x, s); aF[q] = R.foam(x, s); const f = R.flow(x, s); aV[q * 4] = f[0]; aV[q * 4 + 1] = f[1]; aP.set([R.phase(s), R.wk(s), R.depth(x, s)], q * 3); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = i * cols + j, y = q => pos[q * 3 + 1], a = Math.max(0, i - 1) * cols + j, b = Math.min(rows - 1, i + 1) * cols + j, l = i * cols + Math.max(0, j - 1), r = i * cols + Math.min(cols - 1, j + 1);
      aV[q * 4 + 2] = (y(r) - y(l)) / (pos[r * 3] - pos[l * 3]); aV[q * 4 + 3] = (y(b) - y(a)) / ((b - a) / cols); }
    const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['aA', aA, 1], ['aF', aF, 1], ['aV', aV, 4], ['aP', aP, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, z)); g.setIndex(grid(rows, cols)); add(g, waterMat, 3, s0);
    // walls and the rocks in this stretch
    const P = [], W = [], I = []; const tr = CH / 3 + 1;
    for (const side of [-1, 1]) { const o = P.length / 3;
      for (let i = 0; i < tr; i++) { const s = s0 + i * 3, e = R.elev(s), c = R.cx(s), hw = R.width(s) / 2; for (const d of OFF) { const m = Math.min(1.6, Math.max(0, d) * .3), jx = (noise(s * .23, d * .4 + side * 7) - .5) * m, js = 0; P.push(c + side * (hw + d + jx), e + R.land(side, d, s), -s - js); W.push(e); } }
      for (const k of grid(tr, OFF.length, side < 0)) I.push(o + k); }
    for (const r of R.rocks) if (r.s >= s0 && r.s < s0 + CH) { const b = new THREE.IcosahedronGeometry(1, r.r > 1.6 ? 3 : 2), p = b.attributes.position, wl = R.elev(r.s), o = P.length / 3, cs = Math.cos(r.rot), sn = Math.sin(r.rot);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = .78 + .42 * noise(x * 1.7 + r.rot * 9, z * 1.7 + y * 1.3) + .12 * noise(x * 5 + y * 4, z * 5 + r.rot);
        P.push(r.x + (x * cs - z * sn) * m * r.r * 1.06, wl - .25 + y * m * (r.h + .45), -r.s + (x * sn + z * cs) * m * r.r * 1.06); W.push(wl); I.push(o + i); } }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('wl', new THREE.Float32BufferAttribute(W, 1)); h.setIndex(I); add(h, rockMat, 0, s0);
    // plants
    const wild = d.tree === 'amazon', sets = [[wild ? LEAFY : FIR, []], [{ palm: PALM, amazon: PALM, cactus: CACTUS }[d.tree] || LEAFY, []], [SHRUB, []]], thick = wild || forest || d.night && d.shape !== 'canyon', olive = col('#59663a'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = V(0, 1, 0);
    let k = s0 * 31 + d.seed; const rn = () => { const v = Math.sin(++k * 91.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 64 * d.trees * (thick ? 1.9 : 1); i++) { const side = rn() < .5 ? -1 : 1, s = s0 + rn() * CH, dd = 1.6 + 7 * R.inner(side, s) + rn() ** (thick ? 2.1 : 1.5) * (d.shape === 'valley' || d.shape === 'alpine' ? 90 : R.bench(s) + 14), y = R.land(side, dd, s), sl = Math.abs(R.land(side, dd + 1.2, s) - y);
      if (sl > (d.shape === 'alpine' ? 1.6 : 1) || y > 34 && d.snow) continue; const broad = rn() < (thick ? .25 + d.gold * .6 : d.gold), small = rn() < (thick ? .22 : .35) || dd < 2.6; const z = small ? .7 + rn() * .9 : (.75 + rn() * .8) * (wild && !broad ? 2.5 : thick ? 1.7 : 1);
      const leaf = d.leaf ? rn() < .7 : rn() < d.gold * .55;
      const c = small ? col(L.grass).lerp(olive, .4).multiplyScalar(.7 + rn() * .5) : broad && !d.tree ? (leaf ? col((d.leaf || ['#c09a3c', '#8f9a42'])[rn() < .6 ? 0 : 1]) : col('#6a7d44')).multiplyScalar(.75 + rn() * .4) : broad ? col('#ffffff').multiplyScalar(.75 + rn() * .4) : col(wild ? ['#4c7a30', '#5f9038', '#3d6a34'][rn() * 3 | 0] : d.lava ? '#4a3a34' : rn() < .5 ? '#4f6a42' : '#5f7850').multiplyScalar(.75 + rn() * .5);
      M.compose(V(R.cx(s) + side * (R.width(s) / 2 + dd), R.elev(s) + y - .25, -s), Q.setFromAxisAngle(up, rn() * 6.3), V(z, z * (.85 + rn() * .35), z)); sets[small ? 2 : broad ? 1 : 0][1].push([M.clone(), c]); }
    for (const [geo, list] of sets) if (list.length) { const o = new THREE.InstancedMesh(geo, geo.attributes.uv ? foliage : plant, list.length); list.forEach(([m, c], i) => { o.setMatrixAt(i, m); o.setColorAt(i, c); }); o.computeBoundingSphere(); world.add(o); chunks.push({ o, s: s0 }); }
  }
  // boulders along both banks, thicker on gravel bars
  for (let s0 = R.S0; s0 < R.S1 - CH; s0 += CH) { let k = s0 * 17 + d.seed; const rn = () => { const v = Math.sin(++k * 78.2) * 43758.5; return v - Math.floor(v); }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    for (const geo of STONES) { const n = d.tree === 'amazon' ? 9 : 46, o = new THREE.InstancedMesh(geo, stoneMat, n); for (let i = 0; i < n; i++) { const side = rn() < .5 ? -1 : 1, s = s0 + rn() * CH, bar = R.inner(side, s), dd = .1 + rn() ** 1.6 * (d.shape === 'gorge' ? Math.min(3.4, R.bench(s) * .5) : 3.4 + 7 * bar), z = (.28 + rn() ** 2.4 * 1.25) * (1 - .35 * bar);
        M.compose(V(R.cx(s) + side * (R.width(s) / 2 + dd), R.elev(s) + R.land(side, dd, s) + z * .12, -s), Q.setFromEuler(E.set(rn() * .5, rn() * 6.3, rn() * .5)), V(z * (.8 + rn() * .6), z, z)); o.setMatrixAt(i, M);
        o.setColorAt(i, (forest ? col(rn() < .16 ? '#a88968' : '#8d8f8a') : col(L.rock[rn() * 3 | 0]).lerp(col('#8d8f8a'), d.lava ? 0 : .2)).multiplyScalar(.55 + rn() * .5)); }
      o.computeBoundingSphere(); world.add(o); chunks.push({ o, s: s0 }); } }
  for (const b of R.bags) { const o = new THREE.Mesh(BAG, bagMat); o.position.set(b.x, 0, -b.s); world.add(o); bagObjs.push({ ...b, o, done: false }); }
  // take-out banner
  { const s = R.FINISH, w = R.width(s) / 2 + 2, e = R.elev(s), c = R.cx(s), cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#ffc81f'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#1d1a05'; x.font = '800 92px "National Park",sans-serif'; x.textAlign = 'center'; x.fillText('Take-out', 512, 96);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 1.5, 24), 2.4), new THREE.MeshBasicMaterial({ map: tx, side: 2 })); b.position.set(c, e + 6.4, -s); world.add(b);
    limb(world.add(new THREE.Mesh(CYL, ropeMat)).children.at(-1), V(c - w - 3, e + 7.6, -s), V(c + w + 3, e + 7.6, -s), .05); for (const q of [-1, 1]) limb(world.add(new THREE.Mesh(CYL, mat('#6a4a30'))).children.at(-1), V(c + q * (w + 3), e - 1, -s), V(c + q * (w + 3), e + 8, -s), .16); }
}
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10), Y = V(0, 1, 0), tmp = V(0, 0, 0), ropeMat = mat('#f1ead8');
function limb(m, a, b, r) { tmp.subVectors(b, a); const l = tmp.length() || .01; m.position.copy(a).addScaledVector(tmp, .5); m.quaternion.setFromUnitVectors(Y, tmp.divideScalar(l)); m.scale.set(r, l, r); return m; }
const BAG = merge([[new THREE.CapsuleGeometry(.3, .6, 6, 12).rotateZ(1.57).translate(0, .15, 0), '#ff7a1f'], [new THREE.TorusGeometry(.31, .035, 6, 14).rotateY(1.57).translate(.22, .15, 0), '#22312f'], [new THREE.TorusGeometry(.31, .035, 6, 14).rotateY(1.57).translate(-.22, .15, 0), '#22312f']]), bagMat = new THREE.MeshLambertMaterial({ vertexColors: true });

/* ---------- raft and people ---------- */
const raft = new THREE.Group(); raft.rotation.order = 'YXZ'; scene.add(raft);
const shadowy = o => { o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
{ const pts = [], n = 28; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** .5 * .8, z = Math.sign(s) * Math.abs(s) ** .62 * 2.05; pts.push(V(x, .2 + .34 * smooth(1.2, 2.1, Math.abs(z)), z)); }
  const curve = new THREE.CatmullRomCurve3(pts, true), yel = mat('#e4e0d2', { roughness: .5 }), grey = mat('#8f999c', { roughness: .55 }), dark = mat('#23282b', { roughness: .7 }), rope = [];
  raft.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, .275, 18, true), yel));
  for (let i = 0; i < 12; i++) { const u = i / 12, p = curve.getPointAt(u), q = curve.getTangentAt(u), b = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .045, 18, 1, true), dark); b.position.copy(p); b.quaternion.setFromUnitVectors(Y, q); raft.add(b); }
  for (let i = 0; i < 48; i++) { const p = curve.getPointAt(i / 48); rope.push(V(p.x * 1.2, p.y + .2 - (i % 4 ? .07 : 0), p.z * 1.075)); }
  raft.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope, true), 160, .017, 6, true), ropeMat));
  for (const z of [-.72, .42, 1.2]) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(.215, 1.2, 8, 16).rotateZ(Math.PI / 2), grey), b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .045, 18, 1, true).rotateZ(Math.PI / 2), dark); t.position.set(0, .25, z); b.position.copy(t.position); raft.add(t, b); }
  const fl = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, 3.9), mat('#b9c0c0', { roughness: .85 })); fl.position.y = .06; raft.add(fl);
  for (let i = -3; i < 4; i++) { const r = new THREE.Mesh(new THREE.CapsuleGeometry(.05, 3.3, 4, 8).rotateX(Math.PI / 2), mat('#c8cdcb', { roughness: .85 })); r.position.set(i * .2, .08, 0); raft.add(r); }
  for (const q of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, .05, .85), mat('#5a6b70', { roughness: .85 })); w.position.set(0, .28, q * 1.95); w.rotation.x = -q * .62; raft.add(w); }
  shadowy(raft);
  // an invisible lid, so river water never shows inside the raft
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x * 1.08, p.z * 1.03))), lid = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, side: 2 })); lid.position.y = .4; lid.renderOrder = 2; raft.add(lid); }

// people: sculpted parts merged into a few meshes each. They face -z; y 0 is the seat.
const bone = (a, b, ra, rb, seg = 12) => { const d = V(0, 0, 0).subVectors(b, a), l = d.length(); return new THREE.CylinderGeometry(rb, ra, l, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.divideScalar(l))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, r < .03 ? 9 : 14, r < .03 ? 7 : 10).scale(sx, sy, sz).translate(x, y, z);
const tube = (pts, r, seg = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, r < .01 ? 5 : 7);
const turned = (prof, seg = 24, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len);
const shadeOf = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const DARK = '#1d2326', cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: 2 }), gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28 });
// a sleeve: thicker at the muscle, a dark gasket at the wrist
const sleeveGeo = (prof, cuff) => { const g = turned(prof, 14), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(g.attributes.position.getY(i) > cuff ? .16 : 1, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const UPPER = sleeveGeo([[1.12, -.5], [1.24, -.3], [1.18, -.05], [1, .25], [.92, .5]], 9), LOWER = sleeveGeo([[1.1, -.5], [1.2, -.3], [1.08, -.05], [.86, .22], [.74, .355], [.8, .36], [.8, .5]], .3);
// a hand closed round a bar along y, wrist towards +z; q is which hand
const fist = q => merge([[ball(0, 0, .036, .043, .95, 1.05, .62), '#ffffff'], [bone(V(0, 0, .035), V(0, -.004, .085), .03, .027), '#ffffff'], ...[-.034, -.012, .011, .033].map((y, i) => [tube([...Array(6)].map((_, k) => { const a = (.25 + k * .82) * q, r = .034 - k * .0012; return V(Math.sin(a) * r, y + (i - 1.5) * .0006 * k, Math.cos(a) * r + .004); }), .0112 - Math.abs(i - 1.3) * .0009, 12), '#ffffff']), [tube([V(-q * .018, .018, .05), V(-q * .038, .03, .022), V(-q * .036, .04, -.008), V(-q * .014, .042, -.032)], .0125, 10), '#ffffff'], [ball(-q * .014, .042, -.032, .0125), '#ffffff']]);
const palmOpen = q => merge([[ball(0, 0, 0, .05, .85, .42, 1), '#ffffff'], ...[-.03, -.01, .01, .03].map((x, i) => [bone(V(x * .9, 0, -.035), V(x * 1.35, -.006, -.105 - .012 * (1.5 - Math.abs(i - 1.5))), .0125, .0095, 8), '#ffffff']), [bone(V(-q * .03, 0, .01), V(-q * .072, -.004, -.038), .0135, .01, 8), '#ffffff']]);
const FIST = [fist(1), fist(-1)], HB = new THREE.Matrix4(), hx_ = V(0, 0, 0), hz_ = V(0, 0, 0), tx_ = V(0, 0, 0);
function rig(sleeve, r, skin = '#c98f68') { const g = new THREE.Group(), sk = mat(skin, { roughness: .62, vertexColors: true }), cl = new THREE.MeshStandardMaterial({ color: sleeve, roughness: .7, vertexColors: true }), plain = mat(sleeve, { roughness: .7 }), shaft = new THREE.Mesh(CYL, mat('#2b7fa6', { roughness: .4 })), blade = new THREE.Mesh(new THREE.CapsuleGeometry(.105, .3, 4, 12).scale(1, 1, .16), mat('#f0dc1e', { roughness: .45 })), grip = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .1, 4, 8).rotateZ(1.57), mat('#f0dc1e'));
  const arms = [0, 1].map(i => ({ up: new THREE.Mesh(UPPER, cl), lo: new THREE.Mesh(LOWER, cl), el: new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 12, 9), plain), sh: new THREE.Mesh(new THREE.SphereGeometry(r * 1.28, 12, 9), plain), h: new THREE.Mesh(FIST[i], sk) }));
  for (const a of arms) { a.h.scale.setScalar(r / .05 * 1.06); g.add(a.up, a.lo, a.el, a.sh, a.h); } g.add(shaft, blade, grip); const T = V(0, .3, -.3), B = V(.6, .2, -.6);
  const blade2 = blade.clone(); blade2.visible = false; g.add(blade2);
  // a kayak paddle: a blade at both ends, l and r are where the ends point
  g.oar = (l, b, k, sh) => { grip.visible = false; blade2.visible = true; T.lerp(l, k); B.lerp(b, k); const c = T.clone().add(B).multiplyScalar(.5), dir = B.clone().sub(T).normalize(), H = 1.02, end = q => c.clone().addScaledVector(dir, q * H); limb(shaft, end(-1), end(1), .016); blade.position.copy(end(1.08)); blade2.position.copy(end(-1.08)); blade.quaternion.copy(shaft.quaternion); blade2.quaternion.copy(shaft.quaternion); hands([[0, c.clone().addScaledVector(dir, -.31), dir], [1, c.clone().addScaledVector(dir, .31), dir]], sh); };
  g.pose = (t, b, k, sh) => { grip.visible = true; blade2.visible = false; T.lerp(t, k); B.lerp(b, k); const dir = V(0, 0, 0).subVectors(B, T), l = dir.length(); dir.divideScalar(l); limb(shaft, T, B, .016); blade.position.copy(B).addScaledVector(dir, .12); blade.quaternion.copy(shaft.quaternion); grip.position.copy(T); grip.quaternion.copy(shaft.quaternion); tx_.set(1, 0, 0).applyQuaternion(shaft.quaternion);
    const lowHand = T.clone().addScaledVector(dir, Math.min(.62, l * .55)); const right = b.x > t.x;
    hands([[right ? 0 : 1, T, tx_], [right ? 1 : 0, lowHand, dir]], sh); };
  const hands = (list, sh) => { list.forEach(([i, h, ax]) => { const a = arms[i], s = sh[i], e = s.clone().lerp(h, .5); e.y -= .13; e.x += Math.sign(s.x) * .1;
      hz_.subVectors(e, h); hz_.addScaledVector(ax, -hz_.dot(ax)); if (hz_.lengthSq() < 1e-5) hz_.set(0, 0, 1); hz_.normalize(); hx_.crossVectors(ax, hz_); a.h.quaternion.setFromRotationMatrix(HB.makeBasis(hx_, ax, hz_)); a.h.position.copy(h);
      const w = h.clone().addScaledVector(hz_, r * 1.35); limb(a.up, s, e, r); limb(a.lo, e, w, r * .86); a.el.position.copy(e); a.sh.position.copy(s); }); };
  return shadowy(g); }
function legsGeo(side, kneel, c = '#23282d') { const out = []; for (const q of [-1, 1]) { const hip = V(q * .085, .05, .01), knee = kneel ? V(q * .2, .02, -.36) : V(q * .13 - side * .12, .08, -.38), ank = kneel ? V(q * .16, -.21, -.1) : V(q * .13 - side * .2, -.27, -.31), mid = hip.clone().lerp(knee, .4), calf = knee.clone().lerp(ank, .35), f = kneel ? .55 : 1;
    out.push([ball(hip.x, hip.y, hip.z, .098), c], [bone(hip, mid, .095, .092), c], [bone(mid, knee, .092, .066), c], [ball(knee.x, knee.y, knee.z, .068), c], [ball(knee.x, knee.y + .022, knee.z - .024, .055, 1, .95, .8), '#454f55'], [bone(knee, calf, .064, .066), c], [bone(calf, ank, .066, .044), c], [bone(ank.clone().add(V(0, .045, 0)), ank.clone().add(V(0, -.02, 0)), .05, .052), DARK], [ball(ank.x, ank.y - .035, ank.z - .045 * f, .058, .86, .72, 1.75 * f + .3), DARK], [new THREE.BoxGeometry(.088, .018, .2 * f + .03).translate(ank.x, ank.y - .07, ank.z - .045 * f), '#8d969a']); } return out; }
const WHO = { // skin, hair colour and style, eyes
  Mo: ['#8a5a3c', '#1b1512', 'short', '#3a2415', 1], Juno: ['#e0ac86', '#8c3f1c', 'pony', '#3f7d5a'], Ash: ['#c98f68', '#3a271b', 'curly', '#5a3b22'], Bea: ['#f0c3a2', '#d9b45c', 'braids', '#3c6ea5'], solo: ['#c98f68', '#4a3020', 'short', '#4a3420'], helm: ['#c98f68', '#4a3020', 'short', '#4a3420'] };
function person(helmet, pfd, sleeve, side, who = 'helm') { const g = new THREE.Group(), body = new THREE.Group(), [skin, hair, style, iris, beard] = WHO[who], trim = shadeOf(pfd, .55), lip = shadeOf(skin, .72), P = Math.PI;
  const oval = o => o.scale(1.14, 1, .8), rows = (r, y0, y1, n) => { const a = []; for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4); a.push([r + .012 * Math.abs(Math.sin(u * n * P)) - .05 * smooth(.72, 1, u), lerp(y0, y1, u)]); } return a; };
  // jacket, then a foam vest in front and back panels with straps, buckles and a reflective band
  const parts = [[oval(turned([[.144, .1], [.143, .15], [.166, .3], [.172, .4], [.145, .48], [.085, .53], [.062, .56]])), sleeve], [oval(turned([[.001, -.04], [.13, -.03], [.153, .04], [.146, .13]])), '#23282d']];
  for (const mid of [0, P]) { const t = 1.4; parts.push([oval(turned([[.16, .1], ...rows(.196, .11, .47, 4), [.13, .47]], 20, mid - t, t * 2)), pfd], [oval(turned([[.2115, .325], [.2125, .35]], 20, mid - .95, 1.9)), '#e8eee9']); for (const q of [-1, 1]) parts.push([oval(turned([[.158, .1], [.2, .13], [.2, .42], [.15, .47]], 1, mid + q * t - .02, .04)), trim]); }
  for (const y of [.165, .275]) parts.push([oval(turned([[.202, y - .012], [.2095, y], [.202, y + .012]], 28)), DARK], [new THREE.BoxGeometry(.05, .036, .016).translate(0, y, -.176), '#e9c22a']);
  for (const q of [-1, 1]) parts.push([tube([V(q * .1, .44, .125), V(q * .105, .515, .06), V(q * .105, .525, -.02), V(q * .1, .44, -.13)], .024), pfd], [tube([V(q * .1, .45, .143), V(q * .105, .537, .062), V(q * .105, .547, -.02), V(q * .1, .45, -.148)], .009), DARK]);
  parts.push([new THREE.BoxGeometry(.11, .085, .03).translate(.075, .225, -.158), trim], [new THREE.BoxGeometry(.105, .012, .034).translate(.075, .262, -.159), DARK], [bone(V(-.09, .36, -.158), V(-.09, .31, -.166), .009, .009, 8), '#ff7a1f'], [tube([V(-.028, .47, .1), V(-.026, .5, .135), V(.026, .5, .135), V(.028, .47, .1)], .008), DARK]);
  parts.push(...(who === 'solo' ? [] : legsGeo(side, false)), [bone(V(0, .5, .005), V(0, .63, -.005), .056, .05), skin], [oval(turned([[.075, .53], [.066, .575], [.058, .575]], 18)), DARK]);
  body.add(new THREE.Mesh(merge(parts), cloth));
  // head, turning at the neck
  const skull = new THREE.SphereGeometry(.112, 26, 20), p = skull.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) * .87, y = p.getY(i) * 1.13, z = p.getZ(i); const low = smooth(.01, -.12, y); x *= 1 - .3 * low; z = z > 0 ? z * (1 - .42 * low) : z * (1 - .06 * low) - .012 * smooth(-.07, -.115, y); const socket = Math.exp(-(((Math.abs(x) - .036) / .02) ** 2) - ((y - .012) / .016) ** 2); if (z < 0) z += .005 * socket; p.setXYZ(i, x, y, z); } skull.computeVertexNormals();
  const hp = [[skull, skin], [ball(0, -.018, -.114, .0165, .85, .8, 1), skin], [bone(V(0, .02, -.1), V(0, -.014, -.117), .0085, .0125, 10), skin], [tube([V(-.029, -.05, -.0935), V(-.014, -.0565, -.1015), V(0, -.0585, -.1035), V(.014, -.0565, -.1015), V(.029, -.05, -.0935)], .0042, 10), lip]];
  for (const q of [-1, 1]) hp.push([ball(q * .036, .012, -.0905, .0158, 1.15, .95, .7), '#f7f5f0'], [ball(q * .0355, .012, -.1003, .0085, 1, 1, .45), iris], [ball(q * .0355, .012, -.1036, .0043, 1, 1, .4), '#0c0c0e'], [tube([V(q * .019, .0395, -.0985), V(q * .037, .0455, -.096), V(q * .057, .037, -.085)], .0045, 8), style === 'braids' ? '#a07a34' : hair], [tube([V(q * .02, .0225, -.1), V(q * .036, .0285, -.1005), V(q * .053, .021, -.0915)], .0034, 8), shadeOf(skin, .62)], [ball(q * .1, -.005, .006, .024, .42, 1.1, .8), skin], [ball(q * .108, -.004, .002, .013, .3, 1, .7), lip]);
  const back = new THREE.SphereGeometry(.12, 20, 12, P * 1.03, P * .94, .9, style === 'short' ? 1.1 : 1.35).rotateY(P).scale(.92, 1.08, .98).translate(0, .004, .006); hp.push([back, hair]);
  if (beard) { const b = new THREE.SphereGeometry(.1125, 24, 10, 0, P * 2, 1.98, 1.1), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i) * 1.13, low = smooth(.01, -.12, y), z = q.getZ(i); q.setXYZ(i, q.getX(i) * .9 * (1 - .28 * low), y - .004, z > 0 ? z * .55 : z * (1.01 - .05 * low) - .012 * smooth(-.07, -.115, y)); } b.computeVertexNormals(); hp.push([b, hair]); }
  if (style === 'pony') hp.push([tube([V(0, -.03, .1), V(0, -.055, .15), V(.008, -.13, .165), V(-.004, -.21, .15), V(.004, -.27, .165)], .026, 18), hair], [ball(.004, -.275, .166, .024, 1, 1.5, 1), hair], [new THREE.TorusGeometry(.025, .008, 6, 14).rotateX(.9).translate(0, -.04, .122), '#2fb7a5']);
  if (style === 'braids') for (const q of [-1, 1]) for (let k = 0; k < 7; k++) hp.push([ball(q * (.082 + .012 * Math.sin(k * 1.2)), -.05 - k * .031, .055 + .012 * Math.sin(k), .023 - k * .0012, 1, .95, 1), k === 6 ? '#e2553f' : hair]);
  if (style === 'curly') for (let k = 0; k < 26; k++) { const a = -1.75 + 3.5 * ((k * .618) % 1), y = -.095 + .1 * (k % 5) / 4; hp.push([ball(Math.sin(a) * .1, y, Math.cos(a) * .1 + .006, .022 + .006 * (k % 3) / 2), hair]); }
  for (const q of [-1, 1]) hp.push([tube([V(q * .108, .02, -.015), V(q * .1, -.05, -.02), V(q * .062, -.105, -.045), V(0, -.137, -.062)], .0062, 14), DARK]); hp.push([new THREE.BoxGeometry(.026, .014, .012).translate(.052, -.112, -.052), '#e9c22a']);
  const head = new THREE.Mesh(merge(hp), cloth), shell = new THREE.SphereGeometry(.146, 32, 16, 0, P * 2, 0, 1.62).scale(.93, 1, 1.07), hh = [[shell, helmet], [turned([[.1445, -.012], [.152, -.01], [.152, .008], [.1445, .012]], 32).scale(.93, 1, 1.07), DARK], [new THREE.SphereGeometry(.147, 20, 4, P * 1.2, P * .6, 1.45, .2).scale(.95, 1, 1.24).translate(0, .012, .008), shadeOf(helmet, .7)]];
  for (const q of [-1, 0, 1]) { hh.push([tube([.35, .6, .85, 1.1].map(a => V(q * .052, Math.cos(a) * Math.sqrt(1 - q * q * .13) * .1475, Math.sin(a) * .157 * Math.sqrt(1 - q * q * .1))), .0085, 10), DARK], [tube([.35, .6, .85].map(a => V(q * .052, Math.cos(a) * Math.sqrt(1 - q * q * .13) * .1475, -Math.sin(a) * .157 * Math.sqrt(1 - q * q * .1))), .0085, 10), DARK]); if (q) hh.push([ball(q * .112, -.012, .004, .044, .42, 1, .9), shadeOf(helmet, .8)]); }
  const helm_ = new THREE.Mesh(merge(hh.map(([a, c]) => [a.translate(0, .035, .006), c])), gloss); head.position.set(0, .69, -.012); helm_.position.copy(head.position); for (const m of [head, helm_]) { m.rotation.order = 'YXZ'; body.add(m); }
  const arm = rig(sleeve, .05, skin); shadowy(body); g.add(body, arm); g.body = body; g.arm = arm; g.side = side;
  g.look = (x, y) => { head.rotation.set(x, y, 0); helm_.rotation.set(x, y, 0); }; return g; }
const mates = [['Mo', '#2f6fd0', '#26305c', '#b3222e', -1, -1.2], ['Juno', '#2f6fd0', '#26305c', '#b3222e', 1, -1.2], ['Ash', '#3b7bd4', '#b3222e', '#e9a21d', -1, -.12], ['Bea', '#e3c62b', '#26305c', '#2b3f9c', 1, -.12]].map(([name, h, p, sl, side, z], i) => { const g = person(h, p, sl, side, name); g.home = V(side * .68, .46, z); g.position.copy(g.home); raft.add(g); return { name, g, side, out: false, ph: i * .08, el: $('c' + i) }; });
const me = rig('#e9a21d', .04); me.position.set(0, .5, 1.45); raft.add(me);
me.legs = new THREE.Mesh(merge(legsGeo(0, false)), cloth); me.legs.receiveShadow = true; me.add(me.legs);

/* ---------- spray ---------- */
const NP = 900, sp = { p: new Float32Array(NP * 3), v: new Float32Array(NP * 3), a: new Float32Array(NP * 2), i: 0 }, spG = new THREE.BufferGeometry();
spG.setAttribute('position', new THREE.BufferAttribute(sp.p, 3)); spG.setAttribute('a', new THREE.BufferAttribute(sp.a, 2));
const spray = new THREE.Points(spG, shader(`attribute vec2 a;varying float al;void main(){vec4 q=viewMatrix*vec4(position,1.);al=clamp(a.x*1.6,0.,1.)*smoothstep(.4,1.4,-q.z);gl_Position=projectionMatrix*q;gl_PointSize=min(a.y*700./max(-q.z,.3),90.);}`, `varying float al;void main(){float r=length(gl_PointCoord-.5);float k=smoothstep(.5,.12,r)*al*.75;if(k<.01)discard;gl_FragColor=vec4(vec3(.93,.97,.97)*(amb+sunC*.45),k);`, { transparent: true, depthWrite: false }));
spray.frustumCulled = false; spray.renderOrder = 6; scene.add(spray);
function splash(x, y, s, n, v, size = .1, spread = .6) { if (n > 4) Water.poke(x, s, -Math.min(.22, n * v * .0009), Math.min(.8, n * .02), .7 + Math.min(1.3, n * .02)); for (let k = 0; k < n; k++) { const i = sp.i = (sp.i + 1) % NP; sp.p.set([x + (Math.random() - .5) * spread, y, -s + (Math.random() - .5) * spread], i * 3); sp.v.set([(Math.random() - .5) * v, Math.random() * v, (Math.random() - .5) * v - G.vs * .55], i * 3); sp.a[i * 2] = .5 + Math.random() * .7; sp.a[i * 2 + 1] = size * (.3 + Math.random()); } }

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
