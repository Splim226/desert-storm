'use strict';
/* Прилади спостереження: ПНВ (зелений, підсилює світло) і тепловізор (чорно-білий, показує теплі машини). */
{
const v = x => ({ value: x }), S = G.sight = { md: v(0), gn: v(1), gt: v(1), th: v(0), am: v(new THREE.Vector3(1, 1, 1)) };
/* друга прохідка по шару 1: машини фарбуються кодовим пурпуром, який потім стає білим */
const hot = new THREE.ShaderMaterial({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, vertexShader: `varying vec3 n;varying float r;void main(){vec4 p=vec4(position,1.);vec3 q=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;q=mat3(instanceMatrix)*q;
#endif
r=smoothstep(.4,-2.6,p.z)*.22;n=normalize(normalMatrix*q);gl_Position=projectionMatrix*modelViewMatrix*p;}`, fragmentShader: 'varying vec3 n;varying float r;void main(){float h=.5+.24*max(0.,normalize(n).z)+r;gl_FragColor=vec4(h,0.,h,1.);}' });
S.hot = (r, scene, cam) => { const bg = scene.background, au = r.shadowMap.autoUpdate, L = cam.layers.mask; scene.background = null; scene.overrideMaterial = hot; cam.layers.set(1); r.shadowMap.autoUpdate = false; r.render(scene, cam); r.shadowMap.autoUpdate = au; cam.layers.mask = L; scene.overrideMaterial = null; scene.background = bg; };
let fb = null; const sz = new THREE.Vector2(), O = new THREE.Vector2(0, 0), sc = new THREE.Scene(), cam = new THREE.Camera(), mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: v(null), md: S.md, s: v(0), a: v(1), e: v(1), px: v(new THREE.Vector2()) }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D t;uniform float md,s,a,e;uniform vec2 px;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 k=texture2D(t,u).rgb;vec2 c=(u-.5)*vec2(a,1.);float g=h(floor(u/px/1.6)+fract(s)*91.),o;
if(md>1.5){float q=max(0.,min(k.r,k.b)-k.g);k-=vec3(q,0.,q);float l=dot(k,vec3(.3,.5,.2));o=mix(.05+l*.42,1.,clamp(q*1.25,0.,1.))+(g-.5)*.055+(h(vec2(floor(u.y/px.y/2.),floor(s*30.)))-.5)*.02;gl_FragColor=vec4(vec3(o)*(1.-e*smoothstep(.45,.95,length(c))),1.);}
else{vec3 b=vec3(0.);for(int i=0;i<8;i++){float w=float(i)*.785;b+=texture2D(t,u+vec2(cos(w),sin(w))*px*(i%2==0?5.:11.)).rgb;}b/=8.;float l=dot(k,vec3(.34,.54,.12)),m=dot(b,vec3(.34,.54,.12));o=pow(l,.92)*.92+smoothstep(.55,1.,m)*.35+.035;o+=(g-.5)*(.13-.07*l);o*=1.-e*smoothstep(.42,.86,length(c));gl_FragColor=vec4(vec3(.2,1.,.3)*o+vec3(.55,.2,.5)*smoothstep(.82,1.25,o),1.);}}` }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
/* edge: наскільки темнішають краї (в кабіні — ні) */
S.post = (r, edge) => { r.getDrawingBufferSize(sz); if (!fb || fb.image.width !== sz.x || fb.image.height !== sz.y) { if (fb) fb.dispose(); fb = new THREE.FramebufferTexture(sz.x, sz.y); fb.minFilter = fb.magFilter = THREE.LinearFilter; fb.generateMipmaps = false; } r.copyFramebufferToTexture(O, fb); const U = mat.uniforms; U.t.value = fb; U.s.value = performance.now() / 1000 % 60; U.a.value = sz.x / sz.y; U.e.value = edge; U.px.value.set(1 / sz.x, 1 / sz.y); r.render(sc, cam); };
S.can = id => !!G.SPECS[id].therm; /* тепловізор лише в командирських танках */
}
