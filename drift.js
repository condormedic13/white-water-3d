// Small things that drift: snow, leaves, petals, embers, fireflies, pollen and dust in the air (the graphics card moves those by itself),
// and on the water, clumps of froth and fallen leaves that ride the simulated current. What a river gets depends on its scenery.
const Drift = (() => {
  const few = matchMedia('(pointer:coarse)').matches, NA = few ? 420 : 1000, NF = few ? 260 : 700, NL = few ? 30 : 64, box = V(32, 14, 32), rnd = Math.random;
  // in the air: a box of specks that travels with the camera
  const X = { ca: { value: col('#fff') }, cb: { value: col('#fff') }, wind: { value: V(0, 0, 0) }, look: { value: new THREE.Vector4() }, how: { value: new THREE.Vector4() } }; // look: size, solidness, sway, glow. how: leaf shape, blinking, 0, 0
  const aG = new THREE.BufferGeometry(), aP = new Float32Array(NA * 3); for (let i = 0; i < NA; i++) aP.set([rnd() * box.x, rnd() * box.y, rnd() * box.z], i * 3); aG.setAttribute('position', new THREE.BufferAttribute(aP, 3));
  const airM = shader(`uniform vec3 wind;uniform vec4 look,how;varying float al,turn,wide;varying vec3 tint;uniform vec3 ca,cb;void main(){vec3 b=vec3(32.,14.,32.),h=b*.5;float i=float(gl_VertexID),a=fract(i*.618),q=fract(i*.7548),r=fract(i*.5698);
 vec3 m=wind*t*(.6+.8*a)+look.z*vec3(sin(t*(.7+q)+i),.35*cos(t*(.9+a)+i*1.7),cos(t*(.6+r)+i*2.3)),p=mod(position+m-cameraPosition+h,b)-h,e=abs(p)/h;vec4 v=viewMatrix*vec4(p+cameraPosition,1.);gl_Position=projectionMatrix*v;
 float px=look.x*(.55+.9*r)*700./max(-v.z,.3);al=look.y*(1.-smoothstep(.75,1.,max(e.x,max(e.y,e.z))))*smoothstep(.7,2.,-v.z)*min(1.,px/1.8)*mix(1.,pow(max(sin(t*(.7+a)+i*3.),0.),5.),how.y);gl_PointSize=clamp(px,1.8,34.);
 turn=t*(.8+2.*a)*(q>.5?1.:-1.)+i;wide=.25+.75*abs(cos(t*(1.+r)+i*2.));tint=mix(ca,cb,q)*mix(amb+sunC*.45,vec3(1.),step(.01,look.w))*(1.+look.w);if(al<.01)gl_Position=vec4(0.,0.,9.,1.);}`,
  `uniform vec4 how;varying float al,turn,wide;varying vec3 tint;void main(){vec2 p=gl_PointCoord-.5;float k;if(how.x>.5){float c=cos(turn),s=sin(turn);p=mat2(c,-s,s,c)*p;p.y/=wide;k=1.-smoothstep(.17,.21,abs(p.y)+p.x*p.x*.95);}else{float r=length(p);k=smoothstep(.5,.1,r);k*=k;}k*=al;if(k<.02)discard;gl_FragColor=vec4(tint,k);`, { transparent: true, depthWrite: false });
  Object.assign(airM.uniforms = { ...airM.uniforms }, X); const air = new THREE.Points(aG, airM); air.frustumCulled = false; air.renderOrder = 7; scene.add(air);

  // on the water: froth. Clumps of bubbles that form where the simulation has thick foam, float along and burst one by one
  const fp = new Float32Array(NF * 3), fa = new Float32Array(NF * 2), fv = new Float32Array(NF * 2), fl = new Float32Array(NF), fG = new THREE.BufferGeometry(); fG.setAttribute('position', new THREE.BufferAttribute(fp, 3).setUsage(THREE.DynamicDrawUsage)); fG.setAttribute('a', new THREE.BufferAttribute(fa, 2).setUsage(THREE.DynamicDrawUsage)); // a = how solid, size
  const froth = new THREE.Points(fG, shader(`attribute vec2 a;varying float al,id,flat_;void main(){vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;id=fract(float(gl_VertexID)*.618);float d=max(-v.z,.3),px=a.y*700./d;al=a.x*smoothstep(1.,2.4,d)*(1.-smoothstep(38.,55.,d))*min(1.,px/3.);flat_=mix(1.15,2.6,smoothstep(3.,22.,d));gl_PointSize=clamp(px,2.,86.);if(al<.01)gl_Position=vec4(0.,0.,9.,1.);}`,
  `varying float al,id,flat_;float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+id*61.)*43758.5);}
void main(){vec2 p=(gl_PointCoord-.5)*vec2(1.,flat_);float r=length(p);if(r>.5)discard;vec2 q=p*17.+id*9.,c=floor(q),f=q-c;float k=0.,sh=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);float n=h1(c+o),z=.35+.45*fract(n*7.3);vec2 e=o+vec2(fract(n*13.1),fract(n*29.7))-f;float in_=step(length((c+o+.5-id*9.)/17.)+n*.2,.46),g=in_*smoothstep(z,z*.8,length(e));if(g>k){k=g;sh=.72+.4*(-e.y/z*.5+.5)+.12*n;}}
 float body=.62*smoothstep(.46,.2,r+.12*h1(floor(q*.5)));if(body>k){k=body;sh=.86;}k*=al;if(k<.03)discard;gl_FragColor=vec4(fogged(vec3(.93,.965,.955)*(amb*.95+sunC*.45)*sh,6.),k);`, { transparent: true, depthWrite: false }));
  froth.frustumCulled = false; froth.renderOrder = 5; scene.add(froth);

  // on the water: fallen leaves and petals, or bits of ice where it snows
  const leafG = new THREE.CircleGeometry(1, 8).scale(1, .52, 1).rotateX(-Math.PI / 2), iceG = new THREE.IcosahedronGeometry(1, 0).scale(1, .42, .75), leafM = mat('#ffffff', { side: 2, roughness: .6 }), leaves = new THREE.InstancedMesh(leafG, leafM, NL), L = [...Array(NL)].map(() => ({ x: 0, s: -999, vx: 0, vs: 0, z: 1, a: rnd() * 6.3, w: rnd() - .5 }));
  leaves.frustumCulled = false; leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(leaves); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(0, 0, 0), S = V(1, 1, 1);

  let ice = false, count = 1, tick = 0, next = 0, owe = 0; const c = {};
  function setup() { const d = R.def, set = (ca, cb, wind, size, solid, sway, glow = 0, leaf = 0, blink = 0, n = 1) => { X.ca.value.set(ca); X.cb.value.set(cb); X.wind.value.set(...wind); X.look.value.set(size, solid, sway, glow); X.how.value.set(leaf, blink, 0, 0); count = n; };
    const tree = d.tree, leafy = d.leaf || d.gold > .3 && !tree && d.shape !== 'canyon';
    if (d.rain) count = 0; else if (d.lava) set('#ff8a2a', '#ffc24d', [.5, .9, .3], .036, 1, .9, 1.9, 0, 0, 1); // embers going up
    else if (d.snow) set('#ffffff', '#e6eef4', [.7, -1.15, .3], .05, .9, .45);
    else if (d.leaf) set(d.leaf[0], d.leaf[1] || d.leaf[0], [.9, -.65, .4], d.leaf[0] === '#f29bbb' ? .085 : .12, 1, .9, 0, 1, 0, .42);
    else if (d.night) set('#d6ff7a', '#ffe98a', [.1, .03, .05], .09, 1, 1.5, 1.6, 0, 1, .75); // fireflies
    else if (tree === 'cactus' || d.shape === 'canyon') set('#e6c39a', '#f2dcc0', [1.7, .02, .6], .022, .6, .6, 0, 0, 0, .8); // dust
    else if (leafy) set('#c98f2e', '#8f9a42', [.8, -.6, .4], .1, 1, .9, 0, 1, 0, .28);
    else if (d.shape === 'gorge') set('#ffffff', '#ffffff', [.35, -.22, .2], .024, .5, .5); // fine drops hanging in the air
    else set('#fff6cf', '#ffffff', [.3, .04, .2], .034, .85, .8, 0, 0, 0, 1); // pollen
    ice = !!d.snow; const on = ice || leafy || tree === 'palm' || tree === 'amazon'; leaves.visible = on; leaves.geometry = ice ? iceG : leafG; const tints = ice ? ['#e8f3f6', '#cfe4ea'] : d.leaf || (tree ? ['#6d8f3c', '#93803a'] : ['#c98f2e', '#8f7a35', '#a8552a']);
    L.forEach((l, i) => { l.s = -999; l.z = ice ? .07 + rnd() ** 2 * .22 : (d.leaf?.[0] === '#f29bbb' ? .055 : .095) * (.8 + rnd() * .6); leaves.setColorAt(i, col(tints[i % tints.length]).multiplyScalar(.8 + rnd() * .35)); }); if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true; fa.fill(0); fl.fill(0); }

  function step(dt) { const lv = [1, 1, .6, .35][Math.min(3, tune.level + BASE)], wet = canoe.stats.wet, n = NF * lv | 0; tick ^= 1; air.visible = count > 0 && !wet; aG.setDrawRange(0, NA * count * lv * (calm ? .4 : 1) | 0); fG.setDrawRange(0, n); froth.visible = !wet;
    for (owe = Math.min(60, owe + dt * n * 3); owe >= 1; owe--) { if (!Water.scum(G.s - 8, G.s + 46, c)) continue; let i = next; for (let k = 0; k < 6 && fl[i] > 0; k++) i = (i + 1) % n; next = (i + 1) % n; if (fl[i] > 0) break; fl[i] = 2.5 + rnd() * 5; fa[i * 2] = 0; fa[i * 2 + 1] = .1 + rnd() * rnd() * .3 * c.f; fp[i * 3] = c.x; fp[i * 3 + 2] = -c.s; fp[i * 3 + 1] = c.y; fv[i * 2] = c.u; fv[i * 2 + 1] = c.v; }
    for (let i = 0; i < n; i++) { if (fl[i] <= 0) { fa[i * 2] = 0; continue; } const k = i * 3; fl[i] -= dt; fp[k] += fv[i * 2] * dt; fp[k + 2] -= fv[i * 2 + 1] * dt; const x = fp[k], s = -fp[k + 2]; if ((i & 1) === tick) { const f = Water.current(R, x, s); if (!f || s < G.s - 14) { fl[i] = 0; fa[i * 2] = 0; continue; } fv[i * 2] = f[0]; fv[i * 2 + 1] = f[1]; }
      fp[k + 1] = R.height(x, s, time) + fa[i * 2 + 1] * .16; fa[i * 2] = Math.min(.92, fa[i * 2] + dt * 1.6, fl[i] * .8); }
    fG.attributes.position.needsUpdate = fG.attributes.a.needsUpdate = true;
    if (leaves.visible) { L.forEach((l, i) => { if (l.s < G.s - 12 || l.s > G.s + 75) { const far = l.s < -900; l.s = G.s + (far ? rnd() * 50 : 40 + rnd() * 22); l.x = R.cx(l.s) + (rnd() - .5) * R.width(l.s) * .85; } if ((i & 1) === tick) { const f = R.flow(l.x, l.s); l.vx = f[0]; l.vs = f[1]; } l.x += l.vx * dt; l.s += l.vs * dt; l.a += (l.w + l.vx * .2) * dt; const w = R.width(l.s) / 2 - .4, m = R.cx(l.s); if (Math.abs(l.x - m) > w) l.x = m + Math.sign(l.x - m) * w;
        for (const r of R.near(l.s)) { const dx = l.x - r.x, ds = l.s - r.s, q = Math.hypot(dx, ds) || .1; if (q < r.r + .15) { l.x = r.x + dx / q * (r.r + .15); l.s = r.s + ds / q * (r.r + .15); } }
        const y = R.height(l.x, l.s, time), a = R.height(l.x + .5, l.s, time), b = R.height(l.x, l.s + .5, time); P.set(l.x, y + (ice ? l.z * .1 : .03), -l.s); E.set(clamp((b - y) * 2, -.9, .9), 0, clamp((a - y) * 2, -.9, .9)); Q.setFromEuler(E); M.makeRotationY(l.a); const q2 = new THREE.Quaternion().setFromRotationMatrix(M); leaves.setMatrixAt(i, M.compose(P, Q.multiply(q2), S.setScalar(l.z))); }); leaves.instanceMatrix.needsUpdate = true; } }
  return { all: [air, froth, leaves], setup, step, get froth() { let n = 0; for (const v of fl) if (v > 0) n++; return n; } };
})();
