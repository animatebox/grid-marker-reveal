/**
 * AnimateBox.dev — Grid Marker Reveal (HTML/JS)
 * https://animatebox.dev
 *
 * Guttered checkerboard grid blooms from the center while a progress
 * marker zig-zags and grows via FLIP (01 → 02 → 03 → mark). Tiles then
 * collapse horizontally from the center out. Optional SplitText intro.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

/* Classic script — expects window.gsap / Flip / SplitText from vendor/gsap/dist/*.min.js (file:// safe). */
const gsap = globalThis.gsap;
const Flip = globalThis.Flip;
const SplitText = globalThis.SplitText;
if (!gsap) {
  throw new Error(
    "createGridMarkerReveal: window.gsap missing — load ../vendor/gsap/dist/gsap.min.js first",
  );
}
if (!Flip || !SplitText) {
  throw new Error(
    "createGridMarkerReveal: Flip/SplitText missing — load Flip.min.js and SplitText.min.js after gsap.min.js",
  );
}
gsap.registerPlugin(Flip, SplitText);

const DEFAULT_FINAL =
  '<span class="ab-grid-marker-reveal__mark" aria-hidden="true"></span>';

const DEFAULTS = {
  /** Solid fill behind the tile grid */
  preloaderBg: "#0b0b0c",
  /** Primary tile fill */
  tileColor: "#2e2e32",
  /** Alternating checker tile fill */
  tileAltColor: "#3a3a40",
  /** Stop-cell fill before activation */
  stopColor: "#f3f1ec",
  /** Stop-cell fill after the marker leaves */
  stopActiveColor: "#8a8a90",
  /** Progress marker square fill */
  markerBg: "#f3f1ec",
  /** Progress marker label color */
  markerFg: "#0b0b0c",
  /** Gap between tiles (CSS length) */
  gap: "2px",
  /** Labels shown at the first three marker stops */
  progressLabels: ["01", "02", "03"],
  /** HTML injected into the marker at the final stop */
  finalContent: DEFAULT_FINAL,
  /** Marker scale multipliers per hop (relative to tile size) */
  markerScales: [1, 1.15, 1.35, 1.55],
  /** Delay before the intro timeline starts (seconds) */
  startDelay: 0.55,
  /** Max tile edge on desktop (px) — larger = fewer tweens */
  desktopMaxTile: 110,
  /** Max tile edge below desktopBreakpoint (px) */
  mobileMaxTile: 64,
  /** Viewport width that switches desktop tile sizing */
  desktopBreakpoint: 1000,
  /** Horizontal offset for the first stop (columns left of center) */
  firstStopOffset: 4,
  /** Mobile equivalent of firstStopOffset */
  mobileFirstStopOffset: 2,
  /** Tile bloom / fade-in window (seconds) */
  fadeDuration: 2.1,
  /** Marker hop duration (seconds) */
  hopDuration: 0.75,
  /** Tile collapse duration (seconds) */
  collapseDuration: 0.85,
  /** Pause after final hop before collapse (seconds) */
  collapseDelay: 0.35,
  /**
   * Optional page reveal selectors (SplitText).
   * Element | CSS selector | null
   */
  revealTitle: null,
  revealSubtitle: null,
  revealNav: null,
  /** Skip after first complete in this browser tab session */
  oncePerSession: false,
  /** sessionStorage key when oncePerSession is true */
  sessionKey: "ab-grid-marker-reveal-done",
  /** Called after the overlay has finished and detached */
  onComplete: null,
  /** Force full motion even when reduced-motion is on (record harness) */
  forceMotion: false,
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );
}

function markSessionDone(key) {
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    /* private mode / blocked storage */
  }
}

function hasSeenThisSession(key) {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function resolveEl(value) {
  if (!value) return null;
  if (typeof value === "string") return document.querySelector(value);
  return value;
}

function resolveAll(value) {
  if (!value) return [];
  if (typeof value === "string") return Array.from(document.querySelectorAll(value));
  if (value instanceof Element) return [value];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value.length === "number") return Array.from(value);
  return [];
}

function snapToOdd(value) {
  return value % 2 === 0 ? value - 1 : value;
}

function parseGapPx(gap) {
  const n = Number.parseFloat(String(gap ?? "2"));
  return Number.isFinite(n) ? n : 2;
}

function applyTheme(root, opts) {
  root.style.setProperty("--ab-gmr-bg", opts.preloaderBg);
  root.style.setProperty("--ab-gmr-tile", opts.tileColor);
  root.style.setProperty("--ab-gmr-tile-alt", opts.tileAltColor);
  root.style.setProperty("--ab-gmr-stop", opts.stopColor);
  root.style.setProperty("--ab-gmr-stop-active", opts.stopActiveColor);
  root.style.setProperty("--ab-gmr-marker-bg", opts.markerBg);
  root.style.setProperty("--ab-gmr-marker-fg", opts.markerFg);
  root.style.setProperty("--ab-gmr-gap", opts.gap);
}

function labelHtml(label) {
  return `<p>${String(label)}</p>`;
}

/**
 * @param {HTMLElement | string} target Host element or selector
 * @param {Partial<typeof DEFAULTS>} options
 * @returns {{ destroy: () => void; setOptions: (next: object) => void; replay: () => void }}
 */
function createGridMarkerReveal(target, options = {}) {
  const host =
    typeof target === "string" ? document.querySelector(target) : target;
  if (!host) throw new Error("createGridMarkerReveal: root element not found");

  const opts = { ...DEFAULTS, ...options };
  if (Array.isArray(options.progressLabels)) {
    opts.progressLabels = options.progressLabels.slice();
  }
  if (Array.isArray(options.markerScales)) {
    opts.markerScales = options.markerScales.slice();
  }

  let disposed = false;
  let finished = false;
  let runId = 0;
  let tl = null;
  let splits = [];
  let tiles = [];
  let gridEl = null;
  let bgEl = null;
  let markerEl = null;
  let markerInner = null;
  let liveEl = null;
  let tileSize = 0;
  let gapPx = 2;
  let totalColumns = 0;
  let totalRows = 0;

  const root = document.createElement("div");
  root.className = "ab-grid-marker-reveal";
  root.dataset.animatebox = "grid-marker-reveal";
  root.dataset.abBrand = "AnimateBox.dev";
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  root.setAttribute("aria-label", "Loading");
  if (opts.forceMotion) root.dataset.forceMotion = "true";
  applyTheme(root, opts);

  function revertSplits() {
    splits.forEach((split) => {
      try {
        split.revert();
      } catch {
        /* already reverted */
      }
    });
    splits = [];
  }

  function killTweens() {
    if (tl) {
      tl.kill();
      tl = null;
    }
    if (markerEl) gsap.killTweensOf(markerEl);
    if (tiles.length) gsap.killTweensOf(tiles);
  }

  function teardownDom() {
    root.dataset.abDone = "true";
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  function clearShell() {
    killTweens();
    while (root.firstChild) root.removeChild(root.firstChild);
    tiles = [];
    gridEl = null;
    bgEl = null;
    markerEl = null;
    markerInner = null;
    liveEl = null;
  }

  function markerOffsetFor(tile, scale) {
    const preloaderRect = root.getBoundingClientRect();
    const tileRect = tile.getBoundingClientRect();
    const size = tileSize * scale;
    const left =
      tileRect.left - preloaderRect.left - (size - tileSize) / 2;
    const top = tileRect.top - preloaderRect.top - (size - tileSize) / 2;
    return { left, top, width: size, height: size };
  }

  function setMarkerContent(html) {
    if (!markerInner) return;
    markerInner.innerHTML = html;
  }

  function moveMarkerTo(tile, html, scale) {
    if (!markerEl || !tile) return;
    try {
      Flip.killFlipsOf(markerEl);
      const startState = Flip.getState(markerEl);
      gsap.set(markerEl, markerOffsetFor(tile, scale));
      setMarkerContent(html);
      Flip.from(startState, {
        duration: Math.max(0.2, Number(opts.hopDuration) || DEFAULTS.hopDuration),
        ease: "power2.inOut",
      });
    } catch {
      gsap.set(markerEl, markerOffsetFor(tile, scale));
      setMarkerContent(html);
    }
  }

  function buildGrid() {
    clearShell();
    applyTheme(root, opts);
    gapPx = parseGapPx(opts.gap);

    bgEl = document.createElement("div");
    bgEl.className = "ab-grid-marker-reveal__bg";
    bgEl.setAttribute("aria-hidden", "true");

    gridEl = document.createElement("div");
    gridEl.className = "ab-grid-marker-reveal__grid";
    gridEl.setAttribute("aria-hidden", "true");

    markerEl = document.createElement("div");
    markerEl.className = "ab-grid-marker-reveal__marker";
    markerEl.setAttribute("aria-hidden", "true");
    markerInner = document.createElement("div");
    markerInner.className = "ab-grid-marker-reveal__marker-inner";
    markerEl.appendChild(markerInner);

    liveEl = document.createElement("p");
    liveEl.className = "ab-grid-marker-reveal__live";
    liveEl.textContent = "Loading";

    root.appendChild(bgEl);
    root.appendChild(gridEl);
    root.appendChild(markerEl);
    root.appendChild(liveEl);

    if (!root.parentNode) host.appendChild(root);

    const isDesktop = window.innerWidth >= Number(opts.desktopBreakpoint || 1000);
    const maxTileSize = isDesktop
      ? Number(opts.desktopMaxTile) || DEFAULTS.desktopMaxTile
      : Number(opts.mobileMaxTile) || DEFAULTS.mobileMaxTile;

    const columnCount = snapToOdd(Math.floor(window.innerWidth / maxTileSize));
    const rowCount = snapToOdd(Math.floor(window.innerHeight / maxTileSize));

    const cellPitch = Math.min(
      window.innerWidth / columnCount,
      window.innerHeight / rowCount,
    );
    tileSize = Math.max(12, cellPitch - gapPx);

    totalColumns = columnCount + 2;
    totalRows = rowCount + 2;

    gridEl.style.width = `${totalColumns * tileSize + (totalColumns - 1) * gapPx}px`;
    gridEl.style.height = `${totalRows * tileSize + (totalRows - 1) * gapPx}px`;

    tiles = [];
    for (let i = 0; i < totalColumns * totalRows; i += 1) {
      const col = i % totalColumns;
      const row = Math.floor(i / totalColumns);
      const tile = document.createElement("div");
      tile.className = "ab-grid-marker-reveal__tile";
      if ((row + col) % 2 === 1) tile.classList.add("is-alt");
      tile.style.width = `${tileSize}px`;
      tile.style.height = `${tileSize}px`;
      gridEl.appendChild(tile);
      tiles.push(tile);
    }

    const middleRow = Math.floor(totalRows / 2);
    const centerColumn = Math.floor(totalColumns / 2);
    const tileAt = (row, col) => {
      const r = Math.max(0, Math.min(totalRows - 1, row));
      const c = Math.max(0, Math.min(totalColumns - 1, col));
      return tiles[r * totalColumns + c];
    };

    const firstOff = isDesktop
      ? Number(opts.firstStopOffset) || DEFAULTS.firstStopOffset
      : Number(opts.mobileFirstStopOffset) || DEFAULTS.mobileFirstStopOffset;

    // Zig-zag: mid-left → above-center → below-right → center
    const firstStop = tileAt(middleRow, centerColumn - firstOff);
    const secondStop = tileAt(middleRow - 1, centerColumn);
    const thirdStop = tileAt(middleRow + 1, centerColumn + Math.max(1, Math.floor(firstOff / 2)));
    const finalStop = tileAt(middleRow, centerColumn);

    return {
      firstStop,
      secondStop,
      thirdStop,
      finalStop,
      middleRow,
      centerColumn,
    };
  }

  function prepareReveal() {
    revertSplits();
    const titleEl = resolveEl(opts.revealTitle);
    const subtitleEl = resolveEl(opts.revealSubtitle);
    const navEls = resolveAll(opts.revealNav);

    const titleChars = [];
    const subtitleLines = [];
    const navWords = [];

    try {
      if (titleEl) {
        const split = SplitText.create(titleEl, {
          type: "chars",
          charsClass: "ab-gmr-char",
          mask: "chars",
        });
        splits.push(split);
        titleChars.push(...split.chars);
      }

      if (subtitleEl) {
        const split = SplitText.create(subtitleEl, {
          type: "lines",
          linesClass: "ab-gmr-line",
          mask: "lines",
        });
        splits.push(split);
        subtitleLines.push(...split.lines);
      }

      navEls.forEach((el) => {
        const split = SplitText.create(el, {
          type: "words",
          wordsClass: "ab-gmr-word",
          mask: "words",
        });
        splits.push(split);
        navWords.push(...split.words);
      });
    } catch {
      /* SplitText unavailable — page copy stays static */
    }

    if (titleChars.length) gsap.set(titleChars, { y: "110%", opacity: 0 });
    if (subtitleLines.length) gsap.set(subtitleLines, { x: "12%", opacity: 0 });
    if (navWords.length) gsap.set(navWords, { y: "-100%", opacity: 0 });

    return { titleChars, subtitleLines, navWords };
  }

  function finishExit() {
    if (disposed) return;
    finished = true;
    killTweens();
    if (opts.oncePerSession) markSessionDone(opts.sessionKey);
    teardownDom();
    if (typeof opts.onComplete === "function") opts.onComplete();
  }

  function runReduced(stops, reveal) {
    const { firstStop, secondStop, thirdStop, finalStop } = stops;
    const scales = opts.markerScales || DEFAULTS.markerScales;

    [firstStop, secondStop, thirdStop, finalStop].forEach((tile) => {
      if (tile) tile.classList.add("is-stop");
    });
    gsap.set(tiles, { opacity: 1, scaleX: 1, scaleY: 1 });
    gsap.set(markerEl, markerOffsetFor(finalStop, scales[3] ?? 1.55));
    setMarkerContent(opts.finalContent || DEFAULT_FINAL);

    if (bgEl && bgEl.parentNode) bgEl.parentNode.removeChild(bgEl);
    bgEl = null;

    gsap.set(tiles, { scaleX: 0, transformOrigin: "center center" });
    gsap.set(markerEl, { scaleX: 0, scaleY: 0, transformOrigin: "center center" });

    const { titleChars, subtitleLines, navWords } = reveal;
    if (titleChars.length) gsap.set(titleChars, { y: "0%", opacity: 1 });
    if (subtitleLines.length) gsap.set(subtitleLines, { x: "0%", opacity: 1 });
    if (navWords.length) gsap.set(navWords, { y: "0%", opacity: 1 });

    liveEl.textContent = "Page ready";
    root.setAttribute("aria-label", "Page ready");
    finishExit();
  }

  function runSequence() {
    if (disposed) return;
    const id = ++runId;
    finished = false;
    killTweens();
    revertSplits();

    root.dataset.abDone = "false";
    root.setAttribute("aria-label", "Loading");

    const stops = buildGrid();
    const { firstStop, secondStop, thirdStop, finalStop } = stops;
    const reveal = prepareReveal();

    if (!root.parentNode) host.appendChild(root);
    if (liveEl) liveEl.textContent = "Loading";

    const labels = Array.isArray(opts.progressLabels)
      ? opts.progressLabels
      : DEFAULTS.progressLabels;
    const scales = Array.isArray(opts.markerScales)
      ? opts.markerScales
      : DEFAULTS.markerScales;
    const label0 = labels[0] ?? "01";
    const label1 = labels[1] ?? "02";
    const label2 = labels[2] ?? "03";
    const scale0 = scales[0] ?? 1;
    const scale1 = scales[1] ?? 1.15;
    const scale2 = scales[2] ?? 1.35;
    const scale3 = scales[3] ?? 1.55;

    const markerStops = [firstStop, secondStop, thirdStop, finalStop].filter(
      Boolean,
    );
    markerStops.forEach((tile) => tile.classList.add("is-stop"));

    const fadeInTiles = tiles.filter((tile) => !markerStops.includes(tile));
    gsap.set(fadeInTiles, { opacity: 0, scaleX: 1, scaleY: 1 });
    gsap.set(markerStops, { opacity: 1, scaleX: 1, scaleY: 1 });
    gsap.set(markerEl, {
      scaleX: 1,
      scaleY: 1,
      ...markerOffsetFor(firstStop, scale0),
    });
    setMarkerContent(labelHtml(label0));

    if (prefersReducedMotion() && !opts.forceMotion) {
      runReduced(stops, reveal);
      return;
    }

    const startDelay = Math.max(0, Number(opts.startDelay) || DEFAULTS.startDelay);
    const fadeDuration = Math.max(
      0.2,
      Number(opts.fadeDuration) || DEFAULTS.fadeDuration,
    );
    const collapseDuration = Math.max(
      0.2,
      Number(opts.collapseDuration) || DEFAULTS.collapseDuration,
    );
    const collapseDelay = Math.max(
      0,
      Number(opts.collapseDelay) || DEFAULTS.collapseDelay,
    );

    const { titleChars, subtitleLines, navWords } = reveal;

    tl = gsap.timeline({
      delay: startDelay,
      onComplete() {
        if (id !== runId || disposed) return;
        liveEl.textContent = "Page ready";
        root.setAttribute("aria-label", "Page ready");
        finishExit();
      },
    });

    // Avoid ticker starvation from hundreds of micro-tweens
    gsap.ticker.lagSmoothing(0);

    // Edges → center bloom via total amount (keeps tween count lighter)
    tl.to(
      fadeInTiles,
      {
        opacity: 1,
        duration: 0.35,
        stagger: { amount: fadeDuration, from: "end" },
        ease: "none",
      },
      0,
    );

    tl.add(() => {
      if (id !== runId || disposed) return;
      if (firstStop) firstStop.classList.add("is-stop-active");
      moveMarkerTo(secondStop, labelHtml(label1), scale1);
    }, 0.55);

    tl.add(() => {
      if (id !== runId || disposed) return;
      if (secondStop) secondStop.classList.add("is-stop-active");
      moveMarkerTo(thirdStop, labelHtml(label2), scale2);
    }, 1.45);

    tl.add(() => {
      if (id !== runId || disposed) return;
      if (thirdStop) thirdStop.classList.add("is-stop-active");
      moveMarkerTo(finalStop, opts.finalContent || DEFAULT_FINAL, scale3);
    }, 2.4);

    tl.add(() => {
      if (id !== runId || disposed) return;
      if (bgEl && bgEl.parentNode) bgEl.parentNode.removeChild(bgEl);
      bgEl = null;
    }, 2.6);

    const collapsingTiles = tiles.filter((tile) => tile !== finalStop);

    tl.to(
      collapsingTiles,
      {
        scaleX: 0,
        transformOrigin: "center center",
        duration: collapseDuration,
        stagger: { amount: 0.55, from: "end" },
        ease: "power3.inOut",
      },
      `+=${collapseDelay}`,
    );

    tl.to(
      [finalStop, markerEl].filter(Boolean),
      {
        scaleX: 0,
        scaleY: 0,
        transformOrigin: "center center",
        duration: collapseDuration * 0.9,
        ease: "power3.inOut",
      },
      "<0.15",
    );

    if (titleChars.length) {
      tl.to(
        titleChars,
        {
          y: "0%",
          opacity: 1,
          duration: 0.9,
          ease: "power3.out",
          stagger: { each: 0.035, from: "start" },
        },
        "<0.45",
      );
    }

    if (subtitleLines.length) {
      tl.to(
        subtitleLines,
        {
          x: "0%",
          opacity: 1,
          duration: 0.85,
          ease: "power3.out",
          stagger: 0.08,
        },
        titleChars.length ? "<0.35" : "<0.45",
      );
    }

    if (navWords.length) {
      tl.to(
        navWords,
        {
          y: "0%",
          opacity: 1,
          duration: 0.75,
          ease: "power3.out",
          stagger: 0.05,
        },
        "<0.2",
      );
    }
  }

  if (opts.oncePerSession && hasSeenThisSession(opts.sessionKey)) {
    markSessionDone(opts.sessionKey);
    if (typeof opts.onComplete === "function") opts.onComplete();
  } else {
    runSequence();
  }

  return {
    setOptions(next = {}) {
      if (disposed) return;
      Object.assign(opts, next);
      if (Array.isArray(next.progressLabels)) {
        opts.progressLabels = next.progressLabels.slice();
      }
      if (Array.isArray(next.markerScales)) {
        opts.markerScales = next.markerScales.slice();
      }
      if (opts.forceMotion) root.dataset.forceMotion = "true";
      else delete root.dataset.forceMotion;
      applyTheme(root, opts);
    },
    replay() {
      if (disposed) return;
      try {
        sessionStorage.removeItem(opts.sessionKey);
      } catch {
        /* ignore */
      }
      runSequence();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      finished = true;
      killTweens();
      revertSplits();
      if (root.parentNode) root.parentNode.removeChild(root);
    },
  };
}

globalThis.createGridMarkerReveal = createGridMarkerReveal;
globalThis.gridMarkerRevealDefaults = DEFAULTS;
