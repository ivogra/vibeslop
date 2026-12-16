// Prop builders shared by scene modules — stone hut and outdoor bread oven.
// Extracted from hillpath.js so building geometry can be reasoned about on its own;
// layout constants (footprint, stair axis offsets) still live in the scene that places them.
import * as THREE from 'three';
import { canvasTex } from './textures.js';

export function buildHut(scene, cfg) {
  const { center, yaw, bgh, BLDG } = cfg;
  const hut = new THREE.Group();                        // local +x ↔ stair axis, local +z ↔ nr (forest side)
  hut.position.set(center.x, 0, center.z);
  hut.rotation.y = yaw;
  scene.add(hut);

  const found = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 1.6, 1.8, 2 * BLDG.hz + 1.6),
    new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 1 }));
  found.position.set(0, bgh + 0.5, 0);
  found.castShadow = true; found.receiveShadow = true;
  hut.add(found);

  const WALL_Y0 = bgh + 1.45;                           // planks rise from the plinth top
  const WALL_Y1 = bgh + BLDG.h - 0.3;                   // wall top, just under the eaves
  const PLK_W = 0.3, PLK_GAP = 0.05, PLK_TH = 0.12, PLK_T = 0.07;

  // faces: la = axis the boards run along, na = outward normal axis, sign = side of the footprint
  const FACES = [
    { la: 'x', na: 'z', sign: -1 },                     // wall facing the stair corridor (door + sign)
    { la: 'x', na: 'z', sign: 1 },                      // back wall
    { la: 'z', na: 'x', sign: -1 },                     // gable end
    { la: 'z', na: 'x', sign: 1 }                       // gable end facing the clearing
  ];

  const win = (u0, u1) => ({ u0, u1, v0: bgh + 2.6, v1: bgh + 3.8 });
  FACES[0].openings = [{ u0: -0.9, u1: 0.9, v0: bgh + 1.55, v1: bgh + 3.85 }, win(-4.2, -2.8), win(2.8, 4.2)];
  FACES[1].openings = [win(-2.9, -1.7), win(1.7, 2.9)];
  FACES[2].openings = [win(-0.7, 0.7)];
  FACES[3].openings = [win(-0.7, 0.7)];

  // facePoint(u, v, t): local position on a wall surface; t > 0 is outside the footprint
  const halfNa = (F) => F.na === 'z' ? BLDG.hz : BLDG.hx;
  const facePoint = (F, u, v, t) => {
    const p = new THREE.Vector3();
    p[F.la] = u; p.y = v; p[F.na] = F.sign * (halfNa(F) + t);
    return p;
  };

  // dark interior shell so the plank gaps never show the scene through them
  const backing = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx - 0.6, WALL_Y1 - WALL_Y0, 2 * BLDG.hz - 0.6),
    new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 }));
  backing.position.set(0, (WALL_Y0 + WALL_Y1) / 2, 0);
  hut.add(backing);

  // vertical boards; opening columns are skipped so holes stay clean rectangles
  const planks = [];
  for (const F of FACES) {
    const boardW = PLK_W - PLK_GAP;
    const lenHalf = F.la === 'x' ? BLDG.hx : BLDG.hz;   // wall half-span along the board axis
    for (let c = -lenHalf + PLK_W / 2; c <= lenHalf - PLK_W / 2 + 1e-9; c += PLK_W) {
      const bu0 = c - boardW / 2, bu1 = c + boardW / 2;
      // y intervals cut out of this column by the openings it overlaps
      const cuts = [];
      for (const o of F.openings) {
        if (o.u0 < bu1 && o.u1 > bu0 && o.v1 > WALL_Y0 && o.v0 < WALL_Y1)
          cuts.push([Math.max(o.v0, WALL_Y0), Math.min(o.v1, WALL_Y1)]);
      }
      cuts.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const ct of cuts) {
        const last = merged[merged.length - 1];
        if (last && last[1] >= ct[0]) last[1] = Math.max(last[1], ct[1]);
        else merged.push([ct[0], ct[1]]);
      }
      let y = WALL_Y0; const segs = [];
      for (const m of merged) { if (m[0] - y > 0.08) segs.push([y, m[0]]); y = Math.max(y, m[1]); }
      if (WALL_Y1 - y > 0.08) segs.push([y, WALL_Y1]);
      for (const s of segs) {
        planks.push({ F, c, v: (s[0] + s[1]) / 2, h: s[1] - s[0], w: boardW });
      }
    }
  }
  const plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), planks.length);
  {
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), C = new THREE.Color();
    planks.forEach((pk, i) => {
      P.copy(facePoint(pk.F, pk.c, pk.v, PLK_T));
      S.set(pk.F.la === 'x' ? pk.w : PLK_TH, pk.h, pk.F.la === 'z' ? pk.w : PLK_TH);
      M.compose(P, Q, S);
      plankMesh.setMatrixAt(i, M);
      C.setHSL(0.07 + Math.random() * 0.04, 0.3 + Math.random() * 0.2, 0.3 + Math.random() * 0.22);
      plankMesh.setColorAt(i, C);
    });
    plankMesh.instanceMatrix.needsUpdate = true;
    if (plankMesh.instanceColor) plankMesh.instanceColor.needsUpdate = true;
    plankMesh.castShadow = true; plankMesh.receiveShadow = true;
    hut.add(plankMesh);
  }

  // frames around every opening — dark trim bars standing slightly proud of the planks
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 0.9 });
  const FB = 0.16, FR_D = 0.26, FR_T = 0.18;
  for (const F of FACES) {
    for (const o of F.openings) {
      const bars = [
        [(o.u0 + o.u1) / 2, o.v1 + FB / 2, (o.u1 - o.u0) + 2 * FB, FB],
        [(o.u0 + o.u1) / 2, o.v0 - FB / 2, (o.u1 - o.u0) + 2 * FB, FB],
        [o.u0 - FB / 2, (o.v0 + o.v1) / 2, FB, o.v1 - o.v0],
        [o.u1 + FB / 2, (o.v0 + o.v1) / 2, FB, o.v1 - o.v0],
      ];
      for (const b of bars) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(
          F.la === 'z' ? FR_D : b[2], b[3], F.la === 'z' ? b[2] : FR_D), frameMat);
        m.position.copy(facePoint(F, b[0], b[1], FR_T));
        m.castShadow = true; m.receiveShadow = true;
        hut.add(m);
      }
    }
  }

  // warm glass in every window: canvas glow with drawn mullion bars (shared material)
  const glassTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f0b07';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 52);
    g.addColorStop(0, '#ffe3ae');
    g.addColorStop(1, '#7a4a20');
    ctx.fillStyle = g;
    ctx.fillRect(w / 2 - 56, h / 2 - 56, 112, 112);
    ctx.strokeStyle = '#2a1d13';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0d0a07, map: glassTex, emissiveMap: glassTex,
    emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.35,
  });
  for (const F of FACES) {
    for (const o of F.openings) {
      if (o.door) continue;
      const g = new THREE.Mesh(new THREE.PlaneGeometry(o.u1 - o.u0 - 0.08, o.v1 - o.v0 - 0.08), glassMat);
      g.position.copy(facePoint(F, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, -0.14));
      if (F.na === 'z') g.rotation.y = F.sign < 0 ? Math.PI : 0;
      else g.rotation.y = F.sign < 0 ? -Math.PI / 2 : Math.PI / 2;
      hut.add(g);
    }
  }

  // recessed wooden door on the stairs-facing wall + threshold step outside
  {
    const o = FACES[0].openings[0];
    const panel = new THREE.Mesh(new THREE.BoxGeometry(o.u1 - o.u0 - 0.08, o.v1 - o.v0 - 0.06, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x4d3a26, roughness: 0.9 }));
    panel.position.copy(facePoint(FACES[0], 0, (o.v0 + o.v1) / 2, -0.2));
    panel.receiveShadow = true;
    hut.add(panel);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x8f7a45, roughness: 0.35, metalness: 0.5 }));
    knob.position.copy(facePoint(FACES[0], 0.6, o.v0 + (o.v1 - o.v0) / 2 - 0.1, -0.1));
    hut.add(knob);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 1.0), frameMat);
    step.position.copy(facePoint(FACES[0], 0, bgh + 1.62, 0.5));
    step.castShadow = true; step.receiveShadow = true;
    hut.add(step);
  }

  // green shield sign facing the stairs: tricolor band tilted ~60° with a torch in white, "2007" below
  const signTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const CX = 256, CY = 235;                             // shield centre; band axis rotates about it
    const th = Math.PI / 6;                               // bands at ~60° to the horizon, rising right
    const shieldPath = () => {                           // heater shield with rounded top corners
      ctx.beginPath();
      ctx.moveTo(134, 80);
      ctx.lineTo(378, 80);
      ctx.quadraticCurveTo(398, 80, 398, 104);
      ctx.lineTo(398, 300);
      ctx.quadraticCurveTo(360, 352, CX, 390);
      ctx.quadraticCurveTo(152, 352, 114, 300);
      ctx.lineTo(114, 104);
      ctx.quadraticCurveTo(114, 80, 134, 80);
      ctx.closePath();
    };

    shieldPath();
    ctx.clip();

    // base green, then the tilted white stripe with the torch inside it
    ctx.fillStyle = '#2f9e4f';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(th);
    const WB = 86;                                        // white half-width in band space
    ctx.fillStyle = '#f0ece0';
    ctx.fillRect(-WB, -400, 2 * WB, 800);

    // torch, centred so it stays inside the white stripe
    ctx.fillStyle = '#1f1712';                            // handle
    ctx.beginPath();
    ctx.moveTo(-6, 84); ctx.lineTo(6, 84); ctx.lineTo(9, -34); ctx.lineTo(-9, -34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5b4a33';                            // cup
    ctx.fillRect(-13, -40, 26, 14);
    const fg = ctx.createRadialGradient(0, -60, 4, 0, -62, 40);
    fg.addColorStop(0, 'rgba(255,190,70,.85)');
    fg.addColorStop(1, 'rgba(255,190,70,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(-44, -116, 88, 88);
    ctx.fillStyle = '#ff9e2e';                            // outer flame
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.bezierCurveTo(20, -40, 22, -58, 10, -70);
    ctx.bezierCurveTo(4, -84, 0, -88, 0, -88);
    ctx.bezierCurveTo(-4, -84, -10, -66, -12, -52);
    ctx.bezierCurveTo(-16, -44, -18, -40, 0, -36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd34e';                            // core
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(9, -50, 8, -62, 2, -72);
    ctx.bezierCurveTo(-1, -76, 0, -78, 0, -78);
    ctx.bezierCurveTo(-3, -74, -6, -64, -5, -56);
    ctx.bezierCurveTo(-9, -50, -8, -46, 0, -44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // shield outline on top of the bands
    ctx.strokeStyle = '#175a2c';
    ctx.lineWidth = 7;
    shieldPath();
    ctx.stroke();

    // "2007" beneath the shield, cream with a soft shadow for legibility on timber
    ctx.font = 'bold 90px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f2ecd8';
    const txt = '2007';
    let tx = CX - (ctx.measureText(txt).width + 4 * 10) / 2;
    for (const ch of txt) { ctx.fillText(ch, tx + 5, 458); tx += ctx.measureText(ch).width + 10; }
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshStandardMaterial({ map: signTex, transparent: true, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.38 }));
  sign.position.copy(facePoint(FACES[0], 0, bgh + 4.9, PLK_T + PLK_TH / 2 + 0.035)); // just proud of the plank face
  sign.rotation.y = Math.PI;                                // faces local -z, toward the stairs
  hut.add(sign);

  // thatched gable roof along the stair axis
  const ROOF = { over: 1.3, rise: 2.4, thick: 0.7 };
  const EAVE_Y = WALL_Y1 + 0.35;
  const RIDGE_Y = EAVE_Y + ROOF.rise;
  const halfSpan = BLDG.hz + ROOF.over;
  const phi = Math.atan2(ROOF.rise, halfSpan);
  const slopeLen = Math.hypot(halfSpan, ROOF.rise);

  function thatchTexture(repeatX, repeatY) {
    const t = canvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#8a7440';
      ctx.fillRect(0, 0, w, h);
      const tones = ['#b59a63', '#a08347', '#8c6f3e', '#6f5830', '#caa55c', '#7d6335'];
      ctx.lineCap = 'round';
      for (let i = 0; i < 1500; i++) {                    // straw strokes, mostly horizontal
        ctx.strokeStyle = tones[(Math.random() * tones.length) | 0];
        ctx.lineWidth = 1 + Math.random() * 3;
        ctx.globalAlpha = 0.4 + Math.random() * 0.5;
        const x = Math.random() * w, y = Math.random() * h, a = (Math.random() - 0.5) * 0.7, l = 18 + Math.random() * 80;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      }
      for (let i = 0; i < 60; i++) {                      // shadowed reed bundles
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#5d4722';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    return t;
  }
  const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTexture(5, 2), color: 0xffffff, roughness: 1 });
  for (const s of [-1, 1]) {                              // one slab per slope, top face on the roof plane
    const nrm = new THREE.Vector3(0, Math.cos(phi), s * Math.sin(phi));
    const mid = new THREE.Vector3(0, (EAVE_Y + RIDGE_Y) / 2, s * halfSpan / 2);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 2 * ROOF.over, ROOF.thick, slopeLen), thatchMat);
    slab.position.copy(mid).sub(nrm.clone().multiplyScalar(ROOF.thick / 2));
    slab.rotation.x = s * phi;                             // tilt the top face outward-downhill
    slab.castShadow = true; slab.receiveShadow = true;
    hut.add(slab);
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(2 * BLDG.hx + 2 * ROOF.over, 0.4, 1.7),
    new THREE.MeshStandardMaterial({ map: thatchTexture(9, 1), color: 0xffffff, roughness: 1 }));
  ridgeCap.position.set(0, RIDGE_Y + 0.18, 0);
  ridgeCap.castShadow = true; ridgeCap.receiveShadow = true;
  hut.add(ridgeCap);

  return hut;
}

// Outdoor stone bread oven: domed masonry drum with an arched mouth toward the plaza,
// a tapering chimney on its nr flank and a glowing ember bed inside.
export function buildOven(scene, cfg) {
  const { center, ry, groundY } = cfg;
  const ovy = groundY(center.x, center.z);

  const oven = new THREE.Group();
  oven.position.set(center.x, ovy, center.z);
  oven.rotation.y = ry;                                    // local +x ↔ stair axis d; mouth centred on -x
  scene.add(oven);

  const MOUTH_TOP = 1.6, OPEN_HALF = 0.58;                 // springline of the arch / half-angle of the mouth arc
  const TIERS = [                                          // staggered masonry courses up into the dome
    [0.20, 0.95, 14], [0.63, 0.95, 14], [1.07, 0.95, 14],
    [1.52, 0.92, 12], [1.93, 0.76, 10], [2.28, 0.56, 8]
  ];

  const stoneGeo = new THREE.DodecahedronGeometry(0.34, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const blocks = [];                                       // {x,y,z,s} in oven-local space; one instanced draw builds the whole oven
  TIERS.forEach(([y, r, n], ti) => {
    for (let i = 0; i < n; i++) {
      const ang = i / n * Math.PI * 2 + (ti % 2 ? Math.PI / n : 0);   // running bond between courses
      const da = Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI));
      if (y < MOUTH_TOP + 0.25 && Math.abs(da) < OPEN_HALF) continue; // leave the mouth open up to the springline
      blocks.push({ x: Math.cos(ang) * r, y, z: Math.sin(ang) * r });
    }
  });

  const CH = { x: 0.05, z: 1.32 };                         // tapering chimney beside the lateral (nr) flank of the drum
  for (let ring = 0; ring < 6; ring++) {
    const y = 0.15 + ring * 0.55, r = 0.34 - ring * 0.032;
    for (let i = 0; i < 7; i++) {
      const ang = i / 7 * Math.PI * 2 + ring * 0.4 + (Math.random() - 0.5) * 0.12;
      blocks.push({ x: CH.x + Math.cos(ang) * r, y, z: CH.z + Math.sin(ang) * r });
    }
  }
  blocks.push({ x: CH.x, y: 3.08, z: CH.z, s: 1.25 });     // capstone

  const walls = new THREE.InstancedMesh(stoneGeo, stoneMat, blocks.length);
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3();
    const S = new THREE.Vector3(), C = new THREE.Color();
    blocks.forEach((b, i) => {
      b.s = b.s || 1;
      E.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.4);
      S.set(b.s * (0.88 + Math.random() * 0.2), b.s * (0.82 + Math.random() * 0.3), b.s * (0.88 + Math.random() * 0.2));
      M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E), S);
      walls.setMatrixAt(i, M);
      C.setHSL(0.09 + Math.random() * 0.05, 0.04 + Math.random() * 0.06, 0.33 + Math.random() * 0.27);
      walls.setColorAt(i, C);
    });
    walls.instanceMatrix.needsUpdate = true;
    if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
    walls.castShadow = true; walls.receiveShadow = true;
    oven.add(walls);
  }

  // dark interior lining so the gaps between stones never show the scene through them
  const lining = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, MOUTH_TOP + 0.7, 14),
    new THREE.MeshStandardMaterial({ color: 0x1c140b, roughness: 1 }));
  lining.position.y = (MOUTH_TOP + 0.7) / 2;
  oven.add(lining);

  // ember bed in the hearth — charred stones with a canvas glow — plus warm light over the plaza
  const emberTex = canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1d130a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const v = Math.random(), r = Math.random() * 5 + 2;
      ctx.fillStyle = `rgba(${170 + v * 85 | 0},${60 + v * 45 | 0},${12 + v * 18 | 0},${(0.45 + v * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20),
    new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 1, map: emberTex, emissiveMap: emberTex, emissive: 0xff7a2a, emissiveIntensity: 1.6 }));
  embers.rotation.x = -Math.PI / 2;
  embers.position.set(-0.12, 0.34, 0);
  oven.add(embers);

  const ovenLight = new THREE.PointLight(0xff6a26, 4.5, 10, 1.9);
  ovenLight.position.set(-0.28, 0.7, 0);
  oven.add(ovenLight);

  return oven;
}