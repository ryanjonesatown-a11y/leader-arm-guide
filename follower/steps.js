/* Build steps for the SO-101 follower arm. Positions come from the official part files (millimetres).
   Order follows Hiwonder's follower arm video; screw positions follow LeRobot's assembly instructions, checked against Hiwonder's video.
   The camera bracket is Hiwonder's own part. Its place was worked out from its two holes and the matching holes and nut pockets in the gripper. */
(function () {
  const VIDEO = 'https://www.youtube.com/watch?v=-pcWH1APvew';
  const F = (o, z, x) => ({ o, z, x });
  const I = F([0, 0, 0], [0, 0, 1], [1, 0, 0]);

  // Moving sections of the arm. Each one hangs from the one before it.
  const nodes = {
    base: { at: I },
    shoulder: { on: 'base', at: F([38.8353, 0, 62.4], [0, 0, -1], [-1, 0, 0]), turn: 0 },
    upper: { on: 'shoulder', at: F([-30.3992, -18.2778, -54.2], [0, 1, 0], [0, 0, 1]), turn: -35 },
    fore: { on: 'upper', at: F([-112.57, -28, 0], [0, 0, 1], [0, 1, 0]), turn: 35 },
    wrist: { on: 'fore', at: F([-134.9, 5.2, 0], [0, 0, 1], [0, -1, 0]), turn: 45 },
    lead: { on: 'wrist', at: F([0, -61.1, 18.1], [0, 1, 0], [-0.998815, 0, -0.0486603]), turn: 0 },
    trig: { on: 'lead', at: F([20.2, 18.8, -23.4], [0, -1, 0], [1, 0, 0]), turn: 28 }
  };

  // Where each motor sits: section, position, and the way it slides in.
  const M = {
    1: { node: 'base', at: F([26.3353, 0, 43.7], [0, 0, 1], [1, 0, 0]), from: [75, 0, 0] },
    2: { node: 'shoulder', at: F([-30.3992, 0.4222, -41.7], [0, -1, 0], [0, 0, -1]), from: [0, 0, -75] },
    3: { node: 'upper', at: F([-112.57, -15.5, 18.7], [0, 0, -1], [0, -1, 0]), from: [0, -75, 0] },
    4: { node: 'fore', at: F([-122.4, 5.2, 18.7], [0, 0, -1], [-1, 0, 0]), from: [-75, 0, 0] },
    5: { node: 'wrist', at: F([0, -42.4, 30.6], [0, -1, 0], [0, 0, -1]), from: [0, 0, 70] },
    6: { node: 'lead', at: F([7.7, 0.1, -23.4], [0, 1, 0], [1, 0, 0]), from: [75, 0, 0] }
  };

  const objects = {};
  const part = (id, node, from, label) => (objects[id] = { mesh: id, node, at: I, from, label, plastic: true });
  part('arm_base', 'base', [0, 0, 60], 'Arm base');
  part('base_motor_clip', 'base', [0, 0, 60], 'Base motor clip');
  part('board_plate', 'base', [0, 75, 0], 'Board plate');
  part('shoulder', 'shoulder', [-85, 0, 0], 'Shoulder');
  part('shoulder_motor_clip', 'shoulder', [0, 0, -65], 'Shoulder motor clip');
  part('upper_arm', 'upper', [-85, 0, 0], 'Upper arm');
  part('forearm', 'fore', [-85, 0, 0], 'Forearm');
  part('wrist_motor_clip', 'fore', [-60, 0, 0], 'Wrist motor clip');
  part('wrist', 'wrist', [0, -75, 0], 'Wrist');
  part('gripper', 'lead', [0, 0, -65], 'Gripper');
  part('moving_jaw', 'trig', [0, -75, 0], 'Moving jaw');
  part('camera_bracket', 'lead', [0, 55, 0], 'Camera bracket');

  for (const n in M) {
    const m = M[n];
    objects['motor' + n] = { mesh: 'servo_plain', node: m.node, at: m.at, from: m.from, label: 'Motor ' + n, num: n };
    for (const [k, s] of [['horn' + n, 1], ['idle' + n, -1]]) {
      objects[k] = { kind: 'horn', node: m.node, at: m.at, off: F([12.5, 0, s > 0 ? 17.4 : -16.8], [0, 0, s], [1, 0, 0]), slide: [0, 0, 28], label: s > 0 ? 'Main horn' : 'Assistant horn' };
    }
    objects['hs' + n] = { kind: 'm3', node: m.node, at: m.at, off: F([12.5, 0, 18.7], [0, 0, 1], [1, 0, 0]), slide: [0, 0, 26], label: 'Horn screw' };
    objects['ws' + n] = { kind: 'washer', node: m.node, at: m.at, off: F([12.5, 0, -18.05], [0, 0, -1], [1, 0, 0]), slide: [0, 0, 26], label: 'Assistant horn screw' };
    // Motor screws: a = main horn side, b = other side
    for (const [k, s] of [['a', 1], ['b', -1]]) for (const y of [1, -1])
      {
      const long = k === 'a';
      objects[`ms${n}${k}${y > 0 ? 1 : 2}`] = { kind: long ? 'm2l' : 'm2', node: m.node, at: m.at, off: F([-20.3, 10.25 * y, 18.1 * s], [0, 0, s], [1, 0, 0]), slide: [0, 0, long ? 40 : 26] };
    }
  }
  // Four M3 screws on each face of a joint. "in" is the horn face, "out" is the far face.
  const four = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const joint = (key, node, far, holes) => {
    (holes || four.map(p => [p[0] * 4.95, p[1] * 4.95])).forEach((p, i) => {
      objects[`j${key}a${i}`] = { kind: 'm3', node, at: I, off: F([p[0], p[1], -3], [0, 0, -1], [1, 0, 0]), slide: [0, 0, 28], label: 'M3×6 screw' };
      if (far) objects[`j${key}b${i}`] = { kind: 'm3', node, at: I, off: F([p[0], p[1], 40.4], [0, 0, 1], [1, 0, 0]), slide: [0, 0, 28], label: 'M3×6 screw' };
    });
  };
  joint(1, 'shoulder', true); joint(2, 'upper', true); joint(3, 'fore', true); joint(4, 'wrist', true);
  joint(5, 'lead', false); joint(6, 'trig', true);
  for (const s of [1, -1]) objects['bc' + (s > 0 ? 1 : 2)] = { kind: 'm2', node: 'base', at: I, off: F([-10.86, 21 * s, 45.7], [0, s, 0], [1, 0, 0]), slide: [0, 0, 26], label: 'M2×6 screw' };
  // Camera bracket: two nuts sit in pockets inside the gripper, two countersunk screws come in from outside.
  [-5, 3.1].forEach((x, i) => {
    objects['nut' + i] = { kind: 'nut', node: 'lead', at: F([x, 20.45, -23.4], [0, -1, 0], [0, 0, 1]), slide: [0, 0, 22], label: 'M3 nut' };
    objects['cs' + i] = { kind: 'm3c', node: 'lead', at: F([x, 26, -23.4], [0, 1, 0], [1, 0, 0]), slide: [0, 0, 28], label: 'M3×10 screw' };
  });
  // Controller board on four standoffs. Hole positions measured from the board plate.
  objects.board = { kind: 'board', node: 'base', at: F([-41.8, -0.2, 46.9], [-1, 0, 0], [0, 1, 0]), slide: [0, 0, 40], label: 'Controller board' };
  [[18.3, 32.9], [18.3, 60.9], [-18.7, 60.9], [-18.7, 32.9]].forEach(([y, z], i) => {
    objects['so' + i] = { kind: 'standoff', node: 'base', at: F([-31, y, z], [-1, 0, 0], [0, 1, 0]), slide: [0, 0, 24] };
    objects['sp' + i] = { kind: 'm25', node: 'base', at: F([-27, y, z], [1, 0, 0], [0, 1, 0]), slide: [0, 0, 24] };
    objects['sb' + i] = { kind: 'm25', node: 'base', at: F([-42.6, y, z], [-1, 0, 0], [0, 1, 0]), slide: [0, 0, 24] };
  });
  // Points each cable passes through, so it goes around the plastic at about its real length. Checked against the part shapes.
  // 4 to 5 and 5 to 6 make a loop outside the wrist, as in Hiwonder's video.
  const VIA = [
    [[8, -4, 12], [-20, -3, 14]],
    [[33, 4, 8], [57, 14, 15], [62, 20, 26], [71, 38, 86]],
    null,
    [[80, 40, 224]],
    [[147, 56, 238], [152, 72, 237], [167, 72, 240], [164, 43, 271], [191, 21, 247]],
    [[165, 7, 187], [180, -22, 164], [195, -62, 160], [215, -60, 168]]
  ];
  const LEN = [100, 160, 160, 200, 200, 200];
  for (let i = 0; i < 6; i++) objects['cable' + i] = { kind: 'cable', a: i || 1, b: i ? i + 1 : 'board', label: `Cable, ${LEN[i]} mm`, via: VIA[i] };

  // Motor 4 sits right next to motor 5's sockets, so this plug comes up from below.
  objects.cable5.room = [6, [0, 0, -30], [0, 0, 0]];

  const four4 = (k, side) => [0, 1, 2, 3].map(i => `j${k}${side}${i}`);
  const steps = [];
  let chapter = '';
  const ch = t => (chapter = t);
  // title, one-line summary, numbered instructions, how to check it, extras
  const s = (title, text, how, check, o) => steps.push(Object.assign({ chapter, title, text, how, check, add: [], need: [] }, o));
  const P = (item, n, label) => [item, n || 1, label];
  const vid = t => ({ t });

  // ---- steps that repeat for each motor
  const longs = (n, t, view, where) => s(`Two long screws in motor ${n}`, `These are the long black M2×28 screws. They go in on the side with the metal gear.`, [
    `Turn the arm so you see the metal gear on motor ${n}.`,
    `Find the two small holes ${where}.`,
    'Drop one long black screw into each hole. They reach deep into the motor, so most of the screw disappears.',
    'Turn both most of the way in, then tighten them one after the other.'
  ], 'Both screw heads sit flat and the motor doesn’t wobble.', { add: [`ms${n}a1`, `ms${n}a2`], view, tip: 'Stop if a screw gets hard to turn early. Back it out and start it again straight. The short M2×6 screws also hold here, and the official SO-101 guide uses them in every motor hole.', ...vid(t) });
  const shorts = (n, t, view, where) => s(`Two short screws in motor ${n}`, 'These are the small silver M2×6 screws. They go in on the side without the gear.', [
    'Turn the arm around to the side without the metal gear.',
    `Find the two small holes ${where}.`,
    'Start both short silver screws by hand, then tighten them.',
    'Stop as soon as they’re snug. They cut their own thread in plastic, so extra force strips it.'
  ], n === 3 ? 'Both screws are snug.' : `Motor ${n} now has four screws, two long and two short.`, { add: [`ms${n}b1`, `ms${n}b2`], view, ...vid(t) });
  const main = (n, t, view, extra) => s(`Press the main horn onto motor ${n}`, 'The main horn is the metal disc with teeth in the middle.', [
    'Hold the main horn over the metal gear with its flat outer face towards you.',
    'Turn it a little until you feel the teeth line up.',
    'Press it straight on with your thumb until it stops.',
    ...(extra ? [extra] : [])
  ], 'The horn sits level. If it’s tilted, pull it off and line up the teeth again.', { add: ['horn' + n], view, ...vid(t) });
  const mid = (n, t, view) => s(`Fasten motor ${n}’s main horn`, 'One M3×6 screw goes through the middle. It’s the silver one with fine threads, a flat tip and no washer.', [
    'Put the screw through the hole in the middle of the horn.',
    'Turn it two or three turns with your fingers. It should go in smoothly.',
    'Tighten it firmly with the screwdriver while you hold the horn still.',
    'You don’t need to set the horn to any angle. Calibration takes care of that at the end.'
  ], 'The horn can’t be pulled off, and it turns together with the motor’s gear.', { add: ['hs' + n], view, ...vid(t) });
  const idle = (n, t, view, t2) => {
    s(`Add motor ${n}’s assistant horn`, 'The assistant horn is the metal disc with a smooth hole in the middle.', [
      `Turn to the side of motor ${n} without the gear.`,
      'Push the assistant horn onto the round post until it sits flat.'
    ], 'It spins freely with your finger.', { add: ['idle' + n], view, ...vid(t) });
    s(`Fasten motor ${n}’s assistant horn`, 'One M3×5×7 screw goes in the middle. It’s the silver one with the wide washer and coarse threads.', [
      'Put the screw into the middle of the assistant horn.',
      'Turn it in until the washer touches the horn.',
      'Stop as soon as it’s snug. If this screw is too tight, the motor can get stuck.'
    ], 'The horn can’t come off, and it still turns with your finger. If it’s stiff, turn the screw back a little.', { add: ['ws' + n], view, tip: 'This screw is only for the assistant horn. The main horn, the one with teeth, takes the M3×6 screw with fine threads. The official SO-101 guide leaves this screw out, but Hiwonder uses it, and it stops the horn from slipping off while you build.', ...vid(t2 || t + 8) });
  };
  const joint8 = (k, part, t1, v1, t2, v2) => {
    s('Four screws in the main horn', `Four M3×6 screws join the ${part} to the main horn.`, [
      'Turn the main horn until its four outer holes line up with the holes in the plastic.',
      'Start all four M3×6 screws by hand, two or three turns each.',
      'Tighten them in a cross pattern, a little at a time.'
    ], 'All four heads sit level.', { add: four4(k, 'a'), view: v1, ...vid(t1) });
    s('Four screws in the assistant horn', `Now the same on the other side of the ${part}.`, [
      'Turn the arm around and line up the assistant horn’s holes.',
      'Start all four M3×6 screws by hand.',
      'Tighten them in a cross pattern.'
    ], 'Move the joint gently by hand. It should turn smoothly without rubbing.', { add: four4(k, 'b'), view: v2, ...vid(t2) });
  };

  const shorts6 = t => s('Two short screws in motor 6', 'These are the small silver M2×6 screws. They go in on the side without the gear.', [
    'Turn the gripper around to the side without the metal gear.',
    'Turn a short silver screw into each of the two small holes.',
    'Stop as soon as they’re snug.'
  ], 'Both screws are snug and the motor stays in.', { add: ['ms6b1', 'ms6b2'], view: [-60, 5], ...vid(t) });

  // ---------------------------------------------------------------- Get ready
  ch('Get ready');
  s('This is what you’re building', 'The follower arm does the work. It copies every move you make with the leader arm.', [
    'Drag to turn the model. Pinch or scroll to zoom.',
    'The part you add in each step has an orange outline, and the animation repeats by itself.',
    'Follow the numbered instructions under the picture, then use the check at the end.'
  ], '', { show: 'all', view: [-40, 22] });
  s('Clean up your printed parts', 'You need these 12 printed parts. The picture shows them in green and purple, the colours you picked.', [
    'Pull off every bit of support material. A small screwdriver helps in the corners.',
    'Look through each screw hole and clear out any plastic.',
    'Slide a motor into each motor pocket to check that it fits, then take it out again.',
    'Find the two six-sided pockets inside the gripper and check that they’re clean. Two small nuts go in there.'
  ], 'You have 12 clean parts and every hole is open.', { tray: true, need: [P('Small screwdriver')] });
  s('Sort the hardware', 'Make one pile for each of these. The counts are for the follower arm only.', [
    'M3×6 are the thicker silver screws with a flat tip. They join the moving joints, and one goes in the middle of each main horn.',
    'M3×5×7 are the ones with a wide washer. One goes in the middle of each assistant horn.',
    'M2×28 are long and black. M2×6 are short, thin and silver with a pointed tip. Both hold the motors.',
    'M2.5×4 are very short with a flat tip. They hold the controller board on its white standoffs.',
    'M3×10 have a flat head. Two of them and two M3 nuts hold the camera bracket.'
  ], 'You have six HX-30HM motors. The type is printed on the label.', { pile: true, need: [P('motor', 6), P('horn', 6), P('idle', 5), P('m3', 50), P('washer', 5), P('m2l', 12), P('m2', 12), P('m25', 8), P('standoff', 4), P('m3c', 2), P('nut', 2), P('cable', 1, 'Cable, 100 mm'), P('cable', 2, 'Cable, 160 mm'), P('cable', 3, 'Cable, 200 mm')] });

  // ---------------------------------------------------------------- Number the motors
  ch('Number the motors');
  const bd = (title, text, how, check, hot, o) => s(title, text, how, check, Object.assign({ board: hot }, o));
  bd('Number the motors before you build', 'Every motor leaves the factory as number 1, so the computer can’t tell them apart. We’ll give them numbers 1 to 6 together.', [
    'If the leader arm is connected to your computer, unplug its USB cable first.',
    'Go to your computer and open our project chat.',
    'Tell me, “I’m ready to number the follower motors.”',
    'You plug things in as the next steps show. I’ll run the software on your computer and tell you when to swap.'
  ], 'If a motor is already in the arm, that’s fine. Unplug any cable that joins it to another motor.', ['motor'], { mark: '1 to 6' });
  bd('Check the two small caps', 'Your kit has a second controller board for this arm. Go ahead and look at its two small caps.', [
    'Leave the 12V adapter unplugged.',
    'Check that each cap joins a pin marked Servo to a pin marked USB.',
    'If they’re on TTL, pull them off and push them back on over Servo and USB.'
  ], 'Both caps cover Servo and USB.', ['jump'], { need: [P('Controller board')] });
  bd('Check the 12V adapter', 'Use the second 12V adapter for this arm. Go ahead and look at its label, but don’t plug it in yet.', [
    'Read the output line on the label. It should say 12V, 5A.',
    'Find the small circle symbol with + and −. The + should point to the middle dot.',
    'Find the black round socket on the board. It’s next to the blue block.'
  ], 'The label says 12V, 5A and the + points to the middle. If not, stop and send me a photo.', ['power'], { need: [P('12V adapter')], tip: 'Hiwonder’s video uses a short cable with red and black wires in the blue block instead. It isn’t on the kit’s parts list, and you don’t need it. Leave the blue block empty. If you do have that cable and use it, red goes in + and black in −, and never power both at once.' });
  bd('Connect the board to your computer', 'Go ahead and connect the USB-C cable.', [
    'Plug one end into the board and the other end into your computer.',
    'Tell me it’s in. I’ll check that your computer sees the board.'
  ], 'I’ll tell you when I can see it.', ['usb'], { need: [P('USB-C cable')] });
  bd('Connect the first motor', 'Go ahead and pick any HX-30HM motor and plug it into the board.', [
    'Find the two small white sockets on the back of the motor, the side without the gear. Push a cable straight into either one. It only fits one way.',
    'Push the other end into the widest white socket on the board.',
    'Make sure no other motor is connected.'
  ], 'Exactly one motor is plugged in.', ['servo', 'motor'], { need: [P('motor', 1), P('cable', 1)] });
  bd('Turn on the power', 'Go ahead and plug in the 12V adapter.', [
    'Push the adapter’s round plug all the way into the black round socket on the board.',
    'Plug the adapter into the wall.',
    'Tell me the power is on. I’ll look for the motor and make it number 6.'
  ], 'The small PW light on the board is on and steady. Leave everything connected until I say it’s done.', ['adapter'], { need: [P('12V adapter')], usbOn: true });
  bd('Write 6 on it', 'When I confirm that the motor answers as number 6, write 6 on it. This one opens and closes the gripper.', [
    'Write a clear 6 on the motor, or on a piece of tape.',
    'Unplug the 12V adapter.',
    'Unplug the motor and set it aside.'
  ], 'The power is off before you swap motors.', ['motor'], { mark: 6, link: ['Watch Hiwonder number the follower’s motors', 'https://www.youtube.com/watch?v=alwucevpiCQ'] });
  for (const [n, j] of [[5, 'turns the wrist'], [4, 'bends the wrist'], [3, 'is the elbow'], [2, 'is the shoulder'], [1, 'turns the base']])
    bd(`Now number ${n}`, `Go ahead and swap in a new motor. This one ${j}.`, [
      'With the 12V adapter unplugged, connect the next motor to the board.',
      'Plug the 12V adapter back in and tell me it’s on.',
      `I’ll make it number ${n} and check that it answers. Then write ${n} on it.`,
      'Unplug the 12V adapter before you take the motor off.'
    ], n > 1 ? 'Only one motor is connected at a time.' : 'All six motors have a number on them.', ['motor'], { mark: n, need: [P('motor', 1)] });
  s('Know where each number goes', 'Every motor now has its own place in the arm.', [
    'Lay the motors out in order from 1 to 6.',
    'Unplug the 12V adapter, the USB cable and the last motor.',
    'Keep the controller board and adapter somewhere safe until the wiring chapter.'
  ], 'Nothing is plugged in before you start building.', { show: 'all', labels: true, view: [-40, 22] });

  // ---------------------------------------------------------------- Base
  ch('Base');
  s('Start with the arm base', 'This is the part with two wide feet.', [
    'Stand the arm base on its feet.',
    'Turn it so the open pocket for the motor faces you.'
  ], 'It stands flat on the table.', { add: ['arm_base'], drop: true, view: [-35, 28], ...vid(20) });
  s('Slide in motor 1', 'Motor 1 goes into the pocket from the front.', [
    'Take the motor marked 1.',
    'Hold it with the metal gear facing up. The end with the gear stays at the front, nearest you.',
    'Slide it straight back until it stops.'
  ], 'The two small holes in the plastic line up with the holes in the motor.', { add: ['motor1'], view: [-50, 30], ...vid(36) });
  s('Two short screws from below', 'These are the small silver M2×6 screws.', [
    'Hold the motor in place and turn the base over. The motor is blue in this picture so you can see it through the base.',
    'Reach between the feet to the two small holes under the motor.',
    'Turn in both short silver screws until they’re snug.'
  ], 'The motor stays in when you turn the base back over.', { add: ['ms1b1', 'ms1b2'], ghost: ['arm_base'], view: [-60, -40], ...vid(50) });
  longs(1, 62, [-60, 50], 'deep in the two round openings on top of the base');
  main(1, 153, [-45, 45]); mid(1, 168, [-45, 45]); idle(1, 98, [-15, -62], 110);
  s('Drop on the base motor clip', 'The clip locks motor 1 into the base.', [
    'Hold the clip above motor 1 with its open side down.',
    'Lower it straight down over the motor.',
    'Push until it sits flat against the base.'
  ], 'The hole on each side of the clip lines up with the base.', { add: ['base_motor_clip'], view: [-45, 32], ...vid(190) });
  s('Screw on the clip', 'Use one short M2×6 screw on each side. It’s the thin silver one with a pointed tip and no washer.', [
    'Check the screw first. It should be about 2 mm thick, and its small head should fit down inside the round recess in the clip.',
    'Put one in the hole on the left side and tighten it until it’s snug.',
    'Turn the base around and do the same on the right side.'
  ], 'Both heads sit inside their recesses, and the clip doesn’t lift when you pull on it.', { add: ['bc1', 'bc2'], view: [-100, 30], tip: 'Don’t use the screw with the wide washer here. The hole through the clip is only 2 mm wide and that screw is 3 mm thick, so it could split the plastic. Its 7 mm washer is also too wide for the 5 mm recess.', ...vid(216) });
  s('Slide on the shoulder', 'The shoulder grips motor 1 from above and below.', [
    'Hold the shoulder with its open side towards motor 1.',
    'Slide it on from the front so one arm goes over the top horn and the other goes under the bottom horn.',
    'Push until the horns sit in their round pockets.'
  ], 'You can see the horns’ screw holes through the holes in the shoulder.', { add: ['shoulder'], view: [-50, 25], rings: ['horn1', 'idle1'], ...vid(298) });
  joint8(1, 'shoulder', 380, [-40, 55], 312, [-40, -45]);
  s('Plug the board’s cable into motor 1', 'This is the short 100 mm cable. It goes to the controller board at the very end.', [
    'Turn the base upside down, with the shoulder pointing away from you.',
    'Look for the two small white sockets on the underside of motor 1. They sit side by side.',
    'Push one end of the 100 mm cable, the shortest one, straight down into the LEFT socket, the one with the orange ring.',
    'Lead the loose end out of the back of the base.',
    'Leave it hanging for now.'
  ], 'The plug clicks in and the loose end sticks out of the back.', { add: ['cable0'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [0, -60], ...vid(234) });

  // ---------------------------------------------------------------- Shoulder
  ch('Shoulder');
  s('Plug a second cable into motor 1', 'This 160 mm cable goes up to motor 2.', [
    'Keep the base upside down. Push one end of a 160 mm cable straight down into the RIGHT socket, the one with the orange ring.',
    'Turn the base the right way up again.',
    'Press the cable into the small hook on the side of the base motor clip.',
    'Bring the loose end up through the shoulder.'
  ], 'Turn the shoulder from side to side. The cable shouldn’t get pinched or pull tight.', { add: ['cable1'], tip: 'Near the end of the video, Hiwonder pulls these two cables through the base and turns them around, so go by the lengths here: 100 mm to the board and 160 mm to motor 2. Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [0, -60], ...vid(264) });
  s('Add the shoulder motor clip', 'The square clip makes the pocket for motor 2.', [
    'Pull the loose cable up through the clip.',
    'Lower the clip onto the shoulder from above.',
    'Push it down until it’s flat.'
  ], 'The cable comes out of the top and isn’t trapped under the clip.', { add: ['shoulder_motor_clip'], view: [-45, 28], ...vid(420) });
  s('Drop in motor 2', 'Motor 2 goes in from the top.', [
    'Take the motor marked 2 and hold it with the gear end up.',
    'Point the gear to the same side as in the picture.',
    'Lower it through the clip and into the shoulder until it stops.'
  ], 'The screw holes in the clip line up with the motor, and the cable isn’t under it.', { add: ['motor2'], view: [-45, 28], ...vid(430) });
  longs(2, 465, [-50, 25], 'on the gear side of the clip and shoulder');
  shorts(2, 524, [50, 25], 'on this side of the clip and shoulder');
  s('Plug the cable into motor 2', 'This joins motor 1 to motor 2.', [
    'Find the loose end of the 160 mm cable from motor 1.',
    'Look at the back of motor 2, the side without the gear. Two small white sockets sit side by side there.',
    'With the horn end pointing up, push the plug straight into the LEFT socket.'
  ], 'It clicks in, and there’s a little slack.', { again: ['cable1'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [80, 15], ...vid(588) });
  main(2, 618, [-50, 30]); mid(2, 622, [-50, 30]); idle(2, 585, [50, 30], 598);

  // ---------------------------------------------------------------- Upper arm
  ch('Upper arm');
  s('Plug the next cable into motor 2', 'This 160 mm cable goes up to motor 3.', [
    'Push one end of a new 160 mm cable straight into the RIGHT socket on the back of motor 2.',
    'Leave the loose end free. It runs along the upper arm later.'
  ], 'Both sockets on motor 2 are now in use.', { add: ['cable2'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [80, 25], ...vid(632) });
  s('Fit the upper arm', 'The forked end of the upper arm goes over motor 2.', [
    'Pick the longer arm, the one with a fork at one end and a motor pocket at the other.',
    'Keep the loose cable out of the way.',
    'Slide the fork over both horns until they sit in their pockets.'
  ], 'The horns’ screw holes show through on both sides.', { add: ['upper_arm'], view: [-60, 20], rings: ['horn2', 'idle2'], ...vid(650) });
  joint8(2, 'upper arm', 670, [-50, 20], 700, [50, 20]);
  s('Slide in motor 3', 'Motor 3 goes into the pocket at the far end of the upper arm.', [
    'Take the motor marked 3.',
    'Turn the gear to the side shown in the picture.',
    'Slide it in until it stops.'
  ], 'The screw holes line up on both sides.', { add: ['motor3'], view: [-60, 25], ...vid(740) });
  shorts(3, 760, [50, 20], 'at the end of the upper arm');
  longs(3, 788, [-50, 20], 'at the end of the upper arm');
  s('Plug the cable into motor 3', 'This joins motor 2 to motor 3.', [
    'Lay the 160 mm cable from motor 2 along the outside of the upper arm.',
    'Press it into the small clips on the arm.',
    'Look at the back of motor 3, the side without the gear. Two small white sockets sit side by side there.',
    'With the horn end pointing up, push the plug straight into the LEFT socket. The orange ring marks it.'
  ], 'Bend the joint at motor 2 both ways. The cable shouldn’t pull tight.', { again: ['cable2'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [80, 12], ...vid(804) });
  main(3, 815, [-50, 25]); mid(3, 820, [-50, 25]); idle(3, 806, [50, 25], 812);

  // ---------------------------------------------------------------- Forearm
  ch('Forearm');
  s('Fit the forearm', 'The forked end of the forearm goes over motor 3.', [
    'Hold the forearm the same way round as in the picture.',
    'Slide the fork over both horns until they sit in their pockets.'
  ], 'The horns’ screw holes show through on both sides.', { add: ['forearm'], view: [-60, 25], rings: ['horn3', 'idle3'], ...vid(828) });
  joint8(3, 'forearm', 844, [-50, 20], 858, [50, 20]);
  s('Plug the next cable into motor 3', 'This 200 mm cable goes along the forearm to motor 4.', [
    'Push one end of a 200 mm cable straight into the other socket on the back of motor 3. That’s the RIGHT one with the horn end pointing up.',
    'Leave the loose end free for now.'
  ], 'Both sockets on motor 3 are now in use.', { add: ['cable3'], tip: 'A 160 mm cable fits here too. The kit has five of those and the leader arm uses three, so this guide uses a 200 mm one. Tuck the extra length along the forearm. Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [100, 12], ...vid(872) });
  s('Slide on the wrist motor clip', 'This clip wraps around the end of the forearm.', [
    'Hold the clip the same way round as in the picture.',
    'Slide it over the end of the forearm until it stops.'
  ], 'The cable is still free and isn’t under the clip.', { add: ['wrist_motor_clip'], view: [-55, 25], ...vid(925) });
  s('Slide in motor 4', 'Motor 4 goes through the clip and into the forearm.', [
    'Take the motor marked 4.',
    'Turn the gear to the side shown in the picture.',
    'Slide it in from the end until it stops.'
  ], 'The holes in the clip, the forearm and the motor all line up.', { add: ['motor4'], view: [-55, 25], ...vid(878) });
  longs(4, 952, [-50, 20], 'on the gear side. One goes through the clip and one goes through the forearm');
  shorts(4, 990, [50, 20], 'on this side. One goes through the clip and one goes through the forearm');
  s('Plug the cable into motor 4', 'This joins motor 3 to motor 4.', [
    'Lay the 200 mm cable from motor 3 along the forearm.',
    'Press it into the small clips.',
    'Look at the back of motor 4, the side without the gear. Two small white sockets sit side by side there.',
    'With the horn end pointing up, push the plug straight into the LEFT socket. The orange ring marks it.'
  ], 'Bend the elbow both ways. The cable shouldn’t pull tight.', { again: ['cable3'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [80, 15], ...vid(1034) });
  s('Plug the next cable into motor 4', 'This 200 mm cable goes to motor 5. Do it now, because it’s harder to reach once the wrist is on.', [
    'Push one end of a 200 mm cable straight into the other socket on the back of motor 4. That’s the RIGHT one with the horn end pointing up.',
    'Leave the loose end free.'
  ], 'Both sockets on motor 4 are now in use.', { add: ['cable4'], soon: true, tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [75, 12], ...vid(1048) });
  main(4, 1038, [-50, 20]); mid(4, 1040, [-50, 20]); idle(4, 1018, [50, 20], 1024);

  // ---------------------------------------------------------------- Wrist
  ch('Wrist');
  s('Fit the wrist', 'The forked end of the wrist goes over motor 4.', [
    'Hold the wrist the same way round as in the picture.',
    'Keep the loose 200 mm cable out of the fork.',
    'Slide the fork over both horns until they sit in their pockets.'
  ], 'The horns’ screw holes show through on both sides.', { add: ['wrist'], view: [-55, 15], rings: ['horn4', 'idle4'], ...vid(1060) });
  joint8(4, 'wrist', 1096, [-50, 15], 1126, [50, 15]);
  s('Put motor 5 in the wrist', 'Motor 5 sits with its gear pointing out of the end of the arm.', [
    'Take the motor marked 5.',
    'Tilt it a little so the gear goes through the round opening first.',
    'Press the rest of the motor flat into the wrist.'
  ], 'The gear is in the middle of the opening, and the two small holes at the front line up.', { add: ['motor5'], view: [-50, 10], ...vid(1160) });
  s('Two long screws in motor 5', 'Motor 5 only gets two screws. They’re the long black M2×28 ones, and they go in from the front.', [
    'Look at the end of the wrist, where the gear sticks out.',
    'Drop one long black screw into each of the two small holes beside it.',
    'Tighten both.'
  ], 'The motor doesn’t wobble. This motor has no screws at the back.', { add: ['ms5a1', 'ms5a2'], view: [25, -15], tip: 'Stop if a screw gets hard to turn early. Back it out and start it again straight. The short M2×6 screws also hold here, and the official SO-101 guide uses them.', ...vid(1180) });
  main(5, 1217, [25, -15], 'This motor only gets a main horn. There’s no assistant horn.'); mid(5, 1222, [25, -15]);
  s('Plug the cable into motor 5', 'This joins motor 4 to motor 5.', [
    'Find the loose end of the 200 mm cable from motor 4.',
    'Look at the back of motor 5, the side without the gear. Two small white sockets sit side by side there.',
    'With the horn end pointing up, push the plug straight into the LEFT socket. The orange ring marks it.',
    'Let the extra length make a loop on the outside of the wrist. Don’t push it into the joint.'
  ], 'Bend the wrist all the way both ways. The cable shouldn’t pull tight or get pinched.', { again: ['cable4'], tip: 'Hiwonder uses a longer cable here, and the loop is its slack. A 100 mm cable should also reach. If you try one, bend the wrist all the way both ways, and keep it only if it never pulls tight, rubs or gets pinched. The next cable, from motor 5 to motor 6, is too far for a 100 mm one. Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [125, 40], ...vid(1262) });
  s('Plug the last cable into motor 5', 'This 200 mm cable goes to motor 6 in the gripper.', [
    'Push one end of the last 200 mm cable straight into the other socket on the back of motor 5. That’s the RIGHT one with the horn end pointing up.',
    'Leave the loose end free.',
    'Don’t use a 100 mm cable here. It’s too short to reach motor 6.'
  ], 'All six cables are now in use.', { add: ['cable5'], soon: true, tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [135, 35], ...vid(1290) });

  // ---------------------------------------------------------------- Gripper
  ch('Gripper');
  s('Fit the gripper', 'This part is the fixed jaw, and it also holds motor 6.', [
    'Hold its flat round face against the horn on motor 5.',
    'Turn it until the four holes line up.'
  ], 'The long jaw points away from the arm, as in the picture.', { add: ['gripper'], view: [-45, 5], rings: ['horn5'], ...vid(1330) });
  s('Four screws from the inside', 'Four M3×6 screws join the gripper to the horn.', [
    'Look into the empty pocket where motor 6 will go.',
    'Start all four M3×6 screws by hand from the inside.',
    'Tighten them in a cross pattern.'
  ], 'The gripper turns smoothly with motor 5.', { add: four4(5, 'a'), view: [-20, -35], ghost: ['gripper'], ...vid(1335) });
  s('Put two nuts inside the gripper', 'These M3 nuts are for the camera bracket. Put them in now, because motor 6 will cover them.', [
    'Look into the empty motor pocket and find the two small six-sided holes in one wall.',
    'Push one M3 nut into each. A small screwdriver or tweezers help.',
    'If a nut falls out, hold it in with a small piece of tape over the back.'
  ], 'Both nuts sit flush, so the motor can slide past them.', { add: ['nut0', 'nut1'], view: [-20, -35], ghost: ['gripper'], tip: 'The nuts keep the bracket in place if you add a camera now or later. If you’re sure you’ll never use one, you can skip this step and the two camera bracket steps.' });
  s('Slide in motor 6', 'This is the last motor. It opens and closes the gripper.', [
    'Take the motor marked 6.',
    'Turn the gear to the side where the two nuts are, as in the picture.',
    'Move the loose cable out of the way and slide the motor in until it stops.'
  ], 'The screw holes line up on both sides, and the motor sits flat.', { add: ['motor6'], view: [-45, 5], ...vid(1346) });
  shorts6(1386);
  longs(6, 1398, [50, 5], 'on the gear side of the gripper');
  s('Plug the cable into motor 6', 'This joins motor 5 to motor 6, the end of the chain.', [
    'Find the loose end of the 200 mm cable from motor 5.',
    'Look at the back of motor 6, the side without the gear. Two small white sockets sit side by side there.',
    'With the horn end pointing up, push the plug straight into the LEFT socket. The orange ring marks it.',
    'Leave the other socket empty.'
  ], 'Turn the gripper both ways. The cable shouldn’t pull tight.', { again: ['cable5'], tip: 'Both sockets on a motor do the same job, so nothing breaks if you swap them. This guide always uses left for the cable coming from the board side and right for the cable going on to the next motor. Left and right are as you look at the back of the motor with its horn end pointing up.', view: [-90, 10], ...vid(1300) });
  main(6, 1424, [50, 5]); mid(6, 1434, [50, 5]); idle(6, 1410, [-60, 5], 1414);
  s('Fit the moving jaw', 'The moving jaw has a fork that goes over both horns on motor 6.', [
    'Hold the jaw so its long tip points the same way as the fixed jaw.',
    'Slide the fork over both horns until they sit in their pockets.',
    'Leave the jaw partly open, as in the picture.'
  ], 'The horns’ screw holes show through on both sides.', { add: ['moving_jaw'], view: [50, 5], rings: ['horn6', 'idle6'], ...vid(1444) });
  joint8(6, 'moving jaw', 1470, [50, 5], 1536, [-60, 5]);
  s('Add the camera bracket', 'The bent bracket holds the small camera that looks at the gripper.', [
    'Hold the bracket’s narrow end flat against the side of the gripper, over the two holes.',
    'Point the square camera plate up and away from the arm, as in the picture.'
  ], 'Both holes in the bracket line up with the holes in the gripper.', { add: ['camera_bracket'], view: [40, 20], ...vid(1588) });
  s('Two screws in the camera bracket', 'Two M3×10 screws with flat heads go into the nuts you put inside.', [
    'Push an M3×10 screw through each hole in the bracket.',
    'Turn them slowly until they catch the nuts.',
    'Tighten both until the bracket stays still.'
  ], 'The bracket doesn’t wiggle, and the moving jaw still opens and closes.', { add: ['cs0', 'cs1'], view: [40, 20], tip: 'If a screw keeps turning and never gets tight, the nut has slipped out of its pocket. Take motor 6 out again and push the nut back in. The camera itself goes on later.', link: ['Watch Hiwonder fit the camera', 'https://www.youtube.com/watch?v=mAhBwFt__CQ'] });

  // ---------------------------------------------------------------- Wiring
  ch('Controller board and wiring');
  const so = [0, 1, 2, 3], ids = k => so.map(i => k + i);
  s('Put four standoffs on the board plate', 'The white standoffs hold the board away from the plate.', [
    'Take the flat board plate, four white standoffs and four M2.5×4 screws.',
    'Hold a standoff over each corner hole on the outer face of the plate.',
    'Turn a screw into each one from the other side.'
  ], 'All four standoffs stand straight.', { add: ['board_plate', ...ids('so'), ...ids('sp')], only: true, still: ['board_plate'], view: [150, 25] });
  s('Fix the board to the standoffs', 'Four more M2.5×4 screws hold the board.', [
    'Lay the controller board on the standoffs with its sockets facing out.',
    'Turn the board until its four corner holes line up with the four standoffs.',
    'If it fits more than one way, leave the round power socket and the USB socket where cables can reach them.',
    'Turn a screw into each corner. Don’t overtighten them.'
  ], 'The board sits flat, and no metal touches the parts on it.', { add: ['board', ...ids('sb')], only: ['board_plate', ...ids('so'), ...ids('sp')], view: [150, 22] });
  s('Slide the board into the base', 'The plate slides into two slots at the back of the arm base.', [
    'Hold the plate so the board faces away from the base.',
    'Line up the plate with the slots.',
    'Slide it across until it stops. Don’t pinch the cable from motor 1.'
  ], 'The plate is held on both edges, and the round power socket and USB socket are easy to reach.', { again: ['board_plate', 'board', ...ids('so'), ...ids('sp'), ...ids('sb')], shift: [0, 75, 0], view: [150, 22], link: ['Watch Hiwonder’s wiring video', 'https://www.youtube.com/watch?v=1q6qAIjLyoQ&t=5s'] });
  s('Plug motor 1 into the board', 'This joins the whole arm to the controller board.', [
    'Take the 100 mm cable that comes out of the back of the base.',
    'Push it into the widest white socket on the board.'
  ], 'It clicks in and doesn’t pull tight when you turn the base.', { again: ['cable0'], view: [-150, 25], link: ['Watch Hiwonder’s wiring video', 'https://www.youtube.com/watch?v=1q6qAIjLyoQ&t=20s'] });
  s('Check the whole chain', 'The cables run from the board to motor 1, then 2, 3, 4, 5 and 6.', [
    'Follow the cables with your finger from the board to motor 6.',
    'Push on every plug to check that it’s fully in.',
    'Move every joint slowly by hand, all the way both ways.',
    'Use the kit’s cable ties to hold back any loose loops.'
  ], 'No cable gets pinched or pulled tight. Only motor 6 has an empty socket.', { again: ['cable0', 'cable1', 'cable2', 'cable3', 'cable4', 'cable5'], view: [90, 15], labels: true });
  s('Clamp it to the table', 'This arm moves by itself, so it must be held down before you turn it on.', [
    'Put the base near the edge of a table.',
    'Put one G-clamp over each foot and under the table top.',
    'Tighten them gently, because the feet are plastic.'
  ], 'The base stays still when you move the arm.', { focus: ['arm_base'], need: [P('G-clamp', 2)], view: [-40, 30], link: ['Watch Hiwonder’s wiring video', 'https://www.youtube.com/watch?v=1q6qAIjLyoQ&t=72s'] });
  bd('Connect USB, then power', 'Go ahead and connect the finished arm. It won’t move yet.', [
    'Keep the leader arm’s USB cable unplugged for now.',
    'Connect the USB-C cable to your computer.',
    'Push the 12V adapter’s round plug into the black round socket, then plug it into the wall.',
    'Tell me it’s on. I’ll check that all six motors answer.'
  ], 'I should see motors 1, 2, 3, 4, 5 and 6.', ['usb', 'adapter'], { need: [P('USB-C cable'), P('12V adapter')], chain: true });

  // ---------------------------------------------------------------- Motor setup
  ch('Set up the motion');
  const cal = { link: ['Watch Hiwonder calibrate', 'https://www.youtube.com/watch?v=00QJ_KSOQ5U'] };
  s('Start the calibration', 'Calibration teaches the computer how far each joint can move. The motors stay loose, so you can move them by hand.', [
    'Tell me the arm is ready, and we’ll do this together.',
    'If you’d rather do it alone, double-click “Calibrate the follower arm” on your desktop and follow the window.'
  ], 'All six motors are found before anything changes.', { show: 'all', view: [-40, 18], ...cal });
  s('Set the middle', 'This tells the computer where the centre of each joint is.', [
    'Put every joint about halfway through its movement, including the gripper.',
    'Hold the arm still. It’s loose, so it falls if you let go.',
    'Press Enter in the window, or tell me you’re holding it.'
  ], 'No joint is near the end of its travel.', { show: 'all', view: [-40, 18], ...cal });
  s('Move every joint all the way', 'This records how far each joint can go.', [
    'Move motor 1’s joint slowly from one end to the other.',
    'Do the same for 2, 3, 4, 5 and the gripper, one at a time.',
    'Press Enter when you’ve done all six, or tell me.'
  ], 'You reached both ends of every joint without forcing any of them.', { show: 'all', labels: true, wiggle: true, view: [-40, 18], ...cal });
  s('Get ready to copy the leader', 'Now both arms work together. The follower moves with real force, so make space first.', [
    'Check that the follower is clamped to the table and nothing is within its reach.',
    'Keep your face, your hands and the cables away from it.',
    'Connect the leader arm’s USB cable and 12V adapter as well.',
    'Hold the leader arm in about the same pose as the follower.'
  ], 'You can reach the follower’s 12V plug. Pulling it out stops the arm, and the arm drops.', { show: 'all', view: [-40, 18], need: [P('Leader arm, calibrated'), P('G-clamp', 2)], tip: 'The leader arm needs its own calibration first. That’s the last chapter of the leader guide.', link: ['Watch Hiwonder control the arm', 'https://www.youtube.com/watch?v=LQQJsJouuck'] });
  s('Move the leader, watch the follower', 'Tell me you’re ready, and I’ll start the program that joins the two arms.', [
    'Move the leader arm slowly, one joint at a time.',
    'Watch the follower copy it.',
    'Squeeze the trigger to close the gripper.',
    'Before you stop, lower both arms until they rest on the table. The follower goes loose when the program ends.'
  ], 'Every joint on the follower turns the same way as on the leader.', { show: 'all', wiggle: true, view: [-40, 18], link: ['Watch Hiwonder control the arm', 'https://www.youtube.com/watch?v=LQQJsJouuck'] });
  s('Your follower arm is finished', 'You now have a complete pair. The leader is the controller and the follower does the work.', [
    'Lower the arm before you unplug its 12V adapter, because it goes loose without power.',
    'Tell me it works, and we can add the camera or start on your own control app.'
  ], '', { show: 'all', view: [-40, 22], done: true });

  window.GUIDE = { nodes, motors: M, objects, steps, VIDEO };
})();
