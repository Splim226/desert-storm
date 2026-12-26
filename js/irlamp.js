'use strict';
/* Інфрачервоні прожектори танків. Світло невидиме для ока: його показує лише ПНВ, і тоді ж видно, хто світить.
   Кількість ламп стала (гравець і двоє найближчих), щоб відеокарта не перебудовувала матеріали посеред бою. */
{
const REACH = 520, HALF = .085, tmpD = V3(), tmpP = V3(), Q = new THREE.Quaternion();
const glowTex = () => ctex(canvas(128, 128, g => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(.1, 'rgba(255,255,255,.95)'); k.addColorStop(.24, 'rgba(255,255,255,.34)'); k.addColorStop(.55, 'rgba(255,255,255,.09)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }), 1);
class IRLamps {
  constructor(g) {
    this.g = g; this.L = [0, 1].map(() => { const l = new THREE.SpotLight(0xffffff, 0, REACH, HALF * 1.3, .75, 1.05); l.visible = false; g.scene.add(l, l.target); return l; });
    const tex = glowTex(); this.S = [...Array(9)].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.visible = false; s.renderOrder = 8; g.scene.add(s); return s; });
    /* сам промінь у пилюці: конус, що слабшає вздовж */ const geo = new THREE.CylinderGeometry(HALF * 60, .16, 60, 28, 1, true); geo.translate(0, 30, 0); geo.rotateX(Math.PI / 2);
    this.C = [...Array(5)].map(() => { const c = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { k: { value: 1 } }, vertexShader: 'varying float z;varying float e;void main(){z=position.z/60.;vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);e=abs(dot(n,normalize(p.xyz)));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float z;varying float e;uniform float k;void main(){float a=k*pow(1.-z,1.6)*smoothstep(0.,.75,e);gl_FragColor=vec4(vec3(a),1.);}' })); c.visible = false; c.frustumCulled = false; c.renderOrder = 7; g.scene.add(c); return c; });
  }
  /* нова карта: на денних картах ламп у розрахунку світла немає зовсім */
  world(night) { for (const l of this.L) l.visible = !!night; const h = this.g.head; h.castShadow = !!night; h.shadow.mapSize.set(1024, 1024); h.shadow.bias = -.002; h.shadow.normalBias = .08; h.shadow.camera.near = .6; h.shadow.autoUpdate = false; h.visible = !!night; this.off(); }
  off() { for (const o of [...this.S, ...this.C]) o.visible = false; for (const l of this.L) l.intensity = 0; this.g.head.shadow.autoUpdate = false; }
  /* де лампа й куди світить: разом із гарматою */
  at(v) { const m = v.m, d = m.d.lamp; if (!d) return null; m.root.updateMatrixWorld(true); const part = d[0] === 'g' ? m.gun : m.tur; return { p: part.localToWorld(V3(d[1], d[2], d[3])), d: V3(0, 0, 1).applyQuaternion(m.gun.getWorldQuaternion(Q)) }; }
  aim(l, a, k) { l.intensity = k; l.position.copy(a.p).addScaledVector(a.d, .35); l.target.position.copy(l.position).addScaledVector(a.d, 40); l.target.updateMatrixWorld(); }
  draw(md) {
    const g = this.g, H = g.head, p = g.player; if (!g.w.m.night || g.state === 'menu') return this.off();
    if (md !== 1) { this.off(); const on = g.lights && !md && p && p.alive; if (on) { H.color.set(0xffe6bc); H.angle = .44; H.distance = 170; H.penumbra = .7; H.decay = 1.15; H.shadow.autoUpdate = true; } return; }
    this.off(); const cam = g.cam.position, A = g.vs.filter(v => v.alive && v.ir && v.s.ir).map(v => [v, v.pos.distanceTo(cam)]).sort((a, b) => a[1] - b[1]); let i = 0, s = 0, c = 0;
    for (const [v, D] of A) {
      const a = this.at(v); if (!a) continue; const me = v === p; if (me) this.mine = a; else if (i < 2 && D < 420) this.aim(this.L[i++], a, 170);
      const inside = me && (g.view === 1 || g.zoom); tmpD.subVectors(cam, a.p); const L = tmpD.length() || 1, f = Math.max(0, tmpD.dot(a.d) / L);
      /* відблиск лампи: сліпить того, на кого світить */ if (!inside && s < this.S.length) { const q = this.S[s++]; q.visible = true; q.position.copy(a.p).addScaledVector(a.d, .12); const z = (.5 + 1.2 * f ** 6 + 2.6 * f ** 60) * (.55 + L * .012); q.scale.set(z, z, 1); q.material.opacity = .35 + .65 * f; }
      if (c < this.C.length) { const q = this.C[c++]; q.visible = true; q.position.copy(a.p).addScaledVector(a.d, .1); q.quaternion.setFromUnitVectors(tmpP.set(0, 0, 1), a.d); q.material.uniforms.k.value = inside ? .01 : .085; }
    }
    if (p && p.alive && p.ir && this.mine) { H.color.set(0xffffff); H.angle = HALF * 1.3; H.distance = REACH; H.penumbra = .75; H.decay = 1.05; H.shadow.autoUpdate = true; this.mineOn = true; } else this.mineOn = false;
  }
}
G.IRLamps = IRLamps;
}
