const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const repoDir = path.resolve(__dirname, "..");
const harbinIndexPath = path.join(repoDir, "harbin/index.html");
const templatePath = path.join(repoDir, "src/harbin/template.html");
const appPath = path.join(repoDir, "src/harbin/app.js");

// =========================================================================
// 1. BUNDLE INTEGRITY CHECKS
// =========================================================================
const harbinHtml = fs.readFileSync(harbinIndexPath, "utf8");
const templateHtml = fs.readFileSync(templatePath, "utf8");
const harbinBytes = Buffer.byteLength(harbinHtml, "utf8");

assert(harbinBytes > 100 * 1024, "Bundled harbin/index.html unexpectedly small");
assert(harbinBytes < 600 * 1024, `Bundled harbin/index.html too large: ${harbinBytes} bytes`);
assert(!/\/\*__[A-Z0-9_]+__\*\//.test(harbinHtml), "Unresolved placeholders in bundled harbin/index.html");
assert(!/tailwindcss\.min\.js/.test(harbinHtml), "External Tailwind CDN script must be removed when compiled CSS is inlined");
assert(harbinHtml.includes("全部 (60)") && templateHtml.includes("全部 (60)"), "Filter button must say 全部 (60)");
assert(!harbinHtml.includes("豫章图志") && !harbinHtml.includes("滕王阁"), "Harbin HTML must not leak Nanchang titles");
assert(harbinHtml.includes('href="../"'), "Harbin HTML must include city switcher link back to ../");

console.log(`[PASS] Harbin bundle integrity: ${(harbinBytes / 1024).toFixed(1)} KB (${harbinBytes} bytes) zero-CDN harbin/index.html verified.`);

// =========================================================================
// 2. MOCK DOM / SVG ENGINE FOR HEADLESS VM EXECUTION OF D3 v7 + ROUGH.JS
// =========================================================================
function makeClassList(el) {
  const getSet = () => {
    const raw = (el.attributes.class || "").trim();
    return raw ? raw.split(/\s+/) : [];
  };
  const writeSet = (arr) => {
    const unique = Array.from(new Set(arr.filter(Boolean)));
    if (unique.length) el.attributes.class = unique.join(" ");
    else delete el.attributes.class;
  };
  return {
    contains: (c) => getSet().includes(c),
    add: (...cs) => writeSet([...getSet(), ...cs]),
    remove: (...cs) => writeSet(getSet().filter((x) => !cs.includes(x))),
    toggle: (c, force) => {
      const has = getSet().includes(c);
      const want = force === undefined ? !has : Boolean(force);
      if (want && !has) writeSet([...getSet(), c]);
      if (!want && has) writeSet(getSet().filter((x) => x !== c));
      return want;
    }
  };
}

function makeStyleProxy() {
  const map = {};
  return {
    setProperty: (k, v) => { map[k] = v; },
    removeProperty: (k) => { delete map[k]; },
    getPropertyValue: (k) => map[k] || "",
    get display() { return map.display || ""; },
    set display(v) { map.display = v; },
    get width() { return map.width || ""; },
    set width(v) { map.width = v; },
    get left() { return map.left || ""; },
    set left(v) { map.left = v; },
    get top() { return map.top || ""; },
    set top(v) { map.top = v; },
    get cursor() { return map.cursor || ""; },
    set cursor(v) { map.cursor = v; },
    get pointerEvents() { return map["pointer-events"] || ""; },
    set pointerEvents(v) { map["pointer-events"] = v; },
    _map: map
  };
}

function createMockDOM() {
  const listeners = new Map();

  class MockNode {
    constructor(tagName) {
      this.nodeType = 1;
      this.tagName = tagName;
      this.nodeName = tagName;
      this.attributes = {};
      this.children = [];
      this.parentNode = null;
      this._text = "";
      this._listeners = {};
      this.classList = makeClassList(this);
      this.style = makeStyleProxy();
    }
    get parentElement() { return this.parentNode; }
    get childNodes() { return this.children; }
    get firstChild() { return this.children[0] || null; }
    get ownerDocument() { return doc; }
    get id() { return this.attributes.id || ""; }
    set id(v) { this.attributes.id = String(v); }
    get className() { return this.attributes.class || ""; }
    set className(v) { this.attributes.class = String(v); }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
    set textContent(v) { this._text = String(v ?? ""); this.children = []; }
    get ownerSVGElement() {
      let p = this;
      while (p) { if (p.tagName.toLowerCase() === "svg") return p; p = p.parentNode; }
      return null;
    }
    set innerHTML(v) {
      if (!v) { this.children = []; this._text = ""; return; }
      this.children = [];
      this._text = String(v);
      if (this._text.includes("<input")) {
        const inp = new MockNode("input");
        inp.checked = this._text.includes("checked");
        this.appendChild(inp);
      }
    }
    get innerHTML() { return this._text; }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
    removeAttribute(k) { delete this.attributes[k]; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      const idx = this.children.indexOf(ref);
      if (idx === -1) return this.appendChild(child);
      child.parentNode = this;
      this.children.splice(idx, 0, child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    cloneNode() { return new MockNode(this.tagName); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900 }; }
    addEventListener(type, fn) {
      if (!this._listeners[type]) this._listeners[type] = [];
      this._listeners[type].push(fn);
    }
    removeEventListener(type, fn) {
      if (!this._listeners[type]) return;
      this._listeners[type] = this._listeners[type].filter((f) => f !== fn);
    }
    dispatchEvent(evt) {
      const e = evt || { type: "event" };
      if (!e.target) e.target = this;
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      const list = this._listeners[e.type] || [];
      list.forEach((fn) => fn(e));
      return true;
    }
    click() {
      this.dispatchEvent({ type: "click", target: this, preventDefault: () => {}, stopPropagation: () => {} });
    }
    matches(sel) {
      const parts = sel.trim().split(/\s+/);
      const token = parts[parts.length - 1];
      if (parts.length === 2) {
        if (!matchesSimple(this, token)) return false;
        let p = this.parentNode;
        while (p) {
          if (matchesSimple(p, parts[0])) return true;
          p = p.parentNode;
        }
        return false;
      }
      return matchesSimple(this, token);
    }
    querySelectorAll(selector) {
      const res = [];
      const visit = (n) => {
        for (const c of n.children) {
          if (c.matches(selector)) res.push(c);
          visit(c);
        }
      };
      visit(this);
      return res;
    }
    querySelector(selector) {
      const all = this.querySelectorAll(selector);
      return all[0] || null;
    }
  }

  function matchesSimple(el, s) {
    let rem = s;
    const attrMatch = rem.match(/\[([^\]=]+)(?:="([^"]*)")?\]$/);
    if (attrMatch) {
      rem = rem.slice(0, attrMatch.index);
      const val = el.getAttribute(attrMatch[1]);
      if (attrMatch[2] !== undefined ? val !== attrMatch[2] : val === null) return false;
    }
    if (!rem) return true;
    if (rem.startsWith("#")) return el.id === rem.slice(1);
    if (rem.startsWith(".")) return el.classList.contains(rem.slice(1));
    if (rem.includes(".")) {
      const [tag, cls] = rem.split(".");
      return el.tagName.toLowerCase() === tag.toLowerCase() && el.classList.contains(cls);
    }
    return el.tagName.toLowerCase() === rem.toLowerCase();
  }

  const doc = {
    readyState: "complete",
    documentElement: new MockNode("html"),
    body: new MockNode("body"),
    createElementNS: (_ns, tag) => new MockNode(tag),
    createElement: (tag) => new MockNode(tag),
    getElementById: (id) => doc.documentElement.querySelector(`#${id}`),
    querySelector: (s) => doc.documentElement.querySelector(s),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    addEventListener: (t, fn) => {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    }
  };
  doc.documentElement.appendChild(doc.body);

  const main = new MockNode("main");
  const header = new MockNode("header");
  const aside = new MockNode("aside");
  aside.id = "sideDrawer";
  aside.setAttribute("class", "hidden shrink-0 w-[320px]");
  doc.body.appendChild(header);
  doc.body.appendChild(main);
  doc.body.appendChild(aside);

  const svg = new MockNode("svg");
  svg.id = "atlasSvg";
  svg.viewBox = { baseVal: { x: 0, y: 0, width: 1440, height: 900 } };
  const defs = new MockNode("defs");
  const geoPathDefs = new MockNode("g"); geoPathDefs.id = "geoPathDefs";
  const inkArrowPath = new MockNode("path"); inkArrowPath.id = "inkArrowPath";
  defs.appendChild(geoPathDefs); defs.appendChild(inkArrowPath);
  const paperRect = new MockNode("rect"); paperRect.id = "paperRect";
  const viewport = new MockNode("g"); viewport.id = "viewport";
  ["grid", "contours", "parcels", "water", "roads", "walls", "trees", "landmarks", "events", "geotext"].forEach((id) => {
    const g = new MockNode("g"); g.id = `layer-${id}`;
    viewport.appendChild(g);
  });
  const screenLabels = new MockNode("g"); screenLabels.id = "layer-screen-labels";
  const scrollFrame = new MockNode("g"); scrollFrame.id = "layer-scroll-frame";
  svg.appendChild(defs); svg.appendChild(paperRect); svg.appendChild(viewport);
  svg.appendChild(screenLabels); svg.appendChild(scrollFrame);
  main.appendChild(svg);

  const ids = [
    "hudYear", "hudCityName", "themeToggleBtn", "toggleDrawerBtn", "metricPattern", "metricBridges",
    "miniEventBar", "miniYear", "miniTitle", "miniSummary", "miniPrevBtn", "miniNextBtn", "miniOpenDetailBtn",
    "zoomInBtn", "zoomOutBtn", "resetCamBtn", "mapTooltip", "tooltipTag", "tooltipTitle", "tooltipSub",
    "drawerBackdrop", "closeDrawerBtn", "spotBadge", "spotYear", "spotCategory", "refocusSpotBtn",
    "spotTitle", "spotDesc", "spotSignificance", "prevEventBtn", "nextEventBtn",
    "panel-events", "filterAllEvents", "filterEraEvents", "eraPanelSpan", "eventList",
    "panel-landmarks", "landmarkCountBadge", "landmarkList", "panel-layers", "layerToggles",
    "playTourBtn", "playIcon", "playLabel", "eraStrip", "timelineFill", "timelinePins", "yearScrubber",
    "scrubberKnob", "timelineYearBadge"
  ];
  ids.forEach((id) => {
    const el = new MockNode(id === "yearScrubber" ? "input" : "div");
    el.id = id;
    if (id === "miniEventBar" || id === "mapTooltip" || id === "drawerBackdrop" || id === "panel-landmarks" || id === "panel-layers") {
      el.setAttribute("class", "hidden");
    }
    doc.body.appendChild(el);
  });
  ["oldcity", "urban", "greater", "jinyuan"].forEach((f) => {
    const b = new MockNode("button");
    b.setAttribute("class", "view-btn");
    b.setAttribute("data-focus", f);
    header.appendChild(b);
  });
  ["events", "landmarks", "layers"].forEach((t) => {
    const b = new MockNode("button");
    b.setAttribute("class", "tab-btn");
    b.setAttribute("data-tab", t);
    aside.appendChild(b);
  });

  const winListeners = {};
  const win = {
    document: doc,
    navigator: { maxTouchPoints: 0, userAgent: "NodeVM" },
    Node: MockNode,
    Element: MockNode,
    SVGElement: MockNode,
    HTMLElement: MockNode,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: (t, fn) => {
      if (!winListeners[t]) winListeners[t] = [];
      winListeners[t].push(fn);
    },
    dispatchEvent: (e) => (winListeners[e.type] || []).forEach((fn) => fn(e)),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance: { now: () => Date.now() },
    requestAnimationFrame: (cb) => { cb(Date.now()); return 1; },
    cancelAnimationFrame: () => {},
    Math, Date, console, Map, Set, Array, Object, Number, String, Boolean, Float64Array, Int32Array
  };
  doc.defaultView = win;
  win.window = win;
  win.self = win;
  win.globalThis = win;
  return { doc, win, svg, viewport, screenLabels, scrollFrame, aside };
}

const { doc, viewport, screenLabels, scrollFrame, aside } = createMockDOM();
const ctx = vm.createContext(doc.defaultView);

const d3Src = fs.readFileSync(path.join(repoDir, "node_modules/d3/dist/d3.min.js"), "utf8");
const roughSrc = fs.readFileSync(path.join(repoDir, "node_modules/roughjs/bundled/rough.js"), "utf8");
const appSrc = fs.readFileSync(appPath, "utf8");

vm.runInContext(d3Src, ctx, { filename: "d3.min.js" });
vm.runInContext(roughSrc, ctx, { filename: "rough.js" });
vm.runInContext(appSrc, ctx, { filename: "src/harbin/app.js" });

const atlas = ctx.__HARBIN_ATLAS__;
assert(atlas, "__HARBIN_ATLAS__ must initialize cleanly without runtime errors");

// =========================================================================
// 3. CHRONICLE INTEGRITY VERIFICATION
// =========================================================================
assert.strictEqual(atlas.ERAS.length, 14, `Expected 14 eras, got ${atlas.ERAS.length}`);
assert.strictEqual(atlas.ERAS[0].start, 1115, "Chronicle must begin at 1115");
assert.strictEqual(atlas.ERAS[atlas.ERAS.length - 1].end, 2026, "Chronicle must end at 2026");
for (let i = 1; i < atlas.ERAS.length; i++) {
  assert.strictEqual(atlas.ERAS[i].start, atlas.ERAS[i - 1].end + 1, `Gap/overlap between eras ${atlas.ERAS[i - 1].id} and ${atlas.ERAS[i].id}`);
}

assert.strictEqual(atlas.LANDMARKS.length, 26, `Expected 26 landmarks, got ${atlas.LANDMARKS.length}`);
assert.strictEqual(atlas.EVENTS.length, 60, `Expected 60 events, got ${atlas.EVENTS.length}`);
assert.strictEqual(atlas.LAKES.length, 5, `Expected 5 lakes/wetlands, got ${atlas.LAKES.length}`);

const lmMap = new Map(atlas.LANDMARKS.map((l) => [l.id, l]));
for (let i = 0; i < atlas.EVENTS.length; i++) {
  const ev = atlas.EVENTS[i];
  if (i > 0) assert(ev.year >= atlas.EVENTS[i - 1].year, `Events not chronological at ${ev.id}`);
  assert.strictEqual(atlas.getEraForYear(ev.year).id, ev.eraId, `Era mismatch for ${ev.id} (${ev.year})`);
  assert(lmMap.has(ev.landmarkId), `Invalid landmarkId ${ev.landmarkId} in ${ev.id}`);
  const lm = lmMap.get(ev.landmarkId);
  assert(ev.year >= lm.since, `Event ${ev.id} (${ev.year}) precedes landmark ${ev.landmarkId} since (${lm.since})`);
}

const findEv = (id) => atlas.EVENTS.find((e) => e.id === id);
const checks = [
  ["ev-1115", 1115], ["ev-1153", 1153], ["ev-1734", 1734], ["ev-1756", 1756],
  ["ev-1898", 1898], ["ev-1901", 1901], ["ev-1905", 1905], ["ev-1909", 1909],
  ["ev-1910", 1910], ["ev-1920", 1920], ["ev-1924", 1924], ["ev-1932", 1932],
  ["ev-1936", 1936], ["ev-1946", 1946], ["ev-1953", 1953], ["ev-1958", 1958],
  ["ev-1963", 1963], ["ev-1966", 1966], ["ev-1985", 1985], ["ev-1999", 1999],
  ["ev-2012", 2012], ["ev-2015", 2015], ["ev-2025", 2025]
];
checks.forEach(([id, yr]) => {
  const ev = findEv(id);
  assert(ev, `Missing milestone event ${id}`);
  assert.strictEqual(ev.year, yr, `Milestone ${id} expected year ${yr}, got ${ev.year}`);
});

console.log("[PASS] Harbin chronicle verified: 14 contiguous eras (1115..2026), 26 landmarks, 60 events, 5 wetlands.");

// =========================================================================
// 4. SPATIAL, VORONOI, LANDMARK & DOWNTOWN SPACING VERIFICATION
// =========================================================================
assert.strictEqual(atlas.D3_CONTOURS.length, 7, `Expected 7 terrain contours, got ${atlas.D3_CONTOURS.length}`);
assert(atlas.VORONOI_PARCELS.length > 100, `Too few Voronoi parcels: ${atlas.VORONOI_PARCELS.length}`);
assert(atlas.TREE_CLUSTERS.length > 45, `Too few tree clusters: ${atlas.TREE_CLUSTERS.length}`);

function pointInWaterStrict(pt) {
  if (atlas.pointInPoly(pt, atlas.SONGHUA_POLY) && !atlas.pointInPoly(pt, atlas.SUN_ISLAND_POLY)) return "SONGHUA";
  if (atlas.pointInPoly(pt, atlas.HULAN_POLY)) return "HULAN";
  if (atlas.pointInPoly(pt, atlas.ASHI_POLY)) return "ASHI";
  if (atlas.pointInPoly(pt, atlas.MAJIAGOU_POLY)) return "MAJIAGOU";
  for (const lk of atlas.LAKES) {
    if (atlas.pointInPoly(pt, lk.poly)) return lk.id;
  }
  return null;
}

for (const p of atlas.VORONOI_PARCELS) {
  const hitC = pointInWaterStrict(p.centroid);
  assert(!hitC, `Voronoi parcel ${p.id} centroid fell inside water: ${hitC}`);
  for (const v of p.poly) {
    const hitV = pointInWaterStrict(v);
    assert(!hitV, `Voronoi parcel ${p.id} vertex fell inside water: ${hitV}`);
  }
}

for (const lm of atlas.LANDMARKS) {
  const [x, y] = lm.pos;
  assert(Number.isFinite(x) && Number.isFinite(y), `Landmark ${lm.id} produced non-finite pos`);
  assert(x >= 30 && x <= 1570 && y >= 30 && y <= 1070, `Landmark ${lm.id} out of canvas bounds: (${x.toFixed(1)}, ${y.toFixed(1)})`);
  if (!lm.onWater) {
    const hit = pointInWaterStrict(lm.pos);
    assert(!hit, `Terrestrial landmark ${lm.id} fell inside water: ${hit}`);
  }
}

const oldCityLms = atlas.LANDMARKS.filter((l) => l.zone === "oldcity");
let minOldPair = Infinity;
let minPairNames = "";
for (let i = 0; i < oldCityLms.length; i++) {
  for (let j = i + 1; j < oldCityLms.length; j++) {
    const d = Math.hypot(oldCityLms[i].pos[0] - oldCityLms[j].pos[0], oldCityLms[i].pos[1] - oldCityLms[j].pos[1]);
    if (d < minOldPair) {
      minOldPair = d;
      minPairNames = `${oldCityLms[i].id} <-> ${oldCityLms[j].id}`;
    }
  }
}
assert(minOldPair >= 32, `Downtown monuments crowded: min distance ${minOldPair.toFixed(1)}px (${minPairNames})`);

console.log(`[PASS] Harbin spatial checks passed: ${atlas.VORONOI_PARCELS.length} Voronoi parcels (0 water overlaps), min downtown spacing = ${minOldPair.toFixed(1)}px (${minPairNames}).`);

// =========================================================================
// 5. SVG LAYER POPULATION, SCREEN-LABEL OVERLAP & UI INTERACTION CHECKS
// =========================================================================
const landmarkNodes = viewport.querySelector("#layer-landmarks").querySelectorAll(".landmark-node");
assert(landmarkNodes.length >= 15, `Expected >= 15 visible landmarks in 1958 view, got ${landmarkNodes.length}`);
assert(scrollFrame.children.length >= 2, "Scroll frame double borders missing");

const labelRects = screenLabels.querySelectorAll("rect").map((r) => ({
  x1: Number(r.getAttribute("x")),
  y1: Number(r.getAttribute("y")),
  x2: Number(r.getAttribute("x")) + Number(r.getAttribute("width")),
  y2: Number(r.getAttribute("y")) + Number(r.getAttribute("height"))
}));
for (let i = 0; i < labelRects.length; i++) {
  for (let j = i + 1; j < labelRects.length; j++) {
    const a = labelRects[i], b = labelRects[j];
    const overlap = !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
    assert(!overlap, `Screen label overlap detected between rect ${i} and ${j}`);
  }
}

const miniBar = doc.getElementById("miniEventBar");
assert(!miniBar.classList.contains("hidden"), "miniEventBar should be visible when drawer is closed");
assert(aside.classList.contains("hidden"), "sideDrawer should be hidden initially");

doc.getElementById("toggleDrawerBtn").click();
assert(!aside.classList.contains("hidden") && aside.classList.contains("flex"), "sideDrawer must open with flex and without hidden");
assert(miniBar.classList.contains("hidden"), "miniEventBar must hide while drawer is open");

doc.getElementById("closeDrawerBtn").click();
assert(aside.classList.contains("hidden") && !miniBar.classList.contains("hidden"), "Closing drawer must restore miniEventBar");

const themeBtn = doc.getElementById("themeToggleBtn");
themeBtn.click();
assert.strictEqual(doc.documentElement.getAttribute("data-theme"), "dark", "themeToggleBtn must switch to dark");
assert.strictEqual(doc.getElementById("paperRect").getAttribute("fill"), "#111926", "Dark theme paper fill mismatch");
themeBtn.click();
assert.strictEqual(doc.documentElement.getAttribute("data-theme"), "light", "Second themeToggleBtn click must return to light");
assert.strictEqual(doc.getElementById("paperRect").getAttribute("fill"), "#f4ecda", "Light theme paper fill mismatch");

// Verify timeline transitions across Jin Shangjing -> Contemporary
doc.getElementById("yearScrubber").dispatchEvent({ type: "input", target: { value: "50" } });
assert(atlas.getState().year < 1300, "Scrubber input should rewind into Jin/Yuan era");

console.log(`[PASS] Harbin UI & SVG checks verified: ${landmarkNodes.length} landmarks in 1958 view, ${labelRects.length} zero-overlap labels, drawer/miniBar/theme OK.`);
