// What the logo's head does. Drawing is left to a renderer with draw(pose).
// Springs do the following, so a moving target never jerks. GSAP runs the set pieces.
import gsap from "gsap";
import { REST, AIR } from "./pose";

const RAD = 180 / Math.PI;
const soft = (v, max) => max * Math.tanh(v / max);
const between = (a, b) => a + Math.random() * (b - a);
const STEP = 1 / 120;

export function createHead(renderer, el, { intro = false, away = 90, reach = 460 } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const act = { yaw: 0, pitch: 0, roll: 0, y: 0, gy: 0, gr: 0, pop: 1, ripple: 0, glint: 0, ...AIR };
  // value, speed, target. The head is brisk with a slight overshoot. The hair is looser and trails it.
  const gaze = { yaw: [0, 0, 0], pitch: [0, 0, 0], roll: [0, 0, 0] };
  const hair = { yaw: [0, 0], pitch: [0, 0], roll: [0, 0] };
  let running = false, visible = true, last = 0, left = 0;
  let timeline: gsap.core.Timeline, sway: gsap.core.Tween, held: [number, number, number?] = null, over = false, asleep = false, thinking = false;
  let restTimer, idleTimer, awayTimer;
  const pose = { ...REST };
  let loading = false, later: [number, number, number] = null;

  function spring(s, target, k, damp, dt) { s[1] += (k * (target - s[0]) - damp * s[1]) * dt; s[0] += s[1] * dt; }
  function tick(time) {
    let dt = Math.min(time - last, .05) + left; last = time;
    let busy = !!timeline || !!sway;
    while (dt >= STEP) {
      dt -= STEP;
      for (const key in gaze) {
        const g = gaze[key];
        spring(g, g[2], 150, 17, STEP);
        spring(hair[key], g[0] + act[key], 230, 14, STEP);
      }
    }
    left = dt;
    for (const key in gaze) {
      const g = gaze[key], h = hair[key];
      if (Math.abs(g[0] - g[2]) + Math.abs(g[1]) * .1 + Math.abs(h[0] - g[0] - act[key]) + Math.abs(h[1]) * .1 > .03) busy = true;
    }
    if (!busy) { for (const key in gaze) { gaze[key][0] = gaze[key][2]; gaze[key][1] = 0; hair[key][0] = gaze[key][2] + act[key]; hair[key][1] = 0; } stop(); }
    draw();
  }
  function draw() {
    for (const key in REST) if (key in act) pose[key] = act[key]; // GSAP keeps notes on act, so no spread
    for (const key in AIR) pose[key] = act[key];
    pose.yaw = soft(gaze.yaw[0] + act.yaw, 60); pose.pitch = soft(gaze.pitch[0] + act.pitch, 40); pose.roll = gaze.roll[0] + act.roll;
    // The hair may trail by a few degrees, never enough to come off.
    const trail = (a, b) => b + soft(a - b, 9);
    pose.hyaw = trail(soft(hair.yaw[0], 60), pose.yaw); pose.hpitch = trail(soft(hair.pitch[0], 40), pose.pitch); pose.hroll = trail(hair.roll[0], pose.roll);
    renderer.draw(pose);
  }
  function start() {
    if (running || document.hidden || !visible || still.matches) return;
    running = true; last = gsap.ticker.time; left = 0; gsap.ticker.add(tick);
  }
  function stop() { running = false; gsap.ticker.remove(tick); }

  // Where a point on the page is, seen from the head.
  function aim(x: number, y: number, gain = 1): [number, number] {
    const r = el.getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height * .6);
    // Measured against the page, so from a corner it still tells near from far.
    const d = Math.max(reach, innerWidth * .72);
    return [soft(Math.atan2(dx, d) * RAD * gain, 36), soft(Math.atan2(dy, d) * RAD * gain * .75, 17)];
  }
  function face(yaw, pitch, roll = 0) {
    if (loading) { later = [yaw, pitch, roll]; return; } // first the glasses, then the world
    gaze.yaw[2] = yaw; gaze.pitch[2] = pitch; gaze.roll[2] = roll; start();
  }
  // Turning the head tips it very slightly, as a neck does.
  const lookAt = (x: number, y: number, gain?: number) => { const [a, b] = aim(x, y, gain); face(a, b, over ? -11 : a * b * -.008); };
  function front() { if (held) lookAt(...held); else if (over) face(6, 0, -11); else if (!asleep) face(0, 0); }

  // The glasses are on, or something cut the loading short.
  function loaded() { loading = false; if (later) face(...later); else front(); later = null; }
  function play(build: (t: gsap.core.Timeline) => void) {
    timeline?.kill(); if (loading) loaded();
    const t = gsap.timeline({ onComplete() { timeline = null; } });
    // Whatever was interrupted eases back while the new move starts.
    t.to(act, { yaw: 0, pitch: 0, roll: 0, y: 0, gy: 0, gr: 0, pop: 1, duration: .18, ease: 'power2.out', overwrite: true }, 0);
    act.ripple = act.glint = 0;
    if (act.loose) t.to(act, { ...AIR, loose: 1, duration: .18, ease: 'power2.out' }, 0).set(act, { loose: 0 }, .18);
    build(t); timeline = t; start();
    return t;
  }
  function chain(t, prop, steps, at = 0) { let time = at; for (const [v, d, ease] of steps) { t.to(act, { [prop]: v, duration: d, ease: ease ?? 'sine.inOut', overwrite: false }, time); time += d; } }

  // One arm: quick, a hard stop, and a kick the frame feels.
  function swing(t, arm, at, kick, roll) {
    chain(t, arm, [[-.07, .19, 'power2.in'], [.03, .06], [0, .06]], at);
    chain(t, 'groll', [[roll + kick, .06, 'power2.out'], [roll, .12]], at + .18);
  }
  function unfold(from, build) {
    timeline?.kill(); if (loading) loaded();
    face(0, 0);
    loading = true;
    Object.assign(act, { yaw: 0, pitch: 0, roll: 0, y: 0, gy: 0, gr: 0, pop: 0, ripple: 0, glint: 0 }, AIR, { loose: 1, foldL: 1, foldR: 1, gk: -1 }, from);
    const t = timeline = gsap.timeline({ onComplete() { timeline = null; if (loading) loaded(); } });
    const landed = build(t);
    // On the head everything is back to zero, so handing over to the worn glasses cannot show.
    t.set(act, { ...AIR }, landed);
    // The settling nod runs on into the look up that comes with the glint. From there the head is free to follow the pointer.
    chain(t, 'pitch', [[5, .08, 'power2.out'], [-4, .3], [0, .4]], landed);
    t.fromTo(act, { glint: .001 }, { glint: 1, duration: .75, ease: 'sine.inOut', immediateRender: false }, landed + .16).set(act, { glint: 0 }).call(() => { if (loading) loaded(); }, null, landed + .5);
    t.fromTo(act, { ripple: 0 }, { ripple: 1, duration: .5, ease: 'none', immediateRender: false }, landed + .02).set(act, { ripple: 0 }, landed + .53);
    start(); draw();
  }

  const actions = {
    // The glasses come first and open from above. The hair grows in once they face front, so no arm crosses the face.
    load() {
      unfold({ gyaw: 26, gpitch: 40, groll: -7, gx: 3, gh: -15 }, t => {
        t.to(act, { gk: -.07, duration: .2, ease: 'back.out(1.6)' }, 0);
        swing(t, 'foldR', .24, 4, -7); swing(t, 'foldL', .43, -4, -7);
        t.to(act, { gyaw: 0, gpitch: 0, groll: 0, gx: 0, gh: -4, gk: .08, duration: .38, ease: 'power2.inOut' }, .8)
          .to(act, { pop: 1, duration: .42, ease: 'none' }, .99)
          .to(act, { gh: 0, gk: 0, duration: .14, ease: 'power2.in' }, 1.27);
        return 1.41;
      });
    },
    click() {
      play(t => {
        chain(t, 'gy', [[5, .14, 'power2.in'], [5, .1], [-2.5, .16, 'power3.out'], [0, .3, 'back.out(2)']], .02);
        chain(t, 'pitch', [[5, .16], [5, .1], [-6, .16, 'power2.out'], [0, .36]], .02);
        t.to(act, { ripple: 1, duration: .75, ease: 'none' }, .3).set(act, { ripple: 0 });
      });
    },
    nod() { play(t => chain(t, 'pitch', [[16, .16], [-4, .18], [9, .16], [0, .24]], .04)); },
    shake() { play(t => { chain(t, 'yaw', [[-19, .12], [17, .16], [-13, .15], [7, .13], [0, .17]], .04); chain(t, 'pitch', [[5, .2], [5, .2], [0, .26]], .04); }); },
    glint() {
      play(t => { t.fromTo(act, { glint: .001 }, { glint: 1, duration: .75, ease: 'sine.inOut' }, .05).set(act, { glint: 0 }); chain(t, 'pitch', [[-4, .25], [0, .4]], .05); });
    },
    peek(yaw = between(16, 30) * (Math.random() < .5 ? -1 : 1), pitch = between(-7, 9)) {
      play(t => { chain(t, 'yaw', [[yaw, .34, 'power2.out'], [yaw, between(.6, 1.1)], [0, .45]], .02); chain(t, 'pitch', [[pitch, .34, 'power2.out'], [pitch, .8], [0, .45]], .02); });
    },
    doze() {
      asleep = true; held = null; clearTimeout(idleTimer); clearTimeout(restTimer); face(0, 0);
      play(t => {
        chain(t, 'pitch', [[8, 1.1], [4, .25], [15, 1.5]], .1);
        chain(t, 'roll', [[4, 2.6]], .3);
        chain(t, 'gy', [[3, .8, 'power1.in'], [3, .4], [7.5, 1, 'power1.in']], .6);
        chain(t, 'gr', [[2.5, 1, 'power1.in']], 1.8);
      });
    },
    wake() {
      if (!asleep) return;
      asleep = false; timeline?.kill();
      // Starts from the slump, so nothing is reset first.
      timeline = gsap.timeline({ onComplete() { timeline = null; } });
      chain(timeline, 'pitch', [[-8, .2, 'power2.out'], [-8, .12], [0, .34]]);
      chain(timeline, 'roll', [[0, .2, 'power2.out']]);
      chain(timeline, 'gr', [[0, .3, 'power2.out']], .1);
      chain(timeline, 'gy', [[7.5, .16], [-2, .16, 'power3.out'], [0, .3, 'back.out(2)']]);
      timeline.to(act, { ripple: 1, duration: .7, ease: 'none' }, .1).set(act, { ripple: 0 });
      start();
    },
  };

  function settle(ms = 1700) { clearTimeout(restTimer); restTimer = setTimeout(() => { front(); schedule(); }, ms); }
  // A few glances after the visitor goes quiet, then nothing until the nap.
  let glances = 0;
  function schedule() {
    clearTimeout(idleTimer);
    if (asleep || glances >= 4 || document.hidden) return;
    idleTimer = setTimeout(() => { if (!asleep && !held && !over && !thinking && !timeline && visible) { glances++; if (!still.matches) actions.peek(); } schedule(); }, between(6e3, 13e3));
  }
  function alive() {
    glances = 0; clearTimeout(awayTimer);
    if (asleep) actions.wake();
    awayTimer = setTimeout(() => { if (!thinking && !still.matches) actions.doze(); }, away * 1000);
  }

  // Not a pointer: anything the page says is worth attention, until it is let go.
  function hold(x: number, y: number, gain?: number) { alive(); held = [x, y, gain]; if (!thinking) lookAt(x, y, gain); }
  function release() { if (!held) return; held = null; if (!thinking) settle(900); }
  function think(on) {
    if (on === thinking) return;
    thinking = on; sway?.kill(); sway = null; alive();
    if (!on || still.matches) return front();
    play(() => {});
    face(15, -14, 4);
    const t = { a: 0 };
    sway = gsap.to(t, { a: Math.PI * 2, duration: 4.2, ease: 'none', repeat: -1, onUpdate() { gaze.yaw[2] = 15 + 6 * Math.sin(t.a); gaze.pitch[2] = -14 + 2 * Math.cos(t.a); gaze.roll[2] = 4 + 3 * Math.sin(t.a - .6); } });
  }

  function move(e) {
    alive();
    if (held || thinking) return;
    lookAt(e.clientX, e.clientY);
    settle(e.pointerType === 'mouse' ? 1700 : 1300);
  }
  const hush = () => { if (document.hidden) { stop(); clearTimeout(idleTimer); clearTimeout(awayTimer); gsap.globalTimeline.pause(); } else { gsap.globalTimeline.resume(); alive(); schedule(); start(); } };
  const calm = () => { if (!still.matches) return; timeline?.kill(); sway?.kill(); timeline = sway = null; stop(); reset(); draw(); };
  function reset() { Object.assign(act, { yaw: 0, pitch: 0, roll: 0, y: 0, gy: 0, gr: 0, pop: 1, ripple: 0, glint: 0 }, AIR); loading = false; later = null; for (const k in gaze) { gaze[k] = [0, 0, 0]; hair[k] = [0, 0]; } asleep = false; }
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); }, { rootMargin: '120px' });
  const on = (t, type, fn) => t.addEventListener(type, fn, { passive: true });
  on(window, 'pointermove', move); on(window, 'pointerdown', move);
  on(window, 'keydown', alive); on(window, 'scroll', alive);
  on(document, 'visibilitychange', hush); still.addEventListener('change', calm);
  on(el, 'pointerenter', e => { if (e.pointerType === 'mouse') { over = true; face(6, 0, -11); } });
  on(el, 'pointerleave', () => { over = false; settle(300); });
  seen.observe(el);

  if (intro && !still.matches && !document.hidden) actions.load(); else draw();
  alive(); schedule();

  const when = (action: () => void) => () => { if (still.matches) return; alive(); action(); };
  return {
    click: when(actions.click), nod: when(actions.nod), shake: when(actions.shake), glint: when(actions.glint),
    hold, release, think,
  };
}
