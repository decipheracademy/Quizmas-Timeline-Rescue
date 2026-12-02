// Timeline Rescue: Fix the Edit · game flow, editor and results.
import { startSnow } from "./snow.js";
import * as audio from "./audio.js";
import { burst, confetti } from "./fx.js";
import { attemptsSoFar, registerAttempt, saveResult, flush, normaliseId } from "./storage.js";
import { renderGradePicker, bandOf, timeFactor } from "./grades.js";
import { SETTINGS, JUNCTIONS } from "./bands.js";
import { VW, VH, SCENES, drawFrame, drawTransition, thumb, TRANSITIONS } from "./scenes.js";
import * as TL from "./timeline.js";

const CFG = window.TR_CONFIG;
const PARAMS = new URLSearchParams(location.search);
const FAST = PARAMS.get("fast") === "1";
const gsap = window.gsap;
const $ = (id) => document.getElementById(id);
const sfx = audio.sfx;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const S = {
  player: null, grade: null, band: null, set: null, attempt: 0, official: true,
  sources: {}, items: [], startItems: [], history: [], selected: null, T: 0, playing: false,
  zoom: 1, basePps: 40, stage: 0, problems: [], found: new Set(), wrong: 0, hints: 0, hinted: null,
  finishedInTime: false, choices: {}, finalPlay: false, override: null, startedAt: 0, result: null,
};
window.__TR = S; // used by automated tests
window.__TL = TL;
const B = () => S.set;
const stageTime = (n) => (FAST ? 6 : Math.round(B().time[n] * timeFactor(S.grade)));

// ---------------------------------------------------------------- basics
let current = "loader";
function show(id) {
  const from = $(current), to = $(id);
  if (from === to) return;
  gsap.to(from, { opacity: 0, duration: 0.25, onComplete: () => { from.classList.remove("active"); from.style.opacity = ""; } });
  to.classList.add("active");
  gsap.fromTo(to, { opacity: 0 }, { opacity: 1, duration: 0.35, delay: 0.15 });
  current = id;
  $("snow").style.display = id === "game" ? "none" : "";
}
let toastTimer;
function toast(msg, ms = 2400) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${String(m).padStart(2, "0")}:${(s - m * 60).toFixed(1).padStart(4, "0")}`; };

// ---------------------------------------------------------------- loader
async function runLoader() {
  const fill = document.querySelector(".loader-fill"), bar = document.querySelector(".loader-bar");
  const words = ["Loading the footage…", "Syncing the clips…", "Warming up the editor…", "Ready to roll…"];
  const start = performance.now();
  let real = 0;
  const fonts = ["20px Bungee", "800 20px 'Baloo 2'", "700 20px 'Baloo 2'", "700 20px Nunito", "800 20px Nunito"];
  Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => {}))).then(() => { real = 1; });
  await new Promise((resolve) => {
    let shown = 0;
    const step = () => {
      const tf = Math.min(1, (performance.now() - start) / CFG.LOADER_MIN_MS);
      shown = Math.min(Math.min(real, tf), shown + 0.02);
      const pct = Math.round(shown * 100);
      fill.style.width = pct + "%";
      bar.setAttribute("aria-valuenow", pct);
      $("loaderPct").textContent = pct + "%";
      $("loaderText").textContent = words[Math.min(words.length - 1, Math.floor(shown * words.length))];
      if (shown >= 0.999 && tf >= 1) return resolve();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await gsap.to(".loader-card", { scale: 1.08, opacity: 0, duration: 0.4 });
}

// ---------------------------------------------------------------- film leader → clapperboard → title
function showIntro() {
  show("intro");
  let rolled = false;
  const roll = async () => {
    if (rolled) return;
    rolled = true;
    audio.unlock();
    $("rollBtn").hidden = true;
    const sweep = $("sweep");
    for (const n of [3, 2, 1]) {
      $("leaderNum").textContent = n;
      sfx.tick();
      if (!reduceMotion) {
        const o = { a: 0 };
        await gsap.to(o, { a: 359.9, duration: 0.55, ease: "none", onUpdate: () => {
          const r = (o.a * Math.PI) / 180, x = 100 + 88 * Math.sin(r), y = 100 - 88 * Math.cos(r);
          sweep.setAttribute("d", `M100 100 L100 12 A88 88 0 ${o.a > 180 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)} Z`);
        } });
      } else await new Promise((r) => setTimeout(r, 400));
    }
    gsap.to("#leader", { opacity: 0, duration: 0.25, onComplete: () => { $("leader").hidden = true; } });
    const cl = $("clapper");
    cl.style.display = "block";
    gsap.fromTo(cl, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(2)" });
    gsap.fromTo(".clap-top", { rotation: -28 }, { rotation: 0, duration: 0.18, delay: 0.45, ease: "power4.in", onComplete: () => { sfx.snap(); sfx.bells(); } });
    await new Promise((r) => setTimeout(r, 1150));
    await gsap.to(cl, { scale: 1.6, opacity: 0, duration: 0.35 });
    cl.style.display = "none";
    $("introInner").hidden = false;
    gsap.from(".title span", { scale: 0.2, opacity: 0, duration: 0.6, stagger: 0.15, ease: "back.out(2)" });
    gsap.from(".subtitle, .objective, .steps-mini li", { y: 16, opacity: 0, duration: 0.35, stagger: 0.08, delay: 0.35 });
    gsap.from("#startBtn", { scale: 0, duration: 0.45, delay: 0.8, ease: "back.out(2.2)" });
    sfx.fanfare();
    audio.startMusic();
  };
  $("leader").addEventListener("pointerdown", roll, { once: true });
  $("rollBtn").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") roll(); });
}

// ---------------------------------------------------------------- entry
function setupEntry() {
  const form = $("entryForm"), err = $("entryError"), note = $("attemptNote");
  renderGradePicker($("gradePicker"), null, (g) => {
    S.grade = g;
    S.band = bandOf(g);
    err.textContent = "";
    $("bandNote").innerHTML = `${g.label}: <span class="band-stars">${"★".repeat(S.band.stars)}${"☆".repeat(4 - S.band.stars)}</span> ${S.band.name} level`;
    sfx.pop();
  });
  $("quizmasId").addEventListener("input", () => { note.textContent = ""; $("entryBtn").textContent = "Continue"; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("playerName").value.trim().replace(/\s+/g, " ");
    const id = normaliseId($("quizmasId").value);
    if (name.length < 2) { err.textContent = "Please enter your name."; sfx.wrong(); return; }
    if (!/^[A-Z0-9-]{3,20}$/.test(id)) { err.textContent = "Please enter your Quizmas ID (letters, numbers and dashes)."; sfx.wrong(); return; }
    if (!S.grade) { err.textContent = "Please choose your class."; sfx.wrong(); return; }
    err.textContent = "";
    if (attemptsSoFar(id) > 0 && !note.textContent) {
      note.textContent = "You've already played this game, so this round is practice. Your first score stays as your official score.";
      $("entryBtn").textContent = "Play a practice round";
      return;
    }
    S.player = { name, id };
    sfx.pop();
    startGame();
  });
}

// ---------------------------------------------------------------- game set-up
function startGame() {
  S.attempt = registerAttempt(S.player.id);
  S.official = S.attempt === 1;
  S.set = SETTINGS[S.band.key];
  const layouts = B().layouts;
  const pick = PARAMS.has("v") ? Number(PARAMS.get("v")) % layouts.length : Math.floor(Math.random() * layouts.length);
  const built = TL.buildTimeline(B(), layouts[pick]);
  S.sources = built.sources;
  S.items = built.items;
  S.startItems = built.items.slice();
  S.history = [];
  S.selected = null;
  S.T = 0;
  S.zoom = 1;
  S.found = new Set();
  S.wrong = 0;
  S.hints = 0;
  S.choices = {};
  S.finishedInTime = false;
  S.startedAt = performance.now();
  audio.stopMusic();
  $("bandTag").innerHTML = `${S.grade.label} · ${S.band.name} <span class="band-stars">${"★".repeat(S.band.stars)}</span>`;
  show("game");
  setTimeout(() => { fitTimeline(); stage1(); }, 80);
}

// ---------------------------------------------------------------- timeline drawing
const track = $("track"), ruler = $("ruler"), tl = $("tl"), scroller = $("tlScroll");
const pps = () => S.basePps * S.zoom;
function fitTimeline() {
  const w = scroller.clientWidth - 24;
  S.basePps = Math.max(18, w / Math.max(8, TL.totalDur(S.startItems)));
  renderTimeline();
}
function renderTimeline() {
  const p = pps();
  const total = TL.totalDur(S.items);
  const width = Math.max(scroller.clientWidth, total * p + 40);
  tl.style.width = width + "px";
  // ruler
  const step = p > 70 ? 0.5 : 1;
  let r = "";
  for (let s = 0; s <= total + 1; s += step) {
    const major = Math.abs(s - Math.round(s)) < 0.01 && (p > 40 || Math.round(s) % 2 === 0);
    r += `<i class="${major ? "major" : ""}" style="left:${s * p}px"></i>`;
    if (major) r += `<span style="left:${s * p}px">${Math.round(s)}s</span>`;
  }
  ruler.innerHTML = r;
  // items
  track.innerHTML = "";
  for (const { it, start, end } of TL.layoutTimes(S.items)) {
    const w = (end - start) * p;
    const el = document.createElement("div");
    el.dataset.id = it.id;
    el.style.left = start * p + "px";
    el.style.width = Math.max(4, w - 2) + "px";
    if (it.kind === "gap") {
      el.className = "gap" + (S.selected === it.id ? " sel" : "");
      el.textContent = w > 34 ? "gap" : "";
    } else {
      const src = S.sources[it.src];
      el.className = "clip" + (S.selected === it.id ? " sel" : "");
      const cv = document.createElement("canvas");
      const ch = track.clientHeight || 80;
      const cw = Math.max(4, Math.round(w));
      cv.width = cw;
      cv.height = ch;
      cv.style.width = cw + "px";
      const g = cv.getContext("2d");
      const tw = Math.round((ch * 16) / 9);
      for (let x = 0; x < cw; x += tw) {
        const st = Math.min(src.dur - 0.05, it.in + (x + tw / 2) / p);
        g.drawImage(thumb(src, Math.round(st * 10) / 10), x, 0, tw, ch);
      }
      g.fillStyle = SCENES[src.scene].colour;
      g.fillRect(0, ch - 4, cw, 4);
      el.appendChild(cv);
      el.insertAdjacentHTML("beforeend", `<span class="lbl">${SCENES[src.scene].name}</span><span class="dur">${(it.out - it.in).toFixed(1)}s</span>`);
      if (S.stage === 2) el.insertAdjacentHTML("beforeend", `<i class="h l" data-side="in"></i><i class="h r" data-side="out"></i>`);
    }
    track.appendChild(el);
  }
  // marks for problems the student has found (and the hint)
  if (S.stage === 1 || S.stage === 2) {
    const probs = TL.findProblems(S.items, S.sources);
    for (const pr of probs) {
      const isHint = S.hinted === pr.id && !S.found.has(pr.id);
      const showIt = S.stage === 1 ? (S.found.has(pr.id) || isHint || S.reveal) : (S.found.has(pr.id) && pr.type === "junk");
      if (!showIt) continue;
      const m = document.createElement("div");
      m.className = `mark ${pr.type === "junk" ? "junk" : ""} ${isHint ? "hint" : ""}`;
      m.style.left = pr.from * p + "px";
      m.style.width = Math.max(6, (pr.to - pr.from) * p) + "px";
      if (S.stage === 1 && !isHint) m.innerHTML = `<span>${pr.type === "junk" ? "✂ " : ""}${shortLabel(pr)}</span>`;
      track.appendChild(m);
    }
  }
  // junction diamonds in stage 3
  if (S.stage === 3) {
    TL.junctionPoints(S.items, S.sources, B()).forEach((j, i) => {
      if (j.at == null) return;
      tl.insertAdjacentHTML("beforeend", "");
      const d = document.createElement("div");
      d.className = "junction";
      d.style.left = j.at * p + "px";
      d.innerHTML = `<b>${i + 1}</b>`;
      track.appendChild(d);
      d.style.top = "-6px";
    });
  }
  placePlayhead();
  updateTools();
}
function shortLabel(pr) {
  return { gap: "Gap", oops: "Unwanted clip", order: "Wrong place", junk: pr.label.includes("floor") ? "Extra footage" : "Mistake" }[pr.type];
}
function placePlayhead() {
  $("playhead").style.left = S.T * pps() + "px";
  $("timecode").textContent = `${fmt(S.T)} / ${fmt(TL.totalDur(S.items))}`;
  drawPreview();
}
function updateTools() {
  const editing = S.stage === 2;
  $("splitBtn").disabled = !editing;
  $("deleteBtn").disabled = !editing || !S.selected;
  $("undoBtn").disabled = !editing || !S.history.length;
}

// ---------------------------------------------------------------- preview window
const pv = $("preview").getContext("2d");
function drawPreview() {
  pv.setTransform(1, 0, 0, 1, 0, 0);
  pv.clearRect(0, 0, VW, VH);
  if (S.override) {
    drawFrame(pv, S.sources[S.override.src], S.override.t);
    $("frameTag").textContent = S.override.label || "";
    return;
  }
  if (S.finalPlay) { drawFinal(S.T); return; }
  const f = TL.frameAt(S.items, S.T);
  if (!f) { pv.fillStyle = "#000"; pv.fillRect(0, 0, VW, VH); return; }
  if (f.gap) {
    pv.fillStyle = "#000";
    pv.fillRect(0, 0, VW, VH);
    pv.fillStyle = "#475569";
    pv.font = "800 28px 'Baloo 2', sans-serif";
    pv.textAlign = "center";
    pv.fillText("(nothing here: a gap)", VW / 2, VH / 2);
    $("frameTag").textContent = "";
    return;
  }
  drawFrame(pv, S.sources[f.item.src], f.srcTime);
  $("frameTag").textContent = "";
}
// The finished edit, with the chosen transitions.
function drawFinal(T) {
  const L = TL.layoutTimes(S.items).filter((x) => x.it.kind === "clip");
  const total = TL.totalDur(S.items);
  const at = (t) => {
    const f = TL.frameAt(S.items, Math.min(t, total - 0.001));
    if (!f || f.gap) { pv.fillStyle = "#000"; pv.fillRect(0, 0, VW, VH); return; }
    drawFrame(pv, S.sources[f.item.src], f.srcTime);
  };
  const W = 0.35;
  for (const j of TL.junctionPoints(S.items, S.sources, B())) {
    const kind = S.choices[j.key] || "cut";
    if (j.ending) {
      if (T > total - 0.8) {
        const k = (T - (total - 0.8)) / 0.8;
        if (kind === "fade") { at(T); pv.fillStyle = `rgba(0,0,0,${k})`; pv.fillRect(0, 0, VW, VH); return; }
        if (kind === "dissolve") { at(T); pv.fillStyle = `rgba(6,26,58,${k * 0.8})`; pv.fillRect(0, 0, VW, VH); return; }
        if (kind === "spin" || kind === "slide" || kind === "flash") { drawTransition(pv, kind, k, () => at(T), () => { pv.fillStyle = "#000"; pv.fillRect(0, 0, VW, VH); }); return; }
      }
      continue;
    }
    if (j.at == null || kind === "cut") continue;
    if (T > j.at - W && T < j.at + W) {
      const k = (T - (j.at - W)) / (2 * W);
      drawTransition(pv, kind, k, () => at(j.at - 0.02), () => at(j.at + 0.02));
      return;
    }
  }
  at(T);
  if (!L.length) { pv.fillStyle = "#000"; pv.fillRect(0, 0, VW, VH); }
}

// ---------------------------------------------------------------- playback
let lastTick = 0;
function play() {
  if (S.playing) return pause();
  if (S.T >= TL.totalDur(S.items) - 0.05) S.T = 0;
  S.playing = true;
  S.override = null;
  $("playBtn").textContent = "❚❚";
  lastTick = performance.now();
  requestAnimationFrame(tick);
}
function pause() {
  S.playing = false;
  $("playBtn").textContent = "▶";
}
function tick(now) {
  if (!S.playing) return;
  S.T += (now - lastTick) / 1000;
  lastTick = now;
  const total = TL.totalDur(S.items);
  if (S.T >= total) {
    S.T = total;
    pause();
    placePlayhead();
    if (S.finalPlay && S.onFinalEnd) S.onFinalEnd();
    return;
  }
  placePlayhead();
  // keep the playhead visible
  const x = S.T * pps();
  if (x > scroller.scrollLeft + scroller.clientWidth - 40) scroller.scrollLeft = x - 60;
  requestAnimationFrame(tick);
}
function seekFromEvent(e) {
  const r = tl.getBoundingClientRect();
  S.T = Math.max(0, Math.min(TL.totalDur(S.items), (e.clientX - r.left) / pps()));
  S.override = null;
  placePlayhead();
}
ruler.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  pause();
  seekFromEvent(e);
  const mv = (ev) => seekFromEvent(ev);
  const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
  window.addEventListener("pointermove", mv);
  window.addEventListener("pointerup", up);
});
$("playBtn").addEventListener("click", () => { audio.unlock(); play(); });
const stepBy = (d) => { pause(); S.override = null; S.T = Math.max(0, Math.min(TL.totalDur(S.items), Math.round((S.T + d) * 10) / 10)); placePlayhead(); };
$("stepBack").addEventListener("click", () => stepBy(-0.1));
$("stepFwd").addEventListener("click", () => stepBy(0.1));
$("zoomIn").addEventListener("click", () => setZoom(S.zoom * 1.4));
$("zoomOut").addEventListener("click", () => setZoom(S.zoom / 1.4));
function setZoom(z) {
  const centre = S.T;
  S.zoom = Math.max(0.6, Math.min(8, z));
  renderTimeline();
  scroller.scrollLeft = Math.max(0, centre * pps() - scroller.clientWidth / 2);
}

// ---------------------------------------------------------------- timer and stage cards
let timerHandle = null, timeLeft = 0, timeTotal = 1, onTimeUp = null;
function startTimer(sec, cb) {
  clearInterval(timerHandle);
  timeLeft = timeTotal = sec;
  onTimeUp = cb;
  updateTimer();
  let last = performance.now();
  timerHandle = setInterval(() => {
    const now = performance.now();
    if (!document.hidden && $("stageOverlay").hidden) timeLeft -= (now - last) / 1000;
    last = now;
    updateTimer();
    if (timeLeft <= 0) { clearInterval(timerHandle); onTimeUp && onTimeUp("time"); }
  }, 200);
}
function stopTimer() { clearInterval(timerHandle); }
function updateTimer() {
  const s = Math.max(0, Math.ceil(timeLeft));
  $("timerText").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  $("timerRing").style.strokeDashoffset = String(97.4 * (1 - Math.max(0, timeLeft) / timeTotal));
  $("timer").classList.toggle("low", timeLeft <= 10);
}
function stageCard(n, title, body, btn = "Let's go!") {
  return new Promise((resolve) => {
    const o = $("stageOverlay");
    o.innerHTML = `<div class="stage-card"><p class="sn">STAGE ${n} OF 3</p><h2>${title}</h2><p>${body}</p><button class="btn btn-gold" id="stageGo">${btn}</button></div>`;
    o.hidden = false;
    gsap.from(".stage-card", { scale: 0.7, opacity: 0, duration: 0.4, ease: "back.out(1.8)" });
    sfx.whoosh();
    $("stageGo").addEventListener("click", () => { sfx.pop(); o.hidden = true; resolve(); }, { once: true });
    setTimeout(() => $("stageGo")?.focus(), 400);
  });
}
function setStage(n, title) {
  S.stage = n;
  $("stageNum").textContent = `Stage ${n} of 3`;
  $("stageTitle").textContent = title;
}
function side(html, actions = "") {
  $("sideBody").innerHTML = html;
  $("sideActions").innerHTML = actions;
}

// ---------------------------------------------------------------- STAGE 1: spot the problem
async function stage1() {
  setStage(1, "Spot the Problem");
  S.problems = TL.findProblems(S.items, S.sources);
  S.reveal = false;
  renderTimeline();
  const set = B();
  await stageCard(1, "Spot the Problem", set.words.s1);
  const target = S.problems.length;
  const hintLeft = () => set.hints - S.hints;
  const refresh = () => {
    side(`<h3>Find ${target} problems</h3>
      <p>Press ▶ or drag along the numbers above the clips to watch. Then <b>tap the problem on the clips</b>.</p>
      <div class="counter">${S.problems.map((p, i) => `<span class="${i < S.found.size ? "on" : ""}">${i + 1}</span>`).join("")}</div>
      <p style="font-size:.82rem">Wrong taps: <b>${S.wrong}</b></p>
      <ul class="found-list">${S.problems.filter((p) => S.found.has(p.id)).map((p) => `<li>${p.label}</li>`).join("")}</ul>`,
      `${set.hints ? `<button class="hint-btn" id="hintBtn" ${hintLeft() <= 0 ? "disabled" : ""}>💡 ${hintLeft() > 0 ? `Hint (${hintLeft()} left)` : "No hints left"}</button>` : ""}
       <button class="btn btn-sky small" id="spotDone">Start fixing ›</button>`);
    $("hintBtn")?.addEventListener("click", () => {
      const p = S.problems.find((x) => !S.found.has(x.id) && x.id !== S.hinted);
      if (!p || hintLeft() <= 0) return;
      S.hints++;
      S.hinted = p.id;
      sfx.sparkle();
      renderTimeline();
      scroller.scrollLeft = Math.max(0, p.from * pps() - 40);
      refresh();
    });
    $("spotDone").addEventListener("click", () => finish("done"));
  };
  refresh();
  let done = false;
  const finish = async (why) => {
    if (done) return;
    done = true;
    stopTimer();
    pause();
    track.removeEventListener("pointerup", onTap);
    const missed = S.problems.filter((p) => !S.found.has(p.id));
    if (missed.length) {
      S.reveal = true;
      renderTimeline();
      toast(why === "time" ? `Time's up! You found ${S.found.size} of ${target}.` : `You found ${S.found.size} of ${target}. The others are marked now.`, 2600);
      await new Promise((r) => setTimeout(r, 2600));
      S.reveal = false;
    } else toast("You found every problem! 🎉");
    S.hinted = null;
    stage2();
  };
  // a tap (not a drag) on the clips counts as a guess
  let downX = 0;
  track.onpointerdown = (e) => { downX = e.clientX; };
  const onTap = (e) => {
    if (Math.abs(e.clientX - downX) > 8) return;
    audio.unlock();
    const r = tl.getBoundingClientRect();
    const t = (e.clientX - r.left) / pps();
    const pad = set.tapPad / pps();
    const hits = S.problems.filter((p) => !S.found.has(p.id) && t >= p.from - pad && t <= p.to + pad);
    S.T = Math.max(0, Math.min(TL.totalDur(S.items), t));
    if (!hits.length) {
      const already = S.problems.some((p) => S.found.has(p.id) && t >= p.from - pad && t <= p.to + pad);
      if (already) { toast("You've already found that one."); placePlayhead(); return; }
      S.wrong++;
      sfx.wrong();
      toast("Nothing wrong there. Look again!", 1400);
      placePlayhead();
      refresh();
      return;
    }
    // the smallest matching area wins (a mistake inside a clip before the whole clip)
    hits.sort((a, b) => (a.to - a.from) - (b.to - b.from));
    S.found.add(hits[0].id);
    if (S.hinted === hits[0].id) S.hinted = null;
    sfx.chime();
    burst(e.clientX, e.clientY, ["✦", "★", "✔"], 10);
    renderTimeline();
    refresh();
    if (S.found.size >= target) setTimeout(() => finish("all"), 700);
  };
  track.addEventListener("pointerup", onTap);
  startTimer(stageTime(1), finish);
}

// ---------------------------------------------------------------- STAGE 2: repair the timeline
async function stage2() {
  setStage(2, "Repair the Timeline");
  track.onpointerdown = null;
  S.selected = null;
  S.T = 0;
  renderTimeline();
  const set = B();
  await stageCard(2, "Repair the Timeline", set.words.s2);
  const tasks0 = TL.editTasks(S.items, S.sources, set, S.startItems);
  const hasOops = tasks0.some((t) => t.type === "oops"), hasGap = tasks0.some((t) => t.type === "gap");
  const hasTrim = tasks0.some((t) => t.type === "junk" && t.kind !== "shake"), hasSplit = tasks0.some((t) => t.type === "junk" && t.kind === "shake");
  const live = S.band.key !== "pro";
  const checklist = () => {
    const tasks = TL.editTasks(S.items, S.sources, set, S.startItems);
    const ok = (type, kind) => tasks.filter((t) => t.type === type && (kind == null || (kind === "shake") === (t.kind === "shake"))).every((t) => t.score >= 0.99);
    const order = TL.scoreOrder(S.items, S.sources, set, S.startItems) >= 39.9;
    const rows = [["order", "Clips in story order", order]];
    if (hasGap) rows.push(["gap", "No gaps", ok("gap")]);
    if (hasOops) rows.push(["oops", "Unwanted clip deleted", ok("oops")]);
    if (hasTrim) rows.push(["trim", "Extra footage trimmed", ok("junk", "floor")]);
    if (hasSplit) rows.push(["split", "Mistake split out and deleted", ok("junk", "shake")]);
    return `<ul class="checks">${rows.map(([, t, v]) => `<li class="${live && v ? "ok" : ""}">${t}</li>`).join("")}</ul>${live ? "" : `<p style="font-size:.8rem">Pro level: the list won't tick itself. Check your edit with ▶.</p>`}`;
  };
  const refresh = () => side(`<h3>Fix the edit</h3>
      <p><b>Move</b> a clip: drag it. <b>Trim</b>: tap a clip, drag its yellow handles. <b>Split</b>: put the playhead on the spot, press ✂ Split. <b>Delete</b>: tap a clip or gap, press 🗑.</p>
      ${checklist()}`, `<button class="btn btn-sky small" id="fixDone">Done fixing ›</button>`);
  S.refreshSide = refresh;
  refresh();
  $("sideActions").addEventListener("click", (e) => { if (e.target.id === "fixDone") finish("done"); });
  let done = false;
  const finish = (why) => {
    if (done) return;
    done = true;
    stopTimer();
    pause();
    S.finishedInTime = why !== "time";
    S.selected = null;
    S.override = null;
    S.refreshSide = null;
    if (why === "time") toast("Time's up! Let's add the transitions.");
    stage3();
  };
  startTimer(stageTime(2), finish);
}
function commit(newItems, keepSel = true) {
  S.history.push(S.items);
  if (S.history.length > 50) S.history.shift();
  S.items = newItems;
  if (!keepSel || !S.items.some((x) => x.id === S.selected)) S.selected = null;
  S.T = Math.min(S.T, TL.totalDur(S.items));
  renderTimeline();
  S.refreshSide && S.refreshSide();
}
$("undoBtn").addEventListener("click", () => {
  if (S.stage !== 2 || !S.history.length) return;
  S.items = S.history.pop();
  sfx.pop();
  renderTimeline();
  S.refreshSide && S.refreshSide();
});
$("splitBtn").addEventListener("click", () => {
  if (S.stage !== 2) return;
  const r = TL.splitAt(S.items, S.sources, S.T);
  if (!r) { toast("Put the playhead inside a clip first (drag along the numbers)."); sfx.wrong(); return; }
  S.selected = r.right.id;
  commit(r.items);
  sfx.snap();
});
$("deleteBtn").addEventListener("click", deleteSelected);
function deleteSelected() {
  if (S.stage !== 2 || !S.selected) return;
  const it = S.items.find((x) => x.id === S.selected);
  if (it && it.kind === "clip" && S.items.filter((x) => x.kind === "clip").length <= 1) { toast("You need at least one clip!"); return; }
  commit(TL.remove(S.items, S.selected), false);
  sfx.whoosh();
}
document.addEventListener("keydown", (e) => {
  if (current !== "game" || e.target.closest("input")) return;
  if (e.key === " ") { e.preventDefault(); play(); }
  else if (S.stage === 2 && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); deleteSelected(); }
  else if (S.stage === 2 && e.key.toLowerCase() === "s") $("splitBtn").click();
  else if (e.key === "ArrowLeft") stepBy(-0.1);
  else if (e.key === "ArrowRight") stepBy(0.1);
  else if (S.stage === 2 && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") $("undoBtn").click();
});

// Dragging clips (reorder) and their handles (trim) in stage 2
track.addEventListener("pointerdown", (e) => {
  if (S.stage !== 2) return;
  const el = e.target.closest(".clip, .gap");
  if (!el) { S.selected = null; renderTimeline(); return; }
  e.preventDefault();
  audio.unlock();
  pause();
  const id = el.dataset.id;
  const it = S.items.find((x) => x.id === id);
  const handle = e.target.closest(".h");
  const startX = e.clientX;
  const before = S.items;
  const p = pps();
  if (handle && it.kind === "clip") {
    // trimming
    const side = handle.dataset.side;
    const orig = side === "in" ? it.in : it.out;
    const src = S.sources[it.src];
    let moved = false;
    const mv = (ev) => {
      const v = orig + (ev.clientX - startX) / p;
      S.items = TL.trim(before, S.sources, id, side, v);
      const now = S.items.find((x) => x.id === id);
      const t = side === "in" ? now.in : Math.max(now.in, now.out - 0.04);
      S.override = { src: src.id, t, label: `${side === "in" ? "New start" : "New end"}: ${t.toFixed(1)} s` };
      moved = true;
      renderTimeline();
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      S.override = null;
      if (moved) { const after = S.items; S.items = before; commit(after); sfx.snap(); } else drawPreview();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    return;
  }
  // select, and drag to reorder
  if (S.selected !== id) { S.selected = id; renderTimeline(); }
  const node = track.querySelector(`[data-id="${id}"]`);
  let dragging = false, line = null, toIndex = null;
  const mv = (ev) => {
    const dx = ev.clientX - startX;
    if (!dragging && Math.abs(dx) < 8) return;
    dragging = true;
    node.classList.add("dragging");
    node.style.transform = `translateX(${dx}px)`;
    const r = tl.getBoundingClientRect();
    const t = (ev.clientX - r.left) / p;
    const others = TL.layoutTimes(before.filter((x) => x.id !== id));
    toIndex = others.filter((o) => (o.start + o.end) / 2 < t).length;
    const at = toIndex < others.length ? others[toIndex].start : (others.length ? others[others.length - 1].end : 0);
    // show where it will land (in the current layout's coordinates)
    const cur = TL.layoutTimes(before);
    const target = toIndex < others.length ? cur.find((c) => c.it.id === others[toIndex].it.id).start : TL.totalDur(before);
    if (!line) { line = document.createElement("div"); line.className = "insert-line"; tl.appendChild(line); }
    line.style.left = target * p + "px";
    void at;
  };
  const up = () => {
    window.removeEventListener("pointermove", mv);
    window.removeEventListener("pointerup", up);
    line && line.remove();
    if (dragging && toIndex != null) {
      const curIndex = before.findIndex((x) => x.id === id);
      if (toIndex !== curIndex) { commit(TL.move(before, id, toIndex)); sfx.snap(); return; }
    }
    renderTimeline();
    if (!dragging && it.kind === "clip") {
      // tapping a clip moves the playhead there, so Split works where you tapped
      const r = tl.getBoundingClientRect();
      S.T = Math.max(0, Math.min(TL.totalDur(S.items), (startX - r.left) / p));
      placePlayhead();
    }
  };
  window.addEventListener("pointermove", mv);
  window.addEventListener("pointerup", up);
});

// ---------------------------------------------------------------- STAGE 3: finish the flow
async function stage3() {
  setStage(3, "Finish the Flow");
  S.T = 0;
  renderTimeline();
  const set = B();
  await stageCard(3, "Finish the Flow", set.words.s3);
  const points = TL.junctionPoints(S.items, S.sources, set);
  const refresh = () => side(`<h3>Choose the transitions</h3><p>The gold diamonds on the timeline show where each one goes.</p>
    ${points.map((j, i) => {
      const J = JUNCTIONS[j.key];
      return `<div class="jq"><b>${i + 1}. ${J.label}</b><p>${J.question}</p><div class="chips">${set.transitionChoices.map((k) => `<button class="chip ${S.choices[j.key] === k ? "sel" : ""}" data-j="${j.key}" data-k="${k}" title="${TRANSITIONS[k].desc}">${TRANSITIONS[k].icon} ${TRANSITIONS[k].name}</button>`).join("")}</div></div>`;
    }).join("")}`,
    `<button class="btn btn-sky small" id="previewBtn">▶ Preview my video</button><button class="btn btn-gold small" id="finishBtn">See my score ›</button>`);
  refresh();
  const sideEl = $("sideBody");
  sideEl.onclick = (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    S.choices[c.dataset.j] = c.dataset.k;
    sfx.pop();
    // show the transition straight away
    const j = points.find((x) => x.key === c.dataset.j);
    if (j && j.at != null) { pause(); S.finalPlay = true; S.T = Math.max(0, j.ending ? j.at - 1.2 : j.at - 0.9); play(); setTimeout(() => { if (!S.onFinalEnd) { pause(); } }, j.ending ? 1300 : 1800); }
    refresh();
  };
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    stopTimer();
    pause();
    sideEl.onclick = null;
    finalPreview();
  };
  $("sideActions").onclick = (e) => {
    if (e.target.id === "previewBtn") { S.finalPlay = true; S.T = 0; S.onFinalEnd = null; play(); }
    if (e.target.id === "finishBtn") finish();
  };
  startTimer(stageTime(3), finish);
}

// Watch the finished video, then show the score.
function finalPreview() {
  $("sideActions").onclick = null;
  side(`<h3>🎬 Your finished edit</h3><p>Here's the Quizmas Event Day video, fixed by you!</p>`, `<button class="btn btn-gold small" id="skipFinal">Skip to my score ›</button>`);
  S.finalPlay = true;
  S.T = 0;
  audio.startMusic();
  const end = () => { S.onFinalEnd = null; audio.stopMusic(); finishGame(); };
  S.onFinalEnd = end;
  $("skipFinal").addEventListener("click", () => { pause(); end(); });
  play();
}

// ---------------------------------------------------------------- results
async function finishGame() {
  S.finalPlay = false;
  stopTimer();
  const set = B();
  const order = TL.scoreOrder(S.items, S.sources, set, S.startItems);
  const edits = TL.scoreEdits(S.items, S.sources, set, S.startItems);
  const trans = TL.scoreTransitions(S.choices, set);
  const spotAcc = Math.max(0, Math.min(1, (S.found.size - S.wrong * set.wrongPenalty * 0.25 - S.hints * 0.5) / S.problems.length));
  const completion = Math.round(((S.finishedInTime ? 5 : 0) + 5 * spotAcc) * 10) / 10;
  const score = Math.round(order + edits.score + trans + completion);
  const fb = TL.feedback({ order: order / 40, edits: edits.score / 30, transition: trans / 20, completion: completion / 10 });
  const done = edits.tasks.filter((t) => t.score >= 0.99).length;
  const seconds = Math.round((performance.now() - S.startedAt) / 1000);
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  S.result = {
    timestamp: new Date().toISOString(),
    name: S.player.name, quizmasId: S.player.id,
    grade: S.grade.label, gradeNumber: S.grade.n, band: S.band.name,
    game: CFG.GAME_ID, gameName: CFG.GAME_NAME,
    attempt: S.attempt, official: S.official,
    score, maxScore: 100, level: TL.level(score),
    breakdown: `${S.grade.label} (${S.band.name}) · Order ${order}/40 · Edits ${edits.score}/30 · Transitions ${trans}/20 · Completion ${completion}/10`,
    progress: `${S.found.size}/${S.problems.length} problems spotted · ${done}/${edits.tasks.length} edits done`,
    orderScore: order, editScore: edits.score, transitionScore: trans, completionScore: completion,
    problemsFound: S.found.size, wrongTaps: S.wrong, hintsUsed: S.hints, transitions: S.choices,
    totalSeconds: seconds, device: coarse ? (Math.min(screen.width, screen.height) < 700 ? "phone" : "tablet") : "computer",
    strength: fb.good, improve: fb.work,
  };
  show("results");
  $("attemptTag").textContent = `${S.official ? "OFFICIAL SCORE" : `PRACTICE ROUND ${S.attempt - 1} · NOT COUNTED`} · ${S.grade.label.toUpperCase()} · ${S.band.name.toUpperCase()} LEVEL`;
  $("levelTitle").textContent = S.result.level;
  $("resultsName").textContent = S.player.name;
  $("fbGood").textContent = fb.good;
  $("fbWork").textContent = fb.work;
  const rows = [["Clip order", order, 40], ["Edits and removals", edits.score, 30], ["Transitions", trans, 20], ["Completion", completion, 10]];
  $("bars").innerHTML = rows.map(([n, v, m]) => `<li><div class="row"><span>${n}</span><span>${v} / ${m}</span></div><div class="bar"><i data-w="${(v / m) * 100}"></i></div></li>`).join("");
  setTimeout(() => document.querySelectorAll(".bars i").forEach((i) => { i.style.width = i.dataset.w + "%"; }), 400);
  const c = { v: 0 };
  $("scoreNum").textContent = "0";
  gsap.to(c, { v: score, duration: 1.4, delay: 0.4, ease: "power2.out", onUpdate: () => { $("scoreNum").textContent = Math.round(c.v); }, onComplete: () => sfx.fanfare() });
  gsap.from(".trophy", { scale: 0, rotation: -30, duration: 0.6, delay: 0.3, ease: "back.out(2.5)" });
  if (score >= 55) setTimeout(() => confetti($("confetti"), 3), 700);
  $("saveStatus").className = "save-status";
  $("saveStatus").textContent = "Saving your score…";
  const st = await saveResult(S.result);
  $("saveStatus").classList.toggle("ok", st === "sent");
  $("saveStatus").textContent = st === "sent" ? (S.official ? "✓ Official score saved to Quizmas." : "✓ Practice round saved (your official score doesn't change).") : st === "queued" ? "✓ Score saved on this device. It will be sent to Quizmas automatically." : "✓ Saved on this device. It will upload when you're back online.";
}

// ---------------------------------------------------------------- boot
function boot() {
  startSnow($("snow"));
  setupEntry();
  $("startBtn").addEventListener("click", () => { audio.unlock(); sfx.pop(); show("entry"); setTimeout(() => $("playerName").focus(), 450); });
  $("againBtn").addEventListener("click", () => {
    sfx.pop();
    $("entryBtn").textContent = "Play a practice round";
    $("attemptNote").textContent = "This round is practice. Your first score stays as your official score.";
    show("entry");
  });
  $("muteBtn").addEventListener("click", () => {
    const m = !audio.isMuted();
    audio.setMuted(m);
    $("muteBtn").firstChild.textContent = m ? "🔇" : "🔊";
  });
  window.addEventListener("resize", () => { if (current === "game" && S.stage) { fitTimeline(); } });
  flush();
  // Staff testing shortcut: ?skip=S2 jumps straight into the game as a test player in that class.
  const skip = PARAMS.get("skip");
  if (skip) {
    import("./grades.js").then(({ gradeById }) => {
      const g = gradeById(skip.toUpperCase()) || gradeById("J2");
      S.grade = g;
      S.band = bandOf(g);
      S.player = { name: "Test Player", id: "TEST-" + g.id };
      $("loader").classList.remove("active");
      current = "entry";
      startGame();
    });
    return;
  }
  runLoader().then(showIntro);
}
boot();
