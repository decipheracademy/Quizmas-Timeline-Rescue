// Timeline Rescue · the timeline model (clips, gaps, trims, splits) and the marking.
import { SCENES, STORY_ORDER, JUNK_LABEL } from "./scenes.js";
import { JUNCTIONS } from "./bands.js";

let nextId = 1;
const uid = () => `i${nextId++}`;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const MIN_CLIP = 0.3;

// Build the sources (one per clip, with unwanted footage added) and the messy timeline.
export function buildTimeline(set, layout) {
  const sources = {};
  const items = [];
  for (const entry of layout.items) {
    if (entry.startsWith("gap:")) {
      items.push({ id: uid(), kind: "gap", dur: Number(entry.slice(4)) });
      continue;
    }
    const scene = entry;
    const good = SCENES[scene].dur;
    const junk = [];
    let total = good;
    if (scene === "oops") {
      junk.push({ id: uid(), from: 0, to: good, kind: "cap", whole: true });
    } else {
      // place junk: work out source times
      const specs = (layout.junk[scene] || []).slice().sort((a, b) => order(a) - order(b));
      let shift = 0;
      for (const s of specs) {
        if (s.where === "start") { junk.push({ id: uid(), from: 0, to: s.len, kind: s.kind }); shift += s.len; }
        else if (s.where === "mid") { const from = s.at + shift; junk.push({ id: uid(), from, to: from + s.len, kind: s.kind }); shift += s.len; }
        else if (s.where === "end") { const from = good + shift; junk.push({ id: uid(), from, to: from + s.len, kind: s.kind }); shift += s.len; }
      }
      total = good + shift;
    }
    const src = { id: `s_${scene}`, scene, dur: total, junk };
    sources[src.id] = src;
    items.push({ id: uid(), kind: "clip", src: src.id, in: 0, out: total });
  }
  return { sources, items };
}
function order(s) { return s.where === "start" ? 0 : s.where === "mid" ? 1 : 2; }

export const itemDur = (it) => (it.kind === "gap" ? it.dur : it.out - it.in);
export function layoutTimes(items) {
  let t = 0;
  return items.map((it) => { const s = t; t += itemDur(it); return { it, start: s, end: t }; });
}
export const totalDur = (items) => items.reduce((a, it) => a + itemDur(it), 0);

// Editing operations (all return a new items array)
export function splitAt(items, sources, time) {
  const L = layoutTimes(items);
  const hit = L.find((x) => x.it.kind === "clip" && time > x.start + MIN_CLIP / 2 && time < x.end - MIN_CLIP / 2);
  if (!hit) return null;
  const cut = hit.it.in + (time - hit.start);
  const a = { ...hit.it, id: uid(), out: cut };
  const b = { ...hit.it, id: uid(), in: cut };
  const out = items.slice();
  out.splice(items.indexOf(hit.it), 1, a, b);
  return { items: out, left: a, right: b };
}
export function remove(items, id) { return items.filter((x) => x.id !== id); }
export function move(items, id, toIndex) {
  const out = items.slice();
  const i = out.findIndex((x) => x.id === id);
  const [it] = out.splice(i, 1);
  out.splice(Math.max(0, Math.min(out.length, toIndex)), 0, it);
  return out;
}
export function trim(items, sources, id, side, newVal) {
  return items.map((x) => {
    if (x.id !== id) return x;
    const src = sources[x.src];
    if (side === "in") return { ...x, in: Math.max(0, Math.min(newVal, x.out - MIN_CLIP)) };
    return { ...x, out: Math.min(src.dur, Math.max(newVal, x.in + MIN_CLIP)) };
  });
}

// What is on screen at time T of the timeline.
export function frameAt(items, T) {
  const L = layoutTimes(items);
  const hit = L.find((x) => T >= x.start && T < x.end) || L[L.length - 1];
  if (!hit) return null;
  if (hit.it.kind === "gap") return { gap: true, item: hit.it };
  return { item: hit.it, srcTime: hit.it.in + Math.min(T, hit.end - 0.0001) - hit.start };
}

// ---------- problems (for the Spot stage) ----------
const storyIndex = (scene) => STORY_ORDER.indexOf(scene);
// Clips that are out of place = those not in the longest run already in story order.
function misplacedIds(items, sources) {
  const clips = items.filter((x) => x.kind === "clip" && sources[x.src].scene !== "oops");
  const keys = clips.map((x) => storyIndex(sources[x.src].scene) * 100 + x.in);
  const n = keys.length;
  const len = Array(n).fill(1), prev = Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (keys[j] < keys[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
  let best = len.indexOf(Math.max(...len, 0));
  const keep = new Set();
  while (best >= 0) { keep.add(clips[best].id); best = prev[best]; }
  return clips.filter((c) => !keep.has(c.id)).map((c) => c.id);
}
export function findProblems(items, sources) {
  const L = layoutTimes(items);
  const probs = [];
  const mis = new Set(misplacedIds(items, sources));
  for (const x of L) {
    if (x.it.kind === "gap") { probs.push({ id: x.it.id, type: "gap", label: "Gap: an empty black space", from: x.start, to: x.end }); continue; }
    const src = sources[x.src || x.it.src];
    if (src.scene === "oops") { probs.push({ id: x.it.id, type: "oops", label: "Unwanted clip: lens cap left on", from: x.start, to: x.end }); continue; }
    if (mis.has(x.it.id)) probs.push({ id: x.it.id, type: "order", label: `“${SCENES[src.scene].name}” is in the wrong place`, from: x.start, to: x.end });
    for (const j of src.junk) {
      const a = Math.max(j.from, x.it.in), b = Math.min(j.to, x.it.out);
      if (b > a) probs.push({ id: j.id, type: "junk", label: JUNK_LABEL[j.kind], from: x.start + (a - x.it.in), to: x.start + (b - x.it.in) });
    }
  }
  return probs;
}

// ---------- marking ----------
function overlap(a0, a1, b0, b1) { return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)); }
function pairsInOrder(items, sources) {
  const clips = items.filter((x) => x.kind === "clip" && sources[x.src].scene !== "oops");
  const keys = clips.map((x) => storyIndex(sources[x.src].scene) * 100 + x.in);
  let good = 0, all = 0;
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { all++; if (keys[i] < keys[j]) good++; }
  return all ? good / all : 1;
}
function presentFactor(items, sources, scenes) {
  const kept = new Set(items.filter((x) => x.kind === "clip").map((x) => sources[x.src].scene));
  // a story clip counts as present if at least half of its good footage is kept
  let ok = 0;
  for (const sc of scenes) {
    const src = Object.values(sources).find((s) => s.scene === sc);
    if (!src || !kept.has(sc)) continue;
    const goodKept = keptGood(items, src);
    if (goodKept >= SCENES[sc].dur * 0.5) ok++;
  }
  return scenes.length ? ok / scenes.length : 1;
}
function keptRanges(items, src) { return items.filter((x) => x.kind === "clip" && x.src === src.id).map((x) => [x.in, x.out]); }
function keptGood(items, src) {
  let total = 0;
  for (const [a, b] of keptRanges(items, src)) {
    let seg = b - a;
    for (const j of src.junk) seg -= overlap(a, b, j.from, j.to);
    total += seg;
  }
  return total;
}

export function scoreOrder(items, sources, set, startItems) {
  const base = pairsInOrder(startItems, sources);
  const now = pairsInOrder(items, sources);
  const k = base >= 1 ? (now >= 1 ? 1 : 0) : clamp01((now - base) / (1 - base));
  return Math.round(40 * k * presentFactor(items, sources, set.scenes) * 10) / 10;
}

// Every gap, unwanted clip and unwanted section is one editing task.
export function editTasks(items, sources, set, startItems) {
  const tasks = [];
  for (const g of startItems.filter((x) => x.kind === "gap")) {
    const done = !items.some((x) => x.id === g.id);
    tasks.push({ type: "gap", label: "Close the gap", score: done ? 1 : 0 });
  }
  for (const src of Object.values(sources)) {
    const ranges = keptRanges(items, src);
    if (src.scene === "oops") {
      const kept = ranges.reduce((a, [x, y]) => a + (y - x), 0);
      tasks.push({ type: "oops", label: "Delete the lens-cap clip", score: kept < 0.05 ? 1 : 0 });
      continue;
    }
    if (!src.junk.length) continue;
    const goodTotal = SCENES[src.scene].dur;
    const goodLost = Math.max(0, goodTotal - keptGood(items, src));
    const share = goodLost / src.junk.length;
    for (const j of src.junk) {
      const keptJunk = ranges.reduce((a, [x, y]) => a + overlap(x, y, j.from, j.to), 0);
      const len = j.to - j.from;
      const e = keptJunk + share;
      const tol = set.trimTol;
      tasks.push({ type: "junk", kind: j.kind, label: j.kind === "shake" ? "Split out the mistake" : "Trim the extra footage", error: e, score: clamp01(1 - Math.max(0, e - tol) / Math.max(len - tol, tol)) });
    }
  }
  return tasks;
}
export function scoreEdits(items, sources, set, startItems) {
  const tasks = editTasks(items, sources, set, startItems);
  const mean = tasks.length ? tasks.reduce((a, t) => a + t.score, 0) / tasks.length : 1;
  // deleting good story clips also costs edit marks
  return { score: Math.round(30 * mean * presentFactor(items, sources, set.scenes) * 10) / 10, tasks };
}

// The edit points that get a transition choice, worked out from the student's own timeline.
export function junctionPoints(items, sources, set) {
  const L = layoutTimes(items).filter((x) => x.it.kind === "clip");
  return set.junctions.map((key) => {
    if (key === "ending") return { key, at: L.length ? L[L.length - 1].end : 0, ending: true };
    const idx = L.findIndex((x) => sources[x.it.src].scene === key);
    return { key, at: idx > 0 ? L[idx].start : idx === 0 ? 0 : null };
  });
}
export function scoreTransitions(choices, set) {
  const each = set.junctions.map((k) => {
    const j = JUNCTIONS[k], c = choices[k];
    return j.best.includes(c) ? 1 : j.ok.includes(c) ? 0.5 : 0;
  });
  return Math.round(20 * (each.reduce((a, b) => a + b, 0) / (each.length || 1)) * 10) / 10;
}

export function level(score) {
  if (score >= 90) return "Master Editor";
  if (score >= 75) return "Pro Editor";
  if (score >= 55) return "Rising Editor";
  if (score >= 35) return "Junior Editor";
  return "Keep Editing";
}
const FEEDBACK = {
  order: ["Great storytelling: your clips play in the right order.", "Tell the story in order: what happens first goes first. Watch the whole video before you rearrange."],
  edits: ["Clean edits! You removed the gaps and unwanted footage neatly.", "Trim extra footage with the clip handles, and use Split at the start and end of a mistake in the middle, then delete it."],
  transition: ["Smart transitions that suit each moment.", "Use simple cuts between activities, a flash for a big moment and a fade to black for the ending. Avoid flashy spins."],
  completion: ["Sharp eyes: you spotted the problems quickly.", "Play the whole timeline first and look for gaps, black clips and shaky bits before you start fixing."],
};
export function feedback(parts) {
  const e = Object.entries(parts).sort((a, b) => b[1] - a[1]);
  const [bk, bv] = e[0], [wk, wv] = e[e.length - 1];
  return {
    good: bv >= 0.5 ? FEEDBACK[bk][0] : "You took on the Timeline Rescue. Every editor starts with a first cut!",
    work: wv >= 0.95 ? "Smooth edit! Keep practising to edit even faster." : FEEDBACK[wk === bk ? e[e.length - 2][0] : wk][1],
  };
}
