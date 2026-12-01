/* Artificial We — delegation field.
   H  = a person: a principal. The tile a principal stands on is a solid H in their colour.
   A  = an agent. Big A's are direct delegates; smaller A's are sub-agents, one level of
        sub-delegation per split. Each A wears its principal's colour, paler further out.
   Hero: a quadtree mosaic of agent tiles that keeps merging and splitting as mandate
   shapes morph. Where two mandates overlap, the A's flash between the two colours.
   Hover: the tile under your cursor is your own H. Click: leave it there.
   Bands: two ribbons of agents pass through each other. Each wave of a ribbon follows
   one H riding its crest and wears that person's colour; where the ribbons cross, the
   agents flash between the two colours. */
(function () {
  "use strict";

  const css = getComputedStyle(document.documentElement);
  const C = {
    human: css.getPropertyValue("--human").trim() || "#e8432a",
    agent: css.getPropertyValue("--agent").trim() || "#2b3bf0",
    we: css.getPropertyValue("--ink").trim() || "#12142e",
    faint: css.getPropertyValue("--dot").trim() || "#cdd0dd",
  };
  const FONT = '"Archivo", "Arial Narrow", Arial, sans-serif';
  // Wide, heavy display faces. The field's letters drift from one to the next.
  const FACES = [
    { family: "Anybody", weight: 900, stretch: "extra-expanded" },
    { family: "Alfa Slab One", weight: 400 },
    { family: "Unbounded", weight: 900 },
    { family: "Dela Gothic One", weight: 400 },
    { family: "Bowlby One", weight: 400 },
  ];
  // One palette for the whole site: the Progress Pride rainbow (red, orange, gold, green,
  // blue, violet) plus the trans flag's pink and light blue, each deepened a little so
  // letters stay legible on the pale page. The first three are the seeded principals.
  const PALETTE = ["#e5383b", "#2b6ff3", "#1fa35c", "#f7931e", "#7b3fe4", "#eeb000", "#ef5fa0", "#2aaee0"];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const TAU = Math.PI * 2;

  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  function setFont(g, size, weight) {
    g.font = `${weight || 800} ${size}px ${FONT}`;
    if ("fontStretch" in g) g.fontStretch = "condensed";
  }

  // Pre-render a glyph once at full cell size; tiles draw scaled copies of it.
  function glyph(text, color, w, h, weight) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR);
    const g = c.getContext("2d");
    g.scale(DPR, DPR);
    g.fillStyle = color;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    let size = h * 1.3;
    setFont(g, size, weight);
    let m = g.measureText(text);
    size *= Math.min(1, (w * 0.96) / m.width);
    setFont(g, size, weight);
    m = g.measureText(text);
    const asc = m.actualBoundingBoxAscent || size * 0.72;
    g.translate(w / 2, h * 0.5 + asc / 2);
    g.fillText(text, 0, 0);
    return c;
  }

  function pill(g, x, y, w, h) {
    const r = h / 2;
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function sizeCanvas(canvas) {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * DPR);
    canvas.height = Math.round(r.height * DPR);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return { ctx, W: r.width, H: r.height };
  }

  function onVisible(el, cb) {
    if (!("IntersectionObserver" in window)) return cb(true);
    new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting))).observe(el);
  }

  // Draw a centered tile at scale s (0..1) of the cell.
  function tile(ctx, img, cx, cy, w, h, s) {
    const tw = w * s, th = h * s;
    ctx.drawImage(img, cx - tw / 2, cy - th / 2, tw, th);
  }

  /* ---------------- Hero ----------------
     A quadtree of agent tiles, in the manner of a mosaic that keeps re-dividing.
     Each principal is a solid H tile in their own colour. Near it, agents are large:
     direct delegates with broad authority. Further out, tiles split into smaller and
     paler A's: sub-delegation. Where two mandates overlap, the A's flash between the
     two colours. Hover: the tile under the cursor is your H. Click: leave it there. */
  function fillGlyph(text, color, w, h, face) {
    // Stretch a glyph to fill its whole tile (wide, squat letters), with a small gap.
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR);
    const g = c.getContext("2d");
    g.scale(DPR, DPR);
    if (face) { g.font = `${face.weight} 100px "${face.family}", ${FONT}`; if ("fontStretch" in g) g.fontStretch = face.stretch || "normal"; }
    else setFont(g, 100, 900);
    const m = g.measureText(text);
    const asc = m.actualBoundingBoxAscent || 72, desc = m.actualBoundingBoxDescent || 0;
    const gw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || m.width;
    const pad = 0.08;
    g.translate(w * pad / 2, h * pad / 2);
    g.scale((w * (1 - pad)) / gw, (h * (1 - pad)) / (asc + desc));
    g.fillStyle = color;
    g.textBaseline = "alphabetic";
    g.fillText(text, m.actualBoundingBoxLeft || 0, asc);
    return c;
  }

  function hero(canvas) {
    let ctx, W, H, BW, BH, R, G, glyphs = {}, running = false, raf = 0;
    const t0 = performance.now();
    const pointer = { x: 0, y: 0, w: 0, target: 0, hue: 0, downAt: 0, reach: 1, k: 3, ph: 0 };

    // One colour per principal, taken from the shared palette.
    const HUES = [3, 4, 5, 6, 7];
    let hueAt = 0;
    const nextHue = () => HUES[hueAt++ % HUES.length];
    pointer.hue = nextHue();
    const people = [
      { cx: 0.56, cy: 0.30, ax: 0.10, ay: 0.12, fx: 0.031, fy: 0.043, p: 0.0, hue: 0 },
      { cx: 0.82, cy: 0.30, ax: 0.10, ay: 0.12, fx: 0.039, fy: 0.027, p: 2.1, hue: 1 },
      { cx: 0.76, cy: 0.62, ax: 0.10, ay: 0.08, fx: 0.023, fy: 0.035, p: 4.2, hue: 2 },
    ];
    let planted = [];   // principals the visitor has left in the field

    const colour = (h) => PALETTE[h];
    const glyphA = (h, k) => glyphs[h + "a" + k] || (glyphs[h + "a" + k] = fillGlyph("A", colour(h), BW, BH, FACES[k]));
    const glyphH = (k) => glyphs["h" + k] || (glyphs["h" + k] = fillGlyph("H", "#ffffff", BW, BH, FACES[k]));
    // Which face a tile wears: quick, small waves of type keep crossing the field.
    const faceAt = (x, y, t) => {
      const v = Math.sin(x * 0.011 + t * 1.3) + Math.sin(y * 0.017 - t * 1.0) + Math.sin((x - y) * 0.007 + t * 0.7);
      return Math.floor(((v + 3) / 6) * FACES.length * 2.999) % FACES.length;
    };

    function layout() {
      ({ ctx, W, H } = sizeCanvas(canvas));
      const narrow = W < 700;
      BW = narrow ? 56 : 88;          // largest tile
      BH = narrow ? 38 : 58;
      R = Math.min(W, H) * (narrow ? 0.42 : 0.4);
      glyphs = {};
    }

    function presence(t, period, offset) {
      const ph = (t / period + offset) % 1;
      return smooth(0, 0.05, ph) * (1 - smooth(0.84, 0.89, ph));
    }

    function principals(t) {
      const P = people.map((p, n) => ({
        x: W * (p.cx + p.ax * Math.sin(t * p.fx * TAU + p.p)),
        y: H * (p.cy + p.ay * Math.sin(t * p.fy * TAU + p.p * 1.7)),
        r: R * (1 + 0.12 * Math.sin(t * 0.37 + n * 2.3)),
        // People come and go: each leaves for a few seconds now and then, and their
        // agents disperse until they return. The three keep different rhythms.
        w: presence(t, 41 + n * 9, 0.1 + n * 0.27), hue: p.hue,
        // Each mandate's shape morphs but stays convex: near 1 a diamond, 2 a circle,
        // above 2 towards a rounded square.
        norm: 2.3 + 1.1 * Math.sin(t * 0.22 + n * 2.1),
        rot: 0.4 * Math.sin(t * 0.13 + n),
      }));
      // People you leave behind keep wandering too: what a principal wants keeps changing.
      planted.forEach((q) => P.push({
        x: q.x + W * 0.07 * Math.sin(t * 0.21 + q.ph), y: q.y + H * 0.08 * Math.sin(t * 0.17 + q.ph * 1.7),
        r: R * 0.6 * q.reach * (1 + 0.12 * Math.sin(t * 0.4 + q.ph)), w: q.w, hue: q.hue,
        norm: 2.3 + 1.1 * Math.sin(t * 0.22 + q.ph), rot: 0.4 * Math.sin(t * 0.13 + q.ph),
        amp: q.amp, k: q.k, ph: q.lobe + t * 0.25,
      }));
      // The longer you hold, the less round your reach becomes: lobes push outwards.
      if (pointer.w > 0.01) P.push({ x: pointer.x, y: pointer.y, r: R * 0.6 * pointer.reach, w: pointer.w, hue: pointer.hue, norm: 2, rot: 0, you: true,
        amp: 0.24 * Math.min(1, (pointer.reach - 1) / 1.2), k: pointer.k, ph: pointer.ph + t * 0.5 });
      return P;
    }

    // Mandate strength at a point: whose delegation reaches here, and how strongly.
    function sample(x, y, P, t) {
      // No warp: every mandate keeps a convex outline.
      const wx = x, wy = y;
      let best = 0, second = 0, own = -1, rival = -1;
      for (let n = 0; n < P.length; n++) {
        const p = P[n];
        let dx = wx - p.x, dy = wy - p.y;
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        const rx = Math.abs(dx * c - dy * s), ry = Math.abs(dx * s + dy * c);
        const d = Math.pow(Math.pow(rx, p.norm) + Math.pow(ry * 1.25, p.norm), 1 / p.norm);
        let reach = p.r;
        if (p.amp) {
          const a = Math.atan2(dy, dx);
          reach *= 1 + p.amp * Math.sin(p.k * a + p.ph) + 0.5 * p.amp * Math.sin((p.k + 2) * a - p.ph * 1.3);
        }
        const m = p.w * Math.max(0, 1 - d / reach);
        if (m > best) { second = best; rival = own; best = m; own = n; }
        else if (m > second) { second = m; rival = n; }
      }
      return { f: best, g: second, own, rival, overlap: second > 0.18 };
    }

    // Level 0 = one big tile; each level splits a tile into four.
    function levelFor(f) {
      if (f > 0.72) return 0;
      if (f > 0.48) return 1;
      if (f > 0.26) return 2;
      if (f > 0.08) return 3;
      return 4;
    }

    function cell(x, y, w, h, lvl, P, t, dots) {
      const smp = sample(x + w / 2, y + h / 2, P, t);
      const want = levelFor(smp.f);
      if (want > lvl && lvl < 3) {
        const hw = w / 2, hh = h / 2;
        cell(x, y, hw, hh, lvl + 1, P, t, dots);
        cell(x + hw, y, hw, hh, lvl + 1, P, t, dots);
        cell(x, y + hh, hw, hh, lvl + 1, P, t, dots);
        cell(x + hw, y + hh, hw, hh, lvl + 1, P, t, dots);
        return;
      }
      if (want === 4) {
        // Agents nobody has delegated to: a faint speck.
        dots.rect(x + w / 2 - 1.2, y + h / 2 - 1.2, 2.4, 2.4);
        return;
      }
      if (smp.overlap) {
        // Two mandates claim this agent: it flashes between their colours.
        // Only the colour changes; each stays as pale as its own mandate is here.
        const flip = Math.sin(t * 11 + x * 0.071 + y * 0.113) > 0;
        ctx.globalAlpha = 0.22 + 0.78 * smooth(0.05, 0.6, flip ? smp.f : smp.g);
        ctx.drawImage(glyphA(P[flip ? smp.own : smp.rival].hue, faceAt(x, y, t)), x, y, w, h);
        return;
      }
      // An agent wears its principal's colour, paler the further the mandate has travelled.
      ctx.globalAlpha = 0.22 + 0.78 * smooth(0.05, 0.6, smp.f);
      ctx.drawImage(glyphA(P[smp.own].hue, faceAt(x, y, t)), x, y, w, h);
    }

    function frame(now) {
      const t = reduceMotion ? 5 : (now - t0) / 1000;
      pointer.w += (pointer.target - pointer.w) * 0.12;
      // Holding the pointer down widens your mandate: up to 2.6 times over two seconds.
      pointer.reach = pointer.downAt ? 1 + Math.min(1.6, ((now - pointer.downAt) / 1000) * 0.8) : 1 + (pointer.reach - 1) * 0.85;
      // An H you leave behind stays for a while, then leaves like anyone else.
      planted.forEach((q) => { if (now - q.born > 25000) q.target = 0; q.w += (q.target - q.w) * (q.target ? 0.1 : 0.03); });
      planted = planted.filter((q) => q.target > 0 || q.w > 0.02);
      const P = principals(t);
      ctx.clearRect(0, 0, W, H);

      const dots = new Path2D();
      const cols = Math.ceil(W / BW), rows = Math.ceil(H / BH);
      const ox = (W - cols * BW) / 2, oy = (H - rows * BH) / 2;
      // The tile each principal stands on is its H: a solid block in its colour.
      const seats = new Map();
      P.forEach((p) => {
        const key = Math.floor((p.x - ox) / BW) + "," + Math.floor((p.y - oy) / BH);
        if (p.w > 0.3 && !seats.has(key)) seats.set(key, p);
      });
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          if (!seats.has(i + "," + j)) cell(ox + i * BW, oy + j * BH, BW, BH, 0, P, t, dots);
      ctx.globalAlpha = 1;
      ctx.fillStyle = C.faint;
      ctx.fill(dots);

      seats.forEach((p, key) => {
        const [i, j] = key.split(",").map(Number);
        const x = ox + i * BW, y = oy + j * BH;
        ctx.globalAlpha = Math.min(1, p.w * 1.2);
        ctx.fillStyle = colour(p.hue);
        ctx.fillRect(x + 2, y + 2, BW - 4, BH - 4);
        ctx.drawImage(glyphH(faceAt(x, y, t)), x + BW * 0.14, y + BH * 0.12, BW * 0.72, BH * 0.76);
      });
      ctx.globalAlpha = 1;

      if (running && !reduceMotion) raf = requestAnimationFrame(frame);
    }

    const start = () => { if (!running) { running = true; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    canvas.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.target = 1;
      if (reduceMotion) { pointer.w = 1; frame(performance.now()); }
    });
    canvas.addEventListener("pointerleave", () => {
      pointer.target = 0;
      if (reduceMotion) { pointer.w = 0; frame(performance.now()); }
    });
    // Press and hold: the longer you hold, the further your H's influence reaches.
    // Release: your H stays where it is, with that reach. Up to three stay; then the
    // oldest leaves.
    canvas.addEventListener("pointerdown", (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.target = 1;
      pointer.downAt = performance.now();
      pointer.k = 3 + Math.floor(Math.random() * 3); pointer.ph = Math.random() * TAU;
    });
    const release = (e, keep) => {
      if (!pointer.downAt) return;
      const now = performance.now();
      const reach = 1 + Math.min(1.6, ((now - pointer.downAt) / 1000) * 0.8);
      pointer.downAt = 0;
      if (!keep) return;
      const r = canvas.getBoundingClientRect();
      const ph = Math.random() * TAU, t = (now - t0) / 1000;
      // Start the wander from here, so the H does not jump when it is left behind.
      planted.push({ x: e.clientX - r.left - W * 0.07 * Math.sin(t * 0.21 + ph), y: e.clientY - r.top - H * 0.08 * Math.sin(t * 0.17 + ph * 1.7),
        ph, reach, born: now, w: Math.max(pointer.w, 0.5), target: 1, hue: pointer.hue,
        amp: 0.24 * Math.min(1, (reach - 1) / 1.2), k: pointer.k, lobe: pointer.ph + t * 0.5 - t * 0.25 });
      const staying = planted.filter((q) => q.target > 0);
      if (staying.length > 3) staying[0].target = 0;
      pointer.hue = nextHue(); pointer.w = 0; pointer.reach = 1;
      if (reduceMotion) { planted.forEach((q) => { q.w = q.target; }); frame(performance.now()); }
    };
    canvas.addEventListener("pointerup", (e) => release(e, true));
    canvas.addEventListener("pointercancel", (e) => release(e, false));   // a scroll gesture, not a press

    layout();
    if (reduceMotion) frame(0);
    onVisible(canvas, (v) => (v ? start() : stop()));
    return { relayout() { layout(); if (!running || reduceMotion) frame(performance.now()); } };
  }

  /* ---------------- Bands: a wave of H and a wave of A ---------------- */
  function band(canvas, index) {
    let ctx, W, H, cw, ch, G, running = false, raf = 0;
    const t0 = performance.now();
    const base = (index || 0) * 3;
    const pick = (k, stride) => PALETTE[(((k * stride + base) % PALETTE.length) + PALETTE.length) % PALETTE.length];

    function layout() {
      ({ ctx, W, H } = sizeCanvas(canvas));
      cw = W < 700 ? 14 : 17;
      ch = W < 700 ? 15 : 18;
      G = {};
    }
    const tileFor = (text, col, k) => G[text + col + k] || (G[text + col + k] = fillGlyph(text, col, cw, ch, FACES[k]));
    const faceAt = (x, y, t) => {
      const v = Math.sin(x * 0.011 + t * 1.3) + Math.sin(y * 0.05 - t * 1.0) + Math.sin(x * 0.007 + t * 0.7);
      return Math.floor(((v + 3) / 6) * FACES.length * 2.999) % FACES.length;
    };
    // The two ribbons, as phases: one drifts right, the other left.
    const phaseH = (u, v, t) => u * 9 - t * 0.9 + Math.sin(v * 3 + t * 0.3) * 1.2;
    const phaseA = (u, v, t) => u * 7 + t * 1.2 - v * 4 + 2;
    const crest = (ph) => Math.round((ph - Math.PI / 2) / TAU);   // which wave of the ribbon

    function frame(now) {
      // Unhurried: the ribbons drift at well under half the hero's pace.
      const t = reduceMotion ? 6 : ((now - t0) / 1000) * 0.4;
      ctx.clearRect(0, 0, W, H);
      const cols = Math.ceil(W / cw) + 1, rows = Math.ceil(H / ch);
      const offY = (H - rows * ch) / 2 + ch / 2;
      const faint = new Path2D();
      for (let j = 0; j < rows; j++) {
        const y = offY + j * ch;
        const v = y / H;
        for (let i = 0; i < cols; i++) {
          const x = i * cw + (j % 2 ? cw / 2 : 0);
          const u = x / W;
          const pH = phaseH(u, v, t), pA = phaseA(u, v, t);
          const h = smooth(0.45, 1, 0.5 + 0.5 * Math.sin(pH));
          const a = smooth(0.45, 1, 0.5 + 0.5 * Math.sin(pA));
          if (h < 0.05 && a < 0.05) { faint.moveTo(x + 1.2, y); faint.arc(x, y, 1.2, 0, TAU); continue; }
          // Each wave of a ribbon follows one person and wears their colour.
          const colH = pick(crest(pH), 2), colA = pick(crest(pA), 3) ;
          const k = faceAt(x, y, t);
          let col = h >= a ? colH : colA;
          if (h > 0.35 && a > 0.35) {
            // Two people's agents cross: they flash between the two colours.
            // Only the colour changes; the agent keeps its own ribbon's strength.
            let m = Math.max(h, a);
            if (Math.sin(t * 7 + x * 0.071 + y * 0.113) > 0) { col = h >= a ? colA : colH; m = Math.min(h, a); }
            ctx.globalAlpha = 0.3 + 0.7 * m;
            tile(ctx, tileFor("A", col, k), x, y, cw, ch, 0.2 + 0.75 * m);
          } else {
            const m = Math.max(h, a);
            ctx.globalAlpha = 0.3 + 0.7 * m;
            tile(ctx, tileFor("A", col, k), x, y, cw, ch, 0.2 + 0.75 * m);
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = C.faint;
      ctx.fill(faint);

      // One H rides the crest of each wave, leading its agents: a solid block in its colour.
      const seat = (u, v, col) => {
        if (u < -0.05 || u > 1.05) return;
        const j = Math.round((v * H - offY) / ch), y = offY + j * ch;
        const x = Math.round((u * W - (j % 2 ? cw / 2 : 0)) / cw) * cw + (j % 2 ? cw / 2 : 0);
        const w = cw, hh = ch;                     // the same size as an agent
        ctx.fillStyle = col;
        ctx.fillRect(x - w / 2, y - hh / 2, w, hh);
        ctx.drawImage(tileFor("H", "#ffffff", faceAt(x, y, t)), x - w * 0.4, y - hh * 0.4, w * 0.8, hh * 0.8);
      };
      for (let k = -3; k <= 6; k++) {
        // Follow the waves currently on screen: one ribbon's crests count down, the other's up.
        const kh = k - Math.floor(t * 0.9 / TAU), ka = k + Math.floor(t * 1.2 / TAU);
        const vh = 0.5 + 0.18 * Math.sin(kh * 2.3), va = 0.5 + 0.18 * Math.sin(ka * 1.7 + 1);
        seat((Math.PI / 2 + TAU * kh + t * 0.9 - Math.sin(vh * 3 + t * 0.3) * 1.2) / 9, vh, pick(kh, 2));
        seat((Math.PI / 2 + TAU * ka - t * 1.2 + va * 4 - 2) / 7, va, pick(ka, 3));
      }
      if (running && !reduceMotion) raf = requestAnimationFrame(frame);
    }

    const start = () => { if (!running) { running = true; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    layout();
    if (reduceMotion) frame(0);
    onVisible(canvas, (v) => (v ? start() : stop()));
    return { relayout() { layout(); if (!running || reduceMotion) frame(performance.now()); } };
  }

  function init() {
    const all = [];
    const h = document.getElementById("field");
    if (h) all.push(hero(h));
    document.querySelectorAll("canvas.band").forEach((c, i) => all.push(band(c, i)));
    let to;
    window.addEventListener("resize", () => { clearTimeout(to); to = setTimeout(() => all.forEach((i) => i.relayout()), 150); });
  }

  const ready = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('800 condensed 20px "Archivo"'), document.fonts.ready]
        .concat(FACES.map((f) => document.fonts.load(`${f.weight} 20px "${f.family}"`, "AH")))).catch(() => {})
    : Promise.resolve();
  ready.then(init);
})();
