/* High-Detail First-Person Motorcycle Cockpits: Iron 500, SPEED 600RR */
(function (global) {
  'use strict';

  /* --- Shared Anatomical Hand + Grip Builder (aligned flush along grip axis) --- */
  function makeGripUnit(side, gripLen, gripRadius, posX, posY, posZ, dirX, dirY, dirZ, mats, style) {
    const unit = new THREE.Group();
    unit.position.set(posX, posY, posZ);

    const targetDir = new THREE.Vector3(dirX, dirY, dirZ).normalize();
    unit.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(side, 0, 0), targetDir));

    // Grip rubber tube strictly along local X
    const gripGeo = new THREE.CylinderGeometry(gripRadius, gripRadius, gripLen, 16);
    gripGeo.rotateZ(Math.PI / 2);
    const gripMesh = new THREE.Mesh(gripGeo, style === 'mx' ? mats.mxGripMat : mats.gripMat);
    unit.add(gripMesh);

    // Inner grip flange ring
    const flangeGeo = new THREE.CylinderGeometry(gripRadius * 1.48, gripRadius * 1.42, 0.012, 16);
    flangeGeo.rotateZ(Math.PI / 2);
    const flange = new THREE.Mesh(flangeGeo, style === 'mx' ? mats.mxGripMat : mats.darkMetalMat);
    flange.position.x = -side * (gripLen * 0.5 + 0.004);
    unit.add(flange);

    // Outer bar-end weight / anodized cap
    const capGeo = new THREE.CylinderGeometry(gripRadius * 1.15, gripRadius * 1.04, 0.024, 16);
    capGeo.rotateZ(Math.PI / 2);
    const capMat = style === 'mx' ? mats.goldMat : (style === 'sport' ? mats.darkMetalMat : mats.chromeMat);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.x = side * (gripLen * 0.5 + 0.012);
    unit.add(cap);

    // Hand pivot rotates cleanly around local X (positive = throttle rolls DOWN toward rider!)
    const handPivot = new THREE.Group();
    unit.add(handPivot);

    const gloveMat = style === 'mx' ? mats.mxGloveMat : (style === 'sport' ? mats.sportGloveMat : mats.gloveMat);
    const padMat = style === 'mx' ? mats.mxBlueMat : mats.glovePadMat;

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.030, 0.066), gloveMat);
    palm.position.set(0, gripRadius + 0.012, 0.018);
    palm.castShadow = true;
    handPivot.add(palm);

    const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.014, 0.022), padMat);
    knuckles.position.set(0, gripRadius + 0.025, -0.008);
    knuckles.castShadow = true;
    handPivot.add(knuckles);

    for (let i = 0; i < 4; i++) {
      const fx = -0.030 + i * 0.020;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 7, 5), mats.darkMetalMat);
      stud.position.set(fx, gripRadius + 0.031, -0.008);
      handPivot.add(stud);

      const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0085, 0.036, 8), gloveMat);
      f1.position.set(fx, gripRadius + 0.002, -gripRadius - 0.008);
      f1.rotation.x = 0.65;
      f1.castShadow = true;
      handPivot.add(f1);

      const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0075, 0.028, 8), gloveMat);
      f2.position.set(fx, -0.006, -gripRadius - 0.014);
      f2.rotation.x = -0.18;
      handPivot.add(f2);
    }

    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0102, 0.0092, 0.044, 8), gloveMat);
    thumb.position.set(-side * 0.047, -0.002, 0.010);
    thumb.rotation.set(0.35, 0, side * 0.92);
    handPivot.add(thumb);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.044, 0.064, 14), mats.glovePadMat);
    cuff.position.set(0, 0.014, 0.072);
    cuff.rotation.x = Math.PI / 2 - 0.12;
    cuff.castShadow = true;
    handPivot.add(cuff);

    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0045, 6, 14), gloveMat);
    strap.position.set(0, 0.016, 0.056);
    strap.rotation.x = -0.12;
    handPivot.add(strap);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.011, 0.011), mats.brassMat);
    buckle.position.set(side * 0.024, 0.046, 0.056);
    handPivot.add(buckle);

    // Forearm sweeps naturally OUTWARD (+side) and DOWN toward rider's shoulders
    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, 0.092),
      new THREE.Vector3(side * 0.068, -0.078, 0.27),
      new THREE.Vector3(side * 0.175, -0.245, 0.44)
    ]);
    const sleeve = new THREE.Mesh(
      new THREE.TubeGeometry(sleeveCurve, 12, 0.046, 10, false),
      style === 'sport' ? mats.sportSleeveMat : (style === 'mx' ? mats.mxSleeveMat : mats.sleeveMat)
    );
    sleeve.castShadow = true;
    handPivot.add(sleeve);

    return { unit, gripMesh, handPivot };
  }

  /* --- Parametric Double-Bubble Curved Windscreen (flush on fairing edge) --- */
  function createDoubleBubbleScreen(width, height, depth) {
    const segU = 18;
    const segV = 12;
    const pos = [];
    const uv = [];
    const idx = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = bottom flush on cowl, 1 = top lip
      // Smooth curved arc profile rising cleanly back toward rider
      const z = v * depth;
      const yBase = Math.sin(v * Math.PI * 0.52) * height;
      const rowW = width * (1.0 - v * 0.24);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU; // 0..1 left to right
        const nx = (u - 0.5) * 2; // -1..1
        const x = nx * rowW * 0.5;
        // Double-bubble arch across X: wraps down smoothly onto cowl rim
        const arch = (1 - nx * nx) * (0.065 + v * 0.055);
        // Edge drop at v=0 creates seamless fairing contact
        const y = yBase + arch;
        pos.push(x, y, z);
        uv.push(u, v);
      }
    }

    const cols = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * cols + iu;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        idx.push(a, b, c);
        idx.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* --- Sculpted Teardrop / Sport Fuel Tank Lathe Profile --- */
  function createSculptedTankGeo(profilePts, scaleX, scaleY) {
    const pts = profilePts.map((p) => new THREE.Vector2(p[0], p[1]));
    const geo = new THREE.LatheGeometry(pts, 28);
    // Align lathe Y axis along motorcycle Z axis (front = -Z, rear = +Z)
    geo.rotateX(Math.PI / 2);
    geo.scale(scaleX, scaleY, 1.0);
    geo.computeVertexNormals();
    return geo;
  }

  /* --- Curved Spoked Front Wheel --- */
  function createSpokedWheel(radius, tireThick, rimMat, tireMat, numSpokes) {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius, tireThick, 14, 30), tireMat);
    tire.rotation.y = Math.PI / 2; tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - tireThick * 0.85, 0.018, 10, 26), rimMat);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12), rimMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tire, rim, hub);

    const spokeGeo = new THREE.CylinderGeometry(0.0028, 0.0028, radius * 1.72, 4);
    for (let i = 0; i < numSpokes; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (i / numSpokes) * Math.PI;
      wheel.add(sp);
    }
    return wheel;
  }

  class ChopperBike {
    constructor() {
      this.group = new THREE.Group();
      this.cockpitGroup = new THREE.Group();
      this.group.add(this.cockpitGroup);

      this.bikeType = 'cruiser';
      this.highBeam = false;

      this.initMaterials();
      this.buildHeadlight();

      this.models = {
        cruiser: this.buildCruiser(),
        sport: this.buildSportBike()
      };
      this.cockpitGroup.add(this.models.cruiser.root);
      this.cockpitGroup.add(this.models.sport.root);

      this.setBikeType('cruiser');
    }

    initMaterials() {
      const T = global.IronTextures;
      this.mats = {
        chromeMat: new THREE.MeshStandardMaterial({ color: 0xf2f4f8, metalness: 0.82, roughness: 0.15, envMapIntensity: 1.05 }),
        darkMetalMat: new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.72, roughness: 0.36, envMapIntensity: 0.85 }),
        brushedAluMat: new THREE.MeshStandardMaterial({ color: 0xc5c9ce, metalness: 0.74, roughness: 0.24, envMapIntensity: 0.92 }),
        goldMat: new THREE.MeshStandardMaterial({ color: 0xdca534, metalness: 0.84, roughness: 0.22, envMapIntensity: 1.05 }),
        brassMat: new THREE.MeshStandardMaterial({ color: 0xc8a45c, metalness: 0.85, roughness: 0.24 }),
        rubberMat: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92, metalness: 0.04 }),
        anodBlueMat: new THREE.MeshStandardMaterial({ color: 0x1a5ee0, metalness: 0.78, roughness: 0.22 }),
        anodRedMat: new THREE.MeshStandardMaterial({ color: 0xd12626, metalness: 0.75, roughness: 0.25 }),

        tankMat: new THREE.MeshStandardMaterial({ map: T.createTankTexture(), metalness: 0.44, roughness: 0.18, envMapIntensity: 1.0 }),
        mxBlueMat: new THREE.MeshStandardMaterial({ color: 0x1047b5, roughness: 0.28, metalness: 0.16, envMapIntensity: 0.75 }),
        mxWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.26, metalness: 0.1, envMapIntensity: 0.65 }),
        sportTankMat: new THREE.MeshStandardMaterial({ map: T.createSportTankTexture(), metalness: 0.52, roughness: 0.14, envMapIntensity: 1.1 }),
        sportRedMat: new THREE.MeshStandardMaterial({ color: 0xc8161d, metalness: 0.48, roughness: 0.15, envMapIntensity: 1.08 }),
        sportWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf4f5f7, metalness: 0.22, roughness: 0.2, envMapIntensity: 0.85 }),
        carbonMat: new THREE.MeshStandardMaterial({ map: T.createCarbonTexture(), roughness: 0.36, metalness: 0.48, envMapIntensity: 0.9 }),
        windscreenMat: new THREE.MeshStandardMaterial({
          color: 0x18202c,
          transparent: true,
          opacity: 0.44,
          roughness: 0.06,
          metalness: 0.35,
          side: THREE.DoubleSide,
          depthWrite: false
        }),

        gripMat: new THREE.MeshStandardMaterial({ map: T.createGripTexture(), roughness: 0.86, metalness: 0.05 }),
        mxGripMat: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.9 }),
        tireMat: new THREE.MeshStandardMaterial({ map: T.createTireTexture(), roughness: 0.92, metalness: 0.04 }),

        gloveMat: new THREE.MeshStandardMaterial({ map: T.createLeatherTexture('#3b2618', 'rgba(20,10,6,0.34)', 'rgba(92,62,40,0.22)'), roughness: 0.68, metalness: 0.08 }),
        mxGloveMat: new THREE.MeshStandardMaterial({ color: 0x1c222e, roughness: 0.82, metalness: 0.06 }),
        sportGloveMat: new THREE.MeshStandardMaterial({ map: T.createLeatherTexture('#1d1f24', 'rgba(8,8,10,0.42)', 'rgba(58,62,70,0.26)'), roughness: 0.56, metalness: 0.16 }),
        glovePadMat: new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 0.68, metalness: 0.12 }),
        sleeveMat: new THREE.MeshStandardMaterial({ map: T.createJacketTexture('#252a32'), roughness: 0.90, metalness: 0.04 }),
        mxSleeveMat: new THREE.MeshStandardMaterial({ color: 0x143884, roughness: 0.86, metalness: 0.04 }),
        sportSleeveMat: new THREE.MeshStandardMaterial({ map: T.createLeatherTexture('#1a1b20', 'rgba(6,6,8,0.35)', 'rgba(54,56,64,0.22)'), roughness: 0.58, metalness: 0.18 }),

        speedoDialMat: new THREE.MeshBasicMaterial({ map: T.createSpeedoTexture() }),
        tachDialMat: new THREE.MeshBasicMaterial({ map: T.createTachTexture() }),
        glassLensMat: new THREE.MeshStandardMaterial({
          color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.3, depthWrite: false
        })
      };
    }

    buildHeadlight() {
      this.spotLight = new THREE.SpotLight(0xffe7b8, 0.2, 155, Math.PI * 0.24, 0.62, 1.15);
      this.spotLight.position.set(0, 0.96, -0.92);
      this.spotLightTarget = new THREE.Object3D();
      this.spotLightTarget.position.set(0, 0.15, -26);
      this.cockpitGroup.add(this.spotLight);
      this.cockpitGroup.add(this.spotLightTarget);
      this.spotLight.target = this.spotLightTarget;
    }

    /* ==================== 1. IRON 500 — Classic Cruiser ==================== */
    buildCruiser() {
      const m = this.mats;
      const root = new THREE.Group();
      const steer = new THREE.Group();
      steer.position.set(0, 0.94, -0.58);
      root.add(steer);

      // Sculpted classic teardrop tank via LatheGeometry
      const tankProfile = [
        [0.01, -0.44], [0.11, -0.41], [0.185, -0.31], [0.228, -0.15],
        [0.232,  0.04], [0.195,  0.22], [0.125,  0.34], [0.01,  0.38]
      ];
      const tank = new THREE.Mesh(createSculptedTankGeo(tankProfile, 0.96, 0.72), m.tankMat);
      tank.position.set(0, 0.87, -0.16);
      tank.rotation.x = 0.20;
      tank.castShadow = true; tank.receiveShadow = true;
      root.add(tank);

      // Leather & chrome tank center console strap
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.975, 0.14),
        new THREE.Vector3(0, 1.045, -0.15),
        new THREE.Vector3(0, 1.088, -0.44)
      ]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 14, 0.025, 10, false), m.chromeMat);
      strap.castShadow = true;
      root.add(strap);

      // Knurled chrome gas cap with collar ring
      const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.008, 18), m.darkMetalMat);
      capRing.position.set(0.088, 1.035, -0.22); capRing.rotation.set(0.18, 0, -0.24);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.018, 18), m.chromeMat);
      cap.position.set(0.089, 1.042, -0.22); cap.rotation.set(0.18, 0, -0.24);
      root.add(capRing, cap);
      // Raised chrome wing emblem badges along both sides of tank
      [-1, 1].forEach((s) => {
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.16), m.chromeMat);
        badge.position.set(s * 0.215, 0.91, -0.18);
        badge.rotation.y = s * -0.10;
        root.add(badge);
      });

      // Raked chrome forks with ribbed rubber fork gaiters & spoked front wheel
      const forks = new THREE.Group();
      forks.rotation.x = -0.56;
      steer.add(forks);

      const upperTree = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.034, 0.095), m.brushedAluMat);
      upperTree.position.set(0, 0.08, 0); upperTree.castShadow = true;
      const lowerTree = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.036, 0.095), m.brushedAluMat);
      lowerTree.position.set(0, -0.14, 0);
      forks.add(upperTree, lowerTree);

      [-0.108, 0.108].forEach((x) => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.88, 14), m.chromeMat);
        tube.position.set(x, -0.28, 0); tube.castShadow = true;
        forks.add(tube);

        // Classic ribbed rubber fork boot gaiters
        for (let r = 0; r < 5; r++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12), m.rubberMat);
          rib.rotation.x = Math.PI / 2;
          rib.position.set(x, -0.21 - r * 0.022, 0);
          forks.add(rib);
        }

        const capBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 6), m.chromeMat);
        capBolt.position.set(x, 0.106, 0);
        forks.add(capBolt);

        // Bullet chrome turn signal
        const sig = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), m.chromeMat);
        sig.scale.set(1, 1, 1.3); sig.position.set(x * 1.48, -0.05, -0.05);
        forks.add(sig);
      });

      const wheel = createSpokedWheel(0.31, 0.056, m.chromeMat, m.tireMat, 12);
      // Front brushed steel disc brake rotor
      const rotor = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.145, 22), m.brushedAluMat);
      rotor.rotation.y = Math.PI / 2; rotor.position.x = -0.058;
      wheel.add(rotor);
      wheel.position.set(0, -0.74, 0);
      forks.add(wheel);

      const fenderGeo = new THREE.TorusGeometry(0.378, 0.064, 12, 22, Math.PI * 0.56);
      fenderGeo.scale(0.82, 1, 1);
      const fender = new THREE.Mesh(fenderGeo, m.tankMat);
      fender.rotation.y = Math.PI / 2; fender.rotation.z = Math.PI * 0.22;
      fender.position.set(0, -0.74, 0);
      forks.add(fender);

      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.098, 18, 14), m.chromeMat);
      hl.scale.set(1, 1, 1.22); hl.position.set(0, -0.02, -0.15);
      forks.add(hl);

      // Risers & stem hex nut
      [-0.055, 0.055].forEach((x) => {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.125, 12), m.chromeMat);
        r.position.set(x, 0.15, 0.08); r.rotation.x = 0.25;
        steer.add(r);
      });
      const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.024, 6), m.chromeMat);
      stemNut.position.set(0, 0.114, 0.02);
      steer.add(stemNut);

      // Classic swept-back chrome cruiser bars
      const mkBar = (s) => new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.20, 0.11),
        new THREE.Vector3(s * 0.12, 0.22, 0.11),
        new THREE.Vector3(s * 0.20, 0.34, 0.14),
        new THREE.Vector3(s * 0.30, 0.385, 0.21),
        new THREE.Vector3(s * 0.365, 0.38, 0.255)
      ]);
      steer.add(new THREE.Mesh(new THREE.TubeGeometry(mkBar(-1), 20, 0.0165, 12, false), m.chromeMat));
      steer.add(new THREE.Mesh(new THREE.TubeGeometry(mkBar(1), 20, 0.0165, 12, false), m.chromeMat));

      // Switch cubes + colored kill switch & amber horn cap + braided cables
      [-1, 1].forEach((s) => {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.044), m.chromeMat);
        sw.position.set(s * 0.335, 0.382, 0.238); sw.rotation.y = s * -0.58;
        steer.add(sw);
        const cable = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.32, 0.36, 0.23),
          new THREE.Vector3(s * 0.20, 0.20, 0.14),
          new THREE.Vector3(s * 0.08, 0.08, 0.04)
        ]);
        steer.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 10, 0.0042, 6, false), m.rubberMat));
      });
      const killSw = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.013, 0.011), m.anodRedMat);
      killSw.position.set(0.324, 0.398, 0.258); killSw.rotation.y = -0.58;
      const hornBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), m.goldMat);
      hornBtn.position.set(-0.324, 0.376, 0.258); hornBtn.rotation.set(Math.PI / 2, 0, 0.58);
      steer.add(killSw, hornBtn);

      const gL = makeGripUnit(-1, 0.135, 0.022, -0.415, 0.373, 0.295, -0.80, -0.10, 0.59, m, 'cruiser');
      const gR = makeGripUnit( 1, 0.135, 0.022,  0.415, 0.373, 0.295,  0.80, -0.10, 0.59, m, 'cruiser');
      steer.add(gL.unit, gR.unit);

      // Recessed round chrome speedo pod (local +Z strictly faces rider — zero occlusion!)
      const podGroup = new THREE.Group();
      podGroup.position.set(0, 0.262, 0.135);
      podGroup.rotation.x = -0.54;
      steer.add(podGroup);

      // Solid chrome cup seated cleanly behind z = -0.004
      const housingGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.050, 28);
      housingGeo.rotateX(Math.PI / 2);
      const housing = new THREE.Mesh(housingGeo, m.chromeMat);
      housing.position.z = -0.029;
      housing.castShadow = true;
      podGroup.add(housing);

      // Small brushed mounting collar bracket tying pod to triple clamp
      const podStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 12), m.darkMetalMat);
      podStem.position.set(0, -0.055, -0.032);
      podGroup.add(podStem);

      // Matte dark-gray / black Iron 500 dial face clearly in front of housing
      const innerRim = new THREE.Mesh(new THREE.RingGeometry(0.058, 0.066, 32), m.darkMetalMat);
      innerRim.position.z = 0.0005;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.059, 32), m.speedoDialMat);
      face.position.z = 0.0015;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.0075, 10, 32), m.chromeMat);
      bezel.position.z = 0.0045;
      const glass = new THREE.Mesh(
        new THREE.CircleGeometry(0.059, 28),
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.35, depthWrite: false })
      );
      glass.position.z = 0.0085;

      // Crisp tapered orange needle + central chrome pivot cap
      const needlePivot = new THREE.Group();
      needlePivot.position.z = 0.0048;
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.0040, 0.044, 0.0018), new THREE.MeshBasicMaterial({ color: 0xff7a2f }));
      needle.position.y = 0.017;
      const needleTail = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.012, 0.0018), m.darkMetalMat);
      needleTail.position.y = -0.005;
      const capGeo = new THREE.CylinderGeometry(0.0075, 0.0085, 0.0045, 14);
      capGeo.rotateX(Math.PI / 2);
      const needleCap = new THREE.Mesh(capGeo, m.chromeMat);
      needlePivot.add(needle, needleTail, needleCap);

      podGroup.add(innerRim, face, bezel, needlePivot, glass);

      // Indicator lamp plate neatly tucked below speedo pod
      const lampPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.016), m.darkMetalMat);
      lampPlate.position.set(0, -0.080, -0.008);
      podGroup.add(lampPlate);

      const nMat = new THREE.MeshBasicMaterial({ color: 0x3ef282 });
      const nJewel = new THREE.Mesh(new THREE.CircleGeometry(0.0065, 12), nMat);
      nJewel.position.set(-0.024, -0.080, 0.0012);
      const hMat = new THREE.MeshBasicMaterial({ color: 0x18263b });
      const hJewel = new THREE.Mesh(new THREE.CircleGeometry(0.0065, 12), hMat);
      hJewel.position.set(0.024, -0.080, 0.0012);
      podGroup.add(nJewel, hJewel);

      return { root, steer, wheel, needlePivot, gL, gR, nMat, hMat, isTach: false };
    }

    /* ==================== 2. SPEED 600RR — Clean Minimal Supersport ==================== */
    buildSportBike() {
      const m = this.mats;
      const root = new THREE.Group();
      const steer = new THREE.Group();
      steer.position.set(0, 0.85, -0.50);
      root.add(steer);

      const darkMat = m.darkMetalMat;

      // 1. Sleek Low-Slung Sculpted Tank (smooth parametric profile, zero clutter)
      const tSegU = 32, tSegV = 18;
      const tPos = [], tUv = [], tIdx = [];
      const zMin = -0.46, zMax = 0.24;
      for (let iv = 0; iv <= tSegV; iv++) {
        const v = iv / tSegV;
        const z = zMin + v * (zMax - zMin);
        const halfW = 0.115 + Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.125;
        const crownY = 0.88 + Math.sin(Math.pow(v, 0.62) * Math.PI) * 0.085 - v * 0.035;
        const baseY = 0.72 + v * 0.02;
        for (let iu = 0; iu <= tSegU; iu++) {
          const u = iu / tSegU;
          const a = (u - 0.5) * Math.PI * 1.12;
          const sA = Math.sin(a), cA = Math.cos(a);
          const knee = Math.max(0, (v - 0.42) / 0.58) * Math.pow(Math.max(0, Math.abs(sA) - 0.52) / 0.48, 1.3);
          const scallop = knee * 0.032 * Math.sin(Math.min(1, (v - 0.42) / 0.58) * Math.PI);
          const x = sA * (halfW - scallop);
          const y = baseY + Math.pow(Math.max(0, cA), 0.78) * (crownY - baseY);
          tPos.push(x, y, z);
          tUv.push(Math.max(0, Math.min(1, 0.5 + x / 0.48)), v);
        }
      }
      const tCols = tSegU + 1;
      for (let iv = 0; iv < tSegV; iv++) {
        for (let iu = 0; iu < tSegU; iu++) {
          const a = iv * tCols + iu, b = a + 1, c = a + tCols, d = c + 1;
          tIdx.push(a, c, b); tIdx.push(b, c, d);
        }
      }
      const tankGeo = new THREE.BufferGeometry();
      tankGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
      tankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
      tankGeo.setIndex(tIdx);
      tankGeo.computeVertexNormals();
      const tank = new THREE.Mesh(tankGeo, m.sportTankMat);
      tank.castShadow = true; tank.receiveShadow = true;
      root.add(tank);

      // Single clean flush racing fuel cap
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.008, 22), m.brushedAluMat);
      cap.position.set(0, 0.962, -0.22);
      cap.rotation.x = 0.04;
      const capRing = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.052, 22), darkMat);
      capRing.rotation.x = -Math.PI / 2 + 0.04;
      capRing.position.set(0, 0.9665, -0.22);
      root.add(cap, capRing);

      // 2. Clean One-Piece Curved Red Front Fairing (low profile — never blocks the road!)
      const fSegU = 28, fSegV = 10;
      const fPos = [], fUv = [], fIdx = [];
      for (let iv = 0; iv <= fSegV; iv++) {
        const v = iv / fSegV;
        const halfW = 0.21 + Math.sin(v * Math.PI * 0.65) * 0.16;
        const topY = 0.945 - v * 0.035;
        for (let iu = 0; iu <= fSegU; iu++) {
          const u = iu / fSegU;
          const nx = (u - 0.5) * 2;
          const absX = Math.abs(nx);
          const x = nx * halfW;
          const z = -0.96 + v * 0.42 + Math.pow(absX, 1.7) * (0.24 + v * 0.10);
          const y = topY - Math.pow(absX, 1.8) * (0.19 + v * 0.05);
          fPos.push(x, y, z);
          fUv.push(u, v);
        }
      }
      const fCols = fSegU + 1;
      for (let iv = 0; iv < fSegV; iv++) {
        for (let iu = 0; iu < fSegU; iu++) {
          const a = iv * fCols + iu, b = a + 1, c = a + fCols, d = c + 1;
          fIdx.push(a, b, c); fIdx.push(b, d, c);
        }
      }
      const fairingGeo = new THREE.BufferGeometry();
      fairingGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      fairingGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      fairingGeo.setIndex(fIdx);
      fairingGeo.computeVertexNormals();
      const fairingMat = m.sportRedMat.clone();
      fairingMat.side = THREE.DoubleSide;
      const fairing = new THREE.Mesh(fairingGeo, fairingMat);
      fairing.castShadow = true; fairing.receiveShadow = true;
      root.add(fairing);

      // 3. Low-Profile Crystal-Clear Smoked Windscreen (see straight onto the road even tucked!)
      const screenMat = new THREE.MeshStandardMaterial({
        color: 0xdce8f4, transparent: true, opacity: 0.15, roughness: 0.04, metalness: 0.25, side: THREE.DoubleSide, depthWrite: false
      });
      const screen = new THREE.Mesh(createDoubleBubbleScreen(0.36, 0.14, 0.24), screenMat);
      screen.position.set(0, 0.925, -0.90);
      root.add(screen);

      // 4. Clean Triple Clamp + Gold Showa Fork Caps
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.020, 0.075), m.carbonMat);
      yoke.position.set(0, 0.055, 0.015);
      steer.add(yoke);

      const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.014, 6), m.brushedAluMat);
      stemNut.position.set(0, 0.068, 0.015);
      steer.add(stemNut);

      [-0.105, 0.105].forEach((x) => {
        const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.016, 14), m.goldMat);
        capTop.position.set(x, 0.068, 0.015);
        const adj = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.010, 6), m.anodBlueMat);
        adj.position.set(x, 0.078, 0.015);
        steer.add(capTop, adj);
      });

      // 5. Minimal Clip-On Bars, Clean Levers & Tiny Brake Fluid Cup
      [-1, 1].forEach((s) => {
        const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.21, 12), darkMat);
        clip.rotation.z = Math.PI / 2; clip.rotation.y = s * -0.26;
        clip.position.set(s * 0.205, 0.042, 0.052);
        steer.add(clip);

        const lev = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.008, 0.014), m.brushedAluMat);
        lev.position.set(s * 0.27, 0.038, 0.018); lev.rotation.y = s * -0.26;
        steer.add(lev);
      });

      const resCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.015, 0.030, 12),
        new THREE.MeshStandardMaterial({ color: 0xece3c4, transparent: true, opacity: 0.72, roughness: 0.18 })
      );
      resCup.position.set(0.195, 0.095, 0.015);
      const resCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 12), m.anodRedMat);
      resCap.position.set(0.195, 0.112, 0.015);
      steer.add(resCup, resCap);

      const gL = makeGripUnit(-1, 0.125, 0.020, -0.312, 0.036, 0.088, -0.92, -0.05, 0.36, m, 'sport');
      const gR = makeGripUnit( 1, 0.125, 0.020,  0.312, 0.036, 0.088,  0.92, -0.05, 0.36, m, 'sport');
      steer.add(gL.unit, gR.unit);

      // 6. Clean Compact Instrument Cluster (tucked low below windscreen)
      const dashGroup = new THREE.Group();
      dashGroup.position.set(0, 0.112, -0.145);
      dashGroup.rotation.x = -0.34;
      steer.add(dashGroup);

      const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.102, 0.028), darkMat);
      binnacle.position.z = -0.018;
      dashGroup.add(binnacle);

      // Left: crisp 512px analog 16k RPM tachometer
      const tachFace = new THREE.Mesh(new THREE.CircleGeometry(0.048, 32), m.tachDialMat);
      tachFace.position.set(-0.048, 0, -0.002);
      const needlePivot = new THREE.Group();
      needlePivot.position.set(-0.048, 0, 0.001);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.038, 0.0016), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      needle.position.y = 0.015;
      const nCapGeo = new THREE.CylinderGeometry(0.006, 0.0065, 0.0035, 12);
      nCapGeo.rotateX(Math.PI / 2);
      needlePivot.add(needle, new THREE.Mesh(nCapGeo, darkMat));
      dashGroup.add(tachFace, needlePivot);

      // Right: live dynamic LCD display (speed, gear, RPM bar)
      const lcdCanvas = document.createElement('canvas');
      lcdCanvas.width = 256; lcdCanvas.height = 192;
      const lcdCtx = lcdCanvas.getContext('2d');
      const lcdTex = new THREE.CanvasTexture(lcdCanvas);
      lcdTex.encoding = THREE.sRGBEncoding;
      const lcdPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.068), new THREE.MeshBasicMaterial({ map: lcdTex }));
      lcdPanel.position.set(0.056, -0.001, -0.0015);
      dashGroup.add(lcdPanel);

      this.sportLcd = { canvas: lcdCanvas, ctx: lcdCtx, tex: lcdTex, lastKey: '' };
      this.drawSportLcd(0, 0, 0);

      const nMat = new THREE.MeshBasicMaterial({ color: 0x3ef282 });
      const nJewel = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 10), nMat);
      nJewel.position.set(0.088, 0.041, 0.0);
      const hMat = new THREE.MeshBasicMaterial({ color: 0x18263b });
      const hJewel = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 10), hMat);
      hJewel.position.set(0.068, 0.041, 0.0);
      dashGroup.add(nJewel, hJewel);

      this.shiftLeds = [];
      for (let i = 0; i < 4; i++) {
        const lMat = new THREE.MeshBasicMaterial({ color: 0x201818 });
        const led = new THREE.Mesh(new THREE.CircleGeometry(0.0046, 8), lMat);
        led.position.set(-0.082 + i * 0.021, 0.042, 0.0);
        dashGroup.add(led);
        this.shiftLeds.push(lMat);
      }

      const wheel = new THREE.Group();
      return { root, steer, wheel, needlePivot, gL, gR, nMat, hMat, isTach: true };
    }

    drawSportLcd(speedKmh, gear, rpm) {
      if (!this.sportLcd) return;
      const gStr = gear === 0 ? 'N' : String(gear);
      const key = speedKmh + '|' + gStr + '|' + Math.round(rpm / 500);
      if (key === this.sportLcd.lastKey) return;
      this.sportLcd.lastKey = key;

      const ctx = this.sportLcd.ctx;
      const w = 256, h = 192;
      ctx.fillStyle = '#0f2433';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(130, 200, 240, 0.25)';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);

      ctx.strokeStyle = 'rgba(130, 200, 240, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(156, 16); ctx.lineTo(156, 134); ctx.stroke();

      ctx.fillStyle = '#d8f3ff';
      ctx.font = '700 68px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(speedKmh), 144, 72);
      ctx.fillStyle = 'rgba(170, 224, 248, 0.72)';
      ctx.font = '600 18px Inter, sans-serif';
      ctx.fillText('KM/H', 142, 118);

      ctx.fillStyle = gear === 0 ? '#3ef282' : '#eef9ff';
      ctx.font = '700 74px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(gStr, 206, 72);
      ctx.fillStyle = 'rgba(170, 224, 248, 0.65)';
      ctx.font = '600 15px Inter, sans-serif';
      ctx.fillText('GEAR', 206, 118);

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(20, 152, 216, 16);
      const frac = Math.min(1, Math.max(0.08, rpm / 15000));
      ctx.fillStyle = rpm >= 12400 ? '#ff4d42' : (rpm >= 9500 ? '#f2c94c' : '#58c8f0');
      ctx.fillRect(20, 152, Math.round(216 * frac), 16);

      this.sportLcd.tex.needsUpdate = true;
    }

    setBikeType(type) {
      this.bikeType = type;
      Object.keys(this.models).forEach((k) => {
        this.models[k].root.visible = (k === type);
      });
    }

    toggleHighBeam() {
      this.highBeam = !this.highBeam;
      return this.highBeam;
    }

    update(dt, state, vibPulse, baseHeadlightIntensity) {
      const active = this.models[this.bikeType];
      if (!active) return;

      const targetSteerYaw = -state.steer * (this.bikeType === 'cruiser' ? 0.14 : 0.18);
      active.steer.rotation.y += (targetSteerYaw - active.steer.rotation.y) * Math.min(1, dt * 10);

      if (active.wheel) {
        active.wheel.rotation.x -= (state.speed / 0.31) * dt;
      }

      // Throttle spins DOWN/BACK toward rider (+rotation.x around local +X grip axis)
      active.gR.handPivot.rotation.x = state.throttle * 0.26;
      active.gR.gripMesh.rotation.x = state.throttle * 0.26;
      const clutchPull = Math.min(1, state.clutchAnim || 0);
      active.gL.handPivot.rotation.x = -clutchPull * 0.16;

      if (active.nMat) {
        active.nMat.color.setHex(state.gear === 0 ? 0x3ef282 : 0x183022);
      }
      if (active.hMat) {
        active.hMat.color.setHex(this.highBeam ? 0x4da8ff : 0x18263b);
      }
      if (this.bikeType === 'sport' && this.shiftLeds) {
        const thresholds = [9500, 11000, 12400, 13600];
        const colors = [0x38d97c, 0xf2c94c, 0xff8c2b, 0xff3b30];
        for (let i = 0; i < 4; i++) {
          this.shiftLeds[i].color.setHex(state.rpm >= thresholds[i] ? colors[i] : 0x1e1818);
        }
        this.drawSportLcd(Math.round(state.speed * 3.6), state.gear, state.rpm);
      }

      // Tiny cohesive whole-bike shake synced to active bike's engine feel
      const baseAmp = this.bikeType === 'sport' ? 0.00028 : (this.bikeType === 'dirt' ? 0.00095 : 0.00105);
      const shakeAmt = (state.speed < 2 ? baseAmp : baseAmp * 0.55) * vibPulse;
      this.cockpitGroup.position.y = (Math.sin(performance.now() * 0.035) * 0.5 + 0.5) * shakeAmt;
      this.cockpitGroup.position.x = (Math.random() - 0.5) * shakeAmt * 0.65;
      this.cockpitGroup.rotation.z = (Math.random() - 0.5) * shakeAmt * 0.7;

      if (active.needlePivot) {
        const frac = active.isTach
          ? Math.min(1, Math.max(0, state.rpm / 16000))
          : Math.min(1, Math.max(0, (state.speed * 3.6) / 160));
        const targetAngle = 2.24 - frac * 4.48;
        active.needlePivot.rotation.z += (targetAngle - active.needlePivot.rotation.z) * Math.min(1, dt * 10);
      }

      const beamBoost = this.highBeam ? 1.55 : 1.0;
      const targetInt = baseHeadlightIntensity * beamBoost;
      this.spotLight.intensity += (targetInt - this.spotLight.intensity) * Math.min(1, dt * 4);
      this.spotLight.distance = this.highBeam ? 210 : 135;
    }
  }

  global.ChopperBike = ChopperBike;
})(window);
