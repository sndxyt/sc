/* Infinite Procedural Terrain, Uniform Curvy Left-Hand Highway & Consistent Atmosphere */
(function (global) {
  'use strict';

  const ROAD_HALF = 3.65;       // 7.3m scenic narrow two-lane highway
  const SHOULDER_EXTRA = 0.45;
  const CHUNK_LEN = 24;
  const CHUNK_SEGS_Z = 8;
  const SAMPLE_STEP = 2.0;
  const NUM_CHUNKS_AHEAD = 26;
  const NUM_CHUNKS_BEHIND = 3;
  const LAT_OFFSETS = [
    -180, -148, -118, -92, -70, -52, -36, -24, -16, -10.5, -7.2, -5.3, -4.1,
     4.1,  5.3,  7.2, 10.5, 16, 24, 36, 52, 70, 92, 118, 148, 180
  ];

  // Unified sky, fog, sun, and ambient reflection palettes
  const SKY_PRESETS = [
    {
      name: 'Golden Hour',
      zenith: 0x3b6ea5,
      mid: 0x9ab8cb,
      horizon: 0xf4c48a,
      sunColor: 0xffe3a8,
      sunDir: new THREE.Vector3(-0.34, 0.22, -0.91).normalize(),
      fogColor: 0xe6b988,
      fogDensity: 0.00195,
      hemiSky: 0xffe6c2,
      hemiGround: 0x624a34,
      hemiInt: 0.78,
      dirInt: 1.48,
      rimColor: 0x8fb0cf,
      rimInt: 0.34,
      stars: 0.0,
      headlight: 0.14,
      trafficGlow: 0.28
    },
    {
      name: 'Sunset',
      zenith: 0x262c58,
      mid: 0x9a5160,
      horizon: 0xf48d52,
      sunColor: 0xffae64,
      sunDir: new THREE.Vector3(-0.26, 0.09, -0.96).normalize(),
      fogColor: 0xd67c56,
      fogDensity: 0.00225,
      hemiSky: 0xf09c74,
      hemiGround: 0x3f2a22,
      hemiInt: 0.66,
      dirInt: 1.24,
      rimColor: 0x7c6a98,
      rimInt: 0.28,
      stars: 0.2,
      headlight: 0.72,
      trafficGlow: 0.78
    },
    {
      name: 'Twilight',
      zenith: 0x0e1430,
      mid: 0x252d56,
      horizon: 0x6b5678,
      sunColor: 0xc2cdf4,
      sunDir: new THREE.Vector3(0.32, 0.24, -0.91).normalize(),
      fogColor: 0x332e47,
      fogDensity: 0.00255,
      hemiSky: 0x6576b2,
      hemiGround: 0x1e1c24,
      hemiInt: 0.56,
      dirInt: 0.76,
      rimColor: 0x5c5482,
      rimInt: 0.24,
      stars: 0.75,
      headlight: 1.75,
      trafficGlow: 1.05
    },
    {
      name: 'Night Cruise',
      zenith: 0x050812,
      mid: 0x0c1428,
      horizon: 0x1b2742,
      sunColor: 0xdce6ff,
      sunDir: new THREE.Vector3(0.35, 0.42, -0.84).normalize(),
      fogColor: 0x0e1526,
      fogDensity: 0.00295,
      hemiSky: 0x384b74,
      hemiGround: 0x0e0d12,
      hemiInt: 0.40,
      dirInt: 0.58,
      rimColor: 0x2e4470,
      rimInt: 0.20,
      stars: 1.0,
      headlight: 2.55,
      trafficGlow: 1.35
    }
  ];

  // Four distinct scenic biomes cycled smoothly along the infinite highway
  const BIOME_LEN = 880;
  const BIOMES = [
    {
      name: 'Pine Valley',
      sand: 0x6d5a42, grass: 0x3b542a, sage: 0x5c6838, rock: 0x63584c,
      hillScale: 1.0
    },
    {
      name: 'Autumn Forest',
      sand: 0x8a5b33, grass: 0x6e4e26, sage: 0x98612c, rock: 0x684e3e,
      hillScale: 1.08
    },
    {
      name: 'Desert Canyon',
      sand: 0xd99e64, grass: 0xa66238, sage: 0xc27e46, rock: 0x8f4930,
      hillScale: 1.32
    },
    {
      name: 'Highland Birch',
      sand: 0xb2aa96, grass: 0x4c6e49, sage: 0x7d8c68, rock: 0x7d807d,
      hillScale: 0.94
    }
  ];

  function hash2(x, z) {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function smoothNoise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z) {
    let v = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let i = 0; i < 3; i++) {
      v += amp * smoothNoise(x * freq, z * freq);
      freq *= 2.15;
      amp *= 0.48;
    }
    return v;
  }

  class HighwaySpline {
    constructor() {
      this.samples = [];
      this.baseIndex = 0;
      this.heading = 0;
      this.x = 0;
      this.y = 0;
      this.z = 0;

      this.samples.push({
        s: 0,
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        curvature: 0,
        grade: 0
      });
      this.ensureAhead(900);
    }

    evalCurvature(s, currentHeading) {
      if (s < 45) return 0;
      const fadeIn = Math.min(1, (s - 45) / 80);
      const raw =
        0.0052 * Math.sin(s * 0.0068) +
        0.0036 * Math.sin(s * 0.0155 + 1.4) +
        0.0022 * Math.cos(s * 0.0031 + 0.7) +
        0.0018 * Math.sin(s * 0.024 + 2.6);
      const pull = -currentHeading * 0.0075;
      return (raw + pull) * fadeIn;
    }

    evalGrade(s) {
      if (s < 35) return 0;
      const fadeIn = Math.min(1, (s - 35) / 70);
      const raw =
        0.046 * Math.sin(s * 0.0054) +
        0.026 * Math.sin(s * 0.0123 + 0.9) +
        0.015 * Math.cos(s * 0.0025 + 2.1);
      return raw * fadeIn;
    }

    ensureAhead(targetS) {
      while (this.samples[this.samples.length - 1].s < targetS) {
        const last = this.samples[this.samples.length - 1];
        const nextS = last.s + SAMPLE_STEP;
        const curv = this.evalCurvature(nextS, this.heading);
        const grade = this.evalGrade(nextS);

        const midHeading = this.heading + curv * SAMPLE_STEP * 0.5;
        this.heading += curv * SAMPLE_STEP;
        this.x += Math.sin(midHeading) * SAMPLE_STEP;
        this.z -= Math.cos(midHeading) * SAMPLE_STEP;
        this.y += grade * SAMPLE_STEP;

        this.samples.push({
          s: nextS,
          x: this.x,
          y: this.y,
          z: this.z,
          heading: this.heading,
          curvature: curv,
          grade: grade
        });
      }
    }

    pruneBehind(minS) {
      const dropCount = Math.floor((minS - this.samples[0].s) / SAMPLE_STEP) - 10;
      if (dropCount > 60) {
        this.samples.splice(0, dropCount);
        this.baseIndex += dropCount;
      }
    }

    getFrameAt(s) {
      const firstS = this.samples[0].s;
      if (s <= firstS) {
        const a = this.samples[0];
        return {
          s: a.s, x: a.x, y: a.y, z: a.z,
          heading: a.heading, curvature: a.curvature, grade: a.grade,
          tx: Math.sin(a.heading), tz: -Math.cos(a.heading),
          rx: Math.cos(a.heading), rz: Math.sin(a.heading)
        };
      }
      const fIdx = (s - firstS) / SAMPLE_STEP;
      const i0 = Math.floor(fIdx);
      const t = fIdx - i0;
      if (i0 >= this.samples.length - 1) {
        const b = this.samples[this.samples.length - 1];
        return {
          s: b.s, x: b.x, y: b.y, z: b.z,
          heading: b.heading, curvature: b.curvature, grade: b.grade,
          tx: Math.sin(b.heading), tz: -Math.cos(b.heading),
          rx: Math.cos(b.heading), rz: Math.sin(b.heading)
        };
      }
      const a = this.samples[i0];
      const b = this.samples[i0 + 1];
      const heading = a.heading + (b.heading - a.heading) * t;
      const cosH = Math.cos(heading);
      const sinH = Math.sin(heading);
      return {
        s,
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        heading,
        curvature: a.curvature + (b.curvature - a.curvature) * t,
        grade: a.grade + (b.grade - a.grade) * t,
        tx: sinH,
        tz: -cosH,
        rx: cosH,
        rz: sinH
      };
    }

    shiftOrigin(dx, dy, dz) {
      for (let i = 0; i < this.samples.length; i++) {
        this.samples[i].x -= dx;
        this.samples[i].y -= dy;
        this.samples[i].z -= dz;
      }
      this.x -= dx;
      this.y -= dy;
      this.z -= dz;
    }
  }

  class HighwayWorld {
    constructor(scene, renderer) {
      this.scene = scene;
      this.renderer = renderer;
      this.spline = new HighwaySpline();
      this.worldGroup = new THREE.Group();
      scene.add(this.worldGroup);

      this.chunks = new Map();
      this.lastChunkIdx = -999;

      this.skyMode = 0;
      this.currentSky = this.clonePreset(SKY_PRESETS[0]);
      this.targetSky = this.clonePreset(SKY_PRESETS[0]);

      // Reliable equirectangular sky canvas environment map
      this.envCanvas = null;
      this.envCtx = null;
      this.envCanvasTex = null;
      this.envDirtyTimer = 0;

      this.buildSkyAndLights();
      this.buildEnvMap();
      this.initMaterials();
      this.initBirds();
      this.initClouds();
      this.initTraffic();
      this.updateChunks(0);
    }

    clonePreset(p) {
      return {
        name: p.name,
        zenith: new THREE.Color(p.zenith),
        mid: new THREE.Color(p.mid),
        horizon: new THREE.Color(p.horizon),
        sunColor: new THREE.Color(p.sunColor),
        sunDir: p.sunDir.clone(),
        fogColor: new THREE.Color(p.fogColor),
        fogDensity: p.fogDensity,
        hemiSky: new THREE.Color(p.hemiSky),
        hemiGround: new THREE.Color(p.hemiGround),
        hemiInt: p.hemiInt,
        dirInt: p.dirInt,
        rimColor: new THREE.Color(p.rimColor),
        rimInt: p.rimInt,
        stars: p.stars,
        headlight: p.headlight,
        trafficGlow: p.trafficGlow
      };
    }

    makeSkyShaderMaterial(uniforms) {
      return new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uSunColor;
          uniform vec3 uSunDir;
          uniform float uStars;
          varying vec3 vWorldDir;

          float hash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }

          void main() {
            vec3 d = normalize(vWorldDir);
            float h = clamp(d.y, 0.0, 1.0);

            vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
            col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

            float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
            float halo = pow(sunAmt, 9.0) * 0.44;
            float innerGlow = pow(sunAmt, 70.0) * 0.58;
            float disc = smoothstep(0.9968, 0.9988, sunAmt);
            col += uSunColor * (halo + innerGlow + disc * 1.65);

            if (uStars > 0.01 && h > 0.06) {
              vec3 cell = floor(d * 180.0);
              float s = hash(cell);
              if (s > 0.9945) {
                float bright = (s - 0.9945) / 0.0055;
                col += vec3(0.95, 0.93, 1.0) * bright * uStars * smoothstep(0.06, 0.35, h);
              }
            }

            if (d.y < 0.0) {
              // Dark road/earth reflection below horizon so chrome looks grounded
              col = mix(uHorizon * 0.72, vec3(0.11, 0.09, 0.08), clamp(-d.y * 3.2, 0.0, 1.0));
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    buildSkyAndLights() {
      this.skyUniforms = {
        uZenith: { value: this.currentSky.zenith.clone() },
        uMid: { value: this.currentSky.mid.clone() },
        uHorizon: { value: this.currentSky.horizon.clone() },
        uSunColor: { value: this.currentSky.sunColor.clone() },
        uSunDir: { value: this.currentSky.sunDir.clone() },
        uStars: { value: this.currentSky.stars }
      };

      const skyGeo = new THREE.SphereGeometry(560, 32, 20);
      this.skyMesh = new THREE.Mesh(skyGeo, this.makeSkyShaderMaterial(this.skyUniforms));
      this.scene.add(this.skyMesh);

      this.scene.fog = new THREE.FogExp2(this.currentSky.fogColor.getHex(), this.currentSky.fogDensity);

      // Hemisphere ambient fill (sky above, warm ground bounce below)
      this.hemiLight = new THREE.HemisphereLight(
        this.currentSky.hemiSky.getHex(),
        this.currentSky.hemiGround.getHex(),
        this.currentSky.hemiInt
      );
      this.scene.add(this.hemiLight);

      // Primary sun / moon key light with crisp PCF soft shadows
      this.dirLight = new THREE.DirectionalLight(this.currentSky.sunColor.getHex(), this.currentSky.dirInt);
      this.dirLight.position.copy(this.currentSky.sunDir).multiplyScalar(110);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.width = 2048;
      this.dirLight.shadow.mapSize.height = 2048;
      this.dirLight.shadow.camera.near = 10;
      this.dirLight.shadow.camera.far = 240;
      const sc = 46;
      this.dirLight.shadow.camera.left = -sc;
      this.dirLight.shadow.camera.right = sc;
      this.dirLight.shadow.camera.top = sc;
      this.dirLight.shadow.camera.bottom = -sc;
      this.dirLight.shadow.bias = -0.0005;
      this.dirLight.shadow.normalBias = 0.035;
      this.scene.add(this.dirLight);
      this.scene.add(this.dirLight.target);

      // Soft opposite rim/back fill so the bike cockpit & hillsides share identical lighting harmony
      this.rimLight = new THREE.DirectionalLight(this.currentSky.rimColor.getHex(), this.currentSky.rimInt);
      this.rimLight.position.copy(this.currentSky.sunDir).multiplyScalar(-80);
      this.rimLight.position.y = 45;
      this.scene.add(this.rimLight);

      // Clean ambient floor so bike chrome, cockpit, and terrain never crush to black
      this.ambientLight = new THREE.AmbientLight(0xffebd0, 0.22);
      this.scene.add(this.ambientLight);
    }

    buildEnvMap() {
      const c = this.currentSky;
      if (!this.envCanvas) {
        this.envCanvas = document.createElement('canvas');
        this.envCanvas.width = 256;
        this.envCanvas.height = 128;
        this.envCtx = this.envCanvas.getContext('2d');
      }
      const ctx = this.envCtx;
      const cw = 256;
      const ch = 128;

      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0.0, '#' + c.zenith.getHexString());
      grad.addColorStop(0.28, '#' + c.mid.getHexString());
      grad.addColorStop(0.50, '#' + c.horizon.getHexString());
      grad.addColorStop(0.56, '#' + c.fogColor.getHexString());
      grad.addColorStop(0.75, '#4c3e32');
      grad.addColorStop(1.0, '#2a221c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // Soft bright sun highlight band for gleaming chrome reflections
      const sunGrad = ctx.createRadialGradient(cw * 0.42, ch * 0.38, 2, cw * 0.42, ch * 0.38, 42);
      sunGrad.addColorStop(0, '#' + c.sunColor.getHexString());
      sunGrad.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, cw, ch);

      if (this.envCanvasTex) this.envCanvasTex.dispose();
      this.envCanvasTex = new THREE.CanvasTexture(this.envCanvas);
      this.envCanvasTex.mapping = THREE.EquirectangularReflectionMapping;
      this.envCanvasTex.encoding = THREE.sRGBEncoding;

      // Apply directly via EquirectangularReflectionMapping (100% reliable in Three.js r128)
      if (this.graphicsQuality !== 'low') this.scene.environment = this.envCanvasTex;
    }

    initMaterials() {
      this.asphaltTex = global.IronTextures.createAsphaltTexture();
      this.chevronTex = global.IronTextures.createChevronTexture();
      this.glowTex = global.IronTextures.createGlowTexture(
        'rgba(255,245,215,1)',
        'rgba(255,190,100,0.45)'
      );

      this.roadMat = new THREE.MeshStandardMaterial({
        map: this.asphaltTex,
        roughness: 0.78,
        metalness: 0.08,
        envMapIntensity: 0.55
      });

      // Smooth vertex-shaded terrain catches warm sunlight consistently across hills
      this.terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        envMapIntensity: 0.35
      });

      this.poleMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.9 });
      this.wireMat = new THREE.LineBasicMaterial({
        color: 0x1a1715,
        transparent: true,
        opacity: 0.62
      });
      this.railMat = new THREE.MeshStandardMaterial({
        color: 0xc2c2be,
        roughness: 0.38,
        metalness: 0.76,
        envMapIntensity: 0.95
      });
      this.postMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.85 });
      this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.94 });
      this.pineMat1 = new THREE.MeshStandardMaterial({ color: 0x2c4b30, roughness: 0.88, envMapIntensity: 0.3 });
      this.pineMat2 = new THREE.MeshStandardMaterial({ color: 0x395a33, roughness: 0.88, envMapIntensity: 0.3 });
      this.shrubMat = new THREE.MeshStandardMaterial({ color: 0x5c6838, roughness: 0.92, envMapIntensity: 0.3 });
      this.rockMat = new THREE.MeshStandardMaterial({ color: 0x6f6356, roughness: 0.93, envMapIntensity: 0.32 });
      this.chevronMat = new THREE.MeshBasicMaterial({ map: this.chevronTex, side: THREE.DoubleSide });
      this.milepostMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.65 });
      this.reflectorMat = new THREE.MeshBasicMaterial({ color: 0xf6b93b });

      this.geoPole = new THREE.CylinderGeometry(0.11, 0.14, 7.6, 6);
      this.geoCross = new THREE.BoxGeometry(2.1, 0.12, 0.12);
      this.geoTrunk = new THREE.CylinderGeometry(0.18, 0.3, 2.4, 6);
      this.geoCone1 = new THREE.ConeGeometry(2.1, 4.6, 7);
      this.geoCone2 = new THREE.ConeGeometry(1.55, 3.8, 7);
      this.geoCone3 = new THREE.ConeGeometry(1.0, 2.9, 7);
      this.geoShrub = new THREE.DodecahedronGeometry(0.85, 0);
      this.geoRock = new THREE.DodecahedronGeometry(1.2, 0);
      this.geoChevPost = new THREE.BoxGeometry(0.08, 1.85, 0.08);
      this.geoChevBoard = new THREE.PlaneGeometry(0.82, 0.82);
      this.geoMilePost = new THREE.BoxGeometry(0.14, 0.95, 0.08);
      this.geoMileReflector = new THREE.BoxGeometry(0.16, 0.16, 0.09);
      this.geoRailPost = new THREE.BoxGeometry(0.1, 0.88, 0.1);

      // Additional biome foliage & wood materials
      this.pineMat3 = new THREE.MeshStandardMaterial({ color: 0x1f3a26, roughness: 0.9 });
      this.autumnMat1 = new THREE.MeshStandardMaterial({ color: 0xb55422, roughness: 0.86 });
      this.autumnMat2 = new THREE.MeshStandardMaterial({ color: 0xd48628, roughness: 0.86 });
      this.autumnMat3 = new THREE.MeshStandardMaterial({ color: 0x8c2d20, roughness: 0.88 });
      this.birchTrunkMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.88 });
      this.birchLeafMat = new THREE.MeshStandardMaterial({ color: 0x6c8c42, roughness: 0.85 });
      this.birchGoldMat = new THREE.MeshStandardMaterial({ color: 0xc2b24a, roughness: 0.85 });
      this.cactusMat = new THREE.MeshStandardMaterial({ color: 0x4a6c3a, roughness: 0.88 });
      this.desertRockMat = new THREE.MeshStandardMaterial({ color: 0x945238, roughness: 0.94 });

      // Additional biome geometries
      this.geoCone4 = new THREE.ConeGeometry(0.65, 2.2, 7);
      this.geoCanopy = new THREE.DodecahedronGeometry(1.75, 1);
      this.geoCanopySm = new THREE.DodecahedronGeometry(1.25, 1);
      this.geoBirchTrunk = new THREE.CylinderGeometry(0.1, 0.16, 5.2, 6);
      this.geoCactusBody = new THREE.CylinderGeometry(0.28, 0.34, 4.6, 8);
      this.geoCactusArm = new THREE.CylinderGeometry(0.18, 0.21, 1.8, 7);
      this.geoCactusCap = new THREE.SphereGeometry(0.28, 8, 6);
      this.geoFencePost = new THREE.BoxGeometry(0.12, 1.05, 0.12);
    }

    initClouds() {
      this.clouds = [];
      this.cloudMat = new THREE.MeshBasicMaterial({
        color: 0xfff5e4,
        transparent: true,
        opacity: 0.42,
        fog: false,
        depthWrite: false
      });
      const puffGeo = new THREE.SphereGeometry(1, 9, 7);
      for (let i = 0; i < 14; i++) {
        const g = new THREE.Group();
        const puffs = 3 + Math.floor(Math.random() * 3);
        for (let p = 0; p < puffs; p++) {
          const m = new THREE.Mesh(puffGeo, this.cloudMat);
          const sx = 12 + Math.random() * 14;
          const sy = 3.2 + Math.random() * 3.4;
          const sz = 9 + Math.random() * 10;
          m.scale.set(sx, sy, sz);
          m.position.set((p - puffs * 0.5) * 14 + (Math.random() - 0.5) * 5, Math.random() * 3.2, (Math.random() - 0.5) * 8);
          g.add(m);
        }
        this.scene.add(g);
        this.clouds.push({
          mesh: g,
          ahead: 140 + Math.random() * 340,
          side: (Math.random() - 0.5) * 460,
          height: 82 + Math.random() * 48,
          drift: (Math.random() - 0.5) * 1.8
        });
      }
    }

    initBirds() {
      this.birds = [];
      const wingMat = new THREE.MeshBasicMaterial({ color: 0x1c1816, side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const wingGeo = new THREE.PlaneGeometry(1.5, 0.28);
        const wL = new THREE.Mesh(wingGeo, wingMat);
        wL.position.x = -0.7;
        const wR = new THREE.Mesh(wingGeo, wingMat);
        wR.position.x = 0.7;
        g.add(wL, wR);
        this.scene.add(g);
        this.birds.push({
          mesh: g,
          wL,
          wR,
          angle: Math.random() * Math.PI * 2,
          radius: 40 + Math.random() * 65,
          height: 28 + Math.random() * 26,
          speed: 0.18 + Math.random() * 0.16,
          offsetAhead: 120 + Math.random() * 180,
          offsetSide: (Math.random() - 0.5) * 140,
          flapOffset: Math.random() * 10
        });
      }
    }

    initTraffic() {
      // Oncoming traffic rides in the RIGHT lane (+2.45m) for LEFT-HAND DRIVE
      this.traffic = [];
      const carColors = [0x2e3f52, 0x732d2b, 0x3f4e3c, 0x9c8668, 0xbec2c4];
      const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x151413, roughness: 0.9 });

      for (let i = 0; i < 4; i++) {
        const isPickup = i % 2 === 1;
        const car = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({
          color: carColors[i % carColors.length],
          roughness: 0.34,
          metalness: 0.65,
          envMapIntensity: 1.0
        });
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x1c2530,
          roughness: 0.12,
          metalness: 0.88,
          envMapIntensity: 1.15
        });

        const baseLen = isPickup ? 4.8 : 4.35;
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.66, baseLen), bodyMat);
        base.position.y = 0.62;
        base.castShadow = true;
        base.receiveShadow = true;
        car.add(base);

        // Local -Z is FRONT of car (rotated by Math.PI so it faces oncoming player)
        if (isPickup) {
          const cab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.6, 1.85), bodyMat);
          cab.position.set(0, 1.22, -0.35);
          cab.castShadow = true;
          const wind = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.42, 0.1), glassMat);
          wind.position.set(0, 1.24, -1.28);
          car.add(cab, wind);
        } else {
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 2.2), glassMat);
          cabin.position.set(0, 1.16, -0.08);
          cabin.castShadow = true;
          car.add(cabin);
        }

        // Front chrome bumper & dark grille at local -Z
        const bumperFront = new THREE.Mesh(
          new THREE.BoxGeometry(1.96, 0.18, 0.16),
          this.railMat
        );
        bumperFront.position.set(0, 0.4, -baseLen * 0.5 - 0.04);
        const grille = new THREE.Mesh(
          new THREE.BoxGeometry(1.12, 0.28, 0.08),
          new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.6, metalness: 0.5 })
        );
        grille.position.set(0, 0.62, -baseLen * 0.5 - 0.02);
        car.add(bumperFront, grille);

        // Rear chrome bumper & subtle red taillights at local +Z
        const bumperRear = new THREE.Mesh(
          new THREE.BoxGeometry(1.96, 0.16, 0.14),
          this.railMat
        );
        bumperRear.position.set(0, 0.4, baseLen * 0.5 + 0.04);
        const tailMat = new THREE.MeshBasicMaterial({ color: 0xd93829 });
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), tailMat);
        tlL.position.set(-0.68, 0.66, baseLen * 0.5 + 0.02);
        const tlR = tlL.clone();
        tlR.position.x = 0.68;
        car.add(bumperRear, tlL, tlR);

        [[-0.94, 0.32, 1.35], [0.94, 0.32, 1.35], [-0.94, 0.32, -1.35], [0.94, 0.32, -1.35]].forEach((p) => {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(p[0], p[1], p[2]);
          car.add(w);
        });

        // Physical headlight lenses on FRONT (-Z)
        const lensFrontMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
        const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.06), lensFrontMat);
        lensL.position.set(-0.68, 0.68, -baseLen * 0.5 - 0.02);
        const lensR = lensL.clone();
        lensR.position.x = 0.68;
        car.add(lensL, lensR);

        // Additive warm headlight glow sprites on FRONT (-Z facing player!)
        const hlMat = new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xffe9be,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const hlL = new THREE.Sprite(hlMat);
        hlL.scale.set(2.8, 2.8, 1);
        hlL.position.set(-0.68, 0.68, -baseLen * 0.5 - 0.16);
        const hlR = hlL.clone();
        hlR.position.x = 0.68;
        car.add(hlL, hlR);

        this.worldGroup.add(car);
        this.traffic.push({
          mesh: car,
          hlL,
          hlR,
          s: 150 + i * 165 + Math.random() * 40,
          lat: 1.85,          // RIGHT lane (narrower left-hand drive highway)
          halfWidth: 0.94,
          halfLen: baseLen * 0.5,
          speed: 19 + Math.random() * 7,
          hitCooldown: 0
        });
      }
    }

    checkTrafficCollision(bikeS, bikeLat) {
      const bikeHalfW = 0.44;
      const bikeHalfL = 1.05;
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (car.hitCooldown > 0) continue;
        const ds = Math.abs(bikeS - car.s);
        const dlat = Math.abs(bikeLat - car.lat);
        if (ds < car.halfLen + bikeHalfL && dlat < car.halfWidth + bikeHalfW) {
          car.hitCooldown = 1.4;
          return {
            hit: true,
            carLat: car.lat,
            carSpeed: car.speed,
            carS: car.s
          };
        }
      }
      return null;
    }

    resetTrafficAhead(bikeS) {
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        car.hitCooldown = 0;
        if (car.s < bikeS + 95) {
          car.s = bikeS + 140 + i * 155 + Math.random() * 40;
        }
      }
    }

    getCurrentBiomeIndex(s) {
      return Math.floor(Math.max(0, s) / BIOME_LEN) % BIOMES.length;
    }

    getBiomeName(idx) {
      return BIOMES[idx % BIOMES.length].name;
    }

    getBiomeBlend(s) {
      const pos = Math.max(0, s) / BIOME_LEN;
      const idx = Math.floor(pos) % BIOMES.length;
      const frac = pos - Math.floor(pos);
      const nextIdx = (idx + 1) % BIOMES.length;
      // Smooth 20% cross-fade near end of each biome region
      const fadeStart = 0.80;
      const t = frac > fadeStart ? (frac - fadeStart) / (1.0 - fadeStart) : 0.0;
      const smooth = t * t * (3 - 2 * t);
      return { a: BIOMES[idx], b: BIOMES[nextIdx], t: smooth, idx };
    }

    terrainHeight(x, z, latAbs, hillScale = 1.0) {
      // Strictly continuous from h = -0.02 right at road shoulder edge (latAbs = 4.10m) — zero seam/step!
      const shoulderEdge = ROAD_HALF + SHOULDER_EXTRA;
      const dist = Math.max(0, latAbs - shoulderEdge);
      if (dist <= 0.001) return -0.02;

      const t = Math.min(1, dist / 30);
      const blend = t * t * (3 - 2 * t);

      const n1 = fbm(x * 0.0080, z * 0.0080);
      const n2 = fbm(x * 0.021 + 17.3, z * 0.021 - 9.1);
      const n3 = fbm(x * 0.0046 - 41.2, z * 0.0046 + 29.7);

      // Rolling foothills + subtle terrace undulation + crisp ridged distant mountains
      const ridge = Math.pow(Math.max(0, n1 - 0.16), 1.32) * 46;
      const ridged = Math.pow(1.0 - Math.abs(n3 * 2.0 - 1.0), 1.8) * 32;
      const bumps = (n2 - 0.48) * 8.2;
      const edgeBerm = Math.sin(Math.min(1, dist / 16) * Math.PI) * 0.85 * Math.min(1, dist / 2.2);

      const farRise = Math.max(0, (latAbs - 48) / 115);
      const mountains = farRise * farRise * (24 + n1 * 38 + ridged * 0.95);

      return -0.02 + (blend * (ridge * 0.65 + bumps) + edgeBerm + mountains) * hillScale;
    }

    createChunk(chunkIdx) {
      const sStart = chunkIdx * CHUNK_LEN;
      const sEnd = sStart + CHUNK_LEN;
      this.spline.ensureAhead(sEnd + SAMPLE_STEP * 4);

      const group = new THREE.Group();

      // 1. Uniform road ribbon
      const roadPos = [];
      const roadUv = [];
      const roadIdx = [];
      const roadWidth = ROAD_HALF + SHOULDER_EXTRA;

      for (let i = 0; i <= CHUNK_SEGS_Z; i++) {
        const s = sStart + (i / CHUNK_SEGS_Z) * CHUNK_LEN;
        const f = this.spline.getFrameAt(s);
        roadPos.push(f.x - f.rx * roadWidth, f.y + 0.02, f.z - f.rz * roadWidth);
        roadPos.push(f.x + f.rx * roadWidth, f.y + 0.02, f.z + f.rz * roadWidth);

        const v = s / 18.0;
        roadUv.push(0, v);
        roadUv.push(1, v);

        if (i < CHUNK_SEGS_Z) {
          const b = i * 2;
          roadIdx.push(b, b + 1, b + 2);
          roadIdx.push(b + 1, b + 3, b + 2);
        }
      }

      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
      roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
      roadGeo.setIndex(roadIdx);
      roadGeo.computeVertexNormals();
      const roadMesh = new THREE.Mesh(roadGeo, this.roadMat); roadMesh.receiveShadow = true; group.add(roadMesh);

      // 2. Smooth vertex-colored terrain skirts stitched cleanly to road edge
      const terPos = [];
      const terCol = [];
      const terIdx = [];
      const colsPerRow = LAT_OFFSETS.length;

      const chunkBiome = this.getBiomeBlend((sStart + sEnd) * 0.5);
      const hillScale = chunkBiome.a.hillScale + (chunkBiome.b.hillScale - chunkBiome.a.hillScale) * chunkBiome.t;
      const tmpCol = new THREE.Color();
      const cSand = new THREE.Color();
      const cGrass = new THREE.Color();
      const cSage = new THREE.Color();
      const cRock = new THREE.Color();

      for (let iz = 0; iz <= CHUNK_SEGS_Z; iz++) {
        const s = sStart + (iz / CHUNK_SEGS_Z) * CHUNK_LEN;
        const f = this.spline.getFrameAt(s);
        const rowBiome = this.getBiomeBlend(s);
        const rowHillScale = rowBiome.a.hillScale + (rowBiome.b.hillScale - rowBiome.a.hillScale) * rowBiome.t;
        cSand.setHex(rowBiome.a.sand).lerp(tmpCol.setHex(rowBiome.b.sand), rowBiome.t);
        cGrass.setHex(rowBiome.a.grass).lerp(tmpCol.setHex(rowBiome.b.grass), rowBiome.t);
        cSage.setHex(rowBiome.a.sage).lerp(tmpCol.setHex(rowBiome.b.sage), rowBiome.t);
        cRock.setHex(rowBiome.a.rock).lerp(tmpCol.setHex(rowBiome.b.rock), rowBiome.t);
        for (let ix = 0; ix < colsPerRow; ix++) {
          const lat = LAT_OFFSETS[ix];
          const px = f.x + f.rx * lat;
          const pz = f.z + f.rz * lat;
          const latAbs = Math.abs(lat);
          const hOff = latAbs <= SHOULDER_EXTRA + ROAD_HALF + 0.02
            ? -0.02
            : this.terrainHeight(px, pz, latAbs, rowHillScale);
          terPos.push(px, f.y + hOff, pz);

          const n = hash2(Math.floor(px * 0.25), Math.floor(pz * 0.25)) * 0.08;
          if (latAbs < 7.2) {
            tmpCol.copy(cSand).lerp(cSage, Math.max(0, (latAbs - 4.1) / 3.1) * 0.55);
          } else if (hOff < 14) {
            const gMix = Math.min(1, Math.max(0, (hOff - 1) / 10));
            tmpCol.copy(cSage).lerp(cGrass, gMix * 0.72 + n);
          } else {
            const rMix = Math.min(1, (hOff - 14) / 26);
            tmpCol.copy(cGrass).lerp(cRock, rMix);
          }
          tmpCol.offsetHSL(0, 0, (n - 0.04) * 0.35);
          terCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
        }
      }

      for (let iz = 0; iz < CHUNK_SEGS_Z; iz++) {
        for (let ix = 0; ix < colsPerRow - 1; ix++) {
          if (LAT_OFFSETS[ix] < 0 && LAT_OFFSETS[ix + 1] > 0) continue;
          const a = iz * colsPerRow + ix;
          const b = a + 1;
          const c = a + colsPerRow;
          const d = c + 1;
          terIdx.push(a, b, c);
          terIdx.push(b, d, c);
        }
      }

      const terGeo = new THREE.BufferGeometry();
      terGeo.setAttribute('position', new THREE.Float32BufferAttribute(terPos, 3));
      terGeo.setAttribute('color', new THREE.Float32BufferAttribute(terCol, 3));
      terGeo.setIndex(terIdx);
      terGeo.computeVertexNormals();
      const terMesh = new THREE.Mesh(terGeo, this.terrainMat); terMesh.receiveShadow = true; group.add(terMesh);

      // 3. Utility poles & sagging power lines along LEFT side (framing left-hand drive)
      const fStart = this.spline.getFrameAt(sStart);
      const poleLat = -(ROAD_HALF + 4.4);

      if (chunkIdx % 2 === 0) {
        const px = fStart.x + fStart.rx * poleLat;
        const pz = fStart.z + fStart.rz * poleLat;
        const startB = this.getBiomeBlend(sStart);
        const startHS = startB.a.hillScale + (startB.b.hillScale - startB.a.hillScale) * startB.t;
        const py = fStart.y + this.terrainHeight(px, pz, Math.abs(poleLat), startHS) - 0.4;
        const pole = new THREE.Mesh(this.geoPole, this.poleMat);
        pole.position.set(px, py + 3.8, pz);
        pole.castShadow = true;
        group.add(pole);

        const cross = new THREE.Mesh(this.geoCross, this.poleMat);
        cross.position.set(px, py + 7.1, pz);
        cross.castShadow = true;
        cross.rotation.y = -fStart.heading;
        group.add(cross);

        const fNextPole = this.spline.getFrameAt(sStart + CHUNK_LEN * 2);
        const npx = fNextPole.x + fNextPole.rx * poleLat;
        const npz = fNextPole.z + fNextPole.rz * poleLat;
        const nextB = this.getBiomeBlend(sStart + CHUNK_LEN * 2);
        const nextHS = nextB.a.hillScale + (nextB.b.hillScale - nextB.a.hillScale) * nextB.t;
        const npy = fNextPole.y + this.terrainHeight(npx, npz, Math.abs(poleLat), nextHS) - 0.4;

        [-0.85, 0.85].forEach((wireOff) => {
          const pts = [];
          const wSegs = 6;
          for (let w = 0; w <= wSegs; w++) {
            const wt = w / wSegs;
            const wx0 = px + fStart.rx * wireOff;
            const wz0 = pz + fStart.rz * wireOff;
            const wx1 = npx + fNextPole.rx * wireOff;
            const wz1 = npz + fNextPole.rz * wireOff;
            const sag = Math.sin(wt * Math.PI) * 1.1;
            pts.push(
              new THREE.Vector3(
                wx0 + (wx1 - wx0) * wt,
                (py + 7.1) + ((npy + 7.1) - (py + 7.1)) * wt - sag,
                wz0 + (wz1 - wz0) * wt
              )
            );
          }
          group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.wireMat));
        });
      }

      // 4. Reflective curve chevrons & guardrails on outside of sweeping bends
      const fMid = this.spline.getFrameAt((sStart + sEnd) * 0.5);
      const absCurv = Math.abs(fMid.curvature);
      if (absCurv > 0.0046) {
        const outSide = fMid.curvature > 0 ? -1 : 1;
        const rLat = ROAD_HALF + 0.85;
        const railPts = [];
        for (let i = 0; i <= CHUNK_SEGS_Z; i++) {
          const s = sStart + (i / CHUNK_SEGS_Z) * CHUNK_LEN;
          const rf = this.spline.getFrameAt(s);
          const rx = rf.x + rf.rx * outSide * rLat;
          const rz = rf.z + rf.rz * outSide * rLat;
          railPts.push(new THREE.Vector3(rx, rf.y + 0.62, rz));
          if (i % 2 === 0 && i < CHUNK_SEGS_Z) {
            const post = new THREE.Mesh(this.geoRailPost, this.postMat);
            post.position.set(rx, rf.y + 0.34, rz);
            group.add(post);
          }
        }
        const railCurve = new THREE.CatmullRomCurve3(railPts);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 8, 0.09, 4, false), this.railMat));

        if (chunkIdx % 2 === 0) {
          const cx = fMid.x + fMid.rx * outSide * (ROAD_HALF + 1.8);
          const cz = fMid.z + fMid.rz * outSide * (ROAD_HALF + 1.8);
          const cGroup = new THREE.Group();
          const cPost = new THREE.Mesh(this.geoChevPost, this.postMat);
          cPost.position.y = 0.92;
          const cBoard = new THREE.Mesh(this.geoChevBoard, this.chevronMat);
          cBoard.position.set(0, 1.55, 0.06);
          if (outSide > 0) cBoard.rotation.z = Math.PI;
          cGroup.add(cPost, cBoard);
          cGroup.position.set(cx, fMid.y, cz);
          cGroup.rotation.y = -fMid.heading;
          group.add(cGroup);
        }
      }

      // 4b. Crisp shoulder delineator reflector posts along both edges
      [-1, 1].forEach((side) => {
        const dx = fStart.x + fStart.rx * side * (ROAD_HALF + 0.92);
        const dz = fStart.z + fStart.rz * side * (ROAD_HALF + 0.92);
        const dPost = new THREE.Mesh(this.geoFencePost, this.postMat);
        dPost.position.set(dx, fStart.y + 0.42, dz);
        dPost.rotation.y = -fStart.heading;
        dPost.scale.set(0.65, 0.72, 0.65);
        dPost.castShadow = true;
        const dRef = new THREE.Mesh(this.geoMileReflector, side < 0 ? this.reflectorMat : this.milepostMat);
        dRef.position.set(dx, fStart.y + 0.68, dz);
        dRef.rotation.y = -fStart.heading;
        dRef.scale.set(0.6, 0.85, 0.6);
        group.add(dPost, dRef);
      });

      // 5. Milepost markers along left edge
      if (chunkIdx > 0 && chunkIdx % 4 === 0) {
        const mx = fStart.x - fStart.rx * (ROAD_HALF + 1.25);
        const mz = fStart.z - fStart.rz * (ROAD_HALF + 1.25);
        const mp = new THREE.Mesh(this.geoMilePost, this.milepostMat);
        mp.position.set(mx, fStart.y + 0.46, mz);
        mp.rotation.y = -fStart.heading;
        const ref = new THREE.Mesh(this.geoMileReflector, this.reflectorMat);
        ref.position.set(mx, fStart.y + 0.78, mz);
        ref.rotation.y = -fStart.heading;
        group.add(mp, ref);
      }

      // 6. Scatter pines, sage shrubs & rocks
      const seed = chunkIdx * 9176;
      const rng = (k) => {
        const v = Math.sin(seed + k * 12.9898) * 43758.5453;
        return v - Math.floor(v);
      };

      const activeBiomeIdx = chunkBiome.t > 0.5 ? (chunkBiome.idx + 1) % BIOMES.length : chunkBiome.idx;
      const treeCount = activeBiomeIdx === 2 ? (6 + Math.floor(rng(1) * 4)) : (10 + Math.floor(rng(1) * 6));
      for (let i = 0; i < treeCount; i++) {
        const side = rng(10 + i) > 0.5 ? 1 : -1;
        const lat = (ROAD_HALF + 6.8) + Math.pow(rng(20 + i), 1.25) * 92;
        const sLocal = sStart + rng(30 + i) * CHUNK_LEN;
        const tf = this.spline.getFrameAt(sLocal);
        const tx = tf.x + tf.rx * side * lat;
        const tz = tf.z + tf.rz * side * lat;
        const treeB = this.getBiomeBlend(sLocal);
        const treeHS = treeB.a.hillScale + (treeB.b.hillScale - treeB.a.hillScale) * treeB.t;
        const ty = tf.y + this.terrainHeight(tx, tz, lat, treeHS) - 0.35;

        const scale = 0.78 + rng(40 + i) * 1.05;
        const kind = rng(50 + i);
        if (kind > 0.30) {
          const prop = new THREE.Group();
          if (activeBiomeIdx === 0) {
            // Pine Valley: rich 4-tier layered alpine pine
            const pRoll = rng(60 + i);
            const mat = pRoll > 0.66 ? this.pineMat1 : (pRoll > 0.33 ? this.pineMat2 : this.pineMat3);
            const trunk = new THREE.Mesh(this.geoTrunk, this.trunkMat);
            trunk.position.y = 1.2;
            trunk.castShadow = true;
            const c1 = new THREE.Mesh(this.geoCone1, mat);
            c1.position.y = 3.5; c1.castShadow = true; c1.receiveShadow = true;
            const c2 = new THREE.Mesh(this.geoCone2, mat);
            c2.position.y = 5.6; c2.castShadow = true;
            const c3 = new THREE.Mesh(this.geoCone3, mat);
            c3.position.y = 7.4; c3.castShadow = true;
            const c4 = new THREE.Mesh(this.geoCone4, mat);
            c4.position.y = 8.9;
            prop.add(trunk, c1, c2, c3, c4);
          } else if (activeBiomeIdx === 1) {
            // Autumn Forest: full rounded multi-puff maple & amber canopies
            const aRoll = rng(60 + i);
            const mat = aRoll > 0.66 ? this.autumnMat1 : (aRoll > 0.33 ? this.autumnMat2 : this.autumnMat3);
            const trunk = new THREE.Mesh(this.geoBirchTrunk, this.trunkMat);
            trunk.position.y = 2.4; trunk.scale.set(1.3, 1.0, 1.3); trunk.castShadow = true;
            const k1 = new THREE.Mesh(this.geoCanopy, mat);
            k1.position.set(0, 5.4, 0); k1.castShadow = true; k1.receiveShadow = true;
            const k2 = new THREE.Mesh(this.geoCanopySm, mat);
            k2.position.set(0.95, 4.9, 0.55); k2.castShadow = true;
            const k3 = new THREE.Mesh(this.geoCanopySm, aRoll > 0.5 ? this.autumnMat2 : this.autumnMat1);
            k3.position.set(-0.85, 5.8, -0.45);
            prop.add(trunk, k1, k2, k3);
          } else if (activeBiomeIdx === 2) {
            // Desert Canyon: classic ribbed saguaro cactus with arms
            const body = new THREE.Mesh(this.geoCactusBody, this.cactusMat);
            body.position.y = 2.3; body.castShadow = true;
            const cap = new THREE.Mesh(this.geoCactusCap, this.cactusMat);
            cap.position.y = 4.6;
            prop.add(body, cap);
            if (rng(62 + i) > 0.25) {
              const armL = new THREE.Mesh(this.geoCactusArm, this.cactusMat);
              armL.position.set(-0.62, 2.75, 0); armL.rotation.z = 0.22; armL.castShadow = true;
              prop.add(armL);
            }
            if (rng(63 + i) > 0.4) {
              const armR = new THREE.Mesh(this.geoCactusArm, this.cactusMat);
              armR.position.set(0.62, 3.25, 0); armR.rotation.z = -0.22; armR.castShadow = true;
              prop.add(armR);
            }
          } else {
            // Highland Birch: slender pale-bark trunks & airy emerald/gold crowns
            const bMat = rng(60 + i) > 0.42 ? this.birchLeafMat : this.birchGoldMat;
            const trunk = new THREE.Mesh(this.geoBirchTrunk, this.birchTrunkMat);
            trunk.position.y = 2.6; trunk.castShadow = true;
            const k1 = new THREE.Mesh(this.geoCanopy, bMat);
            k1.position.set(0, 5.6, 0); k1.scale.set(0.82, 1.15, 0.82); k1.castShadow = true;
            const k2 = new THREE.Mesh(this.geoCanopySm, bMat);
            k2.position.set(0.55, 6.4, 0.35); k2.scale.set(0.85, 0.95, 0.85);
            prop.add(trunk, k1, k2);
          }
          prop.position.set(tx, ty, tz);
          prop.scale.setScalar(scale);
          prop.rotation.y = rng(70 + i) * Math.PI * 2;
          prop.rotation.z = (rng(71 + i) - 0.5) * 0.05;
          group.add(prop);
        } else if (kind > 0.14) {
          const shrub = new THREE.Mesh(this.geoShrub, this.shrubMat);
          shrub.position.set(tx, ty + 0.4 * scale, tz);
          shrub.castShadow = true;
          shrub.scale.set(scale * 1.15, scale * 0.72, scale * 1.05);
          shrub.rotation.set(rng(80 + i), rng(81 + i), 0);
          group.add(shrub);
        } else {
          const rMat = activeBiomeIdx === 2 ? this.desertRockMat : this.rockMat;
          const rock = new THREE.Mesh(this.geoRock, rMat);
          rock.position.set(tx, ty + 0.4 * scale, tz);
          rock.castShadow = true;
          rock.receiveShadow = true;
          rock.scale.set(scale * 1.35, scale * 0.85, scale * 1.15);
          rock.rotation.set(rng(90 + i) * 2, rng(91 + i) * 2, 0);
          group.add(rock);
        }
      }

      return group;
    }

    disposeChunk(group) {
      group.traverse((obj) => {
        if (obj.geometry && !this.isSharedGeo(obj.geometry)) {
          obj.geometry.dispose();
        }
      });
      this.worldGroup.remove(group);
    }

    isSharedGeo(geo) {
      return (
        geo === this.geoPole ||
        geo === this.geoCross ||
        geo === this.geoTrunk ||
        geo === this.geoCone1 ||
        geo === this.geoCone2 ||
        geo === this.geoCone3 ||
        geo === this.geoShrub ||
        geo === this.geoRock ||
        geo === this.geoChevPost ||
        geo === this.geoChevBoard ||
        geo === this.geoMilePost ||
        geo === this.geoMileReflector ||
        geo === this.geoRailPost ||
        geo === this.geoCone4 ||
        geo === this.geoCanopy ||
        geo === this.geoCanopySm ||
        geo === this.geoBirchTrunk ||
        geo === this.geoCactusBody ||
        geo === this.geoCactusArm ||
        geo === this.geoCactusCap ||
        geo === this.geoFencePost
      );
    }

    updateChunks(bikeS) {
      const centerIdx = Math.floor(bikeS / CHUNK_LEN);
      if (centerIdx === this.lastChunkIdx) return;
      this.lastChunkIdx = centerIdx;

      const minIdx = Math.max(0, centerIdx - NUM_CHUNKS_BEHIND);
      const maxIdx = centerIdx + NUM_CHUNKS_AHEAD;

      this.spline.ensureAhead((maxIdx + 4) * CHUNK_LEN);

      for (let i = minIdx; i <= maxIdx; i++) {
        if (!this.chunks.has(i)) {
          const ch = this.createChunk(i);
          this.worldGroup.add(ch);
          this.chunks.set(i, ch);
        }
      }

      for (const [idx, ch] of this.chunks.entries()) {
        if (idx < minIdx || idx > maxIdx) {
          this.disposeChunk(ch);
          this.chunks.delete(idx);
        }
      }

      this.spline.pruneBehind(minIdx * CHUNK_LEN);
    }

    cycleSkyMode() {
      this.skyMode = (this.skyMode + 1) % SKY_PRESETS.length;
      this.targetSky = this.clonePreset(SKY_PRESETS[this.skyMode]);
      this.envDirtyTimer = 0.01;
      return this.targetSky.name;
    }

    updateAtmosphere(dt, bikePos) {
      const lerpAmt = Math.min(1, dt * 1.4);
      const c = this.currentSky;
      const t = this.targetSky;

      const skyDiff =
        Math.abs(c.zenith.r - t.zenith.r) +
        Math.abs(c.horizon.r - t.horizon.r) +
        Math.abs(c.fogColor.b - t.fogColor.b);

      c.zenith.lerp(t.zenith, lerpAmt);
      c.mid.lerp(t.mid, lerpAmt);
      c.horizon.lerp(t.horizon, lerpAmt);
      c.sunColor.lerp(t.sunColor, lerpAmt);
      c.sunDir.lerp(t.sunDir, lerpAmt).normalize();
      c.fogColor.lerp(t.fogColor, lerpAmt);
      c.fogDensity += (t.fogDensity - c.fogDensity) * lerpAmt;
      c.hemiSky.lerp(t.hemiSky, lerpAmt);
      c.hemiGround.lerp(t.hemiGround, lerpAmt);
      c.hemiInt += (t.hemiInt - c.hemiInt) * lerpAmt;
      c.dirInt += (t.dirInt - c.dirInt) * lerpAmt;
      c.rimColor.lerp(t.rimColor, lerpAmt);
      c.rimInt += (t.rimInt - c.rimInt) * lerpAmt;
      c.stars += (t.stars - c.stars) * lerpAmt;
      c.headlight += (t.headlight - c.headlight) * lerpAmt;
      c.trafficGlow += (t.trafficGlow - c.trafficGlow) * lerpAmt;

      this.skyUniforms.uZenith.value.copy(c.zenith);
      this.skyUniforms.uMid.value.copy(c.mid);
      this.skyUniforms.uHorizon.value.copy(c.horizon);
      this.skyUniforms.uSunColor.value.copy(c.sunColor);
      this.skyUniforms.uSunDir.value.copy(c.sunDir);
      this.skyUniforms.uStars.value = c.stars;

      this.scene.fog.color.copy(c.fogColor);
      this.scene.fog.density = c.fogDensity;

      this.hemiLight.color.copy(c.hemiSky);
      this.hemiLight.groundColor.copy(c.hemiGround);
      this.hemiLight.intensity = c.hemiInt;

      this.dirLight.color.copy(c.sunColor);
      this.dirLight.intensity = c.dirInt;
      this.dirLight.target.position.copy(bikePos);
      this.dirLight.position.set(
        bikePos.x + c.sunDir.x * 110,
        bikePos.y + c.sunDir.y * 110,
        bikePos.z + c.sunDir.z * 110
      );

      this.rimLight.color.copy(c.rimColor);
      this.rimLight.intensity = c.rimInt;
      this.rimLight.position.set(
        bikePos.x - c.sunDir.x * 80,
        bikePos.y + 45,
        bikePos.z - c.sunDir.z * 80
      );

      this.skyMesh.position.copy(bikePos);
      if (this.ambientLight) {
        this.ambientLight.color.copy(c.hemiSky);
        this.ambientLight.intensity = 0.14 + c.hemiInt * 0.16;
      }

      // Refresh PMREM reflections smoothly during sky transitions
      if (skyDiff > 0.01) {
        this.envDirtyTimer -= dt;
        if (this.envDirtyTimer <= 0) {
          this.envDirtyTimer = 0.25;
          this.buildEnvMap();
        }
      }
    }

    updateBirdsAndTraffic(dt, elapsed, bikeS) {
      if (this.clouds && this.cloudMat) {
        const cCol = new THREE.Color().copy(this.currentSky.horizon).lerp(new THREE.Color(0xffffff), 0.45);
        this.cloudMat.color.copy(cCol);
        this.cloudMat.opacity = Math.max(0.14, 0.46 - this.currentSky.stars * 0.28);
        const cf = this.spline.getFrameAt(bikeS + 200);
        for (let i = 0; i < this.clouds.length; i++) {
          const cl = this.clouds[i];
          cl.side += cl.drift * dt;
          if (cl.side > 260) cl.side = -260;
          if (cl.side < -260) cl.side = 260;
          cl.mesh.position.set(cf.x + cl.side, cf.y + cl.height, cf.z - (cl.ahead - 200));
        }
      }

      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        b.angle += b.speed * dt;
        const centerFrame = this.spline.getFrameAt(bikeS + b.offsetAhead);
        b.mesh.position.set(
          centerFrame.x + b.offsetSide + Math.cos(b.angle) * b.radius,
          centerFrame.y + b.height + Math.sin(elapsed * 0.4 + i) * 3.5,
          centerFrame.z + Math.sin(b.angle) * b.radius
        );
        b.mesh.rotation.y = -b.angle;
        const flap = Math.sin(elapsed * 2.4 + b.flapOffset) * 0.28;
        b.wL.rotation.z = flap;
        b.wR.rotation.z = -flap;
      }

      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (car.hitCooldown > 0) car.hitCooldown -= dt;

        car.s -= car.speed * dt;
        if (car.s < bikeS - 30) {
          car.s = bikeS + 230 + Math.random() * 240;
          car.speed = 18 + Math.random() * 9;
          car.hitCooldown = 0;
        }
        const f = this.spline.getFrameAt(car.s);
        car.mesh.position.set(
          f.x + f.rx * car.lat,
          f.y + 0.02,
          f.z + f.rz * car.lat
        );
        car.mesh.rotation.y = -f.heading + Math.PI;
        const glowOpacity = Math.min(0.95, 0.22 + this.currentSky.trafficGlow * 0.72);
        car.hlL.material.opacity = glowOpacity;
        car.hlR.material.opacity = glowOpacity;
      }
    }

    setGraphicsQuality(mode) {
      const isLow = mode === 'low';
      this.graphicsQuality = isLow ? 'low' : 'high';
      if (this.dirLight) {
        this.dirLight.castShadow = !isLow;
      }
      if (this.rimLight) {
        this.rimLight.visible = !isLow;
      }
      if (this.scene) {
        // Remove heavy PBR equirectangular IBL environment lookup on Low; restore on High
        this.scene.environment = isLow ? null : (this.envCanvasTex || null);
      }
      if (this.clouds) {
        for (let i = 0; i < this.clouds.length; i++) {
          this.clouds[i].mesh.visible = !isLow;
        }
      }
      if (this.birds) {
        for (let i = 0; i < this.birds.length; i++) {
          this.birds[i].mesh.visible = !isLow;
        }
      }
      if (this.scene && this.scene.fog) {
        this.scene.fog.density = isLow ? this.currentSky.fogDensity * 1.35 : this.currentSky.fogDensity;
      }
    }

    getRoadHalf() {
      return ROAD_HALF;
    }

    update(dt, elapsed, bikeS, bikePos) {
      this.updateChunks(bikeS);
      this.updateAtmosphere(dt, bikePos);
      this.updateBirdsAndTraffic(dt, elapsed, bikeS);
    }
  }

  global.HighwayWorld = HighwayWorld;
})(window);
