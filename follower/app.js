(function () {
  const $ = id => document.getElementById(id), G = window.GUIDE, steps = G.steps;
  // The person this was made for asked for every step to play by itself, so only the Pause button stops it.
  let still = false;
  try { still = localStorage.getItem('follower-arm-motion') === 'off'; } catch (e) {}
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'follower-arm-step-1';
  let cur = 0;
  try { cur = Math.min(steps.length - 1, Math.max(0, parseInt(localStorage.getItem(KEY)) || 0)); } catch (e) {}

  if (!window.THREE) { $('loadt').textContent = 'The 3D view couldn’t load. Check your connection and reload the page.'; }
  const T = window.THREE, L = T && window.LOOK(T), LEAF = 0x1fa04a, PURPLE = 0x6a4cc0, HOT = 0xff7a14;
  const colour = { arm_base: PURPLE, base_motor_clip: PURPLE, board_plate: PURPLE, shoulder: LEAF, shoulder_motor_clip: PURPLE, upper_arm: PURPLE, forearm: LEAF, wrist_motor_clip: PURPLE, wrist: LEAF, gripper: LEAF, moving_jaw: LEAF, camera_bracket: LEAF };

  // ---- scene
  // The guide's assistant horns were filed under "horn"; give them their own shape.
  for (const id in G.objects) if (/^idle/.test(id)) G.objects[id].kind = 'idle';
  let env, sun, floor, bench, R, scene, cam, root, geo = {}, hullGeo = {}, edge = {}, nodeG = {}, obj = {}, arrows, ringsG, need = true;
  const target = new T.Vector3(), goal = { t: new T.Vector3(), r: 300, a: 0, e: 0 }, view = { r: 300, a: 0, e: 0 };
  let moving = [], t0 = 0, playing = false, ringList = [];
  const FOV = 32;
  // three.js r128 works in linear light, so page colours are converted once here.
  const lin = c => new T.Color(c).convertSRGBToLinear();

  const frame = f => {
    const z = new T.Vector3(...f.z).normalize(), x = new T.Vector3(...f.x).normalize(), y = new T.Vector3().crossVectors(z, x);
    return new T.Matrix4().makeBasis(x, y, z).setPosition(...f.o);
  };
  const hullMat = () => L.outline();
  // Two helpers go with every part: an orange outline, and an orange shadow for the bits hidden behind plastic.
  function hulls(g, geom, xray) {
    const o = new T.Mesh(geom, hullMat()); o.userData.hull = true; o.visible = false; o.renderOrder = -1; g.add(o); const out = [o];
    if (xray) { const x = new T.Mesh(geom, new T.MeshBasicMaterial({ color: lin(0xff7a14), blending: T.CustomBlending, opacity: .5, depthFunc: T.GreaterDepth, depthWrite: false })); x.userData.hull = true; x.visible = false; x.renderOrder = 5; g.add(x); out.push(x); }
    g.userData.hulls = (g.userData.hulls || []).concat(out); return out;
  }
  // A box whose corners all push outwards, so its outline has no gaps.
  const puffBox = (w, h, d, z) => { const b = new T.BoxGeometry(w, h, d), p = b.attributes.position, n = b.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new T.Vector3(Math.sign(p.getX(i)), Math.sign(p.getY(i)), Math.sign(p.getZ(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); } b.translate(0, 0, z || 0); return b; };
  const puffRod = (r, h, z) => { const c = new T.CylinderGeometry(r, r, h, 32); c.rotateX(Math.PI / 2); const p = c.attributes.position, n = c.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new T.Vector3(p.getX(i) / r, p.getY(i) / r, Math.sign(p.getZ(i)) * .7).normalize(); n.setXYZ(i, v.x, v.y, v.z); } c.translate(0, 0, z || 0); return c; };
  const shade = g => { g.traverse(m => { if (m.isMesh && !m.userData.hull && !m.material.isMeshBasicMaterial) m.castShadow = m.receiveShadow = true; }); return g; };

  const baked = {};
  function smallPart(kind) {
    const S = L.SCREW[kind]; let g;
    // Every screw of one size shares the same shape.
    if (S) { g = new T.Group(); (baked[kind] = baked[kind] || L.bake(L.screw(kind))).children.forEach(k => g.add(new T.Mesh(k.geometry, k.material.clone()))); hulls(g, puffRod(S.flange || S.hr, S.hh, S.hh / 2), true); hulls(g, puffRod(S.r, S.len, -S.len / 2), true); }
    else if (kind === 'horn' || kind === 'idle') { g = L.bake(L.horn(kind === 'horn')); hulls(g, puffRod(10, 2.4), true); }
    else if (kind === 'nut') { g = L.nut(); hulls(g, puffRod(3.2, 2.4, 1.2), true); }
    else if (kind === 'standoff') { g = L.standoff(); hulls(g, puffRod(2.7, 10, 5), true); }
    else if (kind === 'board') { g = L.board(); hulls(g, puffBox(42, 33, 1.6)); }
    shade(g); if (S) g.traverse(m => (m.castShadow = false)); return g;
  }

  function build() {
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(FOV, 1, 5, 5000); cam.up.set(0, 0, 1);
    scene.environment = env; scene.add(new T.HemisphereLight(0xffffff, 0x8d97a1, .04));
    const fill = new T.DirectionalLight(0xffffff, .16); fill.position.set(-.5, .8, 1.2); cam.add(fill); scene.add(cam);
    sun = new T.DirectionalLight(0xfff6ea, .52); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .5; sun.shadow.radius = 3; scene.add(sun, sun.target);
    floor = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.ShadowMaterial({ opacity: .3 })); floor.receiveShadow = true; floor.renderOrder = -2; scene.add(floor);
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
  let labelTex, labelZ;
  function meshPart(name) {
    const g = new T.Group(), motor = name.startsWith('servo');
    g.add(new T.Mesh(geo[name], motor ? L.std(0x1b1d1f, .46, 0, { envMapIntensity: .85 }) : L.M.plastic(colour[name])));
    g.add(new T.LineSegments(edge[name], new T.LineBasicMaterial({ color: lin(motor ? 0x474d53 : 0x3f3a35), transparent: true, opacity: motor ? .5 : .26 })));
    if (motor) {
      const extra = new T.Group(); L.dressMotor(extra); L.bake(extra); g.add(extra); labelTex = labelTex || L.motorLabel();
      if (labelZ === undefined) { g.updateMatrixWorld(true); const h = new T.Raycaster(new T.Vector3(-8.5, 1, 60), new T.Vector3(0, 0, -1)).intersectObject(g.children[0])[0]; labelZ = h ? h.point.z : 14.5; }
      const l = new T.Mesh(new T.PlaneGeometry(11.6, 14.5), new T.MeshStandardMaterial({ map: labelTex, roughness: .4 })); l.rotation.z = -Math.PI / 2; l.position.set(-8.5, 0, labelZ + .06); g.add(l);
    }
    hulls(g, hullGeo[name]); return shade(g);
  }
  function port(n, k) {
    if (n === 'board') return [obj.board.hold.localToWorld(obj.board.body.userData.servo.clone().add(new T.Vector3(0, 0, -2.5))), new T.Vector3(0, 0, 1).transformDirection(obj.board.hold.matrixWorld), new T.Vector3(1, 0, 0).transformDirection(obj.board.hold.matrixWorld)];
    const h = obj['motor' + n].hold;
    // Seen from the back with the gear end up: the cable from the board side is left, the next one is right.
    return [h.localToWorld(new T.Vector3(-1.5, k ? 5.2 : -5.2, -18.4)), new T.Vector3(0, 0, -1).transformDirection(h.matrixWorld), new T.Vector3(0, 1, 0).transformDirection(h.matrixWorld)];
  }
  function plugMesh() { const g = L.plug3(); hulls(g, puffBox(7.6, 3.7, 7, 2.6), true); return shade(g); }
  // Turn a plug so it points along the cable. "side" is the direction the two sockets sit next to each other.
  function setPlug(p, at, out, side) { const x = side.clone().addScaledVector(out, -side.dot(out)).normalize(), y = out.clone().cross(x); p.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, out)); p.position.copy(at); }
  function cableMesh(o) {
    const [a, da, sa] = port(o.a, o.b === 'board' ? 0 : 1), [b, db, sb] = port(o.b, 0), side = v => v || new T.Vector3(1, 0, 0);
    const via = (o.via || []).map(p => new T.Vector3(...p)), mid = via.length ? via : [a.clone().lerp(b, .5).addScaledVector(da.clone().add(db).normalize(), a.distanceTo(b) * .2 + 10)];
    const c = new T.CatmullRomCurve3([a.clone().addScaledVector(da, 8), a.clone().addScaledVector(da, 11), ...mid, b.clone().addScaledVector(db, 11), b.clone().addScaledVector(db, 8)], false, 'centripetal');
    const g = new T.Group(), w = L.wire({ r: .68, gap: 1.42 }); g.add(w, plugMesh(), plugMesh()); hulls(g, w.geometry, true); shade(g); g.userData.hulls.forEach(h => (h.frustumCulled = false));
    const len = c.getLength(), end = c.getPointAt(LOOSE), t = c.getTangentAt(LOOSE), down = new T.Vector3(0, 0, -1), q = [];
    // While one end is still free, the rest of the cable hangs loose past that point.
    for (let i = 1; i < SEATS - 2; i++) q.push(c.getPointAt(LOOSE * i / (SEATS - 2))); q.push(end.clone());
    for (const [f, d] of [[.12, .03], [.24, .1]]) q.push(end.clone().addScaledVector(t, len * f).addScaledVector(down, len * d));
    const tip = end.clone().addScaledVector(t, len * .3).addScaledVector(down, len * .17), away = tip.clone().sub(q[q.length - 1]).normalize().negate();
    const seat = []; for (let i = 1; i <= SEATS; i++) seat.push(c.getPointAt(i / (SEATS + 1)));
    g.userData = Object.assign(g.userData, { room: o.room || [26, [0, 0, 0], [0, 0, 0]], curve: c, a, da, b, db, sa: side(sa), sb: side(sb), loose: q, seat, tip, away });
    g.userData.sl = Math.abs(away.dot(g.userData.sa)) < .8 ? g.userData.sa : da; runCable({ body: g }, 1); return g;
  }
  const mix = (a, b, k) => a.clone().lerp(b, k), ease = k => k * k * (3 - 2 * k), clamp = k => Math.min(1, Math.max(0, k));
  // Swing a direction round to another one along an arc, going by way of "down" when they are opposite.
  const turn = (a, b, k) => { const ang = a.angleTo(b), ax = a.clone().cross(b); if (ax.length() < .35) ax.copy(a).cross(new T.Vector3(0, 0, -1)); return ang < .01 ? b.clone() : a.clone().applyAxisAngle(ax.normalize(), ang * k).lerp(b, k * k * k).normalize(); };
  // Bend a cable to match how far along it is. Up to LOOSE the first plug goes in. After that the free end swings over and plugs in.
  function runCable(o, u) {
    const g = o.body, d = g.userData, [back, over, up] = d.room, first = clamp((u - .02) / (LOOSE - .02)), k = clamp((u - LOOSE) / (1 - LOOSE)), swing = ease(clamp(k / .68)), push = ease(clamp((k - .62) / .38));
    const a = d.a.clone().addScaledVector(d.da, (1 - ease(o.def && o.def.room ? clamp((first - .45) / .55) : first)) * back).add(new T.Vector3(...over).multiplyScalar(1 - ease(clamp(first / .6)))), near = d.b.clone().addScaledVector(d.db, 22), b = mix(d.tip, near, swing), out = turn(d.away, d.db, swing), sb = mix(d.sl, d.sb, swing); b.add(new T.Vector3(...up).multiplyScalar(Math.sin(swing * Math.PI))).lerp(d.b, push);
    const pts = [a.clone().addScaledVector(d.da, 5.6), a.clone().addScaledVector(d.da, 10), ...d.seat.map((p, i) => mix(d.loose[i], p, ease(clamp(k / .9)))), b.clone().addScaledVector(out, 10), b.clone().addScaledVector(out, 5.6)];
    // Two points almost on top of each other make a kink, so drop them.
    const keep = pts.filter((p, i) => i < 2 || i > pts.length - 3 || p.distanceTo(pts[1]) > 5 && p.distanceTo(pts[pts.length - 2]) > 5);
    d.now = new T.CatmullRomCurve3(keep, false, 'centripetal'); g.children[0].bend(d.now, d.sa, sb);
    setPlug(g.children[1], a, d.da, d.sa); setPlug(g.children[2], b, out, sb); need = true;
  }
  const LOOSE = .55, SEATS = 12;
  // The part for this step keeps its real colours and gets an orange outline.
  const paint = (o, on, ghost = false) => {
    o.body.traverse(m => {
      if (m.userData.hull) { m.visible = !!on; return; }
      if (!m.material || !m.material.color) return; m.renderOrder = on ? 6 : 0; const q = m.material, u = q.userData;
      if (!u.c) { u.c = q.color.clone(); u.o = m.isLineSegments ? q.opacity : 1; }
      if (m.isLineSegments) { q.opacity = ghost ? u.o * .6 : u.o; return; }
      if (q.isMeshBasicMaterial) return;
      q.transparent = !!ghost; q.opacity = ghost === 'soft' ? .34 : ghost ? .24 : 1; q.depthWrite = !ghost || ghost === 'soft'; m.castShadow = !ghost;
      q.color.copy(u.c); if (on && o.def.plastic) q.color.lerp(lin(HOT), .16);
    });
  };

  // ---- arrows and rings
  function arrow(from, to, size) {
    const g = new T.Group(), d = to.clone().sub(from), len = d.length(), m = new T.MeshStandardMaterial({ color: lin(0xff7a14), emissive: lin(0xa84400), emissiveIntensity: .5, roughness: .35, transparent: true });
    const hl = Math.min(len * .45, size * 3.4), r = size * 1.9, n = size * .72, p = [[0, 0], [n * .55, 0], [n, len - hl], [r * .97, len - hl - size * .35], [r, len - hl - size * .2], [r * .5, len - hl * .45], [size * .1, len - .05], [0, len]];
    const body = new T.Mesh(new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), 28), m); g.add(body);
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); g.position.copy(from);
    body.renderOrder = 9; body.onBeforeRender = r => { r.state.buffers.depth.setMask(true); r.clearDepth(); }; arrows.add(g); return g;
  }
  // How far the outer surface sits above a screw's head, so its ring lies on what you can see.
  function lift(o) {
    if (!/^(m3|m2|m2l|m3c|washer)$/.test(o.def.kind)) return 0;
    const at = o.hold.getWorldPosition(new T.Vector3()), axis = (x, y, z) => new T.Vector3(x, y, z).transformDirection(o.hold.matrixWorld), out = axis(0, 0, 1), sx = axis(1, 0, 0), sy = axis(0, 1, 0);
    const hits = [], seen = Object.values(obj).filter(k => k.hold.visible && k.def.mesh).map(k => k.body.children[0]);
    for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const from = at.clone().addScaledVector(out, 14).addScaledVector(sx, a).addScaledVector(sy, b), h = new T.Raycaster(from, out.clone().negate(), 0, 18).intersectObjects(seen)[0]; if (h) hits.push(14 - h.distance); }
    hits.sort((a, b) => a - b); return hits.length ? Math.max(0, hits[hits.length >> 1]) : 0;
  }
  function ring(id, r, up) {
    const o = obj[id], m = new T.Mesh(new T.TorusGeometry(r, Math.max(.28, r * .055), 10, 56), new T.MeshBasicMaterial({ color: lin(0xff7a14), depthTest: false, transparent: true }));
    m.matrixAutoUpdate = false; m.matrix.copy(o.hold.matrixWorld).multiply(new T.Matrix4().makeTranslation(0, 0, up || 0)); m.renderOrder = 8; m.userData.id = id; ringsG.add(m); ringList.push(m);
  }
  const clear = g => { while (g.children.length) { const c = g.children.pop(); c.traverse(k => { k.geometry && k.geometry.dispose(); k.material && k.material.dispose(); }); } };
  const boxOf = ids => { const b = new T.Box3(); ids.forEach(i => { const c = obj[i].body.userData.curve; if (c) { const f = pluggedAt(i) > cur; for (let u = 0; u <= (f ? LOOSE : 1); u += .05) b.expandByPoint(c.getPointAt(u)); if (f) b.expandByPoint(obj[i].body.userData.loose[4]); } else b.expandByObject(obj[i].body); }); return b; };

  // ---- show one step
  const done = i => { const s = new Set(); for (let k = 0; k < i; k++) steps[k].add.forEach(a => s.add(a)); return s; };
  const pluggedAt = id => steps.findIndex(s => s.again && s.again.includes(id));
  // Several screws go in one after the other. Each drops to its hole, then turns as it goes down.
  const GAP = .42;
  function place(k) {
    const list = moving.filter(m => !m.fn), n = moving.length && moving.every(m => m.turn) ? moving.length : 1, whole = 1 + (n - 1) * GAP;
    moving.forEach((m, i) => {
      const j = m.late !== undefined ? clamp(k * 2 - m.late) : m.at ? clamp((k - m.at[0]) / (m.at[1] - m.at[0])) : clamp(k * whole - (n > 1 ? i * GAP : 0));
      if (m.arr) m.arr.visible = j < .93 && (n < 3 || j > 0 || i === 0); if (m.ring) m.ring.visible = j < .97;
      if (m.fn) return m.fn(j);
      if (m.from !== undefined) return runCable(m.o, m.from + (m.to - m.from) * j);
      if (m.turn) { const L0 = m.slide.length(), bite = Math.min(.45, m.turn / L0), far = j < .45 ? 1 - ease(j / .45) * (1 - bite) : bite * (1 - (j - .45) / .55); m.body.position.copy(m.slide).multiplyScalar(far); m.body.rotation.z = -Math.max(0, j - .45) / .55 * Math.PI * 5; }
      else m.body.position.copy(m.slide).multiplyScalar(1 - ease(j));
    });
    if (R) R.shadowMap.needsUpdate = true; need = true;
  }
  // Swing the joints one after the other, for the calibration steps.
  const JOINTS = ['shoulder', 'upper', 'fore', 'wrist', 'lead', 'trig'];
  function pose(sec) {
    const n = sec === null ? -1 : Math.floor(sec / 2.6) % 6;
    JOINTS.forEach((j, i) => { const g = nodeG[j]; g.matrix.copy(g.userData.rest); if (i === n) g.matrix.multiply(new T.Matrix4().makeRotationZ(Math.sin(sec % 2.6 / 2.6 * 2 * Math.PI) * (i === 5 ? .22 : .38))); });
    root.updateMatrixWorld(true); if (R) R.shadowMap.needsUpdate = true; need = true;
  }
  function showStep(jump) {
    const s = steps[cur]; pose(null); clear(arrows); clear(ringsG); ringList = []; $('tags').innerHTML = '';
    for (const id in obj) { obj[id].body.position.set(0, 0, 0); obj[id].body.rotation.set(0, 0, 0); paint(obj[id], false); obj[id].body.scale.setScalar(1); obj[id].hold.visible = false; }
    moving = []; t0 = performance.now(); playing = !still; button();
    const is2d = !!s.pile; root.visible = !s.board; if (bench) bench.g.visible = !!s.board; floor.visible = false; $('gl').style.visibility = is2d ? 'hidden' : '';
    $('reset').hidden = is2d; $('play').hidden = false;
    if (is2d) return; R.shadowMap.needsUpdate = true; if (s.board) return table(s, jump);
    let have = done(cur); const fresh = s.add.concat(s.again || []);
    if (s.only) have = new Set(s.only === true ? [] : s.only);
    if (s.show === 'all' || s.tray) steps.forEach(k => k.add.forEach(a => have.add(a)));
    if (s.tray) return tray(s);
    if (s.wiggle) have.forEach(a => G.objects[a].kind === 'cable' && have.delete(a));
    const isCable = a => G.objects[a].kind === 'cable', wires = fresh.some(isCable);
    have.forEach(a => { obj[a].hold.visible = true; if (wires && G.objects[a].plastic) paint(obj[a], false, true); }); fresh.forEach(a => { obj[a].hold.visible = true; paint(obj[a], true); });
    (s.focus || []).forEach(a => paint(obj[a], true)); (s.ghost || []).forEach(a => paint(obj[a], false, 'soft'));
    // Behind see-through plastic a black motor is hard to make out, so it's drawn in blue there.
    if (s.ghost) have.forEach(a => /^motor/.test(a) && obj[a].body.children[0].material.color.copy(lin(0x2f7fd6)));
    floor.visible = have.has('arm_base') && s.view[1] > 0 && !s.only || !!s.drop; floor.position.z = -2.5;
    root.updateMatrixWorld(true);
    [...have, ...fresh].filter(isCable).forEach(a => runCable(obj[a], !s.show && pluggedAt(a) > cur ? LOOSE : 1));
    if (s.shift) moving = s.again.map(a => { const h = obj[a].hold, v = new T.Vector3(...s.shift); return { o: obj[a], body: obj[a].body, slide: v.clone().transformDirection(new T.Matrix4().extractRotation(new T.Matrix4().copy(h.matrix).invert())).multiplyScalar(v.length()) }; });
    else if (have.size || s.only || s.drop) {
      const two = s.add.some(a => /^s[pb]\d/.test(a));
      moving = s.add.filter(a => obj[a].slide.length() > 0 && !(s.still || []).includes(a)).map(a => ({ id: a, o: obj[a], body: obj[a].body, slide: obj[a].slide, late: two ? +/^s[pb]\d/.test(a) : undefined, turn: two ? 0 : (L.SCREW[obj[a].def.kind] || { len: 0 }).len }));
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
          const u = o.body.userData, p = mv.to === 1 ? u.b : u.a, d = mv.to === 1 ? u.db : u.da, off = (mv.to === 1 ? u.sb : u.sa).clone().multiplyScalar(9); mv.arr = arrow(p.clone().add(off).addScaledVector(d, 27), p.clone().add(off).addScaledVector(d, 4), 1.3);
          const q = o.body.userData, end = mv.to === 1, m = new T.Mesh(new T.TorusGeometry(6.6, .42, 10, 56), new T.MeshBasicMaterial({ color: lin(0xff7a14), depthTest: false, transparent: true }));
          m.position.copy(end ? q.b : q.a); m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), end ? q.db : q.da); m.renderOrder = 8; ringsG.add(m); ringList.push(m); mv.ring = m; return;
        }
        if (s.shift && i || kind === 'board' && !s.shift) return;
        const at = o.hold.getWorldPosition(new T.Vector3()), dir = mv.slide.clone().transformDirection(o.hold.matrixWorld);
        if (small && !s.shift) { const big = /horn|idle/.test(o.def.kind), va = s.view[0] * Math.PI / 180, sd = new T.Vector3(-Math.sin(va), Math.cos(va), 0); sd.addScaledVector(dir, -sd.dot(dir)); if (sd.length() < .2) sd.set(0, 0, 1).addScaledVector(dir, -dir.z); at.addScaledVector(sd.normalize(), big ? 15 : 6.2); o.up = lift(o); mv.arr = arrow(at.clone().addScaledVector(dir, Math.max(23, mv.slide.length() - 6)), at.clone().addScaledVector(dir, Math.min(14, 3 + o.up)), big ? 2.2 : 1.1); }
        else {
          const b = new T.Box3().setFromObject(o.body), c = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3());
          const half = (Math.abs(dir.x) * sz.x + Math.abs(dir.y) * sz.y + Math.abs(dir.z) * sz.z) / 2, tip = c.clone().addScaledVector(dir, -half * .2);
          mv.arr = arrow(tip, tip.clone().addScaledVector(dir, -Math.min(48, mv.slide.length() * .7)), 3.4);
        }
      });
      moving.forEach(({ id: a, from }) => { if (from === undefined && !s.shift && G.objects[a].kind && G.objects[a].kind !== 'board') ring(a, /^m2/.test(G.objects[a].kind) ? 3 : /horn|idle/.test(G.objects[a].kind) ? 11.5 : 3.8, obj[a].up); });
      moving.forEach(m => { if (m.id && m.from === undefined && !m.ring) m.ring = ringList.find(r => r.userData.id === m.id); });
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
    const list = ['arm_base', 'shoulder', 'upper_arm', 'forearm', 'wrist', 'gripper', 'moving_jaw', 'camera_bracket', 'base_motor_clip', 'shoulder_motor_clip', 'wrist_motor_clip', 'board_plate'];
    layG = new T.Group(); const cols = innerWidth < 700 ? 3 : 4;
    list.forEach((n, i) => { const m = meshPart(n), b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3()); m.children.forEach(k => k.position.copy(c).negate()); m.position.set((i % cols) * 160, -Math.floor(i / cols) * 145, 0); layG.add(m); });
    layG.name = 'lay'; arrows.add(layG); finishTray();
  }
  let layG;
  function finishTray() { const b = new T.Box3().setFromObject(layG); b.getCenter(goal.t); goal.fit = b.getSize(new T.Vector3()).length() / 2 * .98; goal.a = -90; goal.e = 62; aim(true); }
  function aim(jump) {
    const { w, h } = room(), half = Math.tan(FOV / 2 * Math.PI / 180);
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
    const f = goal.fit * 1.5; if (sun.userData.f !== f || !sun.target.position.equals(goal.t)) { sun.userData.f = f; sun.target.position.copy(goal.t); sun.position.copy(goal.t).add(new T.Vector3(-.55, -.5, 1.25).multiplyScalar(f * 2.2)); sun.target.updateMatrixWorld(); const c = sun.shadow.camera; c.left = c.bottom = -f; c.right = c.top = f; c.near = f * .5; c.far = f * 6; c.updateProjectionMatrix(); R.shadowMap.needsUpdate = true; }
  }
  // On a slower device, draw a little less finely so the movement stays smooth.
  let sharp = 1, last = 0, slow = 0, seen = 0;
  function pace(now) {
    const d = now - last; last = now; if (d > 200 || !R) return; seen++; if (d > 30) slow++;
    if (seen >= 40) { if (slow > 26 && sharp > .7 && R.getPixelRatio() > .8) { sharp -= .15; size(); } seen = slow = 0; }
  }
  // The clear space between the top bar and the instructions.
  function room() { const v = $('view'); return { x: v.offsetLeft, y: v.offsetTop, w: v.clientWidth, h: v.clientHeight }; }
  function size() {
    const s = $('stage'), W = s.clientWidth, H = s.clientHeight, { x, y, w, h } = room(); if (!w || !h) return;
    R.setPixelRatio(Math.min(2, devicePixelRatio || 1) * sharp); R.setSize(W, H, false); cam.aspect = w / h;
    const top = steps[cur].pile ? 0 : $('need').offsetHeight; cam.setViewOffset(w, h, -x, -y - Math.min(h * .14, top * .5), W, H); cam.updateProjectionMatrix(); need = true;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (steps[cur].pile) return;
    if (!view.free) {
      const k = .14, d = goal.t.distanceTo(target) + Math.abs(goal.r - view.r) + Math.abs(goal.a - view.a) + Math.abs(goal.e - view.e);
      if (d > .05) { target.lerp(goal.t, k); view.r += (goal.r - view.r) * k; view.a += (goal.a - view.a) * k; view.e += (goal.e - view.e) * k; need = true; }
    }
    if (playing && moving.length) {
      // Wait, move in, hold, then lift back out and repeat.
      const c = (now - t0) / 1000, turns = moving.filter(m => m.turn).length, go = moving[0].secs || 1.5 + Math.max(0, turns - 1) * .55, wait = .7, hold = 1.7, back = .55, p = c % (wait + go + hold + back);
      place(p < wait ? 0 : p < wait + go ? (p - wait) / go : p < wait + go + hold ? 1 : 1 - ease((p - wait - go - hold) / back));
    }
    // Steps with nothing to add turn slowly from side to side, or show the joints moving.
    const idle = playing && !moving.length && !view.free;
    if (playing && steps[cur].wiggle) pose((now - t0) / 1000);
    else if (idle || sway) { sway = idle ? 16 * Math.sin((now - t0) / 1900) : 0; need = true; }
    if (ringList.length && !still) { const o = .55 + .45 * Math.sin(now / 260); ringList.forEach(r => (r.material.opacity = o)); need = true; }
    if (!need) { last = 0; return; } pace(now); need = false; camera(); outlineSize(); R.render(scene, cam); tags();
  }
  const SZ = new T.Vector2(); function outlineSize() { SZ.set($('stage').clientWidth, $('stage').clientHeight); scene.traverse(m => { if (m.userData.hull && m.visible && m.material.uniforms) m.material.uniforms.s.value.copy(SZ); }); }
  function tags() {
    const w = $('stage').clientWidth, h = $('stage').clientHeight, f = room();
    // Name labels step aside for the parts cards, the buttons and each other.
    const labs = [...document.querySelectorAll('#tags .lab')], busy = labs.length ? [...document.querySelectorAll('.need > div, .tools')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }) : [];
    labs.forEach(t => {
      const p = bench.spots[t.dataset.k].clone().project(cam), x = t.offsetWidth / 2 + 8, y = t.offsetHeight / 2 + 8, X = Math.min(f.x + f.w - x, Math.max(f.x + x, (p.x + 1) / 2 * w)), Y = Math.min(f.y + f.h - y, Math.max(f.y + y, (1 - p.y) / 2 * h));
      const fits = (a, b) => a >= f.x + x - 1 && a <= f.x + f.w - x + 1 && b >= f.y + y - 1 && b <= f.y + f.h - y + 1 && !busy.some(r => a + x > r[0] + 3 && a - x < r[2] - 3 && b + y > r[1] + 3 && b - y < r[3] - 3);
      let best = [X, Y], far = Infinity;
      if (!fits(X, Y)) for (const a of [X, ...busy.flatMap(r => [r[0] - x, r[2] + x])]) for (const b of [Y, ...busy.flatMap(r => [r[1] - y, r[3] + y])]) { const d = Math.hypot(a - X, b - Y); if (d < far && fits(a, b)) { far = d; best = [a, b]; } }
      t.style.left = best[0] + 'px'; t.style.top = best[1] + 'px'; busy.push([best[0] - x + 6, best[1] - y + 6, best[0] + x - 6, best[1] + y - 6]);
    });
    document.querySelectorAll('#tags .tag').forEach(t => { const p = obj['motor' + t.dataset.n].hold.getWorldPosition(new T.Vector3()).project(cam); t.style.left = (p.x + 1) / 2 * w + 'px'; t.style.top = (1 - p.y) / 2 * h + 'px'; });
  }

  // ---- part pictures
  const names = { motor: 'HX-30HM motor', m3c: 'M3×10 screw', nut: 'M3 nut', m3: 'M3×6 screw', m2: 'Short M2×6 screw', m2l: 'Long M2×28 screw', m25: 'M2.5×4 screw', standoff: 'White standoff', washer: 'M3×5×7 screw', horn: 'Main horn', idle: 'Assistant horn', cable: 'Motor cable', board: 'Controller board' }, pics = {};
  function picture(k) {
    if (pics[k]) return pics[k];
    let g; if (k === 'motor') { g = meshPart('servo_plain'); g.children[0].material.color.copy(lin(0x33383d)); } else if (geo[k]) g = meshPart(k);
    else if (k === 'cable') { g = new T.Group(); const v = (...p) => new T.Vector3(...p), w = L.wire({ r: .8, gap: 1.65 }), up = v(0, 1, 0); w.bend(new T.CatmullRomCurve3([v(-13, 0, 0), v(-8, 0, 0), v(-3, 7, 0), v(3, -7, 0), v(8, 0, 0), v(13, 0, 0)], false, 'centripetal'), up, up); const p = L.plug3(), q = L.plug3(); setPlug(p, v(-19, 0, 0), v(1, 0, 0), up); setPlug(q, v(19, 0, 0), v(-1, 0, 0), up); g.add(w, p, q); }
    else g = smallPart(k);
    const sc = new T.Scene(), c = new T.PerspectiveCamera(25, 1.15, 1, 4000); c.up.set(0, 0, 1); sc.environment = env; const l = new T.DirectionalLight(0xffffff, .55); l.position.set(-1, -2, 3); sc.add(l, g);
    if (k === 'm2l') g.rotation.y = 1.1; if (k === 'horn') g.rotation.x = Math.PI; g.updateMatrixWorld(true); const b = new T.Box3().setFromObject(g), m = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2;
    c.position.copy(m).add((L.SCREW[k] ? new T.Vector3(-.2, -1, .62) : /horn|idle/.test(k) ? new T.Vector3(-.3, -.5, 1) : k === 'motor' ? new T.Vector3(1, -.45, .9) : new T.Vector3(-.35, -.75, k === 'cable' ? 2 : .55)).normalize().multiplyScalar(r / Math.sin(12.5 * Math.PI / 180) * .95)); c.lookAt(m);
    const W = 230, H = 200; R.setPixelRatio(1); R.setSize(W, H, false); R.setClearColor(0, 0); R.render(sc, c); pics[k] = R.domElement.toDataURL(); return pics[k];
  }
  function needs(s) {
    if (s.need.length) return s.need;
    const n = {}; s.add.forEach(a => { const o = G.objects[a], k = o.kind || (o.mesh.startsWith('servo') ? 'motor' : o.mesh); const key = k; const id = key === 'cable' ? o.label : key; n[id] = n[id] || [key, 0, k === 'cable' ? o.label : k === 'motor' ? 'Motor ' + o.num : names[key] || o.label]; n[id][1]++; });
    return Object.values(n);
  }

  // ---- the table: board, motor, power adapter and computer, joined by wires
  function makeTable() {
    const g = new T.Group(), v = (x, y, z) => new T.Vector3(x, y, z); scene.add(g);
    const board = shade(L.board()); board.position.z = 3; g.add(board); for (const x of [-18.5, 18.5]) for (const y of [-14, 14]) { const f = L.rod(2.3, 2.2, L.M.nylon(), x, y, 1.1); f.castShadow = true; g.add(f); }
    const motor = meshPart('servo_plain'), stand = new T.Group(); stand.add(motor); motor.rotation.y = -Math.PI / 2; stand.position.z = 22.7; g.add(stand);
    const note = new T.Mesh(new T.PlaneGeometry(13, 8.1), new T.MeshStandardMaterial({ roughness: .75 })); note.rotation.z = -Math.PI / 2; motor.add(note);
    const adapter = shade(L.adapter()); adapter.rotation.z = -Math.PI / 2; adapter.position.set(-98, -84, 0); g.add(adapter);
    const laptop = shade(L.laptop()); laptop.position.set(142, -92, 0); g.add(laptop);
    const at = k => board.userData[k].clone().add(board.position), set = (p, q, d, side) => setPlug(p, q, d, side);
    const w = {
      motor: { m: L.wire({ r: .68, gap: 1.42 }), p: [plugMesh(), plugMesh()] }, usb: { m: L.wire({ strands: 1, r: 1.7, sides: 14 }), p: [L.usbC(), L.usbC()] }, power: { m: L.wire({ strands: 1, r: 1.6, sides: 14 }), p: [L.barrel()] }
    };
    for (const k in w) { const o = w[k]; o.g = new T.Group(); o.g.add(o.m, ...o.p); shade(o.g); o.g.traverse(m => { if (!m.userData.hull) m.renderOrder = 6; }); g.add(o.g); o.m.castShadow = true; hulls(o.g, o.m.geometry); o.g.userData.hulls.forEach(h => (h.frustumCulled = false)); }
    hulls(w.usb.p[0], puffBox(11.6, 6.2, 17, 11.4)); hulls(w.power.p[0], puffRod(5, 17, 12.5));
    const X = v(1, 0, 0), Y = v(0, 1, 0), Zup = v(0, 0, 1), F = v(0, -1, 0);
    // Each wire is worked out from where its two ends are right now.
    const run = {
      motor(off = 0, off2 = 0) {
        g.updateMatrixWorld(true); const a = at('servo').add(v(0, 0, -2.5 + off)), b = motor.localToWorld(v(-1.5, -5.2, -18.4)), d = v(0, 0, -1).transformDirection(motor.matrixWorld), s = v(0, 1, 0).transformDirection(motor.matrixWorld); b.addScaledVector(d, off2);
        const h = a.distanceTo(b), mid = a.clone().lerp(b, .5).add(v(6, 8, 14 + h * .12));
        w.motor.m.bend(new T.CatmullRomCurve3([a.clone().addScaledVector(Zup, 5.6), a.clone().addScaledVector(Zup, 13), mid, b.clone().addScaledVector(d, 13), b.clone().addScaledVector(d, 5.6)], false, 'centripetal'), X, s); set(w.motor.p[0], a, Zup, X); set(w.motor.p[1], b, d, s);
      },
      usb(off = 0) {
        const a = at('usb').add(v(0, 3.4 - off, 0)), b = laptop.localToWorld(v(-64, 8, 3)).add(v(-2.6, 0, 0)), l = v(-1, 0, 0);
        w.usb.m.bend(new T.CatmullRomCurve3([a.clone().addScaledVector(F, 24), a.clone().addScaledVector(F, 33), v(a.x + 1, a.y - 46, 2), v(a.x + 10, b.y + 5, 1.8), b.clone().addScaledVector(l, 33), b.clone().addScaledVector(l, 24)], false, 'centripetal')); set(w.usb.p[0], a, F, X); set(w.usb.p[1], b, l, Y);
      },
      power(off = 0) {
        g.updateMatrixWorld(true); const a = at('power').add(v(0, 4.6 - off, 0)), b = adapter.localToWorld(v(0, 45, 13));
        w.power.m.bend(new T.CatmullRomCurve3([a.clone().addScaledVector(F, 28), a.clone().addScaledVector(F, 36), v(a.x - 1, a.y - 48, 1.8), v(a.x - 11, b.y + 1, 1.7), b.clone().add(v(13, 0, -6)), b.clone().add(v(-2, 0, 0))], false, 'centripetal')); set(w.power.p[0], a, F, X);
      }
    };
    return { g, board, motor, stand, note, adapter, laptop, w, run, at, spots: {}, marks: {} };
  }
  // An orange frame round one socket on the board.
  function frameOn(k, w, h, z, flat) {
    const s = new T.Shape(), q = new T.Path(), rr = (p, a, b, r) => { p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.absarc(a - r, -b + r, r, -Math.PI / 2, 0); p.lineTo(a, b - r); p.absarc(a - r, b - r, r, 0, Math.PI / 2); p.lineTo(-a + r, b); p.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); p.lineTo(-a, -b + r); p.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); };
    rr(s, w / 2 + .75, h / 2 + .75, 1.6); rr(q, w / 2, h / 2, 1); s.holes.push(q); const m = new T.Mesh(new T.ShapeGeometry(s, 10), new T.MeshBasicMaterial({ color: lin(0xff7a14), depthTest: false, transparent: true, side: T.DoubleSide }));
    m.position.copy(bench.at(k)); if (flat) m.position.y += flat; m.position.z = z; m.renderOrder = 8; ringsG.add(m); ringList.push(m); return m;
  }
  function table(s, jump) {
    bench = bench || makeTable(); const b = bench, on = k => s.board.includes(k), v = (x, y, z) => new T.Vector3(x, y, z); b.g.visible = true; floor.visible = true; floor.position.z = 0;
    const lone = on('jump') || on('power'), show = { motor: !lone && !(on('usb') && !s.chain), usb: !lone, power: on('adapter') || on('motor') && !on('servo') };
    b.w.motor.g.visible = b.stand.visible = show.motor; b.w.usb.g.visible = b.laptop.visible = show.usb; b.w.power.g.visible = show.power; b.adapter.visible = show.power || on('power');
    const back = on('servo'); b.stand.position.set(-50, back ? 24 : 30, 22.7); b.stand.rotation.z = back ? -2.45 : -.5; // rotation turns the gear side
    b.motor.rotation.set(0, 0, 0); b.motor.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(v(0, 0, 1), v(-1, 0, 0), v(0, -1, 0)));
    const text = s.chain ? '1' : s.mark ? String(s.mark) : ''; b.note.visible = !!text; if (text && b.note.userData.t !== text) { b.note.userData.t = text; if (b.note.material.map) b.note.material.map.dispose(); b.note.material.map = L.tape(text); b.note.material.needsUpdate = true; } b.note.position.set(-8.5, 0, labelZ + .12); b.note.scale.set(1, 1, 1);
    const lamp = k => { const q = b.board.userData.led.pw; q.emissive = lin(0x2dff7a); q.emissiveIntensity = k ? 1.4 : 0; }; lamp(show.power && !on('adapter'));
    b.board.userData.caps.forEach(c => (c.position.z = 3.4)); const hullsOf = (o, y) => o.traverse(m => m.userData.hull && (m.visible = y)); hullsOf(b.g, false);
    b.run.motor(); if (show.usb) b.run.usb(); if (show.power) b.run.power(); moving = [];
    const add = (fn, at, hot, secs) => { moving.push({ fn, at, secs }); hot && hullsOf(hot, true); fn(0); }, half = s.board.length > 1;
    if (on('jump')) { frameOn('jump', 6.6, 9, 12); add(k => b.board.userData.caps.forEach((c, i) => (c.position.z = 3.4 + 13 * (1 - ease(clamp(k * 1.4 - i * .4))))), null, null, 1.7); }
    if (on('power')) { const m = frameOn('power', 10.5, 13.6, 15.5, 6); m.userData.keep = 1; }
    if (on('usb')) { frameOn('usb', 10.6, 8.6, 8, 3.4); add(k => b.run.usb(30 * (1 - ease(k))), half ? [0, .45] : null, b.w.usb.g, half ? 3 : 1.6); }
    if (on('servo')) { frameOn('servo', 11, 6, 12); let p = 26, q = 24; add(k => { p = 26 * (1 - ease(k)); b.run.motor(p, q); }, [.5, 1], b.w.motor.g, 3.2); add(k => { q = 24 * (1 - ease(k)); b.run.motor(p, q); }, [0, .45]); }
    else if (on('motor')) { const x = b.stand.position.x; add(k => { b.stand.position.x = x - 26 * (1 - ease(clamp(k * 1.5))); const w = clamp(k * 3 - 2); b.note.scale.set(text.length > 1 ? 1 : Math.max(.001, ease(w)), 1, 1); b.run.motor(); }, null, null, 2.2); hullsOf(b.motor, true); }
    if (on('adapter')) { frameOn('power', 10.5, 13.6, 15.5, 6); add(k => { b.run.power(32 * (1 - ease(clamp(k * 1.15)))); lamp(k > .97); }, half ? [.5, .97] : null, b.w.power.g, half ? 3 : 1.8); }
    b.spots = {}; const lab = (k, t, p) => { b.spots[k] = p; $('tags').insertAdjacentHTML('beforeend', `<div class="lab" data-k="${k}">${t}</div>`); };
    lab('board', innerWidth < 500 ? 'Board' : 'Controller board', v(4, 17, 26)); if (show.motor) lab('motor', s.chain ? 'Motor 1, then on to 2 to 6' : 'Motor', v(-50, 30, 60)); if (b.adapter.visible) lab('adapter', '12V adapter', v(-98, -52, 34)); if (show.usb) lab('pc', 'Your computer', v(112, -58, 40));
    // Look at what matters. The rest of the wires run off the edge to their part.
    const V = on('jump') ? [v(6, 1, 4), 33, 52] : on('power') ? [v(-46, -40, 6), 84, 56] : on('servo') ? [v(-24, 10, 18), 58, 42] : s.chain || s.mark === '1 to 6' ? [v(8, -26, 12), 132, 44] : on('adapter') ? [v(-44, -36, 8), 92, 48] : on('usb') ? [v(52, -36, 12), 98, 46] : [v(-24, 12, 20), 60, 36];
    goal.t.copy(V[0]); goal.fit = V[1]; goal.a = -90 + (on('servo') ? 14 : -8); goal.e = V[2]; if (still) place(0); aim(jump);
  }

  // ---- words and buttons
  const icon = n => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`, chapters = [];
  steps.forEach((s, i) => { const c = chapters[chapters.length - 1]; if (c && c.name === s.chapter) c.n++; else chapters.push({ name: s.chapter, from: i, n: 1 }); });
  $('segs').innerHTML = chapters.map(c => `<i style="--n:${c.n}"></i>`).join('');
  function words() {
    const s = steps[cur]; $('chap').textContent = s.chapter; $('count').textContent = `${cur + 1} of ${steps.length}`; chapters.forEach((c, i) => $('segs').children[i].style.setProperty('--p', Math.min(1, Math.max(0, (cur + 1 - c.from) / c.n)) * 100 + '%'));
    const url = s.link ? s.link : s.t ? ['Watch this part of Hiwonder’s video', `${G.VIDEO}&t=${s.t}s`] : null;
    $('say').innerHTML = `<div class="stepno" aria-hidden="true">${cur + 1}</div><h1>${esc(s.title)}</h1><p>${esc(s.text)}</p><ol role="list">${s.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>${s.check ? `<p class="check"><span class="tick">${icon('ok')}</span><span><b>Check</b> ${esc(s.check)}</span></p>` : ''}${s.tip ? `<details><summary>Good to know${icon('down')}</summary><p>${esc(s.tip)}</p></details>` : ''}${url ? `<a class="vid" href="${esc(url[1])}" target="_blank" rel="noopener">${icon('tri')}${esc(url[0])}</a>` : ''}`; $('say').scrollTop = 0;
    $('need').innerHTML = needs(s).map(([k, n, l]) => { const real = geo[k] || names[k]; return real && R ? `<div><img alt="" src="${picture(k)}"><em>${n}×</em>${esc(l || names[k])}</div>` : `<div class="txt">${n > 1 ? n + '× ' : ''}${esc(k)}</div>`; }).join('');
    document.querySelector('.app').classList.toggle('pile', !!s.pile); $('need').className = s.pile ? 'need big' : 'need'; $('prev').disabled = !cur; $('nextt').textContent = cur === steps.length - 1 ? 'Start again' : 'Next';
  }
  function go(i, jump) {
    cur = (i + steps.length) % steps.length; try { localStorage.setItem(KEY, cur); } catch (e) {}
    words(); if (R) { arrows.visible = true; size(); showStep(jump); }
  }
  $('next').onclick = () => go(cur + 1); $('prev').onclick = () => cur && go(cur - 1);
  // Play or Pause is remembered.
  function button() { $('playt').textContent = playing ? 'Pause' : 'Play animation'; document.documentElement.classList.toggle('still', still); }
  $('play').onclick = () => {
    still = playing; playing = !still; t0 = performance.now(); try { localStorage.setItem('follower-arm-motion', still ? 'off' : 'on'); } catch (e) {}
    arrows.visible = true; if (moving.length) place(0); if (steps[cur].wiggle) pose(null); if (playing) aim(false); button(); need = true;
  };

  $('reset').onclick = () => aim(false);
  // Dark or light, remembered on this device.
  const root0 = document.documentElement, mode = () => { const d = root0.dataset.mode === 'dark'; $('mode').setAttribute('aria-label', d ? 'Switch to light mode' : 'Switch to dark mode'); };
  $('mode').onclick = () => { const d = root0.dataset.mode !== 'dark'; if (d) root0.dataset.mode = 'dark'; else delete root0.dataset.mode; try { localStorage.setItem('follower-arm-mode', d ? 'dark' : 'light'); } catch (e) {} mode(); };
  mode();
  $('menu').onclick = () => {
    let h = ''; chapters.forEach(c => { const d = Math.min(c.n, Math.max(0, cur - c.from)); h += `<h2>${esc(c.name)}<span>${d === c.n ? 'Done' : d ? `${d} of ${c.n} done` : `${c.n} steps`}</span></h2>`; for (let i = c.from; i < c.from + c.n; i++) h += `<button data-i="${i}"${i === cur ? ' aria-current="step"' : i < cur ? ' class="was"' : ''}><span>${i + 1}</span>${esc(steps[i].title)}</button>`; });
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
  const pan = (dx, dy) => { const k = view.r * Math.tan(FOV / 2 * Math.PI / 180) * 2 / room().h, x = new T.Vector3().setFromMatrixColumn(cam.matrix, 0), y = new T.Vector3().setFromMatrixColumn(cam.matrix, 1); target.addScaledVector(x, -dx * k).addScaledVector(y, dy * k); };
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
  function makeRenderer() { R = new T.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: true }); R.outputEncoding = T.sRGBEncoding; R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; env = L.studio(R); if (scene) scene.environment = env; }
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
      hullGeo[n] = g; geo[n] = L.crease(g, 34); edge[n] = new T.EdgesGeometry(g, 34);
    }
  }
  words();
  if (T) load().then(() => {
    makeRenderer(); build(); $('load').hidden = true; go(cur, true); requestAnimationFrame(tick); const seenSize = new ResizeObserver(() => { size(); if (!view.free) aim(true); }); seenSize.observe($('stage')); seenSize.observe($('view'));
    window.BUILD = { obj, port, runCable, go, steps, shot(i, k) { go(i, true); playing = false; place(k); size(); camera(); outlineSize(); R.render(scene, cam); tags(); return gl; }, get cur() { return cur; }, get lost() { return R.getContext().isContextLost(); } };
  }).catch(e => { console.error(e); trouble('The 3D parts couldn’t load. Check your connection.'); });
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) { try { hot.snapshot(() => ({ cur })); if (hot.data && hot.data.cur >= 0) cur = hot.data.cur; } catch (e) {} }
})();
