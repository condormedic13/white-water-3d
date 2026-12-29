// Procedural instancing: grass and pebbles on the banks. Nothing is stored per plant. The graphics card works out where
// each one goes from its number alone, using a small texture that holds the shape of the banks (bankT, filled in build()).
const NATURE = `uniform highp sampler2D bankT;uniform vec4 bankB;uniform float offs[12];uniform float dens;
float rn(float n){return fract(sin(n*91.345+dens*.001)*47453.5453);}
vec3 bankAt(int side,int row,int col){return texelFetch(bankT,ivec2(col+side*30,row),0).xyz;}
// p = spot on the bank, k = steepness, e = water level; id picks the spot, L metres of river are covered, wrapping as you move
bool spot(float id,float L,float far,out vec3 p,out float k,out float e,out float seed,out float dist){
 float s0=bankB.z-12.,b=rn(id)*L,cyc=ceil((s0-b)/L),s=b+cyc*L;seed=rn(id*1.37+cyc*17.);float d=.15+pow(rn(seed*311.+3.),1.5)*far;int side=rn(seed*97.)<.5?0:1;
 float r=(s-bankB.x)/3.;if(r<0.||r>bankB.y-2.)return false;int row=int(r),j=0;for(int i=0;i<11;i++)if(d>=offs[i])j=i;
 float f=(d-offs[j])/(offs[j+1]-offs[j]),g=fract(r);j+=4;vec3 a=mix(bankAt(side,row,j),bankAt(side,row+1,j),g),c=mix(bankAt(side,row,j+1),bankAt(side,row+1,j+1),g),q=mix(a,c,f);
 p=vec3(q.x,q.y,-s);e=q.z;k=abs(c.y-a.y)/max(abs(c.x-a.x),.05);dist=distance(p,cameraPosition);return true;}
`;
const natureU = { bankT: { value: null }, bankB: { value: new THREE.Vector4() }, offs: { value: OFF.slice(4, 16) }, dens: { value: 1 }, tall: { value: 1 } }; Object.assign(U, natureU);
const Nature = (() => {
  // a tuft: seven curved blades, each three pieces tall
  const P = [], I = [], bl = 7; for (let b = 0; b < bl; b++) for (let i = 0; i < 4; i++) for (const q of i < 3 ? [-1, 1] : [0]) P.push(q, i / 3, b);
  for (let b = 0; b < bl; b++) { const o = b * 7; for (let i = 0; i < 2; i++) { const a = o + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } I.push(o + 4, o + 5, o + 6); }
  const tuft = new THREE.InstancedBufferGeometry(); tuft.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tuft.setIndex(I);
  const HIDE = 'gl_Position=vec4(2.,2.,2.,1.);return;';
  const grassM = shader(NATURE + `uniform float tall;varying vec3 w,vn,tintv;varying float up;void main(){vec3 p;float k,e,seed,d,id=float(gl_InstanceID);w=vn=tintv=vec3(0.);up=0.;
 if(!spot(id+.5,78.,11.,p,k,e,seed,d)){${HIDE}}
 float patchy=ns(p.xz*.33)+.5*ns(p.xz*1.3),h=p.y-e;if(k>.95||h<.12||patchy<.52){${HIDE}}
 float size=(.16+.34*rn(seed*7.7))*tall*smoothstep(.12,.6,h)*smoothstep(.5,.8,patchy)*(1.-smoothstep(48.,65.,d))*smoothstep(.95,.6,k);
 float a=position.z*.898+seed*40.,v=position.y,lean=.35+.5*rn(seed*3.+position.z);vec2 dir=vec2(cos(a),sin(a)),wind=vec2(.7,.4)*(ns(p.xz*.25+t*.9)-.35+.25*sin(t*3.1+seed*40.+p.x))*.55;
 vec3 o=vec3(dir*(.09+lean*v*v*.7)+wind*v*v,v*(1.-.22*lean*v)).xzy;o.xz+=vec2(-dir.y,dir.x)*position.x*.05*(1.-v)*(1.+d*.03);
 w=p+o*size-vec3(0.,.03,0.);vn=normalize(vec3(dir.x*.5,1.,dir.y*.5));up=v;
 float dry=ns(p.xz*.6+9.);tintv=mix(grass,mix(grass,soil,.75),smoothstep(.45,.8,dry)*.75)*(.75+.5*rn(seed*5.));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`varying vec3 w,vn,tintv;varying float up;void main(){float d=length(cameraPosition-w);vec3 v=normalize(cameraPosition-w),n=normalize(vn);
 vec3 c=tintv*mix(.35,1.25,up);float back=pow(max(dot(-v,sun),0.),3.);
 vec3 l=(amb*(.75+.25*n.y)+sunC*(.55*max(dot(n,sun),0.)+.9*back*up))*mix(.45,1.,up);
 vec3 h=normalize(sun+v);gl_FragColor=vec4(fogged(c*l+sunC*.05*up*pow(max(dot(n,h),0.),24.),d),1.);`, { side: 2 });
  const grassO = new THREE.Mesh(tuft, grassM);
  const pb = new THREE.InstancedBufferGeometry(), src = boulder(9, 1, .6); for (const k of ['position', 'normal']) pb.setAttribute(k, src.attributes[k]); pb.setIndex(src.index);
  const pebbleM = shader(NATURE + `varying vec3 w,vn,tint,o;varying float vl,id;void main(){vec3 p;float k,e,seed,d;w=vn=tint=o=vec3(0.);vl=id=0.;
 if(!spot(float(gl_InstanceID)+9000.5,46.,3.6,p,k,e,seed,d)){${HIDE}}
 if(k>1.1){${HIDE}} id=seed;float size=(.035+.17*pow(rn(seed*9.1),3.))*(1.-smoothstep(30.,40.,d))*smoothstep(.3,.5,ns(p.xz*.7)+.2),a=seed*50.;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
 o=position;vec3 q=position*vec3(1.+.5*rn(seed*2.),1.,1.),n=normal;q.xz=m*q.xz;n.xz=m*n.xz;vn=n;w=p+q*size;vl=w.y-e;
 vec3 c=mix(r1,r2,rn(seed*4.));tint=mix(c,vec3(.36,.36,.34),.35)*(.5+.75*rn(seed*6.));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, stoneF);
  const pebbleO = new THREE.Mesh(pb, pebbleM), all = [grassO, pebbleO]; for (const o of all) { o.frustumCulled = false; scene.add(o); }
  let full = [0, 0], cut = 1; const apply = () => { tuft.instanceCount = full[0] * cut | 0; pb.instanceCount = full[1] * cut | 0; grassO.visible = tuft.instanceCount > 0; };
  return { all, amount(k) { cut = k; apply(); },
    // called for each river: record the banks and choose how green they are
    plant(river, d) { const rows = Math.floor((river.S1 - river.S0) / 3), a = new Float32Array(rows * 60 * 4); for (let i = 0; i < rows; i++) { const s = river.S0 + i * 3, e = river.elev(s); for (const side of [0, 1]) for (let j = 0; j < 30; j++) { const q = (i * 60 + side * 30 + j) * 4; bankPoint(river, side ? 1 : -1, OFF[j], s, a, q); a[q + 2] = e; } }
      U.bankT.value?.dispose(); const tx = U.bankT.value = new THREE.DataTexture(a, 60, rows, THREE.RGBAFormat, THREE.FloatType); tx.needsUpdate = true; U.bankB.value.set(river.S0, rows, 0, 0); U.dens.value = d.seed;
      const green = d.lava ? 0 : d.tree === 'cactus' ? .2 : d.shape === 'canyon' ? .4 : d.shape === 'gorge' ? .7 : 1; U.tall.value = d.tree === 'amazon' ? 2.2 : d.tree === 'palm' ? 1.5 : d.shape === 'canyon' ? .8 : 1; full = [15000 * green, 5200]; apply(); },
    follow(s) { U.bankB.value.z = s; } }; })();
