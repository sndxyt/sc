/* Sandy Cruises — Main Game Loop, Left-Hand Drive Physics, Collision, Camera & HUD */
(function () {
  'use strict';

  // Three distinct bikes, each with realistic manual 6-speed ratios (N, 1, 2, 3, 4, 5, 6)
  const BIKE_PROFILES = {
    cruiser: {
      name: 'Iron 500',
      maxSpeed:  [0, 10.5, 16.8, 23.4, 30.2, 37.6, 46.5], // slightly faster (~167 km/h top)
      torque:    [0, 15.2, 11.8,  9.2,  7.2,  5.6,  4.0], // punchier pull across gears
      rpmScale:  [0, 310,  196,  140,  108,   86,   65], // slower, deeper thumpy revs!
      idleRpm: 820,
      maxRpm: 4400,
      freeRevAdd: 3150,
      camY: 1.44,
      camZ: 0.38,
      baseFov: 76,
      leanFactor: 0.26,
      steerRate: 5.2
    },
    sport: {
      name: 'SPEED 600RR',
      maxSpeed:  [0, 18.5, 29.0, 39.5, 49.5, 59.5, 69.0], // screaming inline-4 (~248 km/h)
      torque:    [0, 19.5, 17.2, 15.0, 12.6, 10.2,  8.0],
      rpmScale:  [0, 710,  460,  340,  270,  225,  194],
      idleRpm: 1280,
      maxRpm: 14800,
      freeRevAdd: 12400,
      camY: 1.28,
      camZ: 0.24,
      baseFov: 82,
      leanFactor: 0.39,
      steerRate: 6.8
    }
  };
  const BIKE_ORDER = ['cruiser', 'sport'];
  const LEFT_LANE_LAT = -1.78;

  class IronCruiseGame {
    constructor() {
      this.canvas = document.getElementById('render-canvas');
      this.startOverlay = document.getElementById('start-overlay');
      this.crashOverlay = document.getElementById('crash-overlay');
      this.impactFlash = document.getElementById('impact-flash');
      this.hud = document.getElementById('hud');
      this.distValEl = document.getElementById('distance-value');
      this.distUnitEl = document.getElementById('distance-unit');
      this.gearEl = document.getElementById('gear-indicator');
      this.statusToastEl = document.getElementById('status-toast');
      this.keyHintEl = document.getElementById('key-hint');
      this.touchControlsEl = document.getElementById('touch-controls');

      this.started = false;
      this.crashed = false;
      this.unit = 'km';
      try {
        const savedUnit = localStorage.getItem('iron_cruise_unit');
        if (savedUnit === 'mi' || savedUnit === 'km') this.unit = savedUnit;
      } catch (e) {}
      this.distUnitEl.textContent = this.unit;

      this.keys = {};
      this.touch = { steer: 0, tiltActive: false, tiltSteer: 0, steerMode: 'slide', throttle: false, brake: false, tuck: false, wheelie: false };

      this.state = {
        s: 4.0,
        lat: LEFT_LANE_LAT,   // Left-hand drive: ride in left lane
        latVel: 0,
        yaw: 0,               // True free world heading (bike NEVER turns itself!)
        yawInit: false,
        speed: 0,
        steer: 0,
        lean: 0,
        throttle: 0,
        prevRawThrottle: 0,
        brake: 0,
        rpm: 820,
        gear: 0,
        shiftCooldown: 0,
        clutchAnim: 0,
        tuck: 0,
        wheelie: 0,
        wheelieAngle: 0,
        wheelieVel: 0,
        forkDip: 0,
        cruiseOn: false,
        cruiseSpeed: 22.8,
        pitchSmoothed: 0,
        distanceTotal: 0,
        shake: 0,
        crashFlash: 0
      };

      this.toastTimer = null;
      this.hintTimer = null;
      this.lastBiomeIdx = 0;
      this.bikeType = 'cruiser';
      this.elapsed = 0;
      this.lastTime = 0;
      this.rafId = null;

      this.audio = new window.ChopperAudio();
      this.initThree();
      this.bindEvents();
      this.detectTouch();

      this.lastTime = performance.now();
      this.loop(this.lastTime);
    }

    initThree() {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.96;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.scene = new THREE.Scene();

      this.baseFov = 76;
      this.camera = new THREE.PerspectiveCamera(
        this.baseFov,
        window.innerWidth / window.innerHeight,
        0.08,
        750
      );

      this.world = new window.HighwayWorld(this.scene, this.renderer);
      this.bike = new window.ChopperBike();
      this.scene.add(this.bike.group);

      this.bike.group.add(this.camera);
      this.camera.position.set(0, 1.44, 0.38);

      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (this.rafId) cancelAnimationFrame(this.rafId);
      }, false);
      this.canvas.addEventListener('webglcontextrestored', () => {
        this.lastTime = performance.now();
        this.loop(this.lastTime);
      }, false);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.lastTime = performance.now();
      });
      this.handleResize();
    }

    isMobileDevice() {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse) and (hover: none)').matches;
      const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
      return Boolean(coarse || (uaMobile && ('ontouchstart' in window || navigator.maxTouchPoints > 0)));
    }

    detectTouch() {
      if (this.isMobileDevice()) {
        this.touchControlsEl.classList.add('mobile-device');
      }
    }

    showToast(text) {
      if (!this.statusToastEl) return;
      this.statusToastEl.textContent = text;
      this.statusToastEl.classList.add('show');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.statusToastEl.classList.remove('show');
      }, 1700);
    }

    updateMuteIcons(muted) {
      if (this.iconSoundOn) this.iconSoundOn.style.display = muted ? 'none' : 'block';
      if (this.iconSoundOff) this.iconSoundOff.style.display = muted ? 'block' : 'none';
    }

    startRide() {
      if (this.started && !this.crashed) return;
      this.started = true;
      this.crashed = false;
      this.audio.init();
      this.updateMuteIcons(this.audio.muted);

      this.startOverlay.classList.add('hidden');
      this.crashOverlay.classList.add('hidden');
      this.hud.classList.add('visible');

      if (this.isMobileDevice()) {
        this.touchControlsEl.classList.add('mobile-device', 'active');
      }

      if (this.keyHintEl) {
        this.keyHintEl.classList.add('visible');
        if (this.hintTimer) clearTimeout(this.hintTimer);
        this.hintTimer = setTimeout(() => {
          this.keyHintEl.classList.remove('visible');
        }, 5200);
      }

      this.state.cruiseOn = false;
      if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
      this.updateGearDisplay();
    }

    updateGearDisplay() {
      if (!this.gearEl) return;
      const g = this.state.gear;
      this.gearEl.textContent = g === 0 ? 'N' : String(g);
      this.gearEl.classList.toggle('neutral', g === 0);
    }

    shiftUp() {
      if (!this.started || this.crashed) return;
      if (this.state.gear >= 6) return;
      this.state.gear++;
      this.state.clutchAnim = 1.0;
      this.audio.playShift(true);
      this.updateGearDisplay();
      this.showToast(this.state.gear === 1 ? 'Gear 1' : 'Gear ' + this.state.gear);
    }

    shiftDown() {
      if (!this.started || this.crashed) return;
      if (this.state.gear <= 0) return;
      this.state.gear--;
      this.state.clutchAnim = 1.0;
      if (this.state.gear === 0 && this.state.cruiseOn) {
        this.state.cruiseOn = false;
        if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
      }
      this.audio.playShift(false);
      this.updateGearDisplay();
      this.showToast(this.state.gear === 0 ? 'Neutral' : 'Gear ' + this.state.gear);
    }

    recoverFromCrash() {
      this.crashed = false;
      this.state.lat = LEFT_LANE_LAT;
      this.state.latVel = 0;
      this.state.yaw = this.world.spline.getFrameAt(this.state.s).heading;
      this.state.steer = 0;
      this.state.lean = 0;
      this.state.speed = 0;
      this.state.gear = 0;
      this.state.rpm = 820;
      this.state.throttle = 0;
      this.state.brake = 0;
      this.state.wheelie = 0;
      this.state.wheelieAngle = 0;
      this.state.wheelieVel = 0;
      this.state.forkDip = 0;
      this.state.cruiseOn = false;
      if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
      this.updateGearDisplay();
      this.world.resetTrafficAhead(this.state.s);
      this.crashOverlay.classList.add('hidden');
      this.showToast('Neutral · Left Lane');
    }

    triggerCrash(collision) {
      this.crashed = true;
      this.state.cruiseOn = false;
      if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
      this.state.speed = 0;
      this.state.throttle = 0;
      this.state.brake = 0;
      this.state.latVel = (this.state.lat < collision.carLat ? -1 : 1) * 2.5;
      this.state.shake = 1.0;
      this.state.crashFlash = 0.85;
      this.audio.playCrash();
      this.crashOverlay.classList.remove('hidden');
    }

    selectBike(type) {
      if (!BIKE_PROFILES[type]) return;
      this.bikeType = type;
      const p = BIKE_PROFILES[type];
      this.bike.setBikeType(type);
      this.audio.setBikeType(type);
      this.baseFov = p.baseFov;
      this.camera.position.set(0, p.camY, p.camZ);
      this.state.rpm = p.idleRpm;
      // Highlight active selector pill on title screen
      document.querySelectorAll('.bike-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.bike === type);
      });
      if (this.started) {
        this.showToast(p.name);
      }
    }

    cycleBike() {
      const idx = (BIKE_ORDER.indexOf(this.bikeType) + 1) % BIKE_ORDER.length;
      this.selectBike(BIKE_ORDER[idx]);
    }

    toggleCruise() {
      if (!this.started || this.crashed) return;
      if (!this.state.cruiseOn && this.state.gear === 0) {
        this.showToast('Shift to gear first (E)');
        return;
      }
      this.state.cruiseOn = !this.state.cruiseOn;
      if (this.state.cruiseOn) {
        this.state.cruiseSpeed = Math.max(18.0, Math.min(34.0, this.state.speed < 12 ? 22.2 : this.state.speed));
        if (this.cruiseDotEl) this.cruiseDotEl.classList.add('active');
        this.showToast('Cruise On · ' + Math.round(this.state.cruiseSpeed * 3.6) + ' km/h');
      } else {
        if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
        this.showToast('Cruise Off');
      }
    }

    toggleUnit() {
      this.unit = this.unit === 'km' ? 'mi' : 'km';
      this.distUnitEl.textContent = this.unit;
      try {
        localStorage.setItem('iron_cruise_unit', this.unit);
      } catch (e) {}
      this.updateOdometerDisplay();
    }

    resetToLane() {
      if (this.crashed) {
        this.recoverFromCrash();
        return;
      }
      this.state.lat = LEFT_LANE_LAT;
      this.state.latVel = 0;
      this.state.yaw = this.world.spline.getFrameAt(this.state.s).heading;
      this.state.lean = 0;
      this.showToast('Centered (Left Lane)');
    }

    handleResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }

    bindMobileSteering() {
      const wrap = document.getElementById('steer-slider-wrap');
      const knob = document.getElementById('steer-knob');
      const tiltBox = document.getElementById('tilt-indicator');
      const tiltDot = document.getElementById('tilt-dot');
      if (!wrap || !knob) return;

      const setKnob = (val) => {
        knob.style.left = (50 + val * 38).toFixed(1) + '%';
      };

      const updateFromClientX = (clientX) => {
        const rect = wrap.getBoundingClientRect();
        const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const clamped = Math.max(-1, Math.min(1, nx));
        // Gentle deadzone around center so straight-line riding feels steady
        this.touch.steer = Math.abs(clamped) < 0.06 ? 0 : clamped;
        setKnob(this.touch.steer);
      };

      let activePid = null;
      wrap.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePid = e.pointerId;
        if (wrap.setPointerCapture) wrap.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
        if (!this.started) this.startRide();
      });
      wrap.addEventListener('pointermove', (e) => {
        if (activePid !== e.pointerId) return;
        e.preventDefault();
        updateFromClientX(e.clientX);
      });
      const resetSlider = (e) => {
        if (activePid !== null && e.pointerId !== undefined && activePid !== e.pointerId) return;
        activePid = null;
        this.touch.steer = 0;
        setKnob(0);
      };
      wrap.addEventListener('pointerup', resetSlider);
      wrap.addEventListener('pointercancel', resetSlider);

      // Device tilt / gyroscope steering handler (works in portrait & landscape!)
      const onOrient = (ev) => {
        if (this.touch.steerMode !== 'tilt') return;
        const angle = (window.screen && window.screen.orientation && window.screen.orientation.angle) || window.orientation || 0;
        let tiltDeg = 0;
        if (angle === 90) tiltDeg = ev.beta || 0;
        else if (angle === -90 || angle === 270) tiltDeg = -(ev.beta || 0);
        else tiltDeg = ev.gamma || 0;
        const dead = Math.abs(tiltDeg) < 2.2 ? 0 : (tiltDeg - Math.sign(tiltDeg) * 2.2);
        const norm = Math.max(-1, Math.min(1, dead / 22));
        this.touch.tiltSteer = norm;
        if (tiltDot) tiltDot.style.left = (50 + norm * 42).toFixed(1) + '%';
      };

      let orientBound = false;
      const enableTilt = () => {
        const attach = () => {
          if (!orientBound) {
            window.addEventListener('deviceorientation', onOrient, true);
            orientBound = true;
          }
          this.touch.steerMode = 'tilt';
          this.touch.steer = 0;
          setKnob(0);
          
          wrap.classList.add('hidden');
          if (tiltBox) tiltBox.classList.remove('hidden');
          this.showToast('Tilt steering on');
        };
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          DeviceOrientationEvent.requestPermission().then((res) => {
            if (res === 'granted') attach();
            else this.showToast('Tilt permission denied');
          }).catch(() => this.showToast('Tilt unavailable'));
        } else if (typeof DeviceOrientationEvent !== 'undefined') {
          attach();
        } else {
          this.showToast('Tilt unavailable');
        }
      };

      const setSlide = () => {
        this.touch.steerMode = 'slide';
        this.touch.tiltSteer = 0;
        wrap.classList.remove('hidden');
        if (tiltBox) tiltBox.classList.add('hidden');
        const sb = document.getElementById('steer-slide-btn');
        const tb = document.getElementById('steer-tilt-btn');
        if (sb) sb.classList.add('active');
        if (tb) tb.classList.remove('active');
        try { localStorage.setItem('sandy_cruises_steer', 'slide'); } catch (e) {}
      };
      this.applySteerMode = (mode) => {
        if (mode === 'tilt') {
          enableTilt();
          const sb = document.getElementById('steer-slide-btn');
          const tb = document.getElementById('steer-tilt-btn');
          if (sb) sb.classList.remove('active');
          if (tb) tb.classList.add('active');
          try { localStorage.setItem('sandy_cruises_steer', 'tilt'); } catch (e) {}
        } else {
          setSlide();
        }
      };

    }

    bindTouchBtn(id, field) {
      const el = document.getElementById(id);
      if (!el) return;
      const activeIds = new Set();
      const press = (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeIds.add(e.pointerId);
        if (el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
        }
        this.touch[field] = true;
        el.classList.add('pressed');
        if (!this.started) this.startRide();
      };
      const release = (e) => {
        activeIds.delete(e.pointerId);
        if (activeIds.size === 0) {
          this.touch[field] = false;
          el.classList.remove('pressed');
        }
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    }

    bindTapActionBtn(id, fn) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
        fn();
      });
      const up = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());

      document.getElementById('ride-btn').addEventListener('click', () => this.startRide());
      document.getElementById('retry-btn').addEventListener('click', () => this.recoverFromCrash());
      document.getElementById('odometer-btn').addEventListener('click', () => this.toggleUnit());

      document.getElementById('time-btn').addEventListener('click', () => {
        const name = this.world.cycleSkyMode();
        this.showToast(name);
      });
      const bikeBtn = document.getElementById('bike-btn');
      if (bikeBtn) bikeBtn.addEventListener('click', () => this.cycleBike());
      const ctrlOverlay = document.getElementById('controls-overlay');
      const toggleCtrl = (open) => {
        if (!ctrlOverlay) return;
        const shouldOpen = typeof open === 'boolean' ? open : ctrlOverlay.classList.contains('hidden');
        ctrlOverlay.classList.toggle('hidden', !shouldOpen);
      };
      const ctrlBtn = document.getElementById('controls-btn');
      const welcomeCtrlBtn = document.getElementById('welcome-controls-btn');
      const ctrlClose = document.getElementById('controls-close');
      if (ctrlBtn) ctrlBtn.addEventListener('click', () => toggleCtrl());
      if (welcomeCtrlBtn) welcomeCtrlBtn.addEventListener('click', () => toggleCtrl(true));
      if (ctrlClose) ctrlClose.addEventListener('click', () => toggleCtrl(false));
      if (ctrlOverlay) {
        ctrlOverlay.addEventListener('click', (e) => {
          if (e.target === ctrlOverlay) toggleCtrl(false);
        });
      }
      this.toggleControlsModal = toggleCtrl;

      // Settings modal (Graphics Low/High + Mobile Steering Slide/Tilt)
      const setOverlay = document.getElementById('settings-overlay');
      const toggleSettings = (open) => {
        if (!setOverlay) return;
        const shouldOpen = typeof open === 'boolean' ? open : setOverlay.classList.contains('hidden');
        setOverlay.classList.toggle('hidden', !shouldOpen);
      };
      const setBtn = document.getElementById('settings-btn');
      const welcomeSetBtn = document.getElementById('welcome-settings-btn');
      const setClose = document.getElementById('settings-close');
      if (setBtn) setBtn.addEventListener('click', () => toggleSettings());
      if (welcomeSetBtn) welcomeSetBtn.addEventListener('click', () => toggleSettings(true));
      if (setClose) setClose.addEventListener('click', () => toggleSettings(false));
      if (setOverlay) {
        setOverlay.addEventListener('click', (e) => {
          if (e.target === setOverlay) toggleSettings(false);
        });
      }
      this.toggleSettingsModal = toggleSettings;

      const mobileRow = document.getElementById('mobile-steer-setting');
      if (mobileRow && this.isMobileDevice()) {
        mobileRow.classList.add('show-mobile');
      }

      const gfxLow = document.getElementById('gfx-low-btn');
      const gfxHigh = document.getElementById('gfx-high-btn');
      this.applyGraphicsQuality = (mode) => {
        const isLow = mode === 'low';
        this.graphicsQuality = isLow ? 'low' : 'high';
        this.renderer.shadowMap.enabled = !isLow;
        this.renderer.setPixelRatio(isLow ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.toneMappingExposure = isLow ? 1.02 : 0.98;
        this.renderer.toneMapping = isLow ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        this.camera.far = isLow ? 700 : 900;
        this.camera.updateProjectionMatrix();
        if (this.world && this.world.setGraphicsQuality) {
          this.world.setGraphicsQuality(this.graphicsQuality);
        }
        if (gfxLow) gfxLow.classList.toggle('active', isLow);
        if (gfxHigh) gfxHigh.classList.toggle('active', !isLow);
        try { localStorage.setItem('sandy_cruises_graphics', this.graphicsQuality); } catch (e) {}
      };
      if (gfxLow) gfxLow.addEventListener('click', () => { this.applyGraphicsQuality('low'); this.showToast('Graphics: Low'); });
      if (gfxHigh) gfxHigh.addEventListener('click', () => { this.applyGraphicsQuality('high'); this.showToast('Graphics: High'); });

      const steerSlideBtn = document.getElementById('steer-slide-btn');
      const steerTiltBtn = document.getElementById('steer-tilt-btn');
      if (steerSlideBtn) steerSlideBtn.addEventListener('click', () => { if (this.applySteerMode) this.applySteerMode('slide'); });
      if (steerTiltBtn) steerTiltBtn.addEventListener('click', () => { if (this.applySteerMode) this.applySteerMode('tilt'); });

      // Apply saved graphics quality preference immediately
      let savedGfx = 'high';
      try {
        const sg = localStorage.getItem('sandy_cruises_graphics');
        if (sg === 'low' || sg === 'high') savedGfx = sg;
      } catch (e) {}
      this.applyGraphicsQuality(savedGfx);
      document.querySelectorAll('.bike-pill').forEach((btn) => {
        btn.addEventListener('click', () => this.selectBike(btn.dataset.bike));
      });

      this.bindTouchBtn('touch-throttle', 'throttle');
      this.bindTouchBtn('touch-brake', 'brake');
      this.bindTouchBtn('touch-tuck', 'tuck');
      this.bindTouchBtn('touch-wheelie', 'wheelie');
      this.bindTapActionBtn('touch-shift-up', () => this.shiftUp());
      this.bindTapActionBtn('touch-shift-down', () => this.shiftDown());
      this.bindMobileSteering();

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight'].includes(code) || e.ctrlKey) {
          e.preventDefault();
        }
        this.keys[code] = true;

        if (!this.started && (code === 'Enter' || code === 'Space' || code === 'KeyW' || code === 'ArrowUp')) {
          this.startRide();
          return;
        }

        if (this.crashed && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
          this.recoverFromCrash();
          return;
        }

        if (code === 'Escape') {
          if (this.toggleControlsModal) this.toggleControlsModal(false);
          if (this.toggleSettingsModal) this.toggleSettingsModal(false);
          return;
        }
        if (code === 'Slash' && e.shiftKey && this.toggleControlsModal) {
          this.toggleControlsModal();
          return;
        }
        if (code === 'KeyM') {
          this.audio.init();
          const muted = this.audio.toggleMute();
          this.updateMuteIcons(muted);
        } else if (code === 'KeyT') {
          const name = this.world.cycleSkyMode();
          this.showToast(name);
        } else if (code === 'KeyE') {
          this.shiftUp();
        } else if (code === 'KeyQ') {
          this.shiftDown();
        } else if (code === 'KeyC') {
          this.toggleCruise();
        } else if (code === 'KeyB') {
          this.cycleBike();
        } else if (code === 'KeyH') {
          const on = this.bike.toggleHighBeam();
          this.showToast(on ? 'High Beam' : 'Low Beam');
        } else if (code === 'KeyR') {
          this.resetToLane();
        } else if (code === 'Space' && this.started && !this.crashed) {
          this.audio.playHorn();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });
    }

    updatePhysics(dt) {
      const st = this.state;
      const roadHalf = this.world.getRoadHalf();

      // Decay camera shake & crash flash smoothly
      if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.1);
      if (st.crashFlash > 0) {
        st.crashFlash = Math.max(0, st.crashFlash - dt * 1.9);
        this.impactFlash.style.opacity = st.crashFlash.toFixed(3);
      }

      const activeInput = this.started && !this.crashed;
      const rawThrottle = activeInput && (this.keys.KeyW || this.keys.ArrowUp || this.touch.throttle) ? 1 : 0;
      if (st.prevRawThrottle === 1 && rawThrottle === 0 && st.gear > 0 && st.speed > 4.5) {
        const pNow = BIKE_PROFILES[this.bikeType];
        this.audio.triggerThrottleReleasePop(st.rpm, pNow.maxRpm, st.speed);
      }
      st.prevRawThrottle = rawThrottle;
      const rawBrake = activeInput && (this.keys.KeyS || this.keys.ArrowDown || this.touch.brake) ? 1 : 0;
      const rawTuck = activeInput && (this.keys.ShiftLeft || this.keys.ShiftRight || this.touch.tuck) ? 1 : 0;
      const ctrlHeld = activeInput && (this.keys.ControlLeft || this.keys.ControlRight || this.touch.wheelie);
      const canLift = ctrlHeld && st.gear > 0 && st.speed > 3.2;
      st.tuck += (rawTuck - st.tuck) * Math.min(1, dt * 6.5);

      // Realistic balance-point wheelie physics (harder to control, requires throttle/brake feathering)
      const BALANCE_PT = 0.40; // ~23 deg sweet spot
      const LOOP_OUT   = 0.64; // ~37 deg flip back / loop-out crash!
      if (!this.crashed) {
        if (canLift && rawBrake === 0) {
          // While holding Ctrl: real balance-point physics (feather throttle/brake to hold it)
          const gravTorque = -1.85 * Math.sin(st.wheelieAngle - (st.wheelieAngle > BALANCE_PT ? BALANCE_PT * 0.85 : 0));
          const gearLift = st.gear > 0 ? Math.max(0.28, 1.38 - (st.gear - 1) * 0.24) : 0;
          const speedFactor = this.bikeType === 'sport'
            ? Math.max(0.42, 1.25 - st.speed / 62)
            : Math.max(0.30, 1.15 - st.speed / 44);
          const liftTorque = rawThrottle * (this.bikeType === 'sport' ? 2.45 : 2.15) * gearLift * speedFactor;
          const damp = st.wheelieVel * 1.45;
          let angAcc = liftTorque + gravTorque - damp;
          if (st.wheelieAngle > 0.08) {
            angAcc += Math.sin(this.elapsed * 5.7) * 0.14 + Math.cos(this.elapsed * 3.1) * 0.10;
          }
          st.wheelieVel += angAcc * dt;
          st.wheelieAngle += st.wheelieVel * dt;
        } else if (st.wheelieAngle > 0) {
          // Immediately drop the front wheel when Ctrl is released (or rear brake tapped!)
          if (st.wheelieVel > 0) st.wheelieVel = 0;
          const dropAcc = rawBrake > 0 ? -12.0 : -8.5;
          st.wheelieVel += dropAcc * dt;
          st.wheelieAngle += st.wheelieVel * dt;
        } else {
          st.wheelieVel = 0;
          st.wheelieAngle = 0;
        }

        // Front wheel lands back on asphalt with fork-compression dip
        if (st.wheelieAngle < 0) {
          if (st.wheelieVel < -0.25) {
            st.forkDip = Math.min(0.065, Math.abs(st.wheelieVel) * 0.08);
          }
          st.wheelieAngle = 0;
          st.wheelieVel = 0;
        }

        // Over-rotate past loop-out threshold -> loop-out crash!
        if (st.wheelieAngle > LOOP_OUT) {
          st.wheelieAngle = LOOP_OUT;
          st.wheelieVel = 0;
          this.triggerCrash({ carLat: st.lat });
          this.showToast('Looped Out!');
        }
      }
      st.wheelie = Math.min(1, st.wheelieAngle / BALANCE_PT);
      if (st.forkDip > 0) st.forkDip = Math.max(0, st.forkDip - dt * 0.24);
      let rawSteer = 0;
      if (activeInput) {
        if (this.keys.KeyA || this.keys.ArrowLeft) rawSteer -= 1;
        if (this.keys.KeyD || this.keys.ArrowRight) rawSteer += 1;
        const mSteer = this.touch.steerMode === 'tilt' ? this.touch.tiltSteer : this.touch.steer;
        if (Math.abs(mSteer) > Math.abs(rawSteer)) rawSteer = mSteer;
      }

      if (rawBrake > 0 && st.cruiseOn) {
        st.cruiseOn = false;
        if (this.cruiseDotEl) this.cruiseDotEl.classList.remove('active');
      }

      let effectiveThrottle = rawThrottle;
      if (st.cruiseOn && activeInput && rawThrottle === 0) {
        const diff = st.cruiseSpeed - st.speed;
        effectiveThrottle = Math.max(0, Math.min(0.85, diff * 0.16 + 0.18));
      }

      st.throttle += (effectiveThrottle - st.throttle) * Math.min(1, dt * 6.5);
      st.brake += (rawBrake - st.brake) * Math.min(1, dt * 9.0);
      st.steer += (rawSteer - st.steer) * Math.min(1, dt * 5.2);

      const profile = BIKE_PROFILES[this.bikeType];
      const maxSpeed = profile.maxSpeed[6];
      const onShoulder = Math.abs(st.lat) > roadHalf - 0.15;
      const offRoad = Math.abs(st.lat) > roadHalf + 0.7;

      if (st.clutchAnim > 0) st.clutchAnim = Math.max(0, st.clutchAnim - dt * 4.5);

      if (!this.crashed) {
        const gIdx = st.gear;
        const gearMax = profile.maxSpeed[gIdx];
        const torque = profile.torque[gIdx];

        let accelForce = 0;
        let engineBrake = 0;
        if (gIdx === 0) {
          accelForce = 0;
          engineBrake = 0;
        } else {
          const gearRatioFrac = st.speed / Math.max(1, gearMax);
          if (gearRatioFrac < 1.0) {
            const tuckBoost = 1.0 + st.tuck * 0.24;
            accelForce = st.throttle * torque * tuckBoost * Math.max(0.10, 1.0 - Math.pow(gearRatioFrac, 2.2) * 0.90);
          } else {
            engineBrake = 3.2 + (gearRatioFrac - 1.0) * 14.5;
          }
          if (st.throttle < 0.08 && st.speed > 0.3) {
            engineBrake += (1.0 + (7 - gIdx) * 0.38);
          }
        }

        const brakeForce = st.brake * 16.5;
        const aeroDrag = (0.0022 * (1.0 - st.tuck * 0.45)) * st.speed * st.speed;
        const offDrag = offRoad ? (this.bikeType === 'dirt' ? 0.85 : (this.bikeType === 'sport' ? 4.8 : 2.6)) : 0;
        const rollDrag = st.speed > 0.05 ? 0.48 + offDrag : 0;
        const netAccel = accelForce - brakeForce - engineBrake - aeroDrag - rollDrag;
        st.speed = Math.max(0, Math.min(maxSpeed, st.speed + netAccel * dt));
      } else {
        st.speed = 0;
      }

      const frame0 = this.world.spline.getFrameAt(st.s);
      if (!st.yawInit) {
        st.yaw = frame0.heading;
        st.yawInit = true;
      }

      // TRUE FREE-HEADING SIM: when st.steer === 0, st.yaw NEVER changes!
      // Bike drives in a dead-straight line in world space regardless of road curvature.
      if (!this.crashed) {
        const airPenalty = st.wheelieAngle > 0.05 ? Math.max(0.45, 1.0 - st.wheelie * 0.50) : 1.0;
        const speedTurnAuth = Math.min(1, st.speed / 5.5) * airPenalty;
        const yawRate = (this.bikeType === 'sport' ? 1.15 : 0.92);
        st.yaw += st.steer * yawRate * speedTurnAuth * dt;
      }

      // Keep heading within forward hemisphere so streaming road chunks stay ahead
      let relAngle = st.yaw - frame0.heading;
      if (relAngle > 1.05) { st.yaw = frame0.heading + 1.05; relAngle = 1.05; }
      if (relAngle < -1.05) { st.yaw = frame0.heading - 1.05; relAngle = -1.05; }

      // Project true world velocity vector (sin(yaw), -cos(yaw)) onto road spline frame
      const ds = st.speed * Math.cos(relAngle) * dt;
      const dLat = st.speed * Math.sin(relAngle) * dt;
      st.s += ds;
      st.lat += dLat;
      st.latVel = st.speed * Math.sin(relAngle);
      if (activeInput) {
        st.distanceTotal += st.speed * dt;
      }

      const frame = this.world.spline.getFrameAt(st.s);

      // Keep bike within 3.5m off-road boundary (deflect gently along boundary only if touching wall)
      const farTerrainEdge = roadHalf + 3.5;
      if (st.lat > farTerrainEdge) {
        st.lat = farTerrainEdge;
        if (st.yaw > frame.heading) st.yaw = frame.heading;
      } else if (st.lat < -farTerrainEdge) {
        st.lat = -farTerrainEdge;
        if (st.yaw < frame.heading) st.yaw = frame.heading;
      }

      // Check oncoming traffic collision (right lane traffic vs player)
      if (activeInput) {
        const hit = this.world.checkTrafficCollision(st.s, st.lat);
        if (hit) {
          this.triggerCrash(hit);
        }
      }

      // FIXED LEAN DIRECTION:
      // Bike faces -Z locally; right-hand rule around +Z means:
      //   rotation.z < 0  --> leans RIGHT (+X)
      //   rotation.z > 0  --> leans LEFT  (-X)
      // When curvature > 0, road turns RIGHT (+X), so curveLean MUST be NEGATIVE to lean INTO the turn!
      // When steering RIGHT (st.steer > 0), -st.steer is NEGATIVE to lean INTO the turn!
      // Full manual control: zero automatic curve leaning
      const steerLean = -st.steer * (profile.leanFactor + Math.min(0.14, st.speed * 0.003));
      const targetLean = this.crashed
        ? 0.32
        : Math.max(-0.44, Math.min(0.44, steerLean));
      st.lean += (targetLean - st.lean) * Math.min(1, dt * 6.2);

      // Manual 6-speed gearbox RPM coupling matched to each bike's engine character
      const idleRpm = profile.idleRpm;
      let targetRpm = idleRpm;
      if (st.gear === 0) {
        targetRpm = idleRpm + st.throttle * profile.freeRevAdd;
      } else {
        const coupledRpm = st.speed * profile.rpmScale[st.gear];
        targetRpm = Math.max(idleRpm + st.throttle * 240, Math.min(profile.maxRpm, idleRpm * 0.72 + coupledRpm));
      }
      const rpmResp = st.gear === 0 ? 6.5 : 8.5;
      st.rpm += (targetRpm - st.rpm) * Math.min(1, dt * rpmResp);

      const audioLoad = Math.max(st.throttle, st.gear > 0 && st.speed > 4 ? 0.28 : 0.12);
      this.audio.update(st.rpm, audioLoad, st.speed);

      const bx = frame.x + frame.rx * st.lat;
      const bz = frame.z + frame.rz * st.lat;
      let by = frame.y + 0.02;
      if (Math.abs(st.lat) > roadHalf + 0.45) {
        const rb = this.world.getBiomeBlend(st.s);
        const rScale = rb.a.hillScale + (rb.b.hillScale - rb.a.hillScale) * rb.t;
        by = frame.y + this.world.terrainHeight(bx, bz, Math.abs(st.lat), rScale) + 0.04;
      }

      this.bike.group.position.set(bx, by, bz);

      const targetPitch = Math.atan(frame.grade);
      st.pitchSmoothed += (targetPitch - st.pitchSmoothed) * Math.min(1, dt * 4.5);

      this.bike.group.rotation.order = 'YXZ';
      this.bike.group.rotation.y = -st.yaw;
      this.bike.group.rotation.x = st.pitchSmoothed + st.wheelieAngle;
      this.bike.group.rotation.z = st.lean;

      const speedNorm = Math.min(1, st.speed / maxSpeed);
      const targetFov = this.baseFov + speedNorm * 9.5 + st.tuck * 4.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.04) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4.0);
        this.camera.updateProjectionMatrix();
      }

      const vib = this.audio.getVibrationPulse();
      const shoulderRumble = onShoulder && st.speed > 2 ? (Math.random() - 0.5) * 0.018 : 0;
      const roadWave = Math.sin(st.s * 0.45) * 0.008 * speedNorm;
      const thumpCamY = (Math.random() - 0.5) * 0.0005 * vib;
      const shakeX = (Math.random() - 0.5) * 0.16 * st.shake;
      const shakeY = (Math.random() - 0.5) * 0.14 * st.shake;

      const tuckDrop = this.bikeType === 'sport' ? 0.055 : 0.095;
      const tuckFwd = st.tuck * (this.bikeType === 'sport' ? 0.14 : 0.10);
      this.camera.position.y = profile.camY - st.tuck * tuckDrop - st.forkDip + st.wheelie * 0.04 + roadWave + shoulderRumble + thumpCamY + shakeY;
      this.camera.position.z = profile.camZ - tuckFwd;
      this.camera.position.x = st.lean * -0.14 + shakeX;

      const targetCamYaw = Math.max(-0.12, Math.min(0.12, -st.steer * 0.05));
      this.camera.rotation.y += (targetCamYaw - this.camera.rotation.y) * Math.min(1, dt * 3.5);
      // Slight subtle counter-leveling keeps lean clearly felt into the turn direction
      this.camera.rotation.z = -st.lean * 0.14;
      // Tuck looks cleanly forward over windscreen; wheelie counter-levels slightly so road stays readable!
      this.camera.rotation.x = -0.048 + st.tuck * 0.018 - st.wheelieAngle * 0.30 + st.brake * 0.024 - st.throttle * 0.010;

      this.bike.update(dt, st, vib, this.world.currentSky.headlight);

      // Infinite world origin rebasing
      if (Math.abs(bx) > 1500 || Math.abs(bz) > 1500) {
        this.world.spline.shiftOrigin(bx, by, bz);
        for (const ch of this.world.chunks.values()) {
          ch.position.x -= bx;
          ch.position.y -= by;
          ch.position.z -= bz;
        }
        this.bike.group.position.set(0, 0.02, 0);
      }

      this.world.update(dt, this.elapsed, st.s, this.bike.group.position);
      if (this.started && this.world.getCurrentBiomeIndex) {
        const bIdx = this.world.getCurrentBiomeIndex(st.s);
        if (bIdx !== this.lastBiomeIdx) {
          this.lastBiomeIdx = bIdx;
          this.showToast(this.world.getBiomeName(bIdx));
        }
      }
    }

    updateOdometerDisplay() {
      const m = this.state.distanceTotal;
      const val = this.unit === 'km' ? m / 1000 : m / 1609.344;
      const str = val.toFixed(2);
      if (str !== this.lastOdoStr) {
        this.lastOdoStr = str;
        this.distValEl.textContent = str;
      }
    }

    loop(now) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) * 0.001));
      this.lastTime = now;
      this.elapsed += dt;

      this.updatePhysics(dt);
      this.updateOdometerDisplay();
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener('load', () => {
    new IronCruiseGame();
  });
})();
