(function () {
  const $ = id => document.getElementById(id), G = window.GUIDE, steps = G.steps;
  // The person this was made for asked for every step to play by itself, so only the Pause button stops it.
  let still = false;
  try { still = localStorage.getItem('leader-arm-motion') === 'off'; } catch (e) {}
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'leader-arm-step-2';
  let cur = 0;
  try { cur = Math.min(steps.length - 1, Math.max(0, parseInt(localStorage.getItem(KEY)) || 0)); } catch (e) {}

  if (!window.THREE) { $('loadt').textContent = 'The 3D view couldn’t load. Check your connection and reload the page.'; }
  const T = window.THREE, ORANGE = 0xf07020, WHITE = 0xf3f2ee, GREEN = 0x19b356;
  const colour = { arm_base: WHITE, base_motor_clip: WHITE, board_plate: WHITE, shoulder: ORANGE, shoulder_motor_clip: WHITE, upper_arm: ORANGE, forearm: ORANGE, wrist_motor_clip: WHITE, wrist: ORANGE, leader_wrist: WHITE, handle: WHITE, trigger: ORANGE };

  // ---- scene
  let R, scene, cam, root, geo = {}, edge = {}, nodeG = {}, obj = {}, arrows, ringsG, need = true;
  const target = new T.Vector3(), goal = { t: new T.Vector3(), r: 300, a: 0, e: 0 }, view = { r: 300, a: 0, e: 0 };
  let moving = [], t0 = 0, playing = false, ringList = [];
  const FOV = 32;
  // three.js r128 works in linear light, so page colours are converted once here.
  const lin = c => new T.Color(c).convertSRGBToLinear();

  const frame = f => {
    const z = new T.Vector3(...f.z).normalize(), x = new T.Vector3(...f.x).normalize(), y = new T.Vector3().crossVectors(z, x);
    return new T.Matrix4().makeBasis(x, y, z).setPosition(...f.o);
  };
  const mat = c => new T.MeshStandardMaterial({ color: lin(c), roughness: .62, metalness: 0, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const metal = c => new T.MeshStandardMaterial({ color: lin(c), roughness: .4, metalness: .35, flatShading: false });

  function smallPart(kind) {
    const g = new T.Group(), add = (ge, m, z, x, y) => { const k = new T.Mesh(ge, m); k.rotation.x = Math.PI / 2; k.position.set(x || 0, y || 0, z); g.add(k); return k; };
    const cyl = (r, h, n) => new T.CylinderGeometry(r, r, h, n || 24);
    const S = { m3: [2.8, 2, 1.5, 6], washer: [2.8, 2, 1.5, 6], m2: [1.9, 1.5, 1, 6], m2l: [1.9, 1.5, 1, 28], m25: [2.3, 1.6, 1.25, 4] }[kind];
    if (S) {
      const [hr, hh, r, l] = S, dark = kind === 'm2l', m = metal(dark ? 0x3a4148 : 0xb9bfc5);
      add(cyl(hr, hh), m, hh / 2); add(cyl(r, l), metal(dark ? 0x2a3036 : 0x8d949b), -l / 2);
      add(cyl(hr * .45, .2, 4), new T.MeshBasicMaterial({ color: lin(0x33383d) }), hh + .05);
      if (kind === 'washer') add(cyl(3.5, .7), m, 0);
    } else if (kind === 'horn' || kind === 'idle') {
      add(cyl(10, 2.4, 40), metal(kind === 'horn' ? 0xc9ced3 : 0xaab0b6), 0);
      const d = new T.MeshBasicMaterial({ color: lin(0x33383d) });
      for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(cyl(1.4, .1), d, 1.22, x * 4.95, y * 4.95);
      add(cyl(kind === 'horn' ? 1.6 : 3, .1), d, 1.22);
    } else if (kind === 'standoff') {
      const m = new T.MeshStandardMaterial({ color: lin(0xf6f6f2), roughness: .6 }); add(cyl(2.6, 10, 6), m, 5); add(cyl(1.3, .1), new T.MeshBasicMaterial({ color: lin(0x59626b) }), 10.02);
    } else if (kind === 'board') {
      const box = (w, h, d, c, x, y, z) => { const k = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: lin(c), roughness: .6 })); k.position.set(x, y, z); g.add(k); };
      box(42, 33, 1.6, 0x23282d, 0, 0, 0); box(10, 5, 6, 0xf4f4f4, -11, 13, 4); box(8, 5, 6, 0xf4f4f4, 1, 13, 4);
      box(10, 8, 8, 0x2b7de0, 0, -12, 5); box(8, 7, 4, 0xc3c8cc, 12, -13, 3); box(9, 12, 10, 0x111417, -14, -10, 6);
    }
    return g;
  }

  function build() {
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(FOV, 1, 5, 5000); cam.up.set(0, 0, 1);
    scene.add(new T.HemisphereLight(0xffffff, 0x8d97a1, .75));
    const key = new T.DirectionalLight(0xffffff, .55); key.position.set(-.5, .8, 1.2); cam.add(key); scene.add(cam);
    root = new T.Group(); scene.add(root); arrows = new T.Group(); ringsG = new T.Group(); scene.add(arrows, ringsG);
    for (const n in G.nodes) {
      const N = G.nodes[n], g = new T.Group(); g.matrixAutoUpdate = false;
      g.matrix.copy(frame(N.at)); if (N.turn) g.matrix.multiply(new T.Matrix4().makeRotationZ(N.turn * Math.PI / 180));
      g.userData.rest = g.matrix.clone(); (N.on ? nodeG[N.on] : root).add(g); nodeG[n] = g;
    }
    for (const id in G.objects) {
      const o = G.objects[id]; if (o.kind === 'cable') continue;
      const hold = new T.Group(), body = o.mesh ? meshPart(o.mesh) : smallPart(o.kind);
      hold.matrixAutoUpdate = false; hold.matrix.copy(frame(o.at)); if (o.off) hold.matrix.multiply(frame(o.off));
      const slide = new T.Vector3(...(o.slide || [0, 0, 0]));
      if (o.from) slide.set(...o.from).transformDirection(new T.Matrix4().extractRotation(new T.Matrix4().copy(hold.matrix).invert())).multiplyScalar(new T.Vector3(...o.from).length());
      hold.add(body); nodeG[o.node].add(hold); obj[id] = { hold, body, slide, def: o };
    }
    root.updateMatrixWorld(true);
    for (const id in G.objects) { const o = G.objects[id]; if (o.kind === 'cable') { const body = cableMesh(o); root.add(body); obj[id] = { hold: body, body, slide: new T.Vector3(), def: o }; } }
  }
  function meshPart(name) {
    const g = new T.Group(), c = name.startsWith('servo') ? 0x2c3238 : colour[name];
    g.add(new T.Mesh(geo[name], mat(c)));
    g.add(new T.LineSegments(edge[name], new T.LineBasicMaterial({ color: lin(name.startsWith('servo') ? 0x6b757e : 0x4c5158), transparent: true, opacity: .75 })));
    if (name === 'servo_plain') {
      const put = (r, h, z, m) => { const k = new T.Mesh(new T.CylinderGeometry(r, r, h, 32), m); k.rotation.x = Math.PI / 2; k.position.set(12.5, 0, z); g.add(k); };
      put(10.7, .3, 14.4, mat(0x22272c)); put(3, 3.4, 16, metal(0xd4a72c)); put(3, 3, -16, mat(0x59626b));
      for (const y of [-5.2, 5.2]) { const k = new T.Mesh(new T.BoxGeometry(5, 9, 1.6), mat(0xe9ebe6)), d = new T.Mesh(new T.BoxGeometry(3, 7.2, .2), new T.MeshBasicMaterial({ color: lin(0x15181b) })); k.position.set(-1.5, y, -17.6); d.position.set(-1.5, y, -18.45); g.add(k, d); }
    }
    return g;
  }
  function port(n, k) {
    if (n === 'board') return [obj.board.hold.localToWorld(new T.Vector3(-11, 16, 5)), new T.Vector3(0, 1, 0).transformDirection(obj.board.hold.matrixWorld)];
    const h = obj['motor' + n].hold;
    // Seen from the back with the gear end up: the cable from the board side is left, the next one is right.
    return [h.localToWorld(new T.Vector3(-1.5, k ? 5.2 : -5.2, -18.4)), new T.Vector3(0, 0, -1).transformDirection(h.matrixWorld), new T.Vector3(0, 1, 0).transformDirection(h.matrixWorld)];
  }
  function plugMesh() {
    const g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(8.2, 4.2, 8), new T.MeshStandardMaterial({ color: lin(0xf4f4f4) })); m.position.z = 4; g.add(m); return g;
  }
  // Turn a plug so it points along the cable. "side" is the direction the two sockets sit next to each other.
  function setPlug(p, at, out, side) { const x = side.clone().addScaledVector(out, -side.dot(out)).normalize(), y = out.clone().cross(x); p.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, out)); p.position.copy(at); }
  function cableMesh(o) {
    const [a, da, sa] = port(o.a, o.b === 'board' ? 0 : 1), [b, db, sb] = port(o.b, 0), side = v => v || new T.Vector3(1, 0, 0);
    const via = (o.via || []).map(p => new T.Vector3(...p)), mid = via.length ? via : [a.clone().lerp(b, .5).addScaledVector(da.clone().add(db).normalize(), a.distanceTo(b) * .2 + 10)];
    const c = new T.CatmullRomCurve3([a.clone().addScaledVector(da, 8), a.clone().addScaledVector(da, 14), ...mid, b.clone().addScaledVector(db, 14), b.clone().addScaledVector(db, 8)], false, 'centripetal');
    const g = new T.Group(); g.userData = { curve: c, a, da, b, db, sa: side(sa), sb: side(sb) };
    g.add(new T.Mesh(new T.TubeGeometry(c, 60, 1.6, 8), new T.MeshStandardMaterial({ color: lin(0x15181b), roughness: .7 })), plugMesh(), plugMesh());
    setPlug(g.children[1], a, da, g.userData.sa); setPlug(g.children[2], b, db, g.userData.sb);
    return g;
  }
  // Draw a cable up to part of its length. The first plug stays put and the second one travels.
  function runCable(o, u) {
    const g = o.body, d = g.userData, n = Math.max(1, Math.round(60 * u)); g.children[0].geometry.setDrawRange(0, n * 8 * 6);
    if (n === 60) return setPlug(g.children[2], d.b, d.db, d.sb);
    const t = d.curve.getTangentAt(n / 60).negate(); setPlug(g.children[2], d.curve.getPointAt(n / 60).addScaledVector(t, -8), t, Math.abs(t.dot(d.sa)) < .9 ? d.sa : d.da);
  }
  const LOOSE = .55;
  const paint = (o, on, ghost = false) => o.body.traverse(m => {
    if (!m.material) return;
    // The screws for this step show through the plastic, so you can see where they end up.
    if (/^m/.test(o.def.kind || '')) { m.material.depthTest = !on; m.renderOrder = on ? 7 : 0; }
    if (!m.userData.c) m.userData.c = m.material.color.clone();
    if (m.isLineSegments) { m.material.color.copy(on ? lin(0x067a32) : m.userData.c); m.material.opacity = ghost === 'soft' ? .5 : ghost ? .3 : on ? 1 : .75; return; }
    if (m.material.isMeshBasicMaterial) return;
    m.material.transparent = !!ghost || on && /^m/.test(o.def.kind || ''); m.material.opacity = ghost === 'soft' ? .3 : ghost ? .22 : 1; m.material.depthWrite = !ghost || ghost === 'soft';
    m.material.color.copy(on ? m.userData.c.clone().lerp(lin(GREEN), .92) : m.userData.c);
  });

  // ---- arrows and rings
  function arrow(from, to, size) {
    const g = new T.Group(), d = to.clone().sub(from), L = d.length(), m = new T.MeshBasicMaterial({ color: lin(0x0c9c43), depthTest: false, transparent: true });
    const hl = Math.min(L * .45, size * 3.2), sh = new T.Mesh(new T.CylinderGeometry(size * .55, size * .55, L - hl, 16), m), hd = new T.Mesh(new T.ConeGeometry(size * 1.5, hl, 24), m);
    sh.position.y = (L - hl) / 2; hd.position.y = L - hl / 2; g.add(sh, hd);
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); g.position.copy(from);
    g.traverse(k => (k.renderOrder = 9)); arrows.add(g);
  }
  // How far the outer surface sits above a screw's head, so its ring lies on what you can see.
  function lift(o) {
    if (!/^m(3|2|2l)$/.test(o.def.kind)) return 0;
    const at = o.hold.getWorldPosition(new T.Vector3()), axis = (x, y, z) => new T.Vector3(x, y, z).transformDirection(o.hold.matrixWorld), out = axis(0, 0, 1), sx = axis(1, 0, 0), sy = axis(0, 1, 0);
    const hits = [], seen = Object.values(obj).filter(k => k.hold.visible && k.def.mesh).map(k => k.body.children[0]);
    for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const from = at.clone().addScaledVector(out, 14).addScaledVector(sx, a).addScaledVector(sy, b), h = new T.Raycaster(from, out.clone().negate(), 0, 18).intersectObjects(seen)[0]; if (h) hits.push(14 - h.distance); }
    hits.sort((a, b) => a - b); return hits.length ? Math.max(0, hits[hits.length >> 1]) : 0;
  }
  function ring(id, r, up) {
    const o = obj[id], m = new T.Mesh(new T.TorusGeometry(r, r * .13, 10, 40), new T.MeshBasicMaterial({ color: lin(0x12b34f), depthTest: false, transparent: true }));
    m.matrixAutoUpdate = false; m.matrix.copy(o.hold.matrixWorld).multiply(new T.Matrix4().makeTranslation(0, 0, up || 0)); m.renderOrder = 8; ringsG.add(m); ringList.push(m);
  }
  const clear = g => { while (g.children.length) { const c = g.children.pop(); c.traverse(k => { k.geometry && k.geometry.dispose(); k.material && k.material.dispose(); }); } };
  const boxOf = ids => { const b = new T.Box3(); ids.forEach(i => { const c = obj[i].body.userData.curve; if (c) for (let u = 0, m = pluggedAt(i) > cur ? LOOSE : 1; u <= m; u += .05) b.expandByPoint(c.getPointAt(u)); else b.expandByObject(obj[i].body); }); return b; };

  // ---- show one step
  const done = i => { const s = new Set(); for (let k = 0; k < i; k++) steps[k].add.forEach(a => s.add(a)); return s; };
  const pluggedAt = id => steps.findIndex(s => s.again && s.again.includes(id));
  function place(k) {
    for (const m of moving) {
      const j = m.late === undefined ? k : Math.min(1, Math.max(0, k * 2 - m.late));
      if (m.from !== undefined) runCable(m.o, m.from + (m.to - m.from) * k); else m.body.position.copy(m.slide).multiplyScalar(1 - j);
    }
    need = true;
  }
  // Swing the joints one after the other, for the calibration steps.
  const JOINTS = ['shoulder', 'upper', 'fore', 'wrist', 'lead', 'trig'];
  function pose(sec) {
    const n = sec === null ? -1 : Math.floor(sec / 2.6) % 6;
    JOINTS.forEach((j, i) => { const g = nodeG[j]; g.matrix.copy(g.userData.rest); if (i === n) g.matrix.multiply(new T.Matrix4().makeRotationZ(Math.sin(sec % 2.6 / 2.6 * 2 * Math.PI) * (i === 5 ? .22 : .38))); });
    root.updateMatrixWorld(true); need = true;
  }
  function showStep(jump) {
    const s = steps[cur]; pose(null); clear(arrows); clear(ringsG); ringList = []; $('tags').innerHTML = '';
    for (const id in obj) { obj[id].body.position.set(0, 0, 0); paint(obj[id], false); obj[id].body.scale.setScalar(1); obj[id].hold.visible = false; }
    moving = []; t0 = performance.now(); playing = !still; button();
    const is2d = !!(s.board || s.pile); $('diagram').style.display = s.board ? 'flex' : 'none'; $('gl').style.visibility = is2d ? 'hidden' : '';
    $('reset').hidden = is2d; $('play').hidden = false;
    if (is2d) { if (s.board) $('diagram').innerHTML = boardSvg(s); return; }
    let have = done(cur); const fresh = s.add.concat(s.again || []);
    if (s.only) have = new Set(s.only === true ? [] : s.only);
    if (s.show === 'all' || s.tray) steps.forEach(k => k.add.forEach(a => have.add(a)));
    if (s.tray) return tray(s);
    if (s.wiggle) have.forEach(a => G.objects[a].kind === 'cable' && have.delete(a));
    const isCable = a => G.objects[a].kind === 'cable', wires = fresh.some(isCable);
    have.forEach(a => { obj[a].hold.visible = true; if (wires && G.objects[a].plastic) paint(obj[a], false, true); }); fresh.forEach(a => { obj[a].hold.visible = true; paint(obj[a], true); });
    (s.focus || []).forEach(a => paint(obj[a], true)); (s.ghost || []).forEach(a => paint(obj[a], false, 'soft'));
    // Behind see-through plastic a black motor is hard to make out, so it's drawn in blue there.
    if (s.ghost) have.forEach(a => /^motor/.test(a) && obj[a].body.traverse(m => m.isMesh && m.material.color.copy(lin(0x2f7fd6))));
    root.updateMatrixWorld(true);
    [...have, ...fresh].filter(isCable).forEach(a => runCable(obj[a], pluggedAt(a) > cur ? LOOSE : 1));
    if (s.shift) moving = s.again.map(a => { const h = obj[a].hold, v = new T.Vector3(...s.shift); return { o: obj[a], body: obj[a].body, slide: v.clone().transformDirection(new T.Matrix4().extractRotation(new T.Matrix4().copy(h.matrix).invert())).multiplyScalar(v.length()) }; });
    else if (have.size || s.only || s.drop) {
      const two = s.add.some(a => /^s[pb]\d/.test(a));
      moving = s.add.filter(a => obj[a].slide.length() > 0 && !(s.still || []).includes(a)).map(a => ({ id: a, o: obj[a], body: obj[a].body, slide: obj[a].slide, late: two ? +/^s[pb]\d/.test(a) : undefined }));
      const plugs = fresh.filter(isCable), add = new Set(s.add);
      if (plugs.length < 3) plugs.forEach(a => moving.push({ id: a, o: obj[a], body: obj[a].body, slide: new T.Vector3(), from: add.has(a) ? .02 : LOOSE, to: add.has(a) ? LOOSE : 1 }));
    }
    const ids = fresh.length ? fresh : s.focus || [...have].filter(a => !G.objects[a].kind);
    const end = boxOf(ids), c1 = end.getCenter(new T.Vector3());
    if (moving.length) {
      place(0); root.updateMatrixWorld(true);
      moving.forEach((mv, i) => {
        const o = mv.o, kind = o.def.kind, small = kind && kind !== 'board';
        if (mv.from !== undefined) { // plug arrow
          const c = o.body.userData.curve, p = c.getPointAt(add1(mv)), d = c.getTangentAt(add1(mv)).multiplyScalar(mv.to === 1 ? 1 : -1); arrow(p.clone().addScaledVector(d, -24), p.clone().addScaledVector(d, -2), 1.6);
          const q = o.body.userData, end = mv.to === 1, m = new T.Mesh(new T.TorusGeometry(6.6, .8, 10, 40), new T.MeshBasicMaterial({ color: lin(0x12b34f), depthTest: false, transparent: true }));
          m.position.copy(end ? q.b : q.a); m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), end ? q.db : q.da); m.renderOrder = 8; ringsG.add(m); ringList.push(m); return;
        }
        if (s.shift && i) return;
        const at = o.hold.getWorldPosition(new T.Vector3()), dir = mv.slide.clone().transformDirection(o.hold.matrixWorld);
        if (small && !s.shift) { const big = /horn|idle/.test(o.def.kind); o.up = lift(o); arrow(at.clone().addScaledVector(dir, Math.max(23, mv.slide.length() - 6)), at.clone().addScaledVector(dir, Math.min(14, 3 + o.up)), big ? 2.2 : 1.1); }
        else {
          const b = new T.Box3().setFromObject(o.body), c = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3());
          const half = (Math.abs(dir.x) * sz.x + Math.abs(dir.y) * sz.y + Math.abs(dir.z) * sz.z) / 2, tip = c.clone().addScaledVector(dir, -half * .2);
          arrow(tip, tip.clone().addScaledVector(dir, -Math.min(48, mv.slide.length() * .7)), 3.4);
        }
      });
      moving.forEach(({ id: a, from }) => { if (from === undefined && !s.shift && G.objects[a].kind && G.objects[a].kind !== 'board') ring(a, /^m2/.test(G.objects[a].kind) ? 3 : /horn|idle/.test(G.objects[a].kind) ? 11.5 : 3.8, obj[a].up); });
      end.union(boxOf(moving.map(m => s.shift ? 'board' : m.id))); if (still) place(0);
    }
    (s.rings || []).forEach(a => ring(a, 11.5));
    const size = end.getSize(new T.Vector3()).length();
    goal.t.copy(moving.length ? end.getCenter(new T.Vector3()) : c1); goal.fit = Math.max(size / 2 * 1.12, 48); goal.a = s.view[0]; goal.e = s.view[1];
    if (s.labels) for (let n = 1; n < 7; n++) $('tags').insertAdjacentHTML('beforeend', `<div class="tag" data-n="${n}">${n}</div>`);
    aim(jump);
  }
  const add1 = m => (m.to === 1 ? 1 : .02);
  function tray(s) {
    // Lay the printed parts, or the hardware, out in rows.
    const list = ['arm_base', 'shoulder', 'upper_arm', 'forearm', 'wrist', 'leader_wrist', 'handle', 'trigger', 'base_motor_clip', 'shoulder_motor_clip', 'wrist_motor_clip', 'board_plate'];
    layG = new T.Group(); const cols = innerWidth < 700 ? 3 : 4;
    list.forEach((n, i) => { const m = meshPart(n), b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3()); m.children.forEach(k => k.position.copy(c).negate()); m.position.set((i % cols) * 160, -Math.floor(i / cols) * 145, 0); layG.add(m); });
    layG.name = 'lay'; arrows.add(layG); finishTray();
  }
  let layG;
  function finishTray() { const b = new T.Box3().setFromObject(layG); b.getCenter(goal.t); goal.fit = b.getSize(new T.Vector3()).length() / 2 * .98; goal.a = -90; goal.e = 62; aim(true); }
  function aim(jump) {
    const w = $('stage').clientWidth, h = $('stage').clientHeight, half = Math.tan(FOV / 2 * Math.PI / 180);
    goal.r = goal.fit / Math.sin(Math.atan(half * Math.min(1, w / h))) * 1.0;
    view.free = false; if (jump || still) { target.copy(goal.t); view.r = goal.r; view.a = goal.a; view.e = goal.e; }
    else { while (goal.a - view.a > 180) view.a += 360; while (goal.a - view.a < -180) view.a -= 360; }
    need = true;
  }
  let sway = 0;
  function camera() {
    const a = (view.a + sway) * Math.PI / 180, e = view.e * Math.PI / 180;
    // Leave room for the parts box at the top on narrow screens.
    cam.position.set(target.x + view.r * Math.cos(e) * Math.cos(a), target.y + view.r * Math.cos(e) * Math.sin(a), target.z + view.r * Math.sin(e)); cam.lookAt(target);
  }
  function size() {
    const s = $('stage'), w = s.clientWidth, h = s.clientHeight; if (!w || !h) return;
    R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); cam.aspect = w / h;
    const top = $('need').offsetHeight; cam.setViewOffset(w, h, 0, -Math.min(h * .14, top * .5), w, h); cam.updateProjectionMatrix(); need = true;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (steps[cur].board || steps[cur].pile) return;
    if (!view.free) {
      const k = .14, d = goal.t.distanceTo(target) + Math.abs(goal.r - view.r) + Math.abs(goal.a - view.a) + Math.abs(goal.e - view.e);
      if (d > .05) { target.lerp(goal.t, k); view.r += (goal.r - view.r) * k; view.a += (goal.a - view.a) * k; view.e += (goal.e - view.e) * k; need = true; }
    }
    if (playing && moving.length) {
      const c = (now - t0) / 1000, loop = 3.4, n = Math.floor(c / loop), p = c - n * loop;
      let k = p < .9 ? 0 : p < 2.1 ? (p - .9) / 1.2 : 1; k = k * k * (3 - 2 * k); place(k); arrows.visible = k < .9;
    }
    // Steps with nothing to add turn slowly from side to side, or show the joints moving.
    const idle = playing && !moving.length && !view.free;
    if (playing && steps[cur].wiggle) pose((now - t0) / 1000);
    else if (idle || sway) { sway = idle ? 16 * Math.sin((now - t0) / 1900) : 0; need = true; }
    if (ringList.length && !still) { const o = .55 + .45 * Math.sin(now / 260); ringList.forEach(r => (r.material.opacity = o)); need = true; }
    if (!need) return; need = false; camera(); R.render(scene, cam); tags();
  }
  function tags() {
    const w = $('stage').clientWidth, h = $('stage').clientHeight;
    document.querySelectorAll('#tags .tag').forEach(t => { const p = obj['motor' + t.dataset.n].hold.getWorldPosition(new T.Vector3()).project(cam); t.style.left = (p.x + 1) / 2 * w + 'px'; t.style.top = (1 - p.y) / 2 * h + 'px'; });
  }

  // ---- part pictures
  const names = { motor: 'HX-10HM motor', m3: 'M3×6 screw', m2: 'Short M2×6 screw', m2l: 'Long M2×28 screw', m25: 'M2.5×4 screw', standoff: 'White standoff', washer: 'M3×5×7 screw', horn: 'Main horn', idle: 'Assistant horn', cable: 'Motor cable', board: 'Controller board' }, pics = {};
  function picture(k) {
    if (pics[k]) return pics[k];
    let g; if (k === 'motor') { g = meshPart('servo_plain'); g.children[0].material.color.copy(lin(0x65707a)); g.children[1].material.color.copy(lin(0x2c3238)); } else if (geo[k]) g = meshPart(k);
    else if (k === 'cable') { g = new T.Group(); const c = new T.CatmullRomCurve3([[-20, 0, 0], [-8, 12, 0], [6, -10, 0], [20, 2, 0]].map(p => new T.Vector3(...p))); g.add(new T.Mesh(new T.TubeGeometry(c, 40, 1.8, 8), new T.MeshStandardMaterial({ color: lin(0x3b4249) }))); for (const x of [[-22, -1], [22, 3]]) { const m = new T.Mesh(new T.BoxGeometry(8, 7, 5), new T.MeshStandardMaterial({ color: lin(0xf4f4f4) })); m.position.set(x[0], x[1], 0); g.add(m); } }
    else g = smallPart(k);
    const sc = new T.Scene(), c = new T.PerspectiveCamera(25, 1.15, 1, 4000); c.up.set(0, 0, 1); sc.add(new T.HemisphereLight(0xffffff, 0x808890, .9)); const l = new T.DirectionalLight(0xffffff, .5); l.position.set(-1, -2, 3); sc.add(l, g);
    const b = new T.Box3().setFromObject(g), m = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2;
    c.position.copy(m).add(new T.Vector3(-.55, -.75, k === 'cable' ? 2 : .55).normalize().multiplyScalar(r / Math.sin(12.5 * Math.PI / 180) * .95)); c.lookAt(m);
    const W = 184, H = 160; R.setPixelRatio(1); R.setSize(W, H, false); R.setClearColor(0, 0); R.render(sc, c); pics[k] = R.domElement.toDataURL(); return pics[k];
  }
  function needs(s) {
    if (s.need.length) return s.need;
    const n = {}; s.add.forEach(a => { const o = G.objects[a], k = o.kind || (o.mesh.startsWith('servo') ? 'motor' : o.mesh); const key = k; const id = key === 'cable' ? o.label : key; n[id] = n[id] || [key, 0, k === 'cable' ? o.label : k === 'motor' ? 'Motor ' + o.num : names[key] || o.label]; n[id][1]++; });
    return Object.values(n);
  }

  // ---- controller board drawing
  function boardSvg(s) {
    const on = k => s.board.includes(k), ring = (x, y, w, h) => `<rect class="pulse" x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="none" stroke="#19b356" stroke-width="6"/>`;
    const t = (x, y, v, o) => `<text x="${x}" y="${y}" ${o || ''} fill="var(--ink)" font-size="19" font-weight="600" text-anchor="middle">${v}</text>`;
    const w = (d, c, hot) => `<path d="${d}" fill="none" stroke="${hot ? '#19b356' : 'transparent'}" stroke-width="15" stroke-linecap="round" class="${hot ? 'pulse' : ''}"/><path d="${d}" ${hot ? 'class="draw" pathLength="1"' : ''} fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`;
    const wireMotor = !s.chain && (on('motor') || on('servo') || s.usbOn), wireUsb = on('usb') || on('motor') || s.usbOn, wall = on('adapter') || on('motor') && !on('servo');
    const mk = s.mark ? `<rect x="66" y="132" width="78" height="42" rx="6" fill="#fff"/><text x="105" y="161" font-size="${s.mark > 0 ? 34 : 20}" font-weight="700" text-anchor="middle" fill="#0a7f36">${esc(s.mark)}</text>` : '<text x="105" y="160" font-size="17" text-anchor="middle" fill="#fff">HX-10HM</text>';
    return `<svg viewBox="0 0 560 560" role="img" aria-label="Controller board with the connection for this step in green">
    ${wireMotor ? w('M105 185 C105 230 190 150 215 218', '#15181b', on('servo') || on('chain')) : ''}
    ${wireUsb ? w('M360 432 C360 480 400 480 420 494', '#59636d', on('usb')) + t(440, 530, 'To computer') : ''}
    ${wall ? w('M72 495 C130 495 195 505 195 440', '#15181b', on('adapter')) + '<rect x="182" y="424" width="26" height="34" rx="5" fill="#3b4046"/>' + t(76, 530, '12V adapter') : ''}
    <rect x="150" y="190" width="270" height="240" rx="16" fill="#23292f"/>${[[168, 208], [402, 208], [168, 412], [402, 412]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="8" fill="var(--scene)"/>`).join('')}
    <rect x="186" y="200" width="62" height="32" rx="3" fill="#f5f5f5"/><rect x="266" y="200" width="50" height="30" rx="3" fill="#dfe3e6"/><rect x="334" y="202" width="34" height="24" rx="3" fill="#dfe3e6"/>
    ${[0, 1, 2].map(i => [0, 1].map(j => `<rect x="${346 + j * 20}" y="${262 + i * 20}" width="13" height="13" fill="#d8b04a"/>`).join('')).join('')}
    <g font-size="15" fill="#fff" text-anchor="end"><text x="336" y="274">TTL</text><text x="336" y="294">Servo</text><text x="336" y="314">USB</text></g>
    ${[0, 1].map(j => `<rect x="${343 + j * 20}" y="279" width="19" height="39" rx="4" ${on('jump') ? 'class="cap"' : ''} fill="${on('jump') ? '#19b356' : '#3f8fe6'}"/>`).join('')}
    <rect x="168" y="352" width="54" height="78" rx="4" fill="#0e1113"/><rect x="232" y="380" width="76" height="50" rx="4" fill="#2b7de0"/><circle cx="252" cy="406" r="12" fill="#e8edf1"/><circle cx="288" cy="406" r="12" fill="#e8edf1"/>
    <path d="M245 399l14 14M281 399l14 14" stroke="#667" stroke-width="3"/><text x="252" y="373" font-size="28" font-weight="700" fill="#fff" text-anchor="middle">+</text><text x="288" y="373" font-size="28" font-weight="700" fill="#fff" text-anchor="middle">−</text>
    <rect x="334" y="384" width="52" height="46" rx="5" fill="#c6ccd1"/><text x="360" y="376" font-size="15" fill="#fff" text-anchor="middle">USB</text>
    ${on('jump') ? ring(334, 271, 58, 55) : ''}${on('power') ? ring(161, 345, 68, 92) + t(195, 466, '12V goes here') : ''}${on('servo') ? ring(180, 194, 74, 44) : ''}${on('usb') ? ring(328, 378, 64, 58) : ''}
    ${s.chain ? w('M105 60 C160 60 170 60 215 60', '#15181b') + '<rect x="50" y="30" width="110" height="60" rx="10" fill="#2c3238"/>' + t(105, 66, '', '') + '<text x="105" y="67" font-size="20" fill="#fff" text-anchor="middle">Motor 1</text>' + t(350, 66, 'and on to 2, 3, 4, 5, 6') + w('M105 90 C105 170 200 130 215 212', '#15181b')
      : wireMotor ? `<g${on('motor') ? ' class="come"' : ''}><rect x="50" y="60" width="110" height="128" rx="12" fill="#2c3238"/><circle cx="105" cy="96" r="17" fill="#d4a72c"/><circle cx="105" cy="96" r="6" fill="#4a3a10"/>${mk}${on('motor') ? ring(42, 52, 126, 144) : ''}</g>` : ''}
    ${!wireMotor && !s.chain ? t(285, 160, 'Controller board') : ''}</svg>`;
  }

  // ---- words and buttons
  function words() {
    const s = steps[cur]; $('chap').textContent = s.chapter; $('count').textContent = `${cur + 1} of ${steps.length}`; $('prog').style.width = (cur + 1) / steps.length * 100 + '%';
    const url = s.link ? s.link : s.t ? ['Watch this part of Hiwonder’s video', `${G.VIDEO}&t=${s.t}s`] : null;
    $('say').innerHTML = `<h1>${esc(s.title)}</h1><p>${esc(s.text)}</p><ol>${s.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>${s.check ? `<p class="check"><b>Check</b> ${esc(s.check)}</p>` : ''}${s.tip ? `<details><summary>Good to know</summary><p>${esc(s.tip)}</p></details>` : ''}${url ? `<a href="${esc(url[1])}" target="_blank" rel="noopener">${esc(url[0])}</a>` : ''}`; $('say').scrollTop = 0;
    $('need').innerHTML = needs(s).map(([k, n, l]) => { const real = geo[k] || names[k]; return real && R ? `<div><img alt="" src="${picture(k)}"><em>${n}×</em>${esc(l || names[k])}</div>` : `<div class="txt">${n > 1 ? n + '× ' : ''}${esc(k)}</div>`; }).join('');
    document.querySelector('.app').classList.toggle('pile', !!s.pile); $('need').className = s.pile ? 'need big' : 'need'; $('prev').disabled = !cur; $('next').textContent = cur === steps.length - 1 ? 'Start again' : 'Next';
  }
  function go(i, jump) {
    cur = (i + steps.length) % steps.length; try { localStorage.setItem(KEY, cur); } catch (e) {}
    words(); if (R) { arrows.visible = true; size(); showStep(jump); }
  }
  $('next').onclick = () => go(cur + 1); $('prev').onclick = () => cur && go(cur - 1);
  // Play or Pause is remembered.
  function button() { $('play').textContent = playing ? 'Pause' : 'Play animation'; document.documentElement.classList.toggle('still', still); }
  $('play').onclick = () => {
    still = playing; playing = !still; t0 = performance.now(); try { localStorage.setItem('leader-arm-motion', still ? 'off' : 'on'); } catch (e) {}
    arrows.visible = true; if (moving.length) place(0); if (steps[cur].wiggle) pose(null); if (playing) aim(false); button(); need = true;
  };

  $('reset').onclick = () => aim(false);
  $('menu').onclick = () => {
    let h = '', c = ''; steps.forEach((s, i) => { if (s.chapter !== c) h += `<h2>${esc(c = s.chapter)}</h2>`; h += `<button data-i="${i}"${i === cur ? ' aria-current="step"' : ''}><span>${i + 1}</span>${esc(s.title)}</button>`; });
    $('list').innerHTML = h; $('dlg').showModal(); const k = $('list').querySelector('[aria-current]'); k && k.scrollIntoView({ block: 'center' });
  };
  $('list').onclick = e => { const b = e.target.closest('button'); if (b) { $('dlg').close(); go(+b.dataset.i, true); } };
  $('close').onclick = () => $('dlg').close(); $('dlg').onclick = e => e.target === $('dlg') && $('dlg').close();
  addEventListener('keydown', e => { if ($('dlg').open || /BUTTON|SUMMARY|A/.test(e.target.tagName) && e.key === 'Enter') return; if (e.key === 'ArrowRight') go(Math.min(cur + 1, steps.length - 1)); if (e.key === 'ArrowLeft' && cur) go(cur - 1); });

  // ---- turn, zoom and move with mouse or fingers
  const pts = new Map(); let gap = 0;
  let gl;
  const bind = () => {
  gl = $('gl');
  gl.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(revive, 250); });
  gl.addEventListener('pointerdown', e => { gl.setPointerCapture(e.pointerId); view.a += sway; sway = 0; view.free = true; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  const up = e => { pts.delete(e.pointerId); gap = 0; }; gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
  const pan = (dx, dy) => { const k = view.r * Math.tan(FOV / 2 * Math.PI / 180) * 2 / gl.clientHeight, x = new T.Vector3().setFromMatrixColumn(cam.matrix, 0), y = new T.Vector3().setFromMatrixColumn(cam.matrix, 1); target.addScaledVector(x, -dx * k).addScaledVector(y, dy * k); };
  gl.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); view.free = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) view.r = Math.min(2500, Math.max(40, view.r * gap / g)); gap = g; pan(dx / 2, dy / 2); }
    else if (e.shiftKey || e.buttons === 2) pan(dx, dy); else { view.a -= dx * .45; view.e = Math.min(89, Math.max(-89, view.e + dy * .45)); }
    need = true;
  });
  gl.addEventListener('contextmenu', e => e.preventDefault());
  gl.addEventListener('wheel', e => { e.preventDefault(); view.a += sway; sway = 0; view.free = true; view.r = Math.min(2500, Math.max(40, view.r * Math.exp(e.deltaY * .001))); need = true; }, { passive: false });
  };
  bind();

  // ---- keep the picture alive
  // Phones and sleeping computers can throw the 3D picture away. Draw it again on a fresh canvas.
  function makeRenderer() { R = new T.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: true }); R.outputEncoding = T.sRGBEncoding; R.setClearColor(0, 0); }
  let tries = 0;
  function revive() {
    if (!R || !R.getContext().isContextLost()) { need = true; return; }
    try { const n = gl.cloneNode(false); gl.replaceWith(n); pts.clear(); bind(); makeRenderer(); if (R.getContext().isContextLost()) throw 0; tries = 0; $('load').hidden = true; go(cur, true); }
    catch (e) { if (tries++ < 5) return setTimeout(revive, 1500); trouble('The 3D picture stopped. Your place is saved.'); }
  }
  function trouble(t) { $('load').hidden = false; $('loadt').innerHTML = esc(t) + '<br><button class="retry" type="button">Load it again</button>'; $('loadb').parentNode.hidden = true; $('loadt').querySelector('button').onclick = () => location.reload(); }
  for (const e of ['visibilitychange', 'pageshow', 'focus']) (e === 'visibilitychange' ? document : window).addEventListener(e, () => { if (!document.hidden && R) { need = true; revive(); size(); } });

  // ---- load
  async function load() {
    const idx = await (await fetch('parts.json')).json(), r = await fetch('parts.bin'); if (!r.ok) throw 0;
    const total = Object.values(idx).reduce((m, p) => Math.max(m, p.it + p.nt * 6), 0), rd = r.body.getReader(), out = new Uint8Array(total + 8); let at = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, at); at += value.length; $('loadb').style.width = Math.min(100, at / total * 100) + '%'; }
    for (const n in idx) {
      const p = idx[n], q = new Uint16Array(out.buffer, p.at, p.nv * 3), v = new Float32Array(p.nv * 3); for (let i = 0; i < v.length; i++) v[i] = p.lo[i % 3] + q[i] * p.s;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(v, 3)); g.setIndex(new T.BufferAttribute(new Uint16Array(out.buffer, p.it, p.nt * 3), 1)); g.computeVertexNormals();
      geo[n] = g; edge[n] = new T.EdgesGeometry(g, 28);
    }
  }
  words();
  if (T) load().then(() => {
    makeRenderer(); build(); $('load').hidden = true; go(cur, true); requestAnimationFrame(tick); new ResizeObserver(() => { size(); if (!view.free) aim(true); }).observe($('stage'));
    window.BUILD = { obj, port, go, steps, shot(i, k) { go(i, true); playing = false; if (!steps[i].board) { place(k); size(); camera(); R.render(scene, cam); tags(); } return gl; }, get cur() { return cur; }, get lost() { return R.getContext().isContextLost(); } };
  }).catch(e => { console.error(e); trouble('The 3D parts couldn’t load. Check your connection.'); });
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) { try { hot.snapshot(() => ({ cur })); if (hot.data && hot.data.cur >= 0) cur = hot.data.cur; } catch (e) {} }
})();
