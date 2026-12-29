/* How things look: light, materials, screws, horns, wires, the motor label and the controller board.
   Sizes are in millimetres. Screws point down (-z) with the top of the head up. */
window.LOOK = function (T) {
  const lin = c => new T.Color(c).convertSRGBToLinear(), V = (x, y, z) => new T.Vector3(x, y, z);
  const std = (c, rough, metal, more) => new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: rough, metalness: metal || 0 }, more));
  const M = {
    plastic: c => std(c, .52, 0, { envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    steel: () => std(0xd6dade, .24, 1, { envMapIntensity: 1.25 }), black: () => std(0x24282c, .34, .75), zinc: () => std(0xd3d7da, .3, 1),
    dark: () => std(0x15181b, .6, .2), nylon: () => std(0xf3f1ea, .42), rubber: () => std(0x16181a, .5), brass: () => std(0xd2a545, .28, 1)
  };

  // A small photo studio made of glowing panels. Shiny parts reflect it.
  function studio(R) {
    const s = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: new T.Color(.42, .43, .45), side: T.BackSide })); s.add(room);
    const lamp = (x, y, z, w, h, d, p) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(p, p, p * 1.01) })); m.position.set(x, y, z); s.add(m); };
    lamp(0, 0, 9.6, 9, 9, .2, 3.2); lamp(-9.6, -3, 3, .2, 8, 6, 2); lamp(9.6, 4, 2, .2, 5, 8, 1.3); lamp(3, -9.6, 2, 7, .2, 5, 1.5); lamp(0, 0, -9.7, 18, 18, .2, .16);
    const g = new T.PMREMGenerator(R), t = g.fromScene(s, .03).texture; g.dispose(); return t;
  }

  // Smooth curved surfaces while keeping real corners sharp.
  function crease(g, deg) {
    const p = g.attributes.position.array, ix = g.index.array, n = ix.length / 3, fn = new Float32Array(n * 3), at = new Map(), cos = Math.cos(deg * Math.PI / 180);
    const key = i => { const k = i * 3; return Math.round(p[k] * 200) + ',' + Math.round(p[k + 1] * 200) + ',' + Math.round(p[k + 2] * 200); }, ids = new Array(p.length / 3);
    for (let i = 0; i < ids.length; i++) ids[i] = key(i);
    for (let f = 0; f < n; f++) {
      const [a, b, c] = [ix[f * 3] * 3, ix[f * 3 + 1] * 3, ix[f * 3 + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      fn[f * 3] = uy * vz - uz * vy; fn[f * 3 + 1] = uz * vx - ux * vz; fn[f * 3 + 2] = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const q = ids[ix[f * 3 + k]]; let l = at.get(q); if (!l) at.set(q, l = []); l.push(f); }
    }
    const len = f => Math.hypot(fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]) || 1, P = new Float32Array(n * 9), N = new Float32Array(n * 9);
    for (let f = 0; f < n; f++) { const lf = len(f); for (let k = 0; k < 3; k++) {
      const v = ix[f * 3 + k], o = (f * 3 + k) * 3; let x = 0, y = 0, z = 0;
      for (const h of at.get(ids[v])) if ((fn[f * 3] * fn[h * 3] + fn[f * 3 + 1] * fn[h * 3 + 1] + fn[f * 3 + 2] * fn[h * 3 + 2]) / lf / len(h) > cos) { x += fn[h * 3]; y += fn[h * 3 + 1]; z += fn[h * 3 + 2]; }
      const l = Math.hypot(x, y, z) || 1; P.set([p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], o); N.set([x / l, y / l, z / l], o);
    } }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); return out;
  }

  const mesh = (g, m, x, y, z) => { const k = new T.Mesh(g, m); k.position.set(x || 0, y || 0, z || 0); return k; };
  const lathe = (pts, seg) => { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg || 40); g.rotateX(Math.PI / 2); return g; };
  const box = (w, h, d, m, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z);
  const rod = (r, h, m, x, y, z, seg) => { const g = new T.CylinderGeometry(r, r, h, seg || 32); g.rotateX(Math.PI / 2); return mesh(g, m, x, y, z); };
  // Join the pieces of a part that share a look, so the tablet has far less to draw.
  function bake(g) {
    const sets = new Map(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
    g.traverse(k => { if (!k.isMesh || k.userData.hull || k.material.map || k.material.isMeshBasicMaterial) return; const q = k.material, id = [q.color.getHex(), q.roughness, q.metalness, q.side, q.envMapIntensity, q.transparent, q.emissive.getHex()].join(); if (!sets.has(id)) sets.set(id, []); sets.get(id).push(k); });
    sets.forEach(list => {
      if (list.length < 2) return; const parts = list.map(k => { const c = k.geometry.index ? k.geometry.toNonIndexed() : k.geometry.clone(); return c.applyMatrix4(inv.clone().multiply(k.matrixWorld)); });
      const n = parts.reduce((s, p) => s + p.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let at = 0;
      parts.forEach(p => { pos.set(p.attributes.position.array, at); nor.set(p.attributes.normal.array, at); at += p.attributes.position.array.length; });
      const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(pos, 3)); b.setAttribute('normal', new T.BufferAttribute(nor, 3)); list.forEach(k => k.parent.remove(k)); g.add(new T.Mesh(b, list[0].material));
    });
    return g;
  }
  // A box with softened edges.
  function slab(w, h, d, r, m, x, y, z, bevel) {
    const s = new T.Shape(), a = w / 2, b = h / 2, e = bevel === undefined ? Math.min(.4, d * .2) : bevel; r = Math.min(r, a - e, b - e);
    const A = a - e, B = b - e; s.moveTo(-A + r, -B); s.lineTo(A - r, -B); s.absarc(A - r, -B + r, r, -Math.PI / 2, 0); s.lineTo(A, B - r); s.absarc(A - r, B - r, r, 0, Math.PI / 2); s.lineTo(-A + r, B); s.absarc(-A + r, B - r, r, Math.PI / 2, Math.PI); s.lineTo(-A, -B + r); s.absarc(-A + r, -B + r, r, Math.PI, Math.PI * 1.5);
    const g = new T.ExtrudeGeometry(s, { depth: d - e * 2, bevelEnabled: e > 0, bevelSize: e, bevelThickness: e, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -d / 2 + e); return mesh(g, m, x, y, z);
  }

  // ---- screws: domed head with a real cross slot, and a spiral thread
  const SCREW = {
    m3: { hr: 2.8, hh: 2, r: 1.5, len: 6, pitch: .55, tip: 0 }, washer: { hr: 2.7, hh: 1.9, r: 1.5, len: 6, pitch: 1.1, tip: 2, flange: 3.5 },
    m3c: { hr: 2.75, hh: 1.65, r: 1.5, len: 8.35, pitch: .55, tip: 0, flat: true },
    m2: { hr: 1.9, hh: 1.5, r: 1, len: 6, pitch: .8, tip: 1.5 }, m2l: { hr: 1.9, hh: 1.5, r: 1, len: 28, pitch: .8, tip: 1.6, plain: 14, black: true }, m25: { hr: 2.3, hh: 1.6, r: 1.25, len: 4, pitch: .5, tip: 0 }
  };
  function plus(w, l) { const s = [[w, w], [l, w], [l, -w], [w, -w], [w, -l], [-w, -l], [-w, -w], [-l, -w], [-l, w], [-w, w], [-w, l], [w, l]]; return s.map(p => new T.Vector2(p[0], p[1])); }
  // One smooth spiral: the ridge height depends on how far round and how far down you are.
  const threads = {};
  function thread(S) {
    const seg = 24, t0 = S.plain || .3, body = S.len - S.tip, n = Math.ceil((S.len - t0) / S.pitch * 7), cut = S.r * (S.tip ? .68 : .8);
    const at = (z, a) => { // z runs down from the head
      const f = ((z / S.pitch - a / (Math.PI * 2)) % 1 + 1) % 1, h = S.tip ? Math.max(0, 1 - Math.abs(f - .5) / .3) : 1 - Math.abs(f - .5) * 2, taper = z > body && S.tip ? Math.max(.02, 1 - (z - body) / S.tip) : 1;
      return z < t0 ? S.r * .92 : (cut + (S.r - cut) * h * Math.min(1, (z - t0) / .4)) * taper;
    };
    const zs = [0, t0 - .01]; for (let i = 0; i <= n; i++) zs.push(t0 + (S.len - t0) * i / n);
    const pos = [], nor = [], ix = [], w = seg + 1;
    zs.forEach(z => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, r0 = at(z, a), dz = (at(z + .03, a) - at(z - .03, a)) / .06, da = (at(z, a + .05) - at(z, a - .05)) / .1 / Math.max(.05, r0); pos.push(Math.cos(a) * r0, Math.sin(a) * r0, -z); const q = new T.Vector3(Math.cos(a) + Math.sin(a) * da, Math.sin(a) - Math.cos(a) * da, dz).normalize(); nor.push(q.x, q.y, q.z); } });
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + w; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    if (!S.tip) { const c = pos.length / 3; pos.push(0, 0, -S.len); nor.push(0, 0, -1); for (let i = 0; i <= seg; i++) { const q = (c - w + i) * 3; pos.push(pos[q], pos[q + 1], -S.len); nor.push(0, 0, -1); } for (let i = 0; i < seg; i++) ix.push(c, c + 2 + i, c + 1 + i); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
  }
  function screw(kind) {
    const S = SCREW[kind], g = new T.Group(), m = S.black ? M.black() : M.steel(), ft = S.flat ? S.hr - .02 : S.hr * .66, cross = plus(S.hr * .13, S.hr * .52), depth = S.hh * .6;
    const prof = S.flat ? [[S.r * .9, 0], [S.hr, S.hh - .2], [S.hr, S.hh]] : [[S.r * .9, 0], [S.hr * .96, 0], [S.hr, .12], [S.hr, S.hh * .34]]; if (!S.flat) for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2; prof.push([ft + (S.hr - ft) * Math.cos(a), S.hh * .34 + S.hh * .66 * Math.sin(a)]); }
    g.add(mesh(lathe(prof), m));
    if (S.flange) g.add(mesh(lathe([[0, 0], [S.flange - .1, 0], [S.flange, .1], [S.flange, .55], [S.flange - .1, .7], [0, .75]]), m));
    const top = new T.Shape(); top.absarc(0, 0, ft + .01, 0, Math.PI * 2); top.holes.push(new T.Path(cross)); g.add(mesh(new T.ShapeGeometry(top, 24), m, 0, 0, S.hh));
    const pit = new T.ExtrudeGeometry(new T.Shape(cross), { depth, bevelEnabled: false }), pm = M.dark(); pm.side = T.BackSide; g.add(mesh(pit, pm, 0, 0, S.hh - depth + .005));
    const tg = threads[kind] = threads[kind] || thread(S);
    const sm = S.black ? M.black() : M.steel(); sm.roughness = .3; g.add(mesh(tg, sm)); return g;
  }

  // ---- horns: a metal disc with four tapped holes. The main one has teeth in the middle, the assistant one a smooth hole.
  function gearPath(r, d, n) { const p = []; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI; p.push(new T.Vector2(Math.cos(a) * (i % 2 ? r - d : r), Math.sin(a) * (i % 2 ? r - d : r))); } return p; }
  const hole = (x, y, r) => { const p = new T.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
  function plate(outer, holes, d, bevel, z, m, seg) { const s = new T.Shape(); s.absarc(0, 0, outer - bevel, 0, Math.PI * 2); s.holes.push(...holes); const g = new T.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: seg || 40 }); g.translate(0, 0, z + bevel); return mesh(g, m); }
  function horn(main) {
    const g = new T.Group(), m = M.zinc(), k = 4.95, four = r => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(p => hole(p[0] * k, p[1] * k, r));
    const mid = main ? 1.75 : 3.1, inner = M.dark(); inner.color = lin(0x53585d); inner.metalness = .9; inner.roughness = .45;
    g.add(plate(10, four(1.45).concat(hole(0, 0, main ? 3.2 : mid + .1)), 2.4, .22, -1.2, m));
    if (main) { g.add(plate(3.35, [hole(0, 0, mid)], 1.2, .05, -.7, inner)); g.add(plate(4.6, [new T.Path(gearPath(3.02, .28, 25))], 1.7, .1, -2.85, m)); }
    else { g.add(plate(4.9, [hole(0, 0, mid)], .9, .1, -2.05, m)); g.add(mesh(lathe([[mid + .75, 1.215], [mid + .1, 1.0]]), inner)); }
    for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 4; i++) { const t = mesh(new T.TorusGeometry(1.42, .11, 5, 20), inner, x * k, y * k, .8 - i * .5); g.add(t); }
    // Faint turning marks from the lathe.
    for (const r of [8.9, 7.9]) { const t = mesh(new T.RingGeometry(r, r + .06, 64), std(0x9da3a8, .5, .8), 0, 0, 1.207); g.add(t); }
    return g;
  }
  function nut() {
    const g = new T.Group(), s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = i / 3 * Math.PI; s[i ? 'lineTo' : 'moveTo'](3.05 * Math.cos(a), 3.05 * Math.sin(a)); } s.closePath(); s.holes.push(hole(0, 0, 1.45));
    const e = new T.ExtrudeGeometry(s, { depth: 2.1, bevelEnabled: true, bevelSize: .12, bevelThickness: .15, bevelSegments: 2 }); e.translate(0, 0, .15); g.add(mesh(e, M.steel()));
    for (let i = 0; i < 4; i++) g.add(mesh(new T.TorusGeometry(1.45, .1, 5, 20), M.dark(), 0, 0, .4 + i * .5)); return g;
  }
  function standoff() {
    const g = new T.Group(), s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = i / 3 * Math.PI; s[i ? 'lineTo' : 'moveTo'](2.7 * Math.cos(a), 2.7 * Math.sin(a)); } s.closePath(); s.holes.push(hole(0, 0, 1.2));
    const e = new T.ExtrudeGeometry(s, { depth: 9.6, bevelEnabled: true, bevelSize: .18, bevelThickness: .2, bevelSegments: 2 }); e.translate(0, 0, .2); g.add(mesh(e, M.nylon())); return g;
  }

  // ---- drawings on parts
  function paper(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
  const SANS = 'Arial, Helvetica, sans-serif';
  function motorLabel() {
    return paper(320, 400, (x, w, h) => {
      x.fillStyle = '#101214'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.fillStyle = '#eceff1'; x.font = `700 40px ${SANS}`; x.fillText('HV BUS SERVO', w / 2, 62, 290);
      x.fillStyle = '#d9dcdf'; x.fillRect(0, 88, w, 210); x.fillStyle = '#15181a'; x.font = `700 84px ${SANS}`; x.fillText('HX-30HM', w / 2, 222, 290); x.fillStyle = '#eceff1'; x.font = `700 40px ${SANS}`; x.fillText('Hiwonder', w / 2, 360, 280);
    });
  }
  function tape(text) {
    return paper(320, 200, (x, w, h) => { x.fillStyle = '#f6f2e6'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(120,100,60,.07)'; for (let i = 0; i < w; i += 7) x.fillRect(i, 0, 2, h);
      x.fillStyle = '#1b2a4a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${text.length > 1 ? 88 : 160}px "Bradley Hand", "Segoe Print", "Marker Felt", "Comic Sans MS", cursive`; x.save(); x.translate(w / 2, h / 2 + 6); x.rotate(-.04); x.fillText(text, 0, 0, w - 30); x.restore(); });
  }
  // Things that sit on the motor: gear, label, sockets.
  function dressMotor(g) {
    const teeth = new T.Shape(gearPath(2.95, .3, 25)); teeth.holes.push(hole(0, 0, 1.25)); const gear = new T.ExtrudeGeometry(teeth, { depth: 3.2, bevelEnabled: true, bevelSize: .1, bevelThickness: .15, bevelSegments: 1 });
    g.add(mesh(gear, M.brass(), 12.5, 0, 14.3)); g.add(mesh(new T.RingGeometry(3.1, 6.2, 48), M.dark(), 12.5, 0, 14.62));
    g.add(rod(2.95, 3, M.steel(), 12.5, 0, -16)); g.add(rod(1.2, .1, M.dark(), 12.5, 0, -17.53));
    for (const y of [-5.2, 5.2]) g.add(socket(-1.5, y));
  }
  function socket(x, y) {
    const g = new T.Group(), m = M.nylon(); g.position.set(x, y, -17.6); g.rotation.z = Math.PI / 2; // 9 mm along the motor's width
    g.add(box(9.2, .7, 2.6, m, 0, 2.3, 0), box(9.2, .7, 2.6, m, 0, -2.3, 0), box(.7, 5.2, 2.6, m, 4.25, 0, 0), box(.7, 5.2, 2.6, m, -4.25, 0, 0), box(8, 4.2, .3, std(0xb9b7b0, .7), 0, 0, 1.1));
    for (const i of [-1, 0, 1]) g.add(box(.6, .6, 2, M.brass(), i * 2.4, 0, .1)); return g;
  }

  // ---- wires. A bundle of strands that bends smoothly, with its ends pointing where the plugs point.
  function wire(o) {
    const S = o.strands || 3, r = o.r || .75, gap = o.gap || r * 2, N = o.seg || 56, K = o.sides || 8, count = S * (N + 1) * (K + 1), P = new Float32Array(count * 3), Q = new Float32Array(count * 3), ix = [];
    for (let s = 0; s < S; s++) for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = s * (N + 1) * (K + 1) + i * (K + 1) + k, b = a + K + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(Q, 3)); g.setIndex(ix);
    const m = new T.Mesh(g, o.mat || std(0x17191b, .46, 0, { envMapIntensity: .9 })); m.frustumCulled = false;
    const n = V(), b = V(), t = V(), pt = V(), v = V(), T0 = V();
    m.bend = (curve, sideA, sideB) => {
      const pts = [], tan = []; for (let i = 0; i <= N; i++) { pts.push(curve.getPoint(i / N)); tan.push(curve.getTangent(i / N)); }
      const nor = []; n.copy(sideA || V(1, 0, 0)); n.addScaledVector(tan[0], -n.dot(tan[0])).normalize(); nor.push(n.clone());
      for (let i = 1; i <= N; i++) { n.addScaledVector(tan[i], -n.dot(tan[i])).normalize(); nor.push(n.clone()); }
      let turn = 0; if (sideB) { v.copy(sideB).addScaledVector(tan[N], -sideB.dot(tan[N])).normalize(); b.crossVectors(nor[N], v); turn = Math.atan2(b.dot(tan[N]), nor[N].dot(v)); if (turn > Math.PI / 2) turn -= Math.PI; if (turn < -Math.PI / 2) turn += Math.PI; }
      for (let i = 0; i <= N; i++) {
        t.copy(tan[i]); n.copy(nor[i]).applyAxisAngle(t, turn * i / N); b.crossVectors(t, n);
        for (let s = 0; s < S; s++) { pt.copy(pts[i]).addScaledVector(n, (s - (S - 1) / 2) * gap);
          for (let k = 0; k <= K; k++) { const a = k / K * Math.PI * 2, q = (s * (N + 1) * (K + 1) + i * (K + 1) + k) * 3; T0.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); Q[q] = T0.x; Q[q + 1] = T0.y; Q[q + 2] = T0.z; P[q] = pt.x + T0.x * r; P[q + 1] = pt.y + T0.y * r; P[q + 2] = pt.z + T0.z * r; } }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.boundingBox = null; g.boundingSphere = null; m.curve = curve;
    };
    return m;
  }
  // The white three-pin plug on a motor cable. It pushes in along -z and the wires leave along +z.
  function plug3() {
    const g = new T.Group(), w = M.nylon(); g.add(slab(7.6, 3.7, 7, .3, w, 0, 0, 2.6)); g.add(slab(5, .8, 5, .2, w, 0, 2.1, 3)); for (const i of [-1, 0, 1]) { g.add(rod(.95, .3, M.dark(), i * 2.2, 0, 6.05, 16)); g.add(box(1, .3, 2.4, std(0x9a9a92, .6), i * 2.2, -1.75, 2.4)); } return g;
  }
  function usbC() { const g = new T.Group(); g.add(slab(8.3, 2.5, 6.4, 1.2, M.steel(), 0, 0, 0)); g.add(slab(11.6, 6.2, 17, 2.4, M.rubber(), 0, 0, 11.4, 1)); g.add(rod(2.4, 6, M.rubber(), 0, 0, 22.4)); g.add(rod(2.8, 1, M.rubber(), 0, 0, 21.5), rod(2.8, 1, M.rubber(), 0, 0, 23.6)); return g; }
  function barrel() {
    const g = new T.Group(); g.add(rod(2.75, 9.5, M.steel(), 0, 0, 0)); g.add(rod(1.1, .2, M.dark(), 0, 0, -4.72)); g.add(rod(2.8, .7, M.rubber(), 0, 0, -3.6));
    g.add(mesh(lathe([[0, 21], [3.6, 21], [4.4, 19], [5, 9], [5, 5], [4.4, 4.4], [0, 4.4]]), M.rubber())); for (let i = 0; i < 4; i++) g.add(rod(3.1 - i * .15, 1.2, M.rubber(), 0, 0, 22 + i * 1.9)); g.add(rod(2.1, 9, M.rubber(), 0, 0, 25)); return g;
  }

  // ---- the controller board, laid out from Hiwonder's picture of it (1 pixel there is 0.0372 mm)
  const BX = p => (p - 591) * .0372, BY = p => (447 - p) * .0372;
  const PARTS = { servo: [309, 82], jump: [904, 335], power: [280, 700], usb: [878, 795] };
  function board() {
    const g = new T.Group(), s = new T.Shape(), a = 21, b = 16.5, r = 2.4; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    for (const x of [-18.5, 18.5]) for (const y of [-14, 14]) s.holes.push(hole(x, y, 1.35));
    const pcb = new T.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false, curveSegments: 16 }); pcb.translate(0, 0, -.8); g.add(mesh(pcb, std(0x202427, .55)));
    const art = paper(2048, 1609, (x, W, H) => {
      const k = W / 42; const X = p => (BX(p) + 21) * k, Y = p => (16.5 - BY(p)) * k, F = .0372 * k; x.fillStyle = '#26292c'; x.fillRect(0, 0, W, H);
      x.strokeStyle = '#2f3437'; x.lineWidth = 5; for (let i = 0; i < 26; i++) { const y = 90 + i * 57; x.beginPath(); x.moveTo(150 + (i * 131) % 500, y); x.lineTo(500 + (i * 211) % 900, y); x.lineTo(560 + (i * 211) % 900, y + 60); x.lineTo(900 + (i * 97) % 1000, y + 60); x.stroke(); }
      x.fillStyle = '#e8ebec'; x.strokeStyle = '#e8ebec'; const t = (v, px, py, size, al) => { x.font = `600 ${size * F}px Menlo, Consolas, monospace`; x.textAlign = al || 'center'; x.fillText(v, X(px), Y(py)); };
      for (const [px, l] of [[240, '-'], [308, '+'], [376, 'S'], [548, '-'], [614, '+'], [682, 'S'], [846, '-'], [899, '+'], [952, 'S']]) t(l, px, 186, 38);
      t('TTL', 757, 308, 40); t('Servo', 731, 346, 40); t('USB', 757, 388, 40); t('TTL', 1095, 216, 38); t('RX', 1030, 278, 38); t('TX', 1030, 345, 38); t('GND', 1020, 413, 38); t('MAX:14V', 345, 408, 40); t('PW', 1079, 509, 34); t('RX', 1079, 606, 34); t('TX', 1079, 704, 34); t('USB', 878, 666, 40); t('+', 467, 676, 56); t('−', 691, 676, 56);
      x.lineWidth = 5; for (const [y0, y1] of [[266, 325], [344, 403]]) { x.beginPath(); x.moveTo(X(832), Y(y0)); x.lineTo(X(812), Y(y0)); x.lineTo(X(812), Y(y1)); x.lineTo(X(832), Y(y1)); x.stroke(); }
      x.save(); x.translate(X(72), Y(570)); x.rotate(-Math.PI / 2); x.font = `700 ${52 * F}px ${SANS}`; x.textAlign = 'center'; x.fillText('Hiwonder', 0, 0); x.restore(); x.save(); x.translate(X(118), Y(570)); x.rotate(-Math.PI / 2); x.font = `600 ${34 * F}px Menlo, Consolas, monospace`; x.textAlign = 'center'; x.fillText('BusLinker-V3.0', 0, 0); x.restore();
      x.strokeStyle = '#c9a85a'; x.lineWidth = 9; for (const q of [[93, 71], [1088, 71], [93, 823], [1088, 823]]) { x.beginPath(); x.arc(X(q[0]), Y(q[1]), 1.65 * k, 0, 7); x.stroke(); }
    });
    const top = new T.ShapeGeometry(s, 16), uv = top.attributes.uv, tp = top.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (tp.getX(i) + 21) / 42, (tp.getY(i) + 16.5) / 33); g.add(mesh(top, new T.MeshStandardMaterial({ map: art, roughness: .5 }), 0, 0, .815));
    const Z = .8, W = M.nylon(), D = std(0x1a1c1e, .42), tin = std(0xdfe2e4, .3, 1), tan = std(0xc99a63, .5), res = std(0x24272a, .4);
    const chip = (px, py, w, h, z, m, side) => { const X = BX(px), Y = BY(py); g.add(slab(w, h, z, .1, m, X, Y, Z + z / 2, .08)); if (side) for (const q of side) g.add(box(q[2], q[3], .25, tin, X + q[0], Y + q[1], Z + .15)); };
    const two = (px, py, w, h, m, up) => { const X = BX(px), Y = BY(py); g.add(box(up ? w : w * .56, up ? h * .56 : h, .55, m, X, Y, Z + .28)); for (const i of [-1, 1]) g.add(box(up ? w : w * .22, up ? h * .22 : h, .6, tin, X + (up ? 0 : i * w * .39), Y + (up ? i * h * .39 : 0), Z + .3)); };
    const sot = (px, py, w, h, n) => chip(px, py, w, h, 1, D, n === 3 ? [[-w * .3, -h * .7, .45, .7], [w * .3, -h * .7, .45, .7], [0, h * .7, .45, .7]] : [-1, 0, 1].flatMap(i => [[i * w * .34, h * .7, .4, .7], [i * w * .34, -h * .7, .4, .7]]));
    sot(315, 242, 2.8, 1.4, 3); sot(407, 242, 2.6, 1.5, 6); sot(537, 242, 2.8, 1.4, 3); sot(630, 242, 2.6, 1.5, 6); sot(735, 447, 2.8, 1.3, 3); sot(543, 523, 1.6, 2.6, 6);
    chip(130, 317, 4.4, 2.6, 2, D); g.add(box(.6, 2.6, .1, tin, BX(181), BY(317), Z + 2.02)); chip(187, 425, 3.3, 3.3, .9, D); chip(935, 545, 3.1, 3.1, .9, D); g.children[g.children.length - 1].rotation.z = Math.PI / 4;
    for (const [x, y] of [[249, 238], [472, 215], [472, 295], [735, 238], [695, 238], [467, 435], [539, 435], [622, 435], [709, 622], [752, 622], [665, 541], [752, 541], [1040, 501], [1040, 598], [1040, 695]]) two(x, y, .8, 1.6, res, true);
    for (const [x, y] of [[581, 435], [665, 435], [467, 541], [622, 541], [709, 541], [622, 622], [665, 622]]) two(x, y, .8, 1.6, tan, true);
    for (const [x, y] of [[315, 316], [315, 355]]) two(x, y, 1.6, .8, res); for (const [x, y] of [[407, 317], [630, 317], [823, 500], [823, 541], [823, 582]]) two(x, y, 1.6, .8, tan); two(345, 445, 3.2, 1.6, tan); two(542, 627, 2.5, 2, res);
    const led = {}; for (const [n, y] of [['pw', 501], ['rx', 598], ['tx', 695]]) { const m = std(0xf0efe6, .35); led[n] = m; g.add(slab(.9, 1.7, .7, .15, m, BX(1118), BY(y), Z + .35, .1)); }
    // white three-pin sockets, open at the top
    const xh = (px, py, w, h, z, pin) => { const c = new T.Group(); c.position.set(BX(px), BY(py), Z + z / 2); const q = .75; c.add(box(w, q, z, W, 0, h / 2 - q / 2, 0), box(w, q, z, W, 0, -h / 2 + q / 2, 0), box(q, h - q * 2, z, W, -w / 2 + q / 2, 0, 0), box(q, h - q * 2, z, W, w / 2 - q / 2, 0, 0), box(w - 1, h - 1, 1.2, std(0xd8d6cf, .6), 0, 0, -z / 2 + .8)); for (const i of [-1, 0, 1]) c.add(box(.62, .62, z * .75, tin, i * pin, 0, -z * .08)); g.add(c); };
    xh(309, 82, 9.8, 4.7, 7, 2.45); xh(635, 80, 8, 4.9, 6, 2); xh(900, 78, 5.6, 3.2, 4.2, 1.25);
    // pin headers and the two caps
    const pins = (px, py, nx, ny) => { const X = BX(px), Y = BY(py); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = X + (i - (nx - 1) / 2) * 2.54, y = Y + (j - (ny - 1) / 2) * 2.54; g.add(slab(2.5, 2.5, 2.5, .5, D, x, y, Z + 1.25, .1)); g.add(box(.64, .64, 8.4, M.brass(), x, y, Z + 4.3)); } }; pins(904, 335, 2, 3); pins(1095, 332, 1, 3);
    const caps = []; for (const i of [-1, 1]) { const c = new T.Group(), m = std(0x2f6fd0, .4); c.add(slab(2.4, 5, 6, .35, m, 0, 0, 3)); c.add(box(1.1, 3.6, .2, std(0x16294a, .7), 0, 0, 6.02)); c.position.set(BX(904) + i * 1.27, BY(335) - 1.27, Z + 2.6); g.add(c); caps.push(c); }
    // round power socket, lying down with its mouth at the front edge
    const jx = BX(280), jm = std(0x17191b, .38); g.add(slab(8.8, 3.6, 11, .3, jm, jx, -14.9, Z + 5.5)); { const c = new T.CylinderGeometry(4.1, 4.1, 10.4, 36); g.add(mesh(c, jm, jx, -8.2, Z + 6)); } g.add(box(8.2, 10.4, 5, jm, jx, -8.2, Z + 2.5)); g.add(rod(1.5, 1.4, tin, jx, -2.9, Z + 5.6));
    for (const [r0, m, d] of [[3.25, std(0x050607, .9), .02], [1.05, tin, .06]]) { const c = new T.CylinderGeometry(r0, r0, .1, 32); g.add(mesh(c, m, jx, -16.7 - d, Z + 6)); }
    // blue screw terminal
    const tb = std(0x1f6fd6, .36), tx = BX(578); g.add(slab(10, 4.6, 10, .2, tb, tx, -12.2, Z + 5)); g.add(slab(10, 3, 7.4, .2, tb, tx, -15, Z + 3.7)); for (const i of [-1, 1]) { g.add(rod(1.75, .3, std(0x0b1d38, .8), tx + i * 2.5, -12.2, Z + 9.95)); g.add(rod(1.5, .8, tin, tx + i * 2.5, -12.2, Z + 9.8)); const sl = box(2.8, .45, .3, D, tx + i * 2.5, -12.2, Z + 10.12); sl.rotation.z = -.9; g.add(sl); g.add(box(2.6, .1, 2.8, std(0x07101d, .9), tx + i * 2.5, -16.52, Z + 2.7)); }
    // USB-C socket
    const ux = BX(878); g.add(slab(8.9, 3.2, 7.3, 1.45, M.steel(), 0, 0, 0)); { const u = g.children[g.children.length - 1]; u.rotation.x = Math.PI / 2; u.position.set(ux, -13.2, Z + 1.7); } { const u = slab(7.6, 2.1, .1, 1, std(0x08090a, .8), ux, -16.88, Z + 1.7, 0); u.rotation.x = Math.PI / 2; g.add(u); } for (let i = 0; i < 8; i++) g.add(box(.3, .9, .15, M.brass(), ux - 2.8 + i * .8, -9.2, Z + .1));
    g.userData = { caps, led, servo: V(BX(309), BY(82), Z + 6), usb: V(ux, -16.6, Z + 1.7), power: V(jx, -16.6, Z + 6), jump: V(BX(904), BY(335), Z + 6) }; return g;
  }

  // The power adapter and a computer, for the table steps.
  function adapter() {
    const g = new T.Group(); g.add(slab(50, 78, 28, 5, std(0x1b1d1f, .5), 0, 0, 14, 1.6));
    const t = paper(760, 512, (x, w, h) => { x.fillStyle = '#17191b'; x.fillRect(0, 0, w, h); x.fillStyle = '#d9dcde'; x.textAlign = 'center'; x.font = `700 50px ${SANS}`; x.fillText('AC ADAPTER', w / 2, 80); x.font = `600 38px ${SANS}`; x.fillText('OUTPUT', w / 2, 180); x.font = `700 112px ${SANS}`; x.fillText('12V  5A', w / 2, 290); x.strokeStyle = '#d9dcde'; x.lineWidth = 8; const y = 400; x.beginPath(); x.arc(w / 2, y, 42, .8, 5.5); x.stroke(); x.beginPath(); x.arc(w / 2, y, 14, 0, 7); x.fill(); x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w / 2 + 120, y); x.moveTo(w / 2 - 42, y); x.lineTo(w / 2 - 120, y); x.stroke(); x.font = `700 70px ${SANS}`; x.fillText('−', w / 2 - 165, y + 24); x.fillText('+', w / 2 + 165, y + 24); });
    const l = mesh(new T.PlaneGeometry(60, 40.4), new T.MeshStandardMaterial({ map: t, roughness: .6 }), 0, -3, 28.06); l.rotation.z = Math.PI / 2; g.add(l); const lamp = std(0x2bdc6a, .3); lamp.emissive = lin(0x1fbf55); g.add(rod(1.1, .4, lamp, 18, 32, 28)); g.add(rod(3.2, 8, M.rubber(), 0, 0, 0)); g.children[g.children.length - 1].rotation.x = Math.PI / 2; g.children[g.children.length - 1].position.set(0, 42, 13); return g;
  }
  function laptop() {
    const g = new T.Group(), al = std(0xaeb4ba, .34, .85), W = 128, D = 86; g.add(slab(W, D, 6, 6, al, 0, 0, 3, .9));
    const keys = paper(1024, 420, (x, w, h) => { x.fillStyle = '#23272b'; x.fillRect(0, 0, w, h); for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) { if (r === 4 && c > 3 && c < 9) continue; x.fillStyle = '#3a4046'; x.fillRect(14 + c * 71.5, 14 + r * 80, 62, 68); } x.fillStyle = '#3a4046'; x.fillRect(14 + 4 * 71.5, 14 + 320, 5 * 71.5 - 9, 68); });
    g.add(mesh(new T.PlaneGeometry(110, 42), new T.MeshStandardMaterial({ map: keys, roughness: .6 }), 0, 14, 6.05)); g.add(mesh(new T.PlaneGeometry(40, 24), std(0x969da4, .4, .7), 0, -24, 6.05));
    const lid = new T.Group(); lid.position.set(0, D / 2 - 2, 5); lid.rotation.x = 1.92; const sc = paper(1024, 680, (x, w, h) => { const q = x.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#16324f'); q.addColorStop(1, '#0c1826'); x.fillStyle = q; x.fillRect(0, 0, w, h); x.fillStyle = '#eaf3fb'; x.textAlign = 'center'; x.font = `700 70px ${SANS}`; x.fillText('Your computer', w / 2, 330); x.fillStyle = '#8fc2ee'; x.font = `500 40px ${SANS}`; x.fillText('Motor setup', w / 2, 410); });
    lid.add(slab(W, 84, 3, 5, al, 0, 42, -1.5, .6)); lid.add(mesh(new T.PlaneGeometry(118, 74), new T.MeshBasicMaterial({ map: sc }), 0, 43, .06)); g.add(lid); g.add(box(1, 9.5, 3, M.dark(), -W / 2 - .02, 8, 3)); return g;
  }

  // Green outline that keeps the same width on screen, so a new part stands out in its real colours.
  function outline(px) {
    return new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(0xff7a14) }, w: { value: px || 2.4 }, s: { value: new T.Vector2(800, 600) } }, side: T.BackSide,
      vertexShader: 'uniform float w;uniform vec2 s;void main(){vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);vec2 n=(projectionMatrix*vec4(normalMatrix*normal,0.)).xy;float l=length(n);if(l>1e-5)p.xy+=n/l*w*2./s*p.w;gl_Position=p;}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' });
  }
  return { bake, lin, M, std, studio, crease, screw, horn, nut, standoff, motorLabel, tape, dressMotor, wire, plug3, usbC, barrel, board, adapter, laptop, outline, slab, box, rod, mesh, SCREW };
};
