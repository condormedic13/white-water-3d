// The camera's finishing touches. The river is drawn into a picture in memory, with its depth, and then:
// contact shadows and sun shadows worked out from the depth, a glow around bright light,
// planar reflections (a second, mirrored view for the water to use), volumetric fog, motion blur and colour grading.
const Post = (() => {
  const gl = renderer.getContext(), ok = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  let tier = 0, W = 1, H = 1, main = null, under = null, seen = true, fog = null, shade = null, glow = null, glow2 = null, mirror = null, fresh = true;
  const HALF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const X = { cT: { value: null }, dT: { value: null }, fT: { value: null }, aT: { value: null }, bT: { value: null }, apx: { value: new THREE.Vector2() }, aOn: { value: 0 }, bOn: { value: 0 }, dir: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, now: { value: new THREE.Matrix4() }, eye: { value: V(0, 0, 0) }, px: { value: new THREE.Vector2() }, fpx: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, blur: { value: 0 }, mist: { value: 0 }, sunS: { value: V(0, 0, 0) }, gLo: { value: V(1, 1, 1) }, gHi: { value: V(1, 1, 1) }, vig: { value: .24 }, steps: { value: 14 } };
  const uni = { ...U, ...X }, vs = 'varying vec2 uv_;void main(){uv_=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const HEAD = `varying vec2 uv_;uniform highp sampler2D dT;uniform sampler2D cT,fT,nT,aT,bT;uniform vec2 apx,dir;uniform float aOn,bOn;uniform mat4 inv,prev,now;uniform vec3 eye,sunS,gLo,gHi;uniform vec2 px,fpx;uniform float blur,mist,vig,steps;uniform vec4 refP;
vec3 at(vec2 u,float z){vec4 q=inv*vec4(vec3(u,z)*2.-1.,1.);return q.xyz/q.w;}
uniform vec2 nf;float away(vec2 u){return nf.x/(nf.y-texture2D(dT,u).r);} // distance along the view, straight from the depth
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
  const pass = f => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: COMMON + HEAD + f, depthTest: false, depthWrite: false, toneMapped: false });
  // fog: walk along the line of sight, adding light scattered by mist that hugs the river. Sun comes through in shafts
  const fogM = pass(`float mistAt(vec3 p){float h=max(dot(refP.xyz,p)+refP.w,0.);if(h>22.)return 0.;vec2 q=p.xz*.021+vec2(t*.006,t*.011);float n=textureLod(nT,q,0.).r*.65+textureLod(nT,p.xz*.063+vec2(h*.05-t*.012,h*.03),0.).r*.35;return exp(-h*.2)*smoothstep(.22,.8,n)*2.;}
void main(){float z=texture2D(dT,uv_).r;vec3 p=at(uv_,min(z,.99995)),v=p-eye;float d=length(v);v/=d;float L=min(d,130.),j=ign(gl_FragCoord.xy),n=steps,T=1.;vec3 S=vec3(0.);
 vec3 a=normalize(cross(sun,vec3(.13,1.,.31))),b=cross(sun,a);float mu=dot(v,sun),hg=.4+.6*pow(max(mu,0.),5.)*3.,prevd=0.;
 vec3 air=haze*(.62+.38*over)*(1.+flash)+amb*.12;
 for(float i=0.;i<n;i++){float k=(i+j)/n,e=(i+1.)/n;k*=k;e*=e;vec3 q=eye+v*L*k;float ds=L*e-prevd;prevd=L*e;float den=mist*mistAt(q)*smoothstep(1.5,9.,L*k);if(den<=0.)continue;
  vec2 s2=vec2(dot(q,a),dot(q,b));float shaft=over>.8?.5:smoothstep(.38,.66,textureLod(nT,s2*.035,0.).r*.6+textureLod(nT,s2*.012+.3,0.).r*.4);
  float x=exp(-den*ds);S+=T*(1.-x)*(air+sunC*hg*.55*mix(shaft,.5,over));T*=x;}
 // rays that spread from a low sun, broken up by trees and cliffs
 if(sunS.z>0.&&over<.95&&mu>.35){vec2 st=(sunS.xy-uv_)/8.,u=uv_+st*j;float r=0.,f=1.;for(int i=0;i<8;i++){r+=f*step(.9999,texture2D(dT,clamp(u,0.,1.)).r)*step(abs(u.x-.5),.5)*step(abs(u.y-.5),.5);f*=.876;u+=st;}S+=sunC*sunS.z*r/5.3*pow(max(mu,0.),7.)*.24*(1.-over);}
 gl_FragColor=vec4(S,T);}`);
  // red: how boxed in a spot is (corners and gaps get less sky light). green: whether something on screen stands between it and the sun
  const shadeM = pass(`void main(){float z=texture2D(dT,uv_).r;if(z>.99995){gl_FragColor=vec4(1.);return;}vec3 p=at(uv_,z);float d=away(uv_),j=ign(gl_FragCoord.xy);if(d>110.){gl_FragColor=vec4(1.);return;}
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));if(dot(n,eye-p)<0.)n=-n;float r=clamp(d*.07,.16,1.5),k=min(r*.62/d,.22),o=0.;
 for(float i=0.;i<9.;i++){float a=(i+j)*2.4,q=sqrt((i+.5)/9.)*k;vec2 u=uv_+vec2(cos(a)*px.x/px.y,sin(a))*q;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;vec3 v=at(u,texture2D(dT,u).r)-p;float l=dot(v,v);o+=max(0.,dot(v,n)-.0042*d-.01)/(l+.02*r)*smoothstep(4.*r*r,r*r,l);}
 float ao=clamp(1.-o*r*.62,0.,1.);ao=mix(ao,1.,smoothstep(55.,110.,d));
 float s=0.;if(over<.9&&dot(n,sun)>-.05){float L=min(11.,.7+d*.4);vec3 b=p+n*(.05+d*.006);for(float i=0.;i<11.;i++){float f=(i+j+.15)/11.;vec4 q=now*vec4(b+sun*L*f*f,1.);vec2 u=q.xy/q.w*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float g=q.w-away(u);if(g>.07+q.w*.01&&g<.5+q.w*.09){s=1.-f*.35;break;}}s*=1.-smoothstep(45.,100.,d);}
 gl_FragColor=vec4(ao,1.-s,0.,1.);}`);
  const brightM = pass(`void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec3 q=min(texture2D(cT,uv_+(vec2(i%2,i/2)*2.-1.)*px*1.5).rgb,vec3(6.));float y=max(q.r,max(q.g,q.b));c+=q*smoothstep(.95,1.7,y)/(1.+y*.35);}gl_FragColor=vec4(c*.25,1.);}`);
  const blurM = pass(`void main(){vec3 c=texture2D(bT,uv_).rgb*.2;c+=(texture2D(bT,uv_+dir*1.4).rgb+texture2D(bT,uv_-dir*1.4).rgb)*.21+(texture2D(bT,uv_+dir*3.3).rgb+texture2D(bT,uv_-dir*3.3).rgb)*.13+(texture2D(bT,uv_+dir*5.2).rgb+texture2D(bT,uv_-dir*5.2).rgb)*.06;gl_FragColor=vec4(c,1.);}`);
  const lastM = pass(`float rim(vec2 u,out float z){z=texture2D(dT,u).r;return length(at(u,min(z,.99995))-eye);}
vec3 tap(vec2 u){vec3 c=texture2D(cT,u).rgb;return c.r+c.g+c.b<1e3?max(c,0.):haze*.6;}
void main(){float z,d=rim(uv_,z),da=away(uv_);vec3 p=at(uv_,min(z,.99999));vec3 c=tap(uv_);float j=ign(gl_FragCoord.xy);
 // a touch of sharpening, then the shadows
 if(blur<=0.||d<9.||bOn>.5){vec3 s=c*4.-tap(uv_+vec2(px.x,0.))-tap(uv_-vec2(px.x,0.))-tap(uv_+vec2(0.,px.y))-tap(uv_-vec2(0.,px.y));c=max(c+clamp(s*.13,-.07,.07),0.);}
 // motion blur: where was this spot a frame ago? The boat you sit in moves with you, so it stays sharp
 if(blur>0.){vec4 o=prev*vec4(p,1.);vec2 m=o.w>0.?(uv_-(o.xy/o.w*.5+.5))*blur:vec2(0.);m*=smoothstep(4.6,9.,d);float l=length(m);m*=min(1.,.03/max(l,1e-5));
  if(l>px.x){float w=1.;for(int i=0;i<6;i++){vec2 u=uv_+m*((float(i)+j)/6.-.5);if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;float k=smoothstep(4.,5.6,away(u));c+=tap(u)*k;w+=k;}c/=w;}}
 if(aOn>.5&&z<.99995){vec2 s=vec2(0.);float w=1e-4;for(int i=0;i<4;i++){vec2 u=uv_+(vec2(i%2,i/2)*2.-1.)*apx*.9;float k=1./(.03+min(abs(away(u)-da)/da,9.));s+=texture2D(aT,u).rg*k;w+=k;}s/=w;c*=mix(vec3(.3,.32,.36),vec3(1.),s.r)*mix(vec3(1.),(amb+.06)/(amb+.06+sunC*.5),(1.-s.g)*(1.-over)*.85);}
 if(bOn>.5)c+=texture2D(bT,uv_).rgb*.95;
 if(mist>0.){vec4 f=vec4(0.);float w=0.;for(int i=0;i<4;i++){vec2 u=uv_+(vec2(i%2,i/2)*2.-1.)*fpx;float k=1./(.02+min(abs(away(u)-da)/da,9.));f+=texture2D(fT,u)*k;w+=k;}f/=w;c=c*f.a+f.rgb;}
 // grading: gentle S-curve, tinted shadows and highlights, soft shoulder, darker corners
 c=max(c,0.)*1.05;float y=dot(c,vec3(.25,.62,.13));c*=mix(gLo,gHi,smoothstep(.02,.75,y));c=mix(vec3(y),c,1.12-.06*over);
 c=c*mix(.92,1.06,smoothstep(0.,.35,y));c=mix(c,.62+.38*(1.-exp(-(c-.62)/.38)),step(.62,c));vec2 q=uv_-.5;c*=1.-vig*smoothstep(.12,.62,dot(q,q)*1.5);
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
 gl_FragColor.rgb+=(j-.5)/255.;}`);
  const stage = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new THREE.Mesh(tri, lastM); quad.frustumCulled = false; stage.add(quad);
  const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, flat); };

  function make() { if (!ok) return; main?.depthTexture.dispose(); main?.dispose(); under?.depthTexture.dispose(); under?.dispose(); fog?.dispose(); mirror?.dispose(); shade?.dispose(); glow?.dispose(); glow2?.dispose(); fresh = true; const rk = [.4, .35, .3, 0][tier], fk = [.36, .33, .28, 0][tier], S = k => [Math.max(2, W * k | 0), Math.max(2, H * k | 0)];
    main = new THREE.WebGLRenderTarget(W, H, { ...HALF, samples: [ratio > 1.3 ? 2 : 4, 2, 0, 0][tier] }); main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    under = new THREE.WebGLRenderTarget(W, H, HALF); under.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); renderer.setRenderTarget(under); renderer.clear(); renderer.setRenderTarget(null); U.opT.value = under.texture; U.opZ.value = under.depthTexture;
    fog = fk ? new THREE.WebGLRenderTarget(...S(fk), { ...HALF, depthBuffer: false }) : null; mirror = rk ? new THREE.WebGLRenderTarget(...S(rk), { ...HALF, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }) : null;
    const sk = [.5, .42, 0, 0][tier], bk = [.2, .2, .17, 0][tier]; shade = sk ? new THREE.WebGLRenderTarget(...S(sk), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) : null; glow = bk ? new THREE.WebGLRenderTarget(...S(bk), { ...HALF, depthBuffer: false }) : null; glow2 = bk ? glow.clone() : null; X.aT.value = shade && shade.texture; X.aOn.value = shade ? 1 : 0; X.bOn.value = glow ? 1 : 0; if (shade) X.apx.value.set(1 / shade.width, 1 / shade.height);
    X.cT.value = main.texture; X.dT.value = main.depthTexture; X.fT.value = fog && fog.texture; X.px.value.set(1 / W, 1 / H); if (fog) X.fpx.value.set(1 / fog.width, 1 / fog.height); X.steps.value = [9, 8, 7, 0][tier]; U.refT.value = mirror && mirror.texture; }

  // Just before the first piece of water is drawn, copy what is there so far (bed, banks, rocks), so the water can show it bent and tinted
  function see() { if (seen) return; seen = true; const st = renderer.state, pr = renderer.properties, a = pr.get(main), src = a.__webglMultisampledFramebuffer || a.__webglFramebuffer; st.bindFramebuffer(gl.READ_FRAMEBUFFER, src); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pr.get(under).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, src); }
  // the mirrored camera: the same lens, below the water, looking up. The mirror tilts with the river
  const vc = new THREE.PerspectiveCamera(), n = V(0, 1, 0), O = V(0, 0, 0), pos = V(0, 0, 0), look_ = V(0, 0, 0), rot = new THREE.Matrix4(), clip = new THREE.Vector4(), pl = new THREE.Plane(), q4 = new THREE.Vector4();
  const flip = v => v.addScaledVector(n, -2 * v.dot(n));
  function plane() { const s = clamp(-cam.position.z, R.S0 + 6, R.S1 - 40), a = R.elev(s - 4), b = R.elev(s + 26), k = clamp((b - a) / 30, -.12, .12); n.set(0, 1, k).normalize(); O.set(0, R.elev(s + 3), -s - 3); U.refP.value.set(n.x, n.y, n.z, -n.dot(O)); }
  function reflect() { const on = mirror && cam.position.clone().sub(O).dot(n) > .15 && !canoe.stats.wet; U.refOn.value = on ? 1 : 0; if (!on) return; cam.updateMatrixWorld();
    pos.setFromMatrixPosition(cam.matrixWorld); rot.extractRotation(cam.matrixWorld); look_.set(0, 0, -1).applyMatrix4(rot); flip(look_); vc.up.set(0, 1, 0).applyMatrix4(rot); flip(vc.up); const h = pos.clone().sub(O); flip(h); vc.position.copy(h.add(O)); vc.lookAt(look_.add(vc.position)); vc.far = 240; vc.near = cam.near; vc.updateMatrixWorld(); vc.matrixWorldInverse.copy(vc.matrixWorld).invert(); vc.projectionMatrix.copy(cam.projectionMatrix);
    U.refM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // cut away everything under the water
    pl.setFromNormalAndCoplanarPoint(n, O).applyMatrix4(vc.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const p = vc.projectionMatrix, e = p.elements; q4.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q4)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 + .003; e[14] = clip.w; vc.projectionMatrixInverse.copy(p).invert();
    const hid = []; const hide = o => { if (o.visible) { o.visible = false; hid.push(o); } }; for (const c of chunks) if (c.o.material === waterMat || Math.abs(c.s + 30 - G.s) > (c.far && !c.swap ? 100 : 200)) hide(c.o); for (const o of [...Nature.all, Drift.all[0], Drift.all[1], spray, rain, me, crawl]) hide(o); if (mode !== 'menu' && !G.swim && !Replay.on) hide(raft); hide(Fauna.birds); for (const m of mates) if (m.tag) hide(m.tag);
    const was = []; for (const c of chunks) if (c.far && c.o.visible && c.o.geometry !== c.far) { was.push([c.o, c.o.geometry]); c.o.geometry = c.far; } // the lighter models are plenty for a mirror image
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, vc); renderer.shadowMap.autoUpdate = sh; for (const o of hid) o.visible = true; for (const [o, g] of was) o.geometry = g; }

  // the colours of the light also colour the grade: cool or warm shadows, sunny highlights
  const unit = v => { const y = v.x * .25 + v.y * .62 + v.z * .13; return v.divideScalar(Math.max(y, .01)); };
  const sp3 = V(0, 0, 0), old = V(0, 0, 0), vp = new THREE.Matrix4();
  // nearest first, sky last, so hidden pixels are never worked out: the boat you sit in covers a third of the screen
  sky.renderOrder = 5; raft.traverse(o => { if (o.isGroup) o.renderOrder = -1; });
  return { ok, X, see, get tier() { return tier; }, get mirror() { return mirror; }, passes: { fogM, shadeM, brightM, lastM },
    size() { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); if (v.x === W && v.y === H && main) return; W = v.x; H = v.y; make(); },
    level(k) { k = Math.min(3, k); if (k !== tier || !main) { tier = k; make(); } Nature.amount([1, .6, .35, .2][k]); },
    river(d) { const a = unit(U.amb.value.clone()), s = unit(U.sunC.value.clone()); X.gLo.value.set(1, 1, 1).lerp(a, .28); X.gHi.value.set(1, 1, 1).lerp(s, .12); X.mist.value = .0075 * Math.pow(d.fog / .0045, 1.15) * (d.tree === 'cactus' ? .5 : 1); this.mistK = X.mist.value; fresh = true; },
    render(dt) { plane(); if (!ok) { U.refOn.value = 0; renderer.render(scene, cam); return; } if (!main) this.size(); reflect(); renderer.setRenderTarget(main); U.opP.value.set(1 / W, 1 / H, cam.far * cam.near / (cam.far - cam.near), cam.far / (cam.far - cam.near)); U.opOn.value = 1; seen = false; renderer.render(scene, cam); seen = true;
      X.nf.value.set(cam.far * cam.near / (cam.far - cam.near), cam.far / (cam.far - cam.near)); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); X.now.value.copy(vp); X.inv.value.copy(vp).invert(); X.eye.value.setFromMatrixPosition(cam.matrixWorld); if (old.distanceTo(X.eye.value) > 4) fresh = true; old.copy(X.eye.value); if (fresh) X.prev.value.copy(vp);
      X.blur.value = Replay.on ? 0 : calm || tier > 2 || fresh || mode === 'menu' ? 0 : .34 * Math.min(1, .034 / Math.max(dt, .004)); X.mist.value = fog && !canoe.stats.wet ? this.mistK : 0;
      sp3.copy(cam.position).addScaledVector(SUN, 500); const front = SUN.dot(look_.set(0, 0, -1).transformDirection(cam.matrixWorld)); sp3.project(cam); X.sunS.value.set(sp3.x * .5 + .5, sp3.y * .5 + .5, smooth(.1, .5, front));
      if (X.mist.value) run(fogM, fog); X.aOn.value = shade && !canoe.stats.wet ? 1 : 0; if (X.aOn.value) run(shadeM, shade);
      if (glow) { run(brightM, glow); X.bT.value = glow.texture; X.dir.value.set(1 / glow.width, 0); run(blurM, glow2); X.bT.value = glow2.texture; X.dir.value.set(0, 1 / glow.height); run(blurM, glow); X.bT.value = glow.texture; } run(lastM, null); X.prev.value.copy(vp); fresh = false; } };
})();
