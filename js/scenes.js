// Timeline Rescue · the "Quizmas Event Day" video, drawn live on a canvas (no video files to download).
// Every clip is a short animated scene. Unwanted footage (camera on the floor, a shaky mistake,
// the lens cap left on) is drawn on top of the scene for the times it covers.

export const VW = 640, VH = 360;
const TAU = Math.PI * 2;
const C = { navy: "#0b2f6b", deep: "#061a3a", sky: "#4fc3f7", white: "#ffffff", gold: "#f6c453", red: "#ef3b4f", green: "#2ec27e", purple: "#8e5cf7", orange: "#ff9f43", pink: "#ff6fa8", skin: ["#8d5524", "#c68642", "#6b3e1f", "#a0662f", "#e0ac69"] };

// The story, in the right order. dur = seconds of good footage.
export const SCENES = {
  title: { name: "Title", dur: 3, colour: "#4fc3f7" },
  arrival: { name: "Arrival", dur: 4, colour: "#2ec27e" },
  coding: { name: "Coding", dur: 4, colour: "#8e5cf7" },
  design: { name: "Design", dur: 4, colour: "#ff6fa8" },
  video: { name: "Filming", dur: 4, colour: "#ff9f43" },
  results: { name: "Results", dur: 4, colour: "#f6c453" },
  winner: { name: "Winner", dur: 4, colour: "#ef3b4f" },
  ending: { name: "Ending", dur: 3, colour: "#7dd3fc" },
  oops: { name: "Oops", dur: 2.5, colour: "#64748b" },
};
export const STORY_ORDER = ["title", "arrival", "coding", "design", "video", "results", "winner", "ending"];
export const JUNK_LABEL = { floor: "Camera pointing at the floor", shake: "Shaky, blurry mistake", cap: "Lens cap left on" };

// ---------- little drawing helpers ----------
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function text(g, s, x, y, size, colour, { font = "800 SIZEpx 'Baloo 2', Nunito, sans-serif", align = "center", stroke = null, sw = 6 } = {}) {
  g.font = font.replace("SIZE", size);
  g.textAlign = align;
  g.textBaseline = "middle";
  if (stroke) { g.lineWidth = sw; g.strokeStyle = stroke; g.lineJoin = "round"; g.strokeText(s, x, y); }
  g.fillStyle = colour;
  g.fillText(s, x, y);
}
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3));
const back = (t) => { t = Math.max(0, Math.min(1, t)); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// A simple friendly person. pose: { arm: 0..1 raised, walk: phase, hold }
function person(g, x, y, s, i, pose = {}) {
  const skin = C.skin[i % C.skin.length];
  const shirt = [C.sky, C.red, C.green, C.purple, C.orange, C.pink][i % 6];
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const step = pose.walk != null ? Math.sin(pose.walk) * 6 : 0;
  // legs
  g.strokeStyle = "#1e293b";
  g.lineWidth = 7;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-6, 0); g.lineTo(-6 - step, 26);
  g.moveTo(6, 0); g.lineTo(6 + step, 26);
  g.stroke();
  // body
  rr(g, -16, -40, 32, 44, 12);
  g.fillStyle = shirt;
  g.fill();
  // arms
  g.strokeStyle = skin;
  g.lineWidth = 6;
  const arm = pose.arm || 0;
  g.beginPath();
  g.moveTo(-14, -32); g.lineTo(-24, -12 - arm * 40);
  g.moveTo(14, -32); g.lineTo(pose.hold ? 24 : 24, pose.hold ? -26 : -12 - (pose.arm2 || 0) * 40);
  g.stroke();
  // head
  g.fillStyle = skin;
  g.beginPath();
  g.arc(0, -56, 15, 0, TAU);
  g.fill();
  g.fillStyle = "#111827";
  g.beginPath();
  g.arc(0, -61, 15, Math.PI, TAU);
  g.fill();
  // face
  g.fillStyle = "#111827";
  g.beginPath(); g.arc(-5, -55, 1.8, 0, TAU); g.arc(5, -55, 1.8, 0, TAU); g.fill();
  g.strokeStyle = "#111827"; g.lineWidth = 1.6;
  g.beginPath(); g.arc(0, -51, 5, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
}

function snow(g, t, n = 40, alpha = 0.8) {
  g.fillStyle = `rgba(255,255,255,${alpha})`;
  for (let i = 0; i < n; i++) {
    const x = (i * 97 + Math.sin(t + i) * 12) % VW;
    const y = ((i * 53 + t * (20 + (i % 5) * 8)) % (VH + 20)) - 10;
    g.beginPath();
    g.arc(x, y, 1.5 + (i % 3), 0, TAU);
    g.fill();
  }
}
function hall(g) {
  const gr = g.createLinearGradient(0, 0, 0, VH);
  gr.addColorStop(0, "#123b7a");
  gr.addColorStop(1, "#0b2f6b");
  g.fillStyle = gr;
  g.fillRect(0, 0, VW, VH);
  g.fillStyle = "#e6eef8";
  g.fillRect(0, 280, VW, 80);
  g.fillStyle = "rgba(11,47,107,.12)";
  for (let x = 0; x < VW; x += 40) g.fillRect(x, 280, 2, 80);
  // bunting
  for (let i = 0; i < 16; i++) {
    g.fillStyle = [C.red, C.gold, C.green, C.sky][i % 4];
    g.beginPath();
    g.moveTo(i * 42, 14 + Math.sin(i) * 3);
    g.lineTo(i * 42 + 40, 14 + Math.sin(i + 1) * 3);
    g.lineTo(i * 42 + 20, 40);
    g.closePath();
    g.fill();
  }
}
function confettiRain(g, t, n = 50) {
  for (let i = 0; i < n; i++) {
    const x = (i * 71 + Math.sin(t * 2 + i) * 20) % VW;
    const y = ((i * 37 + t * 120) % (VH + 30)) - 20;
    g.save();
    g.translate(x, y);
    g.rotate(t * 3 + i);
    g.fillStyle = [C.gold, C.red, C.sky, C.green, C.pink][i % 5];
    g.fillRect(-4, -2, 8, 4);
    g.restore();
  }
}

// ---------- the scenes ----------
const DRAW = {
  title(g, t) {
    const gr = g.createRadialGradient(VW / 2, VH / 2, 20, VW / 2, VH / 2, 420);
    gr.addColorStop(0, "#1b4f9c");
    gr.addColorStop(1, "#061a3a");
    g.fillStyle = gr;
    g.fillRect(0, 0, VW, VH);
    snow(g, t, 50);
    const word = "QUIZMAS";
    for (let i = 0; i < word.length; i++) {
      const k = back((t - i * 0.12) / 0.5);
      const x = VW / 2 + (i - 3) * 62;
      g.save();
      g.translate(x, 140 + (1 - k) * -160);
      text(g, word[i], 0, 0, 72, C.gold, { font: "400 SIZEpx Bungee, 'Baloo 2', sans-serif", stroke: "#8a5a00", sw: 8 });
      g.restore();
    }
    g.globalAlpha = ease((t - 1.1) / 0.6);
    text(g, "EVENT DAY 2026", VW / 2, 215, 32, C.white, { stroke: C.deep });
    text(g, "Unwrap the Future", VW / 2, 258, 22, C.sky);
    g.globalAlpha = 1;
  },
  arrival(g, t) {
    // sky and school building
    const gr = g.createLinearGradient(0, 0, 0, VH);
    gr.addColorStop(0, "#7dd3fc");
    gr.addColorStop(1, "#dff3ff");
    g.fillStyle = gr;
    g.fillRect(0, 0, VW, VH);
    g.fillStyle = "#f8fafc";
    g.fillRect(170, 70, 300, 200);
    g.fillStyle = C.navy;
    g.fillRect(170, 60, 300, 18);
    g.fillStyle = "#93c5fd";
    for (let i = 0; i < 4; i++) g.fillRect(190 + i * 70, 110, 44, 40);
    g.fillStyle = "#1e3a8a";
    rr(g, 290, 190, 60, 80, 6);
    g.fill();
    // banner
    rr(g, 200, 82, 240, 26, 6);
    g.fillStyle = C.red;
    g.fill();
    text(g, "QUIZMAS EVENT DAY", 320, 96, 16, C.white);
    g.fillStyle = "#cbd5e1";
    g.fillRect(0, 270, VW, 90);
    // students walking in
    for (let i = 0; i < 3; i++) {
      const x = -60 + t * 70 + i * 70;
      person(g, Math.min(x, 300 + i * 18), 300, 1, i + 1, { walk: t * 8 + i });
    }
    snow(g, t, 20, 0.7);
  },
  coding(g, t) {
    hall(g);
    // desk + laptop
    g.fillStyle = "#8b5a2b";
    g.fillRect(150, 230, 340, 16);
    rr(g, 250, 120, 170, 110, 8);
    g.fillStyle = "#0f172a";
    g.fill();
    g.fillStyle = "#94a3b8";
    g.fillRect(230, 226, 210, 8);
    // code lines appearing
    const lines = Math.floor(t * 2.2);
    const cols = [C.sky, C.green, C.gold, C.pink, C.white];
    for (let i = 0; i < Math.min(7, lines); i++) {
      g.fillStyle = cols[i % 5];
      g.fillRect(262 + (i % 3) * 10, 132 + i * 13, 50 + ((i * 37) % 80), 6);
    }
    person(g, 190, 280, 1.15, 2, { arm2: 0.2 });
    // little robot rolling along
    const rx = 520 - ((t * 40) % 120);
    rr(g, rx - 16, 200, 32, 28, 6);
    g.fillStyle = "#cbd5e1";
    g.fill();
    g.fillStyle = C.sky;
    g.fillRect(rx - 9, 207, 6, 6);
    g.fillRect(rx + 3, 207, 6, 6);
    g.strokeStyle = "#cbd5e1";
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(rx, 200); g.lineTo(rx, 190); g.stroke();
    g.fillStyle = Math.sin(t * 8) > 0 ? C.red : C.gold;
    g.beginPath(); g.arc(rx, 188, 4, 0, TAU); g.fill();
    text(g, "CODING", 90, 70, 22, C.white, { stroke: C.navy });
  },
  design(g, t) {
    hall(g);
    // easel tablet with a poster being designed
    rr(g, 300, 70, 190, 210, 10);
    g.fillStyle = "#0f172a";
    g.fill();
    rr(g, 312, 82, 166, 186, 6);
    g.fillStyle = "#fff4d6";
    g.fill();
    const k1 = ease(t / 0.8), k2 = ease((t - 0.8) / 0.8), k3 = ease((t - 1.6) / 0.8);
    g.fillStyle = C.red;
    g.fillRect(322, 92 + (1 - k1) * -40, 146, 30 * k1);
    if (k1 > 0.5) text(g, "QUIZMAS", 395, 107, 18, C.white);
    g.globalAlpha = k2;
    g.fillStyle = C.green;
    g.beginPath();
    g.moveTo(395, 135); g.lineTo(355, 205); g.lineTo(435, 205); g.closePath();
    g.fill();
    g.globalAlpha = k3;
    g.fillStyle = C.navy;
    g.fillRect(332, 220, 126, 8);
    g.fillRect(352, 236, 86, 6);
    g.globalAlpha = 1;
    // colour swatches changing
    const sw = [C.red, C.gold, C.sky, C.green];
    sw.forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(520, 110 + i * 34, 12 + (Math.floor(t * 2) % 4 === i ? 4 : 0), 0, TAU);
      g.fill();
    });
    person(g, 230, 290, 1.15, 3, { arm2: 0.6 + Math.sin(t * 4) * 0.2 });
    text(g, "DESIGN", 90, 70, 22, C.white, { stroke: C.navy });
  },
  video(g, t) {
    hall(g);
    // subject waving on a little stage
    g.fillStyle = "#1e3a8a";
    g.fillRect(380, 250, 200, 30);
    person(g, 480, 250, 1, 4, { arm: 0.6 + Math.sin(t * 6) * 0.3 });
    // camera operator
    person(g, 170, 290, 1.2, 0, { hold: true });
    rr(g, 196, 220, 50, 34, 6);
    g.fillStyle = "#111827";
    g.fill();
    g.fillStyle = "#334155";
    g.beginPath(); g.arc(250, 237, 12, 0, TAU); g.fill();
    // viewfinder overlay
    g.strokeStyle = "rgba(255,255,255,.85)";
    g.lineWidth = 3;
    const L = 24;
    for (const [x, y, dx, dy] of [[360, 120, 1, 1], [600, 120, -1, 1], [360, 300, 1, -1], [600, 300, -1, -1]]) {
      g.beginPath(); g.moveTo(x, y + dy * L); g.lineTo(x, y); g.lineTo(x + dx * L, y); g.stroke();
    }
    if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = C.red; g.beginPath(); g.arc(380, 140, 7, 0, TAU); g.fill(); }
    text(g, "REC", 410, 141, 16, C.white, { align: "left" });
    text(g, "VIDEO", 90, 70, 22, C.white, { stroke: C.navy });
  },
  results(g, t) {
    g.fillStyle = "#061a3a";
    g.fillRect(0, 0, VW, VH);
    // spotlights sweeping
    for (let i = 0; i < 2; i++) {
      const a = Math.sin(t * 1.5 + i * 2) * 0.4;
      g.save();
      g.translate(i ? 560 : 80, 0);
      g.rotate(a + (i ? 0.4 : -0.4));
      const sg = g.createLinearGradient(0, 0, 0, 380);
      sg.addColorStop(0, "rgba(255,240,180,.35)");
      sg.addColorStop(1, "rgba(255,240,180,0)");
      g.fillStyle = sg;
      g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.lineTo(90, 380); g.lineTo(-90, 380); g.closePath(); g.fill();
      g.restore();
    }
    rr(g, 150, 60, 340, 240, 14);
    g.fillStyle = "#0b2f6b";
    g.fill();
    g.strokeStyle = C.gold;
    g.lineWidth = 4;
    g.stroke();
    text(g, "RESULTS", 320, 92, 26, C.gold, { font: "400 SIZEpx Bungee, 'Baloo 2', sans-serif" });
    const names = ["Ada", "Tunde", "Zainab", "Chidi"];
    const scores = [96, 88, 81, 74];
    names.forEach((n, i) => {
      const k = ease((t - 0.3 - i * 0.35) / 0.8);
      text(g, n, 180, 136 + i * 40, 18, C.white, { align: "left" });
      g.fillStyle = [C.gold, C.sky, C.green, C.pink][i];
      rr(g, 270, 126 + i * 40, 180 * (scores[i] / 100) * k, 20, 8);
      g.fill();
    });
  },
  winner(g, t) {
    hall(g);
    // podium
    g.fillStyle = "#e2e8f0";
    g.fillRect(220, 220, 200, 60);
    g.fillStyle = "#cbd5e1";
    g.fillRect(140, 245, 80, 35);
    g.fillRect(420, 255, 80, 25);
    text(g, "1", 320, 252, 30, C.navy);
    const lift = ease((t - 0.4) / 0.7);
    person(g, 320, 220, 1.2, 1, { arm: lift, arm2: lift });
    // trophy above head
    g.save();
    g.translate(320, 120 - lift * 30);
    g.fillStyle = C.gold;
    g.beginPath(); g.moveTo(-20, -20); g.lineTo(20, -20); g.lineTo(12, 8); g.lineTo(-12, 8); g.closePath(); g.fill();
    g.fillRect(-4, 8, 8, 12);
    g.fillRect(-14, 20, 28, 6);
    g.restore();
    person(g, 180, 245, 1, 2, { arm: 0.4 });
    person(g, 460, 255, 1, 5, { arm2: 0.4 });
    if (t > 0.8) confettiRain(g, t - 0.8);
    g.globalAlpha = ease((t - 1) / 0.5);
    text(g, "QUIZMAS CHAMPION!", 320, 64, 30, C.gold, { stroke: C.navy });
    g.globalAlpha = 1;
  },
  ending(g, t) {
    const gr = g.createLinearGradient(0, 0, 0, VH);
    gr.addColorStop(0, "#0b2f6b");
    gr.addColorStop(1, "#1b4f9c");
    g.fillStyle = gr;
    g.fillRect(0, 0, VW, VH);
    snow(g, t, 40);
    for (let i = 0; i < 5; i++) person(g, 160 + i * 80, 330, 0.95, i, { arm: i % 2 ? 0.5 + Math.sin(t * 6 + i) * 0.4 : 0, arm2: i % 2 ? 0 : 0.5 + Math.sin(t * 6 + i) * 0.4 });
    g.globalAlpha = ease(t / 0.6);
    text(g, "See you next Quizmas!", 320, 110, 38, C.white, { stroke: C.deep });
    text(g, "Decipher Academy", 320, 160, 20, C.sky);
    g.globalAlpha = 1;
  },
  oops(g, t) {
    JUNK.cap(g, t);
  },
};

// ---------- unwanted footage ----------
const JUNK = {
  floor(g, t) {
    // camera pointing at the floor, wobbling
    g.save();
    g.translate(VW / 2, VH / 2);
    g.rotate(Math.sin(t * 7) * 0.08);
    g.translate(-VW / 2, -VH / 2 + Math.sin(t * 11) * 10);
    g.fillStyle = "#9ca3af";
    g.fillRect(-40, -40, VW + 80, VH + 80);
    g.strokeStyle = "#6b7280";
    g.lineWidth = 3;
    for (let x = -40; x < VW + 40; x += 64) { g.beginPath(); g.moveTo(x, -40); g.lineTo(x, VH + 40); g.stroke(); }
    for (let y = -40; y < VH + 40; y += 64) { g.beginPath(); g.moveTo(-40, y); g.lineTo(VW + 40, y); g.stroke(); }
    // a shoe
    rr(g, 420, 230, 110, 46, 20);
    g.fillStyle = "#111827";
    g.fill();
    g.restore();
    rr(g, 150, 34, 340, 50, 14);
    g.fillStyle = "rgba(255,255,255,.92)";
    g.fill();
    text(g, "“Is it recording?”", 320, 59, 24, "#111827");
  },
  shake(g, t, base) {
    // the real scene, but shaken, blurred and blocked by someone walking past
    g.save();
    g.translate(Math.sin(t * 40) * 14, Math.cos(t * 33) * 10);
    g.filter = "blur(5px)";
    base(g, t);
    g.filter = "none";
    g.restore();
    const x = ((t * 260) % (VW + 300)) - 150;
    g.fillStyle = "rgba(15,23,42,.92)";
    g.beginPath();
    g.ellipse(x, 230, 120, 200, 0, 0, TAU);
    g.fill();
    text(g, "OOPS!", 320, 60, 40, C.white, { stroke: C.red, sw: 10 });
  },
  cap(g, t) {
    g.fillStyle = "#050505";
    g.fillRect(0, 0, VW, VH);
    g.fillStyle = "rgba(255,255,255,.06)";
    for (let i = 0; i < 60; i++) g.fillRect((i * 131 + t * 300) % VW, (i * 71) % VH, 2, 2);
    text(g, "Lens cap left on!", 320, 170, 28, "#94a3b8");
    text(g, "🔇", 320, 220, 30, "#94a3b8", { font: "SIZEpx sans-serif" });
  },
};

// Draw one frame of a source clip at time t (seconds from the start of that source).
export function drawFrame(g, src, t) {
  const junk = (src.junk || []).find((j) => t >= j.from && t < j.to);
  const good = goodTime(src, t);
  const base = (gg, tt) => DRAW[src.scene](gg, goodTime(src, tt));
  if (junk) {
    if (junk.kind === "shake") JUNK.shake(g, t - junk.from, base);
    else JUNK[junk.kind](g, t - junk.from);
  } else {
    DRAW[src.scene](g, good);
  }
}
// The story time inside a source (unwanted footage does not move the story on).
export function goodTime(src, t) {
  let g = t;
  for (const j of src.junk || []) {
    if (t >= j.to) g -= j.to - j.from;
    else if (t > j.from) g -= t - j.from;
  }
  return Math.max(0, g);
}

// Transitions drawn between two frames. k goes 0 → 1 across the transition.
export const TRANSITIONS = {
  cut: { name: "Cut", icon: "✂", desc: "Jumps straight to the next clip" },
  dissolve: { name: "Dissolve", icon: "◐", desc: "One clip melts into the next" },
  fade: { name: "Fade to black", icon: "●", desc: "Fades out to black" },
  slide: { name: "Slide", icon: "⇆", desc: "Next clip slides in" },
  flash: { name: "White flash", icon: "✺", desc: "A quick bright flash" },
  spin: { name: "Spin zoom", icon: "🌀", desc: "Spins and zooms wildly" },
};
export function drawTransition(g, kind, k, drawA, drawB) {
  if (kind === "dissolve") { drawA(); g.globalAlpha = k; drawB(); g.globalAlpha = 1; return; }
  if (kind === "fade") {
    if (k < 0.5) { drawA(); g.fillStyle = `rgba(0,0,0,${k * 2})`; g.fillRect(0, 0, VW, VH); }
    else { drawB(); g.fillStyle = `rgba(0,0,0,${(1 - k) * 2})`; g.fillRect(0, 0, VW, VH); }
    return;
  }
  if (kind === "slide") {
    g.save(); g.translate(-k * VW, 0); drawA(); g.restore();
    g.save(); g.translate((1 - k) * VW, 0); drawB(); g.restore();
    return;
  }
  if (kind === "flash") {
    if (k < 0.5) drawA(); else drawB();
    g.fillStyle = `rgba(255,255,255,${1 - Math.abs(k - 0.5) * 2})`;
    g.fillRect(0, 0, VW, VH);
    return;
  }
  if (kind === "spin") {
    g.save();
    g.translate(VW / 2, VH / 2);
    g.rotate(k * TAU);
    const s = k < 0.5 ? 1 - k * 1.6 : 0.2 + (k - 0.5) * 1.6;
    g.scale(s, s);
    g.translate(-VW / 2, -VH / 2);
    if (k < 0.5) drawA(); else drawB();
    g.restore();
    return;
  }
  if (k < 0.5) drawA(); else drawB();
}

// Small picture of a source at time t, for the filmstrip on the timeline.
const thumbCache = new Map();
export function thumb(src, t) {
  const key = `${src.id}@${t.toFixed(1)}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 72;
  const g = cv.getContext("2d");
  g.scale(128 / VW, 72 / VH);
  drawFrame(g, src, t);
  thumbCache.set(key, cv);
  return cv;
}
