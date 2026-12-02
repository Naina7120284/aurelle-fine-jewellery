// Aurelle intros - cinematic jewellery "reels": timeline-driven motion built from still photos.
// Each reel is a list of tracks; every element gets ONE track spanning its whole life, so tracks never fight.
// Playback is scrubbable (Web Animations API, driven by our own clock), loops while visible,
// pauses off-screen, and shows a still end frame for visitors who prefer reduced motion.
/* global document, window, requestAnimationFrame, IntersectionObserver, matchMedia */
export function mountMotionFilms(container) {
  const EASE = {
    out: 'cubic-bezier(.22,.8,.25,1)',
    inOut: 'cubic-bezier(.65,0,.35,1)',
    lux: 'cubic-bezier(.6,.05,.25,1)',
    lin: 'linear',
  };

  // ---------- Decorative generators ----------
  /** Feathery pampas plume (drawn as SVG, blurred by CSS to read as foreground bokeh). */
  function pampasSvg(seed = 1) {
    let r = seed * 9301;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    let strands = '';
    for (let i = 0; i < 70; i++) {
      const t = i / 70;
      const x = 20 + t * 150, y = 190 - Math.sin(t * Math.PI * 0.9) * 120 - t * 30;
      const len = 26 + rnd() * 34 * Math.sin(t * Math.PI + 0.3);
      const ang = -60 - rnd() * 50;
      const x2 = x + Math.cos(ang * Math.PI / 180) * len, y2 = y + Math.sin(ang * Math.PI / 180) * len;
      strands += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${((x + x2) / 2 + 6).toFixed(1)} ${((y + y2) / 2).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" />`;
    }
    return `<svg viewBox="0 0 220 220" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" opacity=".9">
      <path d="M10 215 Q90 140 175 40" stroke-width="2.4"/>${strands}</g></svg>`;
  }

  /** Repeating gold line-art diamond pattern for the end card. */
  function patternSvg() {
    return `<svg aria-hidden="true" width="100%" height="100%"><defs><pattern id="dpat" width="120" height="120" patternUnits="userSpaceOnUse">
      <g fill="none" stroke="currentColor" stroke-width="1">
        <path d="M60 14 L92 42 L60 106 L28 42 Z"/><path d="M28 42 H92 M44 42 L60 106 L76 42 M44 42 L52 26 L60 42 L68 26 L76 42"/>
        <path d="M0 0 L14 0 M120 120 L106 120" opacity=".5"/>
      </g></pattern></defs><rect width="200%" height="200%" fill="url(#dpat)"/></svg>`;
  }

  // ---------- Reel engine ----------
  class Reel {
    constructor(root, spec) {
      this.root = root;
      this.duration = spec.duration;
      this.t = 0;
      this.playing = false;
      this.visible = false;
      this.tracks = [];
      for (const [sel, start, end, frames, easing = EASE.inOut] of spec.tracks) {
        const els = root.querySelectorAll(sel);
        if (!els.length) console.warn('[reel] no element for', sel);
        els.forEach((el) => {
          const a = el.animate(frames, { duration: (end - start) * 1000, fill: 'both', easing });
          a.pause();
          this.tracks.push({ a, start, end });
        });
      }
      this.bar = root.parentElement.querySelector('.reel-progress span');
      this.seek(0);
    }

    seek(t) {
      this.t = t;
      for (const { a, start, end } of this.tracks) {
        a.currentTime = Math.min(Math.max(t - start, 0), end - start) * 1000;
      }
      if (this.bar) this.bar.style.transform = `scaleX(${t / this.duration})`;
    }

    tick(dt) {
      if (!this.playing) return;
      let t = this.t + dt;
      if (t >= this.duration) t = 0; // loop
      this.seek(t);
    }

    setPlaying(p) {
      this.playing = p;
      this.root.classList.toggle('is-paused', !p);
    }

    showFinalFrame() {
      this.seek(this.duration * (this.root.dataset.still ? +this.root.dataset.still : 0.9));
      this.setPlaying(false);
    }
  }

  // ---------- Reel definitions ----------
  // Times in seconds. Keyframes use `offset` (0..1) within each track's [start, end].
  const SPECS = {
    // Inspired by: box opening → soft focus wrist shots with drifting pampas → close detail → end card.
    bracelet: {
      duration: 11,
      tracks: [
        // Shot 1 — the box opens, the camera dives into the tray.
        ['.b1', 0, 3.7, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.86 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.b1 .box-cam', 0, 3.7, [
          { transform: 'translateY(4%) scale(.88)', offset: 0 },
          { transform: 'translateY(0) scale(1)', offset: 0.6 },
          { transform: 'translateY(-14%) scale(3.1)', offset: 1 },
        ], EASE.inOut],
        ['.b1 .lid', 0.5, 2.3, [
          { transform: 'rotateX(0deg)', offset: 0 },
          { transform: 'rotateX(8deg)', offset: 0.12 },
          { transform: 'rotateX(112deg)', offset: 0.82 },
          { transform: 'rotateX(106deg)', offset: 1 },
        ], EASE.lux],
        ['.b1 .tray-glow', 0.9, 2.6, [{ opacity: 0 }, { opacity: 1 }], EASE.out],
        ['.b1 .g1', 1.9, 2.9, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(90deg)' }], EASE.out],
        ['.b1 .g2', 2.2, 3.1, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(.8) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(90deg)' }], EASE.out],

        // Shot 2 — full bracelet, focus pull, copy.
        ['.b2', 3.15, 6.4, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.17 }, { opacity: 1, offset: 0.85 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.b2 .ph img', 3.15, 6.4, [
          { transform: 'scale(1.32)', filter: 'blur(10px)', offset: 0 },
          { transform: 'scale(1.16)', filter: 'blur(0px)', offset: 0.32 },
          { transform: 'scale(1.06)', filter: 'blur(0px)', offset: 1 },
        ], EASE.out],
        ['.b2 .copy', 3.7, 6.4, [
          { opacity: 0, transform: 'translateY(18px)', offset: 0 },
          { opacity: 1, transform: 'translateY(0)', offset: 0.3 },
          { opacity: 1, transform: 'translateY(0)', offset: 0.85 },
          { opacity: 0, transform: 'translateY(-10px)', offset: 1 },
        ], EASE.out],
        ['.b2 .g3', 4.6, 5.5, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(45deg)', offset: 0.45 }, { opacity: 0, transform: 'scale(.3) rotate(90deg)' }], EASE.out],

        // Pampas bokeh drifting across shots 2-3 (foreground, out of focus).
        ['.pampas.p1', 2.9, 8.6, [{ opacity: 0, transform: 'translate(30%, 8%) rotate(-8deg)' }, { opacity: 0.85, offset: 0.12 }, { opacity: 0.85, offset: 0.85 }, { opacity: 0, transform: 'translate(-55%, -4%) rotate(4deg)' }], EASE.lin],
        ['.pampas.p2', 3.4, 8.6, [{ opacity: 0, transform: 'translate(20%, 0) rotate(12deg) scaleX(-1)' }, { opacity: 0.7, offset: 0.15 }, { opacity: 0.7, offset: 0.85 }, { opacity: 0, transform: 'translate(-40%, 6%) rotate(2deg) scaleX(-1)' }], EASE.lin],

        // Shot 3 — macro detail, slow lateral pan + light sweep.
        ['.b3', 6.1, 8.9, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.86 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.b3 .ph.a img', 6.1, 8.9, [{ transform: 'scale(1.35) translateX(5%)' }, { transform: 'scale(1.2) translateX(-5%)' }], EASE.lin],
        ['.b3 .ph.b img', 6.1, 8.9, [{ transform: 'scale(1.6) translate(-6%, 4%)', filter: 'blur(6px)' }, { transform: 'scale(1.45) translate(4%, 2%)', filter: 'blur(0px)', offset: 0.35 }, { transform: 'scale(1.4) translate(6%, 2%)', filter: 'blur(0px)' }], EASE.out],
        ['.b3 .ph.b', 6.1, 8.9, [{ transform: 'translateY(14%)', offset: 0 }, { transform: 'translateY(0)', offset: 0.3 }, { transform: 'translateY(-2%)', offset: 1 }], EASE.out],
        ['.b3 .sweep', 6.6, 8.2, [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(230%) skewX(-18deg)' }], EASE.inOut],

        // Shot 4 — end card.
        ['.b4', 8.6, 11, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.b4 .arch img', 8.6, 11, [{ transform: 'scale(1.18)', filter: 'blur(6px)' }, { transform: 'scale(1)', filter: 'blur(0px)', offset: 0.35 }, { transform: 'scale(1.03)' }], EASE.out],
        ['.b4 .t1', 9.0, 11, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)', offset: 0.3 }, { opacity: 1 }], EASE.out],
        ['.b4 .t2', 9.3, 11, [{ opacity: 0, letterSpacing: '.5em' }, { opacity: 1, letterSpacing: '.28em', offset: 0.35 }, { opacity: 1, letterSpacing: '.28em' }], EASE.out],
        ['.b4 .g4', 9.6, 10.6, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(90deg)' }], EASE.out],
      ],
    },

    // Inspired by: hands posing → rotated cuts, diptychs and focus pulls → macro on the stone → patterned title card.
    ring: {
      duration: 11,
      tracks: [
        // Shot 1 — the hand, slow push-in.
        ['.r1', 0, 2.75, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.r1 img', 0, 2.75, [{ transform: 'scale(1.04) rotate(-1.2deg)' }, { transform: 'scale(1.2) rotate(0deg)' }], EASE.lin],
        ['.r1 .flare', 0, 2.75, [{ opacity: 0, transform: 'translateX(-20%)' }, { opacity: 0.85, offset: 0.5 }, { opacity: 0.2, transform: 'translateX(25%)' }], EASE.inOut],
        ['.r1 .cap', 0.4, 2.75, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)', offset: 0.3 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], EASE.out],

        // Shot 2 — rotated entrance with focus pull.
        ['.r2', 2.5, 4.9, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.r2 .ph', 2.5, 4.9, [
          { transform: 'rotate(-90deg) scale(1.3)', filter: 'blur(14px)', offset: 0 },
          { transform: 'rotate(4deg) scale(1.02)', filter: 'blur(0px)', offset: 0.38 },
          { transform: 'rotate(0deg) scale(1)', filter: 'blur(0px)', offset: 0.55 },
          { transform: 'rotate(0deg) scale(.97)', filter: 'blur(0px)', offset: 1 },
        ], EASE.lux],
        ['.r2 .ph img', 2.5, 4.9, [{ transform: 'scale(1.15)' }, { transform: 'scale(1.32)' }], EASE.lin],
        ['.r2 .g5', 3.7, 4.6, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(90deg)' }], EASE.out],

        // Shot 3 — diptych sliding in from opposite directions.
        ['.r3', 4.65, 7.0, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.r3 .ph.a', 4.65, 7.0, [{ transform: 'translateY(-105%)', offset: 0 }, { transform: 'translateY(0)', offset: 0.32 }, { transform: 'translateY(2%)', offset: 1 }], EASE.lux],
        ['.r3 .ph.b', 4.65, 7.0, [{ transform: 'translateY(105%)', offset: 0 }, { transform: 'translateY(0)', offset: 0.38 }, { transform: 'translateY(-2%)', offset: 1 }], EASE.lux],
        ['.r3 .ph.a img', 4.65, 7.0, [{ transform: 'scale(1.2)' }, { transform: 'scale(1.38)' }], EASE.lin],
        ['.r3 .ph.b img', 4.65, 7.0, [{ transform: 'scale(1.1)', filter: 'blur(8px)' }, { transform: 'scale(1.02)', filter: 'blur(0px)', offset: 0.45 }, { transform: 'scale(1.06)', filter: 'blur(0px)' }], EASE.out],

        // Shot 4 — macro hero on the stone: push-in, sweep, glints.
        ['.r4', 6.8, 8.7, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.88 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.r4 .ph img', 6.8, 8.7, [{ transform: 'scale(1.05)' }, { transform: 'scale(1.42)' }], EASE.inOut],
        ['.r4 .sweep', 7.0, 8.3, [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(230%) skewX(-18deg)' }], EASE.inOut],
        ['.r4 .g6', 7.6, 8.5, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.3) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(100deg)' }], EASE.out],
        ['.r4 .g7', 7.85, 8.6, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(.8) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(.2) rotate(90deg)' }], EASE.out],

        // Shot 5 — patterned title card.
        ['.r5', 8.5, 11, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }], EASE.lin],
        ['.r5 .pattern', 8.5, 11, [{ transform: 'translate(0, 0) scale(1.1)' }, { transform: 'translate(-60px, -30px) scale(1)' }], EASE.lin],
        ['.r5 .w1', 8.75, 11, [{ opacity: 0, transform: 'translateY(16px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)', offset: 0.25 }, { opacity: 1 }], EASE.out],
        ['.r5 .w2', 9.1, 11, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', offset: 0.35 }, { clipPath: 'inset(0 0% 0 0)' }], EASE.inOut],
        ['.r5 .brand', 9.6, 11, [{ opacity: 0, letterSpacing: '.7em' }, { opacity: 1, letterSpacing: '.42em', offset: 0.4 }, { opacity: 1, letterSpacing: '.42em' }], EASE.out],
        ['.r5 .line', 9.4, 11, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)', offset: 0.4 }, { transform: 'scaleX(1)' }], EASE.inOut],
      ],
    },
  };

  // ---------- Boot ----------
  const reels = [];
  container.querySelectorAll('.am .pampas').forEach((el, i) => { el.innerHTML = pampasSvg(i + 1); });
  container.querySelectorAll('.am .r5 .pattern').forEach((el) => { el.innerHTML = patternSvg(); });

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  container.querySelectorAll('.am .reel[data-reel]').forEach((root) => {
    const spec = SPECS[root.dataset.reel];
    if (!spec || !root.animate) return;
    const reel = new Reel(root, spec);
    reels.push(reel);
    if (reduce.matches) reel.showFinalFrame();
  });
  if (!reels.length) return;

  // Play only while on screen (and never when the visitor prefers reduced motion).
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const reel = reels.find((r) => r.root === e.target);
      reel.visible = e.isIntersecting;
      if (reduce.matches) continue;
      if (e.isIntersecting) reel.setPlaying(true);
      if (!e.isIntersecting) reel.setPlaying(false);
    }
  }, { threshold: 0.35 });
  reels.forEach((r) => io.observe(r.root));

  function onVisibilityChange() {
    if (document.hidden) reels.forEach((r) => r.setPlaying(false));
    else reels.forEach((r) => { if (r.visible && !reduce.matches) r.setPlaying(true); });
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  let last = 0;
  let frameId;
  function frame(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    reels.forEach((r) => r.tick(dt));
    frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);

  // Exposed for debugging / previewing a specific moment: AurelleReels[0].seek(2.4)
  window.AurelleReels = reels;
  return () => {
    io.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    cancelAnimationFrame(frameId);
    reels.forEach((reel) => reel.tracks.forEach(({ a }) => a.cancel()));
    if (window.AurelleReels === reels) delete window.AurelleReels;
  };
}

