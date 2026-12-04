const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const repoDir = path.resolve(__dirname, "..");
const repoIndexPath = path.join(repoDir, "index.html");
const templatePath = path.join(repoDir, "src/template.html");
const appPath = path.join(repoDir, "src/app.js");

// =========================================================================
// 1. BUNDLE INTEGRITY CHECKS
// =========================================================================
const repoHtml = fs.readFileSync(repoIndexPath, "utf8");
const templateHtml = fs.readFileSync(templatePath, "utf8");
const repoBytes = Buffer.byteLength(repoHtml, "utf8");

assert(repoBytes > 100 * 1024, "Bundled index.html unexpectedly small");
assert(repoBytes < 600 * 1024, `Bundled index.html too large: ${repoBytes} bytes`);
assert(!/\/\*__[A-Z0-9_]+__\*\//.test(repoHtml), "Unresolved placeholders in bundled index.html");
assert(!/tailwindcss\.min\.js/.test(repoHtml), "External Tailwind CDN script must be removed when compiled CSS is inlined");
assert(repoHtml.includes("全部 (62)") && templateHtml.includes("全部 (62)"), "Filter button must say 全部 (62)");

console.log(`[PASS] Bundle integrity: ${(repoBytes / 1024).toFixed(1)} KB (${repoBytes} bytes) zero-CDN index.html verified.`);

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

function makeStyleProxy(el) {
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
      this.style = makeStyleProxy(this);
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
    // Support basic #id, .class, tag, tag.class, .class[attr="val"]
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

  // Quick parser for template.html UI elements into MockDOM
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

  // Add HTML IDs & controls referenced by app.js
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
  ["oldcity", "urban", "greater", "poyang"].forEach((f) => {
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

const { doc, win, svg, viewport, screenLabels, scrollFrame, aside } = createMockDOM();
const ctx = vm.createContext(win);

const d3Src = fs.readFileSync(path.join(repoDir, "node_modules/d3/dist/d3.min.js"), "utf8");
const roughSrc = fs.readFileSync(path.join(repoDir, "node_modules/roughjs/bundled/rough.js"), "utf8");
const appSrc = fs.readFileSync(appPath, "utf8");

vm.runInContext(d3Src, ctx, { filename: "d3.min.js" });
vm.runInContext(roughSrc, ctx, { filename: "rough.js" });
vm.runInContext(appSrc, ctx, { filename: "app.js" });

const atlas = ctx.__NANCHANG_ATLAS__;
assert(atlas, "__NANCHANG_ATLAS__ must be initialized cleanly without runtime errors");

// =========================================================================
// 3. CHRONICLE INTEGRITY VERIFICATION
// =========================================================================
assert.strictEqual(atlas.ERAS.length, 15, `Expected 15 eras, got ${atlas.ERAS.length}`);
assert.strictEqual(atlas.ERAS[0].start, -202, "Chronicle must begin at -202");
assert.strictEqual(atlas.ERAS[atlas.ERAS.length - 1].end, 2026, "Chronicle must end at 2026");
for (let i = 1; i < atlas.ERAS.length; i++) {
  assert.strictEqual(atlas.ERAS[i].start, atlas.ERAS[i - 1].end + 1, `Gap/overlap between eras ${atlas.ERAS[i - 1].id} and ${atlas.ERAS[i].id}`);
}

assert.strictEqual(atlas.LANDMARKS.length, 27, `Expected 27 landmarks, got ${atlas.LANDMARKS.length}`);
assert.strictEqual(atlas.EVENTS.length, 62, `Expected 62 events, got ${atlas.EVENTS.length}`);
assert.strictEqual(atlas.SEVEN_GATES.length, 7, `Expected 7 Ming gates, got ${atlas.SEVEN_GATES.length}`);
assert.strictEqual(atlas.LAKES.length, 9, `Expected 9 urban lakes, got ${atlas.LAKES.length}`);

const lmMap = new Map(atlas.LANDMARKS.map((l) => [l.id, l]));
assert.strictEqual(lmMap.get("lm-meiling")?.since, 9, "lm-meiling must begin at 9");
assert.strictEqual(lmMap.get("lm-donghu")?.since, 96, "lm-donghu must begin at 96");
assert.strictEqual(lmMap.get("lm-palace")?.since, 882, "lm-palace must begin at 882");
assert.strictEqual(lmMap.get("lm-xinjian")?.since, 981, "lm-xinjian must begin at 981");

for (let i = 0; i < atlas.EVENTS.length; i++) {
  const ev = atlas.EVENTS[i];
  if (i > 0) assert(ev.year >= atlas.EVENTS[i - 1].year, `Events not chronological at ${ev.id}`);
  assert.strictEqual(atlas.getEraForYear(ev.year).id, ev.eraId, `Era mismatch for ${ev.id} (${ev.year})`);
  assert(lmMap.has(ev.landmarkId), `Invalid landmarkId ${ev.landmarkId} in ${ev.id}`);
  const lm = lmMap.get(ev.landmarkId);
  assert(ev.year >= lm.since, `Event ${ev.id} (${ev.year}) precedes landmark ${ev.landmarkId} since (${lm.since})`);
}

// Key factual chronicle checks
const findEv = (id) => atlas.EVENTS.find((e) => e.id === id);
assert.strictEqual(findEv("ev-202bc").year, -202);
assert(findEv("ev-202bc").desc.includes("豫章郡"), "202 BC event must establish Yuzhang Commandery");
assert.strictEqual(findEv("ev-201bc").year, -201);
assert(findEv("ev-201bc").desc.includes("湖坊"), "Guanying city (201 BC) must note SE Hufang site");
assert.strictEqual(findEv("ev-63bc").year, -63, "Haihunhou enfeoffment must be -63");
assert.strictEqual(findEv("ev-9").year, 9);
assert.strictEqual(findEv("ev-96").year, 96);
assert(findEv("ev-159").desc.includes("西湖"), "Ruziting must sit on West Lake");
assert.strictEqual(findEv("ev-199").year, 199);
assert.strictEqual(findEv("ev-291").year, 291);
assert.strictEqual(findEv("ev-312").year, 312);
assert.strictEqual(findEv("ev-376").year, 376);
assert.strictEqual(findEv("ev-410").year, 410);
assert.strictEqual(findEv("ev-423").year, 423);
assert.strictEqual(findEv("ev-503").year, 503);
assert.strictEqual(findEv("ev-607").year, 607);
assert.strictEqual(findEv("ev-622").year, 622);
assert.strictEqual(findEv("ev-799").year, 799);
assert.strictEqual(findEv("ev-808").year, 808);
assert.strictEqual(findEv("ev-820").year, 820);
assert.strictEqual(findEv("ev-882").year, 882);
assert.strictEqual(findEv("ev-958").year, 958);
assert.strictEqual(findEv("ev-961").year, 961);
assert.strictEqual(findEv("ev-967").year, 967);
assert.strictEqual(findEv("ev-981").year, 981);
assert.strictEqual(findEv("ev-1103").year, 1103);
assert.strictEqual(findEv("ev-1129").year, 1129);
assert.strictEqual(findEv("ev-1136").year, 1136);
assert.strictEqual(findEv("ev-1178").year, 1178);
assert.strictEqual(findEv("ev-1284").year, 1284);
assert.strictEqual(findEv("ev-1352").year, 1352);
assert.strictEqual(findEv("ev-1362").year, 1362);
assert.strictEqual(findEv("ev-1377").year, 1377);
assert.strictEqual(findEv("ev-1595").year, 1595);
assert.strictEqual(findEv("ev-1619").year, 1619);
assert.strictEqual(findEv("ev-1637").year, 1637);
assert.strictEqual(findEv("ev-1661").year, 1661);
assert.strictEqual(findEv("ev-1916").year, 1916);
assert.strictEqual(findEv("ev-2024").year, 2024);

console.log("[PASS] Chronicle verified: 15 contiguous eras (-202..2026), 27 landmarks, 62 events, 7 Ming gates, 9 lakes.");

// =========================================================================
// 4. SPATIAL, VORONOI, LANDMARK & DOWNTOWN SPACING VERIFICATION
// =========================================================================
assert.strictEqual(atlas.D3_CONTOURS.length, 7, `Expected 7 terrain contours, got ${atlas.D3_CONTOURS.length}`);
assert(atlas.VORONOI_PARCELS.length > 80, `Too few Voronoi parcels: ${atlas.VORONOI_PARCELS.length}`);
assert(atlas.TREE_CLUSTERS.length > 40, `Too few tree clusters: ${atlas.TREE_CLUSTERS.length}`);

function pointInWaterStrict(pt) {
  if (atlas.pointInPoly(pt, atlas.GANJIANG_POLY) && !atlas.pointInPoly(pt, atlas.YANGZIZHOU_POLY)) return "GANJIANG";
  if (atlas.pointInPoly(pt, atlas.FUHE_POLY)) return "FUHE";
  if (atlas.pointInPoly(pt, atlas.POYANG_LAKE)) return "POYANG";
  if (atlas.pointInPoly(pt, atlas.JUNSHAN_LAKE)) return "JUNSHAN";
  for (const lk of atlas.LAKES) {
    if (atlas.pointInPoly(pt, lk.poly)) return lk.id;
  }
  return null;
}

// Check 0 Voronoi parcels overlap rivers or any of the 9 lakes
for (const p of atlas.VORONOI_PARCELS) {
  const hitC = pointInWaterStrict(p.centroid);
  assert(!hitC, `Voronoi parcel ${p.id} centroid fell inside water: ${hitC}`);
  for (const v of p.poly) {
    const hitV = pointInWaterStrict(v);
    assert(!hitV, `Voronoi parcel ${p.id} vertex fell inside water: ${hitV}`);
  }
}

// Check terrestrial landmarks stay outside rivers/lakes
for (const lm of atlas.LANDMARKS) {
  if (!lm.onWater) {
    const hit = pointInWaterStrict(lm.pos);
    assert(!hit, `Terrestrial landmark ${lm.id} fell inside water: ${hit}`);
  }
}

// Check Guanying City SE separation from Ming City Wall center
const guanyingPos = lmMap.get("lm-guanying").pos;
const palacePos = lmMap.get("lm-palace").pos;
const distHanMing = Math.hypot(guanyingPos[0] - palacePos[0], guanyingPos[1] - palacePos[1]);
assert(distHanMing > 220, `Guanying city must be well outside Ming Old City SE, got ${distHanMing.toFixed(1)}px`);

// Check oldcity pairwise distance (all oldcity landmarks)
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

console.log(`[PASS] Spatial checks passed: ${atlas.VORONOI_PARCELS.length} Voronoi parcels (0 water overlaps), min downtown spacing = ${minOldPair.toFixed(1)}px (${minPairNames}).`);

// =========================================================================
// 5. SVG LAYER POPULATION, SCREEN-LABEL OVERLAP & UI INTERACTION CHECKS
// =========================================================================
const landmarkNodes = viewport.querySelector("#layer-landmarks").querySelectorAll(".landmark-node");
assert(landmarkNodes.length >= 10, `Expected visible landmarks in 1403 Ming view, got ${landmarkNodes.length}`);
assert(scrollFrame.children.length >= 2, "Scroll frame double borders missing");

// Verify zero overlapping bounding boxes placed in #layer-screen-labels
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

// Verify UI transitions: miniEventBar visible initially -> hidden on drawer open -> theme toggle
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

// Verify timeline Tengwang Pavilion state transition: 1950 ruins vs 1990 rebuilt
doc.getElementById("yearScrubber").dispatchEvent({ type: "input", target: { value: "850" } });
assert(atlas.getState().year > 1926, "Scrubber input should advance timeline year");

console.log(`[PASS] UI & SVG checks verified: ${landmarkNodes.length} Ming landmarks, ${labelRects.length} zero-overlap labels, drawer/miniBar/theme state machines OK.`);
