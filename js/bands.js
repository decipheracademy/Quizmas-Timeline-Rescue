// Timeline Rescue · what changes at each difficulty band.
// starter = Basic 1–3, explorer = Basic 4–6, designer = JSS 1–3, pro = SS 1–3.
//
// layouts: the messy timeline the student is given (two per band, picked at random).
//   "scene"          a clip from the story
//   "gap:1.5"        an empty gap of 1.5 seconds
//   "oops"           a whole unwanted clip (lens cap left on)
// junk: unwanted footage inside a clip: at "start", "end", or "mid" (after `at` seconds of good footage).
export const SETTINGS = {
  starter: {
    scenes: ["title", "arrival", "winner", "ending"],
    layouts: [
      { items: ["title", "winner", "gap:1.5", "arrival", "oops", "ending"], junk: {} },
      { items: ["title", "arrival", "oops", "ending", "gap:1.5", "winner"], junk: {} },
    ],
    time: { 1: 70, 2: 180, 3: 60 }, hints: 2, wrongPenalty: 0.5, tapPad: 22, trimTol: 0.6, zoom: 1,
    junctions: ["ending"], transitionChoices: ["fade", "cut", "spin"],
    words: {
      s1: "Somebody made a mess of the Quizmas Event Day video! Watch it, then tap the things that are wrong on the timeline.",
      s2: "Drag the clips into the right order. Tap a gap or the black “lens cap” clip, then press Delete.",
      s3: "Choose how your video should end, then watch your fixed video!",
    },
  },
  explorer: {
    scenes: ["title", "arrival", "coding", "winner", "ending"],
    layouts: [
      { items: ["title", "coding", "arrival", "gap:1.2", "winner", "ending"], junk: { arrival: [{ where: "end", len: 1.2, kind: "floor" }], coding: [{ where: "mid", at: 1.6, len: 1.1, kind: "shake" }] } },
      { items: ["title", "arrival", "winner", "coding", "gap:1.2", "ending"], junk: { arrival: [{ where: "start", len: 1.2, kind: "floor" }], winner: [{ where: "mid", at: 1.8, len: 1.1, kind: "shake" }] } },
    ],
    time: { 1: 65, 2: 170, 3: 60 }, hints: 1, wrongPenalty: 1, tapPad: 14, trimTol: 0.4, zoom: 1.4,
    junctions: ["winner", "ending"], transitionChoices: ["cut", "dissolve", "flash", "fade", "spin"],
    words: {
      s1: "The Quizmas Event Day video is a mess! Play it, then tap every problem: clips in the wrong place, gaps and unwanted footage.",
      s2: "Reorder the clips, delete gaps, trim extra footage with the clip handles, and use Split to cut out mistakes in the middle.",
      s3: "Pick a transition for each marked moment, then preview your edit.",
    },
  },
  designer: {
    scenes: ["title", "arrival", "coding", "design", "winner", "ending"],
    layouts: [
      { items: ["arrival", "title", "coding", "gap:1", "winner", "design", "ending"], junk: { arrival: [{ where: "start", len: 1, kind: "floor" }], design: [{ where: "mid", at: 1.5, len: 0.9, kind: "shake" }], winner: [{ where: "end", len: 1, kind: "floor" }] } },
      { items: ["title", "design", "arrival", "coding", "gap:1", "ending", "winner"], junk: { coding: [{ where: "start", len: 1, kind: "floor" }], arrival: [{ where: "mid", at: 2, len: 0.9, kind: "shake" }], design: [{ where: "end", len: 1, kind: "floor" }] } },
    ],
    time: { 1: 60, 2: 160, 3: 55 }, hints: 1, wrongPenalty: 1.5, tapPad: 10, trimTol: 0.25, zoom: 1.8,
    junctions: ["arrival", "winner", "ending"], transitionChoices: ["cut", "dissolve", "fade", "slide", "flash", "spin"],
    words: {
      s1: "The Quizmas Event Day edit is broken. Play it and tap every problem you can find on the timeline.",
      s2: "Fix the edit: reorder, close the gaps, trim extra footage and split out the mistake. Zoom in for precise trims.",
      s3: "Choose a transition for each marked moment. Think about what each one says to the viewer.",
    },
  },
  pro: {
    scenes: ["title", "arrival", "coding", "design", "video", "results", "winner", "ending"],
    layouts: [
      { items: ["title", "coding", "arrival", "gap:0.8", "video", "design", "results", "gap:0.6", "ending", "winner"], junk: { arrival: [{ where: "start", len: 0.9, kind: "floor" }], coding: [{ where: "mid", at: 1.4, len: 0.7, kind: "shake" }], video: [{ where: "mid", at: 2.2, len: 0.6, kind: "shake" }], results: [{ where: "end", len: 0.8, kind: "floor" }] } },
      { items: ["arrival", "title", "design", "coding", "gap:0.8", "results", "video", "winner", "gap:0.6", "ending"], junk: { title: [{ where: "end", len: 0.8, kind: "floor" }], design: [{ where: "mid", at: 1.8, len: 0.7, kind: "shake" }], results: [{ where: "start", len: 0.9, kind: "floor" }], winner: [{ where: "mid", at: 1.2, len: 0.6, kind: "shake" }] } },
    ],
    time: { 1: 55, 2: 160, 3: 50 }, hints: 0, wrongPenalty: 2, tapPad: 6, trimTol: 0.12, zoom: 2.4,
    junctions: ["arrival", "design", "winner", "ending"], transitionChoices: ["cut", "dissolve", "fade", "slide", "flash", "spin"],
    words: {
      s1: "A rough cut of the Quizmas Event Day film is full of errors, some only a few frames long. Review it and flag every problem. No hints.",
      s2: "Conform the edit: story order, no gaps, frame-accurate trims (within about 0.1 s) and split out every mistake. Marking is strict.",
      s3: "Choose a transition for each marked edit point. Motivate every choice: continuity, time passing, emphasis, ending.",
    },
  },
};

// Which transitions suit each moment (best = full marks, ok = half marks).
export const JUNCTIONS = {
  arrival: { label: "Opening", question: "From the title into the first scene", best: ["dissolve", "fade"], ok: ["cut", "slide"] },
  design: { label: "Activities", question: "Between two activities happening on the same day", best: ["cut", "slide"], ok: ["dissolve"] },
  winner: { label: "Big moment", question: "Into the winner being announced", best: ["flash"], ok: ["cut", "dissolve"] },
  ending: { label: "The ending", question: "How should the video finish?", best: ["fade"], ok: ["dissolve"] },
};
