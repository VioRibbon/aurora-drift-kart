// Aurora Drift — kart models built from primitives: body, nose, seat,
// driver with helmet, steering wheel, spinning wheels, rear wing, exhaust
// flames and a name plate. Each racer gets a distinct colour scheme.
window.AD = window.AD || {};

AD.karts = (function () {
  var ROSTER = [
    { name: 'YOU',   body: 0x06b6d4, trim: 0xfde047, helmet: 0xf8fafc },
    { name: 'NOVA',  body: 0xe11d48, trim: 0x111827, helmet: 0xe11d48 },
    { name: 'COMET', body: 0xf59e0b, trim: 0x7c2d12, helmet: 0xfbbf24 },
    { name: 'ORBIT', body: 0x7c3aed, trim: 0x22d3ee, helmet: 0xa78bfa },
    { name: 'MINT',  body: 0x10b981, trim: 0xf8fafc, helmet: 0x34d399 },
    { name: 'PUNCH', body: 0xec4899, trim: 0x500724, helmet: 0xf9a8d4 },
    { name: 'VOLT',  body: 0x84cc16, trim: 0x1a2e05, helmet: 0xd9f99d },
    { name: 'FROST', body: 0x3b82f6, trim: 0xe0f2fe, helmet: 0x93c5fd }
  ];

  function lam(color) { return new THREE.MeshLambertMaterial({ color: color }); }

  function box(w, h, d, color, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }

  function namePlate(text, colorCss) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 72;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(6,12,34,.78)';
    g.beginPath();
    if (g.roundRect) g.roundRect(28, 8, 200, 54, 16); else g.rect(28, 8, 200, 54);
    g.fill();
    g.strokeStyle = colorCss; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '900 36px Trebuchet MS, Verdana, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 37);
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false
    }));
    sprite.scale.set(3.4, 0.96, 1);
    sprite.position.y = 3.1;
    return sprite;
  }

  function makeWheel(radius, width, hubColor) {
    var pivot = new THREE.Group();          // steers (front) / fixed (rear)
    var spin = new THREE.Group();           // rolls
    var tyre = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 18), lam(0x151a26));
    tyre.rotation.z = Math.PI / 2;
    tyre.castShadow = true;
    spin.add(tyre);
    var hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.06, 12),
      lam(hubColor));
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);
    for (var i = 0; i < 3; i++) {
      var spoke = box(width + 0.1, radius * 0.22, radius * 1.5, hubColor, 0, 0, 0);
      spoke.rotation.x = i * Math.PI / 3;
      spin.add(spoke);
    }
    pivot.add(spin);
    pivot.userData.spin = spin;
    return pivot;
  }

  // Builds one kart. Forward is +Z in local space.
  function create(index) {
    var spec = ROSTER[index % ROSTER.length];
    var group = new THREE.Group();
    var body = new THREE.Group();           // leans and pitches with driving
    group.add(body);

    // Chassis and nose.
    body.add(box(1.7, 0.42, 3.1, spec.body, 0, 0.48, 0));
    var nose = box(1.25, 0.34, 1.15, spec.body, 0, 0.42, 1.85);
    nose.rotation.x = 0.1;
    body.add(nose);
    body.add(box(1.9, 0.16, 0.55, spec.trim, 0, 0.3, 2.35));       // front wing
    body.add(box(0.5, 0.1, 2.6, spec.trim, 0, 0.72, 0.15));         // racing stripe
    body.add(box(1.78, 0.5, 0.5, spec.trim, 0, 0.55, -1.5));        // rear bumper
    // Side pods.
    body.add(box(0.42, 0.4, 1.5, spec.trim, -1.0, 0.45, -0.25));
    body.add(box(0.42, 0.4, 1.5, spec.trim, 1.0, 0.45, -0.25));
    // Seat and headrest.
    body.add(box(1.05, 0.18, 1.0, 0x1f2937, 0, 0.72, -0.55));
    var seatBack = box(1.05, 1.05, 0.2, 0x1f2937, 0, 1.15, -1.02);
    seatBack.rotation.x = -0.18;
    body.add(seatBack);
    // Rear wing on two struts.
    body.add(box(0.14, 0.75, 0.14, 0x111827, -0.65, 1.05, -1.62));
    body.add(box(0.14, 0.75, 0.14, 0x111827, 0.65, 1.05, -1.62));
    var wing = box(2.15, 0.14, 0.62, spec.body, 0, 1.48, -1.66);
    wing.rotation.x = 0.22;
    body.add(wing);
    body.add(box(2.15, 0.34, 0.08, spec.trim, 0, 1.34, -1.94));
    // Exhaust pipes with boost flames (scaled by the race loop).
    var flames = [];
    [-0.42, 0.42].forEach(function (x) {
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.55, 10),
        lam(0x9ca3af));
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.52, -1.85);
      body.add(pipe);
      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 10),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }));
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(x, 0.52, -2.7);
      flame.visible = false;
      body.add(flame);
      flames.push(flame);
    });
    // Driver: suit torso, arms to the wheel, helmet with visor.
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.95, 12),
      lam(spec.trim));
    torso.position.set(0, 1.2, -0.55);
    torso.rotation.x = 0.14;
    torso.castShadow = true;
    body.add(torso);
    [-1, 1].forEach(function (side) {
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 8),
        lam(spec.body));
      arm.position.set(side * 0.48, 1.32, -0.05);
      arm.rotation.x = 1.05;
      arm.rotation.z = side * 0.35;
      body.add(arm);
      var leg = box(0.3, 0.3, 1.15, 0x1f2937, side * 0.34, 0.78, 0.35);
      body.add(leg);
    });
    var helmet = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), lam(spec.helmet));
    helmet.position.set(0, 1.95, -0.48);
    helmet.castShadow = true;
    body.add(helmet);
    var visor = box(0.66, 0.26, 0.2, 0x0b1226, 0, 1.98, -0.1);
    body.add(visor);
    body.add(box(0.16, 0.1, 0.85, spec.body, 0, 2.38, -0.5));       // helmet stripe
    // Steering column and wheel.
    var column = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8),
      lam(0x374151));
    column.position.set(0, 1.05, 0.28);
    column.rotation.x = 0.7;
    body.add(column);
    var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 10, 22), lam(0x111827));
    wheel.position.set(0, 1.28, 0.12);
    wheel.rotation.x = -0.7;
    body.add(wheel);

    // Wheels: smaller front, fat rear.
    var wheels = [];
    var spots = [
      { x: -1.02, z: 1.35, r: 0.42, w: 0.36, front: true },
      { x: 1.02, z: 1.35, r: 0.42, w: 0.36, front: true },
      { x: -1.08, z: -1.15, r: 0.56, w: 0.52, front: false },
      { x: 1.08, z: -1.15, r: 0.56, w: 0.52, front: false }
    ];
    spots.forEach(function (s) {
      var pivot = makeWheel(s.r, s.w, spec.trim);
      pivot.position.set(s.x, s.r, s.z);
      group.add(pivot);
      wheels.push({ pivot: pivot, spin: pivot.userData.spin, radius: s.r, front: s.front });
    });

    var css = '#' + spec.body.toString(16).padStart(6, '0');
    var plate = namePlate(spec.name, css);
    group.add(plate);

    // Shield bubble and comet-star aura, toggled by item effects.
    var shield = new THREE.Mesh(new THREE.SphereGeometry(2.15, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.28,
        depthWrite: false, side: THREE.DoubleSide
      }));
    shield.position.y = 1.0;
    shield.visible = false;
    group.add(shield);
    var aura = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.16, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 }));
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.35;
    aura.visible = false;
    group.add(aura);

    return {
      spec: spec, group: group, body: body, wheels: wheels,
      steerWheel: wheel, flames: flames, shieldMesh: shield,
      auraMesh: aura, plate: plate, wheelAngle: 0
    };
  }

  // Per-frame visual update: wheel roll/steer, body lean, flame flicker.
  function animate(kart, speed, steer, driftAmount, boosting, time) {
    kart.wheelAngle += speed * 0.016;
    kart.wheels.forEach(function (w) {
      w.spin.rotation.x = kart.wheelAngle / w.radius * 0.42;
      if (w.front) w.pivot.rotation.y = steer * 0.42;
    });
    kart.steerWheel.rotation.z = -steer * 1.6;
    kart.body.rotation.z = -steer * Math.min(1, Math.abs(speed) / 26) * 0.09
      - driftAmount * 0.16;
    kart.body.rotation.x = boosting ? -0.045 : Math.sin(time * 22) * 0.004 * Math.abs(speed) / 30;
    kart.body.position.y = Math.abs(Math.sin(time * 17)) * 0.02 * Math.min(1, Math.abs(speed) / 20);
    kart.flames.forEach(function (f, i) {
      f.visible = boosting;
      if (boosting) {
        var s = 0.85 + Math.sin(time * 46 + i * 2.1) * 0.3;
        f.scale.set(s, 1.25 + Math.sin(time * 39 + i) * 0.35, s);
        f.material.color.setHSL(0.55 - (Math.sin(time * 30 + i) * 0.5 + 0.5) * 0.42, 0.95, 0.6);
      }
    });
    if (kart.auraMesh.visible) kart.auraMesh.rotation.z = time * 4.5;
    if (kart.shieldMesh.visible) {
      var pulse = 1 + Math.sin(time * 6) * 0.045;
      kart.shieldMesh.scale.setScalar(pulse);
    }
  }

  return { create: create, animate: animate, ROSTER: ROSTER };
})();
