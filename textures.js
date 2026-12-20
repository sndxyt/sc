/* Procedural CanvasTextures for Sandy Cruises (zero external image files) */
(function (global) {
  'use strict';

  function createAsphaltTexture() {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Rich weathered charcoal asphalt
    ctx.fillStyle = '#2c2a28';
    ctx.fillRect(0, 0, w, h);

    // Subtle paved dusty shoulders
    ctx.fillStyle = '#3b3530';
    ctx.fillRect(0, 0, 58, h);
    ctx.fillRect(w - 58, 0, 58, h);

    // Crisp shoulder rumble-strip indentations along edges
    ctx.fillStyle = 'rgba(20, 18, 16, 0.55)';
    for (let y = 0; y < h; y += 22) {
      ctx.fillRect(42, y, 12, 8);
      ctx.fillRect(w - 54, y, 12, 8);
    }

    // Fine mineral aggregate stone grain
    for (let i = 0; i < 30000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 30 + Math.floor(Math.random() * 52);
      const warm = Math.floor(Math.random() * 7);
      ctx.fillStyle = `rgba(${v + warm}, ${v + 2}, ${v}, ${0.26 + Math.random() * 0.28})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Longitudinal tire wear dark tracks
    const drawWear = (cx, width, alpha) => {
      const grad = ctx.createLinearGradient(cx - width / 2, 0, cx + width / 2, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, `rgba(12,10,9,${alpha})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - width / 2, 0, width, h);
    };
    drawWear(136, 52, 0.36);
    drawWear(188, 48, 0.28);
    drawWear(324, 48, 0.28);
    drawWear(376, 52, 0.36);

    // Subtle sealed tar cracks & patches
    ctx.strokeStyle = 'rgba(15,14,13,0.52)';
    ctx.lineWidth = 1.6;
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      let cx = 70 + Math.random() * (w - 140);
      let cy = Math.random() * h;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (Math.random() - 0.5) * 28;
        cy += 20 + Math.random() * 34;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Crisp weathered asphalt patch
    ctx.fillStyle = 'rgba(28,26,25,0.42)';
    ctx.fillRect(102, 180, 48, 66);
    ctx.fillRect(344, 380, 42, 54);

    // Reflective crisp shoulder white edge lines
    ctx.fillStyle = 'rgba(238, 232, 220, 0.92)';
    ctx.fillRect(58, 0, 9, h);
    ctx.fillRect(w - 67, 0, 9, h);

    // Classic warm highway yellow dashed center line
    ctx.fillStyle = 'rgba(238, 184, 70, 0.94)';
    const center = w / 2;
    ctx.fillRect(center - 10, 26, 7, 178);
    ctx.fillRect(center + 3, 26, 7, 178);
    ctx.fillRect(center - 10, 286, 7, 178);
    ctx.fillRect(center + 3, 286, 7, 178);

    // Slight asphalt weathering over lines
    for (let i = 0; i < 650; i++) {
      const y = Math.random() * h;
      ctx.fillStyle = 'rgba(44,42,40,0.34)';
      ctx.fillRect(58 + Math.random() * 9, y, 2, 2);
      ctx.fillRect(w - 67 + Math.random() * 9, y, 2, 2);
      ctx.fillRect(center - 10 + Math.random() * 20, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTankTexture() {
    const w = 512, h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#2a070c');
    grad.addColorStop(0.28, '#5f0f1a');
    grad.addColorStop(0.5, '#7c1624');
    grad.addColorStop(0.72, '#5f0f1a');
    grad.addColorStop(1, '#2a070c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = `rgba(255, 196, 175, ${Math.random() * 0.16})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    ctx.fillStyle = 'rgba(232, 186, 108, 0.85)';
    ctx.fillRect(w * 0.5 - 3, 0, 6, h);
    ctx.fillStyle = 'rgba(245, 224, 188, 0.78)';
    ctx.fillRect(w * 0.5 - 20, 0, 3, h);
    ctx.fillRect(w * 0.5 + 17, 0, 3, h);

    ctx.strokeStyle = 'rgba(232, 186, 108, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w * 0.14, 0); ctx.quadraticCurveTo(w * 0.22, h * 0.5, w * 0.14, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.86, 0); ctx.quadraticCurveTo(w * 0.78, h * 0.5, w * 0.86, h); ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createDirtTankTexture() {
    const w = 256, h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1246a8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(w * 0.2, 0, w * 0.12, h);
    ctx.fillRect(w * 0.68, 0, w * 0.12, h);
    ctx.fillStyle = '#091f4d';
    ctx.fillRect(w * 0.44, 0, w * 0.12, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSportTankTexture() {
    const w = 512, h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Deep glossy Honda Grand Prix Red metallic base
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#780b10');
    grad.addColorStop(0.18, '#b8141a');
    grad.addColorStop(0.5, '#e01e24');
    grad.addColorStop(0.82, '#b8141a');
    grad.addColorStop(1, '#780b10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle metallic pearl micro-flake
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(255, 220, 210, ${Math.random() * 0.10})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
    }

    // HRC Tricolor sculpted center band (pure planar top-down U=0..1 left-to-right)
    ctx.fillStyle = '#f4f6f9';
    ctx.fillRect(w * 0.39, 0, w * 0.22, h);

    // Crisp racing deep navy inner pinstripe flanking center
    ctx.fillStyle = '#0e2858';
    ctx.fillRect(w * 0.415, 0, w * 0.032, h);
    ctx.fillRect(w * 0.553, 0, w * 0.032, h);

    // Thin carbon/black spine accent running through the tank filler cap
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(w * 0.486, 0, w * 0.028, h);

    // Sweeping white side shoulder decals tapering toward the front
    ctx.fillStyle = 'rgba(244, 246, 249, 0.92)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.12); ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.10, h * 0.88);
    ctx.lineTo(0, h * 0.88); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.12); ctx.quadraticCurveTo(w * 0.82, h * 0.42, w * 0.90, h * 0.88);
    ctx.lineTo(w, h * 0.88); ctx.closePath(); ctx.fill();

    // Fine navy-blue swooshes along shoulder decal edges
    ctx.strokeStyle = '#0e2858';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, h * 0.12); ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.10, h * 0.88); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w, h * 0.12); ctx.quadraticCurveTo(w * 0.82, h * 0.42, w * 0.90, h * 0.88); ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createCarbonTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#252930';
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        if ((x + y) % 16 === 0) ctx.fillRect(x, y, 6, 4);
        else ctx.fillRect(x + 2, y + 4, 6, 4);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  }

  function createGripTexture() {
    const w = 128, h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181615';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = '#282423';
      ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = '#110f0e';
      ctx.fillRect(0, y + 4, w, 4);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  function createSpeedoTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    // Clean matte dark-gray / black classic dial
    const grad = ctx.createRadialGradient(c, c - 24, 18, c, c, c);
    grad.addColorStop(0, '#2b2d30');
    grad.addColorStop(0.68, '#17181a');
    grad.addColorStop(1, '#0a0b0c');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(c, c, c - 4, 0, Math.PI * 2); ctx.fill();

    // Outer & inner brushed brass hairline rings
    ctx.strokeStyle = 'rgba(205, 208, 214, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(c, c, c - 22, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(190, 194, 200, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c, c, c - 44, 0, Math.PI * 2); ctx.stroke();

    // Subtle amber-red warning arc above 135 km/h
    const startAng = Math.PI * 0.76;
    const endAng = Math.PI * 2.24;
    const maxVal = 160;
    const rStart = startAng + (135 / maxVal) * (endAng - startAng);
    ctx.strokeStyle = 'rgba(220, 74, 48, 0.75)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(c, c, c - 36, rStart, endAng); ctx.stroke();

    // Crisp major, mid & minor graduation ticks
    for (let v = 0; v <= maxVal; v += 2.5) {
      const a = startAng + (v / maxVal) * (endAng - startAng);
      const isMajor = v % 20 === 0;
      const isMid = v % 10 === 0;
      const rOut = c - 32;
      const rIn = isMajor ? c - 68 : (isMid ? c - 54 : c - 44);
      ctx.strokeStyle = v >= 140 ? 'rgba(238, 92, 62, 0.95)' : (isMajor ? '#fff4e0' : 'rgba(255, 232, 196, 0.48)');
      ctx.lineWidth = isMajor ? 5 : (isMid ? 3 : 1.5);
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * rIn, c + Math.sin(a) * rIn);
      ctx.lineTo(c + Math.cos(a) * rOut, c + Math.sin(a) * rOut);
      ctx.stroke();

      if (isMajor) {
        const rTxt = c - 102;
        ctx.fillStyle = v >= 140 ? '#ff7c5e' : '#fff4de';
        ctx.font = '700 32px ui-monospace, Menlo, Consolas, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(v), c + Math.cos(a) * rTxt, c + Math.sin(a) * rTxt);
      }
    }

    // Classic engraved dial typography
    ctx.fillStyle = 'rgba(220, 224, 230, 0.88)';
    ctx.font = '600 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('IRON 500', c, c - 46);

    ctx.fillStyle = 'rgba(255, 240, 212, 0.76)';
    ctx.font = '600 20px Inter, sans-serif';
    ctx.fillText('KM/H', c, c + 102);

    // Subtle analog odometer window box
    ctx.fillStyle = '#090807';
    ctx.fillRect(c - 54, c + 46, 108, 28);
    ctx.strokeStyle = 'rgba(180, 184, 190, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(c - 54, c + 46, 108, 28);
    ctx.fillStyle = 'rgba(255, 242, 216, 0.78)';
    ctx.font = '500 18px ui-monospace, Menlo, monospace';
    ctx.fillText('00500', c, c + 66);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTachTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    const grad = ctx.createRadialGradient(c, c - 18, 22, c, c, c);
    grad.addColorStop(0, '#1e2128');
    grad.addColorStop(0.72, '#0f1116');
    grad.addColorStop(1, '#060709');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(c, c, c - 4, 0, Math.PI * 2); ctx.fill();

    // Subtle hairline ring
    ctx.strokeStyle = 'rgba(210, 216, 226, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c, c, c - 20, 0, Math.PI * 2); ctx.stroke();

    const startAng = Math.PI * 0.78;
    const endAng = Math.PI * 2.22;
    const maxK = 16;

    // Crimson redline arc band (13k - 16k RPM)
    const redStart = startAng + (13 / maxK) * (endAng - startAng);
    ctx.strokeStyle = 'rgba(232, 42, 34, 0.9)';
    ctx.lineWidth = 18;
    ctx.beginPath(); ctx.arc(c, c, c - 42, redStart, endAng); ctx.stroke();

    // High-contrast graduation ticks
    for (let k = 0; k <= maxK; k += 0.5) {
      const a = startAng + (k / maxK) * (endAng - startAng);
      const isMajor = Math.abs(k - Math.round(k)) < 0.01;
      const isRed = k >= 13;
      const rOut = c - 30;
      const rIn = isMajor ? c - 68 : c - 50;
      ctx.strokeStyle = isRed ? '#ff4d42' : (isMajor ? '#ffffff' : 'rgba(220,226,236,0.45)');
      ctx.lineWidth = isMajor ? 6 : 2.5;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * rIn, c + Math.sin(a) * rIn);
      ctx.lineTo(c + Math.cos(a) * rOut, c + Math.sin(a) * rOut);
      ctx.stroke();

      if (isMajor && k % 2 === 0) {
        const rTxt = c - 102;
        ctx.fillStyle = isRed ? '#ff645a' : '#f2f5fa';
        ctx.font = '700 34px ui-monospace, Menlo, Consolas, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(k), c + Math.cos(a) * rTxt, c + Math.sin(a) * rTxt);
      }
    }

    ctx.fillStyle = 'rgba(228, 232, 240, 0.9)';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPEED 600RR', c, c - 52);

    ctx.fillStyle = 'rgba(255, 86, 74, 0.92)';
    ctx.font = '600 18px Inter, sans-serif';
    ctx.fillText('x1000 r/min', c, c + 104);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createChevronTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eab326';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#181410';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 122, 122);
    ctx.fillStyle = '#181410';
    ctx.beginPath();
    ctx.moveTo(28, 16); ctx.lineTo(66, 16); ctx.lineTo(104, 64);
    ctx.lineTo(66, 112); ctx.lineTo(28, 112); ctx.lineTo(66, 64);
    ctx.closePath(); ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createGlowTexture(innerColor, midColor) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, innerColor || 'rgba(255, 240, 200, 1)');
    g.addColorStop(0.32, midColor || 'rgba(255, 180, 95, 0.5)');
    g.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTireTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#161514';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#0a0909';
    ctx.lineWidth = 4;
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 64); ctx.lineTo(x + 14, 16);
      ctx.moveTo(x, 64); ctx.lineTo(x + 14, 112);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
  }


  function createLeatherTexture(baseHex, grainDarkHex, grainLightHex) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Full-grain organic leather pebble stippling
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 2.2;
      ctx.fillStyle = Math.random() > 0.48 ? grainDarkHex : grainLightHex;
      ctx.fillRect(x, y, r, r);
    }

    // Fine stitched seam lines
    ctx.strokeStyle = 'rgba(180, 145, 98, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(0, 48); ctx.lineTo(size, 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 180); ctx.lineTo(size, 180); ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createJacketTexture(baseHex) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle heavy twill/cordura weave texture
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 6) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    for (let i = 0; i < size; i += 8) {
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
    // Slight crease wear shading
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  global.IronTextures = {
    createAsphaltTexture,
    createTankTexture,
    createSportTankTexture,
    createCarbonTexture,
    createGripTexture,
    createSpeedoTexture,
    createTachTexture,
    createChevronTexture,
    createGlowTexture,
    createTireTexture,
    createLeatherTexture,
    createJacketTexture
  };
})(window);
