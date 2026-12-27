"use strict";

// Verifies the right-to-left layout in a real browser: T3 Code-like layered
// CSS served from a link and an inline style is mirrored through copies, a
// style whose text changes is mirrored again, a sheet whose rules were added
// by script is left alone, turning the layout off gives back the exact
// original computed values, and a resize drag moves the pointer the mirrored
// way.
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { buildLayoutSource } = require("../src/app-layout");

const edgePath = path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe");
if (process.platform !== "win32" || !fs.existsSync(edgePath)) {
  process.stdout.write("Layout smoke test skipped: Microsoft Edge is unavailable\n");
  process.exit(0);
}

const LINK_CSS = `@layer theme, base, components, utilities;
@layer utilities {
  .ml-4 { margin-left: 16px; }
  .order { margin-left: 4px; margin-inline-start: 8px; }
  .var-short { margin: var(--m); margin-left: 2px; }
  .pl-3 { padding-left: 12px; }
  .left-0 { left: 0; }
  .right-0 { right: 0; }
  .cursor-nesw-resize { cursor: nesw-resize; }
  .bg-fill { background-color: rgb(1, 2, 3); }
  .border-l { border-left-style: solid; border-left-width: 3px; }
  .text-left { text-align: left; }
  @media (width >= 1px) { .sm\\:pr-2 { padding-right: 8px; } }
  .rail { --tw-translate-x: -50%; translate: var(--tw-translate-x) 0; }
}
.box { position: relative; width: 100px; height: 20px; }
.font { background: url(img/dot.png); }
.hz-transport { position: absolute; left: 50%; transform: translateX(-50%); display: flex; }
[data-citation-comment-editor="true"] textarea { text-align: start !important; unicode-bidi: plaintext; }
`;

const PAGE = `<!doctype html><html><head>
<link rel="stylesheet" href="/main.css">
<style id="inline-style">.inline-pr { padding-right: 5px; }</style>
<style id="scripted"></style>
</head><body>
<div id="wrap" style="width: 400px; --m: 1px 9px 3px 7px;">
  <div id="ml" class="ml-4 box"></div>
  <div id="order" class="order box"></div>
  <div id="var-short" class="var-short box"></div>
  <div id="pl" class="pl-3 box"></div>
  <div id="pos" style="position: relative; width: 300px; height: 20px;"><div id="left" class="left-0" style="position: absolute; width: 10px; height: 10px;"></div></div>
  <div id="border" class="border-l box"></div>
  <div id="align" class="text-left box">English text.</div>
  <div data-slot="sidebar"><button class="text-left" style="display: flex; width: 200px;"><span id="folder-name" class="truncate" dir="ltr" style="flex: 1;">alpha-proj</span></button></div>
  <button class="text-left" style="display: flex; width: 200px;"><span id="outside-name" class="truncate" dir="ltr" style="flex: 1;">alpha-proj</span></button>
  <ul style="width: 200px;">
    <li class="t3-rtl-fix-group-look"><button style="display: flex; width: 100%;"><span id="group-name">Done</span><span id="group-line" aria-hidden="true"></span><span id="group-count">2</span><svg id="group-chevron" width="8" height="8"></svg></button></li>
    <li id="member-open" data-thread-item="a"><div data-sidebar-row="a" data-sidebar-parent="shelf:done" aria-current="page">A</div></li>
    <li id="member-last" data-thread-item="b"><div data-sidebar-row="b" data-sidebar-parent="shelf:done">B</div></li>
    <li data-thread-selection-safe=""></li>
    <li id="folder-row" data-thread-item="c"><div data-sidebar-row="c" data-sidebar-parent="project:x">C</div></li>
  </ul>
  <div data-context-menu="true" role="menu"><button id="menu-item" role="menuitem" style="display: flex; text-align: left;"><span>Pin</span><svg id="menu-chevron" data-context-menu-chevron="true" width="8" height="8"></svg></button></div>
  <div id="sm" class="sm:pr-2 box"></div>
  <div id="inline" class="inline-pr box"></div>
  <div id="scripted-target" class="scripted-pl box"></div>
  <div id="rail" class="rail box"></div>
  <div id="placed" class="rail box" style="left: 10px;"><div id="placed-child" class="rail box"></div><div id="placed-handle" style="left: 0; position: relative; cursor: ew-resize; width: 20px; height: 20px;"><span id="placed-grip">|</span></div><div id="inner-handle" style="cursor: ew-resize; width: 20px; height: 20px;"></div></div>
  <div id="handle" style="cursor: col-resize; width: 20px; height: 20px;"></div>
  <div id="card" dir="auto"><div id="card-title" dir="ltr">English title</div><div style="display: flex;"><svg width="10" height="10"></svg><span id="card-text">proj</span><div id="card-rail" class="rail box"></div></div></div>
  <span id="plain-auto" dir="auto">English title</span>
  <div data-citation-comment-editor="true"><textarea id="comment" dir="auto" placeholder="Add an optional comment..."></textarea></div>
</div>
<div id="menu">
  <div id="menu-skill" data-composer-item-id="skill:codex:bro"><span style="display: flex;"><span id="menu-skill-name">bro</span><span id="menu-skill-desc" class="text-left" style="flex: 1;">תיאור בעברית</span><span id="menu-skill-tip" data-popup-open>more</span></span></div>
  <div id="menu-command" data-composer-item-id="provider-slash-command:codex:goal"><span>/goal</span></div>
  <div id="menu-thread" data-composer-item-id="thread:env:1"><span id="menu-thread-title">שיחה</span></div>
  <div id="menu-path" data-composer-item-id="path:file:README.md"><span>README.md</span></div>
</div>
<div><div id="menu-tooltip" data-slot="tooltip-popup" dir="auto">Adiutor, the owner's board.</div></div>
<div id="floating-layer" style="position: fixed; left: 0; top: 300px; width: 400px; height: 200px;">
<section id="floating" data-preview-mini-player="key" style="left: 20px; top: 0px; width: 200px; height: 120px; position: absolute;">
  <div id="floating-grab" class="group" style="right: 8px; top: 8px; position: absolute; width: 12px; height: 12px;">
    <div id="floating-pill" class="right-0" style="position: absolute; top: 0; width: 90px; height: 32px;"><button id="floating-button" type="button">x</button></div>
  </div>
  <div id="floating-bg" class="z-[47] bg-fill" style="position: absolute; inset: 0;"></div>
  <div data-browser-surface-slot="tab" style="position: absolute; inset: 0;"></div>
  <div id="floating-content" style="position: absolute; inset: 0;">Reconnecting preview…</div>
  <div id="floating-east" data-preview-mini-player-resize="east" class="right-0" style="position: absolute; top: 40px; width: 8px; height: 8px; cursor: ew-resize;"></div>
  <div id="floating-northeast" data-preview-mini-player-resize="northeast" class="right-0 cursor-nesw-resize" style="position: absolute; top: 0; width: 8px; height: 8px;"></div>
</section>
</div>
<div id="sidebar" data-slot="sidebar-container" class="left-0" style="position: fixed; top: 600px; width: 50px; height: 20px;"></div>
<div data-chat-canvas style="position: fixed; left: 0; top: 520px; width: 400px; height: 60px;">
  <div id="find-bar" data-thread-find-bar class="right-0" style="position: absolute; top: 0; width: 100px; height: 20px;"></div>
</div>
<div id="viewport" data-preview-viewport="tab" style="left: 300px; top: 300px; width: 100px; height: 80px; position: fixed; overflow: hidden;">
  <div style="position: relative; width: 100px; height: 80px;">
    <div id="viewport-toolbar" role="toolbar" data-browser-device-toolbar style="display: flex;"><span id="viewport-device">Galaxy S8+</span></div>
    <div style="left: 0px; top: 0px; width: 100px; height: 80px; position: absolute;">
      <div id="viewport-page" class="left-0" style="position: absolute; top: 0; width: 400px; height: 320px; transform: scale(0.25); transform-origin: top left;"></div>
    </div>
  </div>
</div>
<div id="recap" class="hz-root" style="position: fixed; left: 0; top: 640px; width: 400px; height: 60px;">
  <h1 id="recap-title" style="margin: 0; font-size: 12px;">You started before <span>93%</span> of people.</h1>
  <div id="recap-transport" class="hz-transport"><button id="recap-back" style="width: 50px;">Back</button><button id="recap-next" style="width: 50px;">Next</button></div>
</div>
</body></html>`;

const server = http.createServer((request, response) => {
  if (request.url === "/main.css") {
    response.writeHead(200, { "content-type": "text/css" });
    response.end(LINK_CSS);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(PAGE);
});

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "t3-rtl-layout-test-"));
let child = null;
const pending = new Map();
let nextId = 1;
const traced = [];
let traceComplete = null;
let pageLoaded = null;
let incoming = Buffer.alloc(0);

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const message = { id, method, params };
  if (sessionId) message.sessionId = sessionId;
  child.stdio[3].write(`${JSON.stringify(message)}\0`);
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

// How many elements the browser restyled between the two marks an expression makes.
async function restyledBy(sessionId, expression) {
  const complete = new Promise((resolve) => (traceComplete = resolve));
  await send("Tracing.start", {
    traceConfig: { includedCategories: ["devtools.timeline", "blink.user_timing"], excludedCategories: ["*"] },
    transferMode: "ReportEvents",
  }, sessionId);
  await send("Runtime.evaluate", { expression }, sessionId);
  await send("Tracing.end", {}, sessionId);
  await complete;
  const at = (name) => traced.find((event) => event.name === name).ts;
  return traced
    .filter((event) => event.name === "UpdateLayoutTree" && event.ts >= at("t3-rtl-write") && event.ts <= at("t3-rtl-written"))
    .reduce((sum, event) => sum + (event.args.elementCount || 0), 0);
}

async function run(port) {
  child = spawn(edgePath, [
    "--headless=new",
    "--no-first-run",
    `--user-data-dir=${profile}`,
    "--remote-debugging-pipe",
    "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  child.stdio[4].on("data", (chunk) => {
    incoming = Buffer.concat([incoming, chunk]);
    for (;;) {
      const separator = incoming.indexOf(0);
      if (separator === -1) break;
      const raw = incoming.subarray(0, separator).toString("utf8");
      incoming = incoming.subarray(separator + 1);
      if (!raw) continue;
      const message = JSON.parse(raw);
      if (message.method === "Tracing.dataCollected") traced.push(...message.params.value);
      if (message.method === "Tracing.tracingComplete") traceComplete();
      if (message.method === "Page.loadEventFired") pageLoaded?.();
      const request = message.id ? pending.get(message.id) : null;
      if (!request) continue;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result || {});
    }
  });

  const { targetInfos } = await send("Target.getTargets");
  const page = targetInfos.find((target) => target.type === "page");
  const { sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (expression, description) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await evaluate(expression)) return;
      await wait(100);
    }
    throw new Error(`Timed out waiting for ${description}`);
  };
  const load = async (method, params) => {
    const loaded = new Promise((resolve) => (pageLoaded = resolve));
    await send(method, params, sessionId);
    await loaded;
  };
  const copiesAre = (count) => `document.querySelectorAll("[data-t3-rtl-mirror]").length === ${count} &&
    Array.from(document.styleSheets).filter((sheet) => sheet.disabled).length === ${count}`;
  const mirrored = async (description) => {
    await waitFor(copiesAre(2), description);
    await evaluate("new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
  };

  // Off first, to record T3 Code's own layout.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: buildLayoutSource({ enabled: false }) }, sessionId);
  await load("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await wait(1200);
  // A sheet whose rules come from script, not from its text.
  await evaluate(`document.getElementById("scripted").sheet.insertRule(".scripted-pl { padding-left: 6px; }")`);
  const measure = `(() => {
    const s = (id) => getComputedStyle(document.getElementById(id));
    const pos = document.getElementById("pos").getBoundingClientRect();
    const left = document.getElementById("left").getBoundingClientRect();
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    return {
      dir: document.documentElement.getAttribute("dir"),
      mlLeft: s("ml").marginLeft, mlRight: s("ml").marginRight,
      orderLeft: s("order").marginLeft, orderRight: s("order").marginRight,
      varLeft: s("var-short").marginLeft, varRight: s("var-short").marginRight,
      plLeft: s("pl").paddingLeft, plRight: s("pl").paddingRight,
      leftOffset: Math.round(left.left - pos.left), rightOffset: Math.round(pos.right - left.right),
      borderLeft: s("border").borderLeftWidth, borderRight: s("border").borderRightWidth,
      align: s("align").textAlign,
      folderNameAlign: s("folder-name").textAlign,
      outsideNameAlign: s("outside-name").textAlign,
      menu: [s("menu-item").textAlign, s("menu-chevron").scale].join(" "),
      group: [
        s("group-chevron").order, s("group-line").display, s("group-name").flexGrow, s("group-count").fontSize,
        s("member-open").paddingInlineStart, s("member-open").paddingLeft, s("member-open").paddingRight,
        getComputedStyle(document.getElementById("member-open"), "::before").display,
        getComputedStyle(document.getElementById("member-open"), "::before").opacity,
        getComputedStyle(document.getElementById("member-last"), "::before").display,
        getComputedStyle(document.getElementById("member-last"), "::after").borderBottomStyle,
        ["member-open", "member-last"].map((id) => {
          const after = getComputedStyle(document.getElementById(id), "::after");
          return after.borderLeftStyle + "/" + after.borderRightStyle;
        }).join(","),
        s("member-open").contentVisibility,
        s("folder-row").paddingInlineStart,
        getComputedStyle(document.getElementById("folder-row"), "::before").content,
      ].join(" "),
      smLeft: s("sm").paddingLeft, smRight: s("sm").paddingRight,
      inlineLeft: s("inline").paddingLeft, inlineRight: s("inline").paddingRight,
      scriptedLeft: s("scripted-target").paddingLeft,
      rail: s("rail").translate,
      placed: s("placed").translate,
      placedChild: s("placed-child").translate,
      cardRail: s("card-rail").translate,
      font: s("var-short").fontFamily,
      cardDir: s("card").direction,
      cardTitleAlign: s("card-title").textAlign,
      cardTextMarked: document.getElementById("card-text").hasAttribute("data-t3-rtl-text"),
      plainAutoDir: s("plain-auto").direction,
      pillOffset: Math.round(box("floating-grab").right - box("floating-pill").right),
      floatingLeft: Math.round(box("floating").left - box("floating-layer").left),
      floatingEast: Math.round(box("floating-east").left - box("floating").left),
      floatingCorner: s("floating-northeast").cursor,
      floatingBg: s("floating-bg").backgroundColor,
      findBarShown: Math.round(Element.prototype.getBoundingClientRect.call(document.getElementById("find-bar")).left),
      findBarPresented: Math.round(box("find-bar").left),
      pageOffset: Math.round(box("viewport-page").left - box("viewport").left),
      floatingDirs: ["floating", "floating-grab", "floating-content", "viewport", "viewport-toolbar"]
        .map((id) => [document.getElementById(id).getAttribute("dir"), s(id).direction].join(":")),
      recapDirection: s("recap").direction,
      recapTitleMarked: document.getElementById("recap-title").hasAttribute("data-t3-rtl-text"),
      recapTransportLeft: Math.round(box("recap-transport").left - box("recap").left),
      recapNextAfterBack: Math.round(box("recap-next").left - box("recap-back").left),
      deviceMarked: document.getElementById("viewport-device").hasAttribute("data-t3-rtl-text"),
      menuDirs: ["menu-skill", "menu-command", "menu-thread", "menu-path"].map((id) => s(id).direction).join(","),
      menuDescAlign: s("menu-skill-desc").textAlign,
      menuDescBidi: s("menu-skill-desc").unicodeBidi,
      menuTooltipAlign: s("menu-tooltip").textAlign,
      copies: document.querySelectorAll("[data-t3-rtl-mirror]").length,
      disabled: Array.from(document.styleSheets).filter((sheet) => sheet.disabled).length,
    };
  })()`;
  const original = await evaluate(measure);
  check(original.mlLeft === "16px" && original.copies === 0 && original.disabled === 0, `Off state is not T3 Code's own: ${JSON.stringify(original)}`);
  check(original.menu === "left none", `the context menu did not keep its sides left to right: ${original.menu}`);
  check(original.group === "-1 none 1 12px 20px 20px 0px block 0.4 none solid none/none,solid/none visible 0px none",
    `Working and Done did not take the group look left to right: ${original.group}`);

  const slideSidebar = `(() => {
    const sidebar = document.getElementById("sidebar");
    const edges = () => {
      const rect = sidebar.getBoundingClientRect();
      return [Math.round(rect.left), Math.round(rect.right)];
    };
    const resting = edges();
    sidebar.style.left = "-50px";
    const hidden = edges();
    const written = sidebar.style.left;
    sidebar.style.left = "0px";
    const shown = edges();
    sidebar.style.removeProperty("left");
    return { width: document.documentElement.clientWidth, resting, hidden, written, shown, after: edges(), style: sidebar.getAttribute("style") };
  })()`;
  const sidebarSlidesLeft = (slide) =>
    JSON.stringify([slide.resting, slide.hidden, slide.shown, slide.after]) === JSON.stringify([[0, 50], [-50, 0], [0, 50], [0, 50]]) &&
    slide.written === "-50px";
  const sidebarSlidesRight = (slide) => {
    const w = slide.width;
    return JSON.stringify([slide.resting, slide.hidden, slide.shown, slide.after]) ===
      JSON.stringify([[w - 50, w], [w, w + 50], [w - 50, w], [w - 50, w]]) &&
      slide.written === "-50px" && !/\b(left|right):/.test(slide.style);
  };
  const ownSlide = await evaluate(slideSidebar);
  check(sidebarSlidesLeft(ownSlide), `The sidebar did not slide from the left in T3 Code's own layout: ${JSON.stringify(ownSlide)}`);

  // T3 Code measures the floating preview again on a scroll, so it is told
  // when the preview moves to the other side.
  await evaluate(`window.__previewScrolls = 0; window.addEventListener("scroll", (event) => {
    if (event.target.id === "floating") window.__previewScrolls += 1;
  }, true); true`);

  // On, in place.
  await evaluate("globalThis.__t3RtlLayout.set(true)");
  await mirrored("the stylesheets to be mirrored");
  const on = await evaluate(measure);
  check(on.dir === "rtl", `The root is not right to left: ${on.dir}`);
  check(on.mlRight === "16px" && on.mlLeft === "0px", `margin-left was not mirrored: ${JSON.stringify(on)}`);
  check(on.orderRight === "8px" && on.orderLeft === "0px", `The later logical declaration lost: ${JSON.stringify(on)}`);
  check(on.varRight === "2px" && on.varLeft === "7px", `A var() shorthand lost its sides: ${JSON.stringify(on)}`);
  check(on.plRight === "12px" && on.plLeft === "0px", `padding-left was not mirrored: ${JSON.stringify(on)}`);
  check(on.rightOffset === 0, `left: 0 was not mirrored: ${JSON.stringify(on)}`);
  check(on.borderRight === "3px" && on.borderLeft === "0px", `The border was not mirrored: ${JSON.stringify(on)}`);
  check(on.align === "right", `A start-aligned English box did not sit on the right of the layout: ${on.align}`);
  check(on.menu === "right -1 1", `the context menu did not turn right to left: ${on.menu}`);
  check(on.group === "-1 none 1 12px 20px 0px 20px block 0.4 none solid none/none,none/solid visible 0px none",
    `Working and Done did not take the group look right to left: ${on.group}`);
  check(on.folderNameAlign === "right" && on.outsideNameAlign === "start",
    `A sidebar label that T3 Code turns left to right did not sit on the right, or a label outside the sidebar changed: ${JSON.stringify(on)}`);
  check(on.cardDir === "rtl" && on.cardTitleAlign === "right" && on.cardTextMarked,
    `A card with an automatic direction was not laid out right to left: ${JSON.stringify(on)}`);
  check(on.plainAutoDir === "ltr", `A line of text with an automatic direction lost its own direction: ${on.plainAutoDir}`);
  check(on.smLeft === "8px", `A rule inside @media was not mirrored: ${JSON.stringify(on)}`);
  check(on.inlineLeft === "5px", `The inline style was not mirrored: ${JSON.stringify(on)}`);
  check(on.scriptedLeft === "6px", `A scripted sheet was changed: ${JSON.stringify(on)}`);
  check(on.rail.startsWith("50%"), `The translate was not mirrored: ${on.rail}`);
  check(on.placed.startsWith("-50%"), `An element placed by script moved the other way: ${on.placed}`);
  check(on.placedChild.startsWith("50%"), `A box inside a placed element did not follow its direction: ${on.placedChild}`);
  check(on.copies === 2 && on.disabled === 2, `Expected two copies and two sheets off: ${JSON.stringify(on)}`);
  check(on.cardRail.startsWith("50%"), `A box in a hover card moved the wrong way: ${on.cardRail}`);

  // T3 Code writes the style of the conversation as it scrolls and streams, so
  // such a write must not restyle everything inside it.
  const restyled = await restyledBy(sessionId, `(() => {
    const box = document.createElement("div");
    box.style.left = "0px";
    box.innerHTML = "<p><span>text</span></p>".repeat(500);
    document.body.append(box);
    document.body.offsetHeight;
    performance.mark("t3-rtl-write");
    box.style.left = "1px";
    document.body.offsetHeight;
    performance.mark("t3-rtl-written");
    box.remove();
  })()`);
  check(restyled > 0 && restyled < 20, `A style write restyled ${restyled} elements`);

  // The floating preview and the page inside a preview are placed and scaled
  // by T3 Code from their physical sides, so they keep them.
  check(on.pillOffset === 0, `The floating preview's buttons left its corner: ${on.pillOffset}px`);
  // T3 Code keeps the conversation clear of the floating preview on the end
  // of the conversation, which the layout moves to the left, so the preview
  // is shown mirrored there, with its edge handles on the other sides.
  check(on.floatingLeft === 180, `The floating preview was not mirrored to the other side: ${on.floatingLeft}px`);
  check(on.floatingEast === 0 && on.floatingCorner === "nwse-resize",
    `The floating preview's handles did not move to the other sides: ${JSON.stringify(on)}`);
  // A browser page is drawn outside the preview, which the mirrored layer
  // draws above it, so the preview's own background lets it show through.
  check(on.floatingBg === "rgba(0, 0, 0, 0)", `The preview's background covers the page: ${on.floatingBg}`);
  // The find bar is on the left with the preview, and T3 Code is shown its
  // place mirrored, as the preview's own.
  check(on.findBarShown === 0 && on.findBarPresented === 300,
    `The find bar's place was not presented mirrored: ${JSON.stringify(on)}`);
  check(on.pageOffset === 0, `The previewed page left its viewport: ${on.pageOffset}px`);
  check(on.recapDirection === "ltr" && !on.recapTitleMarked && on.recapTransportLeft === 150 && on.recapNextAfterBack === 50,
    `The yearly recap did not keep T3 Code's layout: ${JSON.stringify(on)}`);
  const mirroredSlide = await evaluate(slideSidebar);
  check(sidebarSlidesRight(mirroredSlide), `The sidebar did not slide from the right in the mirrored layout: ${JSON.stringify(mirroredSlide)}`);
  // Only the grip and the viewport keep their side. The rest of the floating
  // preview and the device toolbar over a page are laid out with the app.
  check(JSON.stringify(on.floatingDirs) === JSON.stringify([":rtl", "ltr:ltr", ":rtl", "ltr:ltr", "rtl:rtl"]),
    `The preview's parts did not get their directions: ${JSON.stringify(on.floatingDirs)}`);
  check(on.deviceMarked, "English text in the device toolbar did not keep its reading order");
  // Commands, skills, and models in the composer menu keep T3 Code's layout,
  // while threads and files are laid out with the app. A description keeps
  // its own reading order on the left of its row, and the full description
  // of a highlighted row sits on the side where its text starts.
  check(on.menuDirs === "ltr,ltr,rtl,rtl", `The composer menu rows did not get their directions: ${on.menuDirs}`);
  check(on.menuDescAlign === "left" && on.menuDescBidi === "plaintext",
    `A description in a left-to-right menu row did not keep its order on the left: ${JSON.stringify(on)}`);
  check(on.menuTooltipAlign === "start", `The full description did not sit on the side where it starts: ${on.menuTooltipAlign}`);
  check(await evaluate("window.__previewScrolls") === 2, "The floating preview was not measured at once and again when the layout turned on");

  // An empty comment on quoted text starts on the right with its placeholder,
  // and a typed one follows its text.
  const comments = await evaluate(`["", "English", "עברית"].map((text) => {
    const field = document.getElementById("comment");
    field.value = text;
    const style = getComputedStyle(field);
    return [style.direction, style.textAlign].join(":");
  })`);
  check(JSON.stringify(comments) === JSON.stringify(["ltr:right", "ltr:start", "rtl:start"]),
    `The comment field did not follow the layout and its text: ${JSON.stringify(comments)}`);

  // A style whose text changes is mirrored again.
  await evaluate(`document.getElementById("inline-style").textContent = ".inline-pr { padding-right: 11px; }"`);
  await wait(300);
  await waitFor(`getComputedStyle(document.getElementById("inline")).paddingLeft === "11px"`, "the changed style to be mirrored");
  const changed = await evaluate(measure);
  check(changed.inlineLeft === "11px" && changed.inlineRight === "0px", `A changed style was not mirrored again: ${JSON.stringify(changed)}`);
  check(changed.copies === 2 && changed.disabled === 2, `A changed style left a stale copy: ${JSON.stringify(changed)}`);

  // A resize drag moves the pointer the mirrored way.
  const dragged = await evaluate(`(() => {
    const handle = document.getElementById("handle");
    const seen = [];
    handle.addEventListener("pointermove", (event) => seen.push(event.clientX));
    const options = (x) => ({ bubbles: true, pointerId: 7, clientX: x, clientY: 5, button: 0 });
    handle.dispatchEvent(new PointerEvent("pointerdown", options(100)));
    handle.dispatchEvent(new PointerEvent("pointermove", options(80)));
    handle.dispatchEvent(new PointerEvent("pointerup", options(80)));
    handle.dispatchEvent(new PointerEvent("pointermove", options(80)));
    return seen;
  })()`);
  check(dragged[0] === 120 && dragged[1] === 80, `The drag was not mirrored once: ${JSON.stringify(dragged)}`);
  const placedDrag = await evaluate(`(() => {
    const handle = document.getElementById("placed-handle");
    const seen = [];
    handle.addEventListener("pointermove", (event) => seen.push(event.clientX));
    const options = (x) => ({ bubbles: true, pointerId: 8, clientX: x, clientY: 5, button: 0 });
    handle.dispatchEvent(new PointerEvent("pointerdown", options(100)));
    handle.dispatchEvent(new PointerEvent("pointermove", options(80)));
    handle.dispatchEvent(new PointerEvent("pointerup", options(80)));
    return seen;
  })()`);
  check(placedDrag[0] === 80, `A handle placed by script was mirrored: ${JSON.stringify(placedDrag)}`);
  // A handle that the mirrored stylesheets place inside a placed element is
  // mirrored, also when the drag starts on its content.
  const innerDrag = await evaluate(`(() => {
    const handle = document.getElementById("inner-handle");
    const grip = document.getElementById("placed-grip");
    const seen = [];
    handle.addEventListener("pointermove", (event) => seen.push(event.clientX));
    grip.addEventListener("pointermove", (event) => seen.push("grip:" + event.clientX));
    const options = (x, id) => ({ bubbles: true, pointerId: id, clientX: x, clientY: 5, button: 0 });
    handle.dispatchEvent(new PointerEvent("pointerdown", options(100, 9)));
    handle.dispatchEvent(new PointerEvent("pointermove", options(80, 9)));
    handle.dispatchEvent(new PointerEvent("pointerup", options(80, 9)));
    grip.dispatchEvent(new PointerEvent("pointerdown", options(100, 10)));
    grip.dispatchEvent(new PointerEvent("pointermove", options(80, 10)));
    grip.dispatchEvent(new PointerEvent("pointerup", options(80, 10)));
    return seen;
  })()`);
  // The mirrored floating preview follows the pointer when it is resized
  // from an edge or moved by its grip.
  const mini = await evaluate(`(() => {
    const seen = [];
    const options = (x, id) => ({ bubbles: true, pointerId: id, clientX: x, clientY: 5, button: 0 });
    for (const [part, id] of [["floating-east", 11], ["floating-pill", 12], ["floating-button", 13]]) {
      const element = document.getElementById(part);
      element.addEventListener("pointermove", (event) => seen.push(part + ":" + event.clientX));
      element.dispatchEvent(new PointerEvent("pointerdown", options(100, id)));
      element.dispatchEvent(new PointerEvent("pointermove", options(80, id)));
      element.dispatchEvent(new PointerEvent("pointerup", options(80, id)));
    }
    return seen;
  })()`);
  // A button in the grip does not start a drag, so its pointer is left alone.
  check(JSON.stringify(mini) === JSON.stringify(["floating-east:120", "floating-pill:120", "floating-button:80", "floating-pill:80"]),
    `A drag on the floating preview was not mirrored: ${JSON.stringify(mini)}`);
  check(innerDrag[0] === 120 && innerDrag[1] === "grip:80", `Handles inside a placed element were not judged by their own place: ${JSON.stringify(innerDrag)}`);

  // A second injection into the same document takes over from the first,
  // so turning the layout off still gives everything back.
  await evaluate(buildLayoutSource({ enabled: true }));
  await mirrored("the second injection to mirror the stylesheets");
  const again = await evaluate(measure);
  check(again.dir === "rtl" && again.copies === 2 && again.disabled === 2, `A second injection did not take over: ${JSON.stringify(again)}`);
  check(again.findBarPresented === 300, `A second injection lost the find bar's mirrored place: ${again.findBarPresented}`);
  const slideAgain = await evaluate(slideSidebar);
  check(sidebarSlidesRight(slideAgain), `A second injection lost the sidebar's mirrored slide: ${JSON.stringify(slideAgain)}`);

  // Off again gives back the exact original values.
  await evaluate("globalThis.__t3RtlLayout.set(false)");
  await wait(300);
  const off = await evaluate(measure);
  for (const key of Object.keys(original)) {
    check(JSON.stringify(off[key]) === JSON.stringify(original[key]) || key === "inlineLeft" || key === "inlineRight",
      `Off did not restore ${key}: ${JSON.stringify(off[key])} instead of ${JSON.stringify(original[key])}`);
  }
  check(off.inlineRight === "11px", `Off did not restore the changed inline style: ${JSON.stringify(off)}`);
  const slideOff = await evaluate(slideSidebar);
  check(sidebarSlidesLeft(slideOff), `The sidebar did not slide from the left again once the layout was off: ${JSON.stringify(slideOff)}`);
  check(await evaluate("window.__previewScrolls") >= 5, "The floating preview was not measured again when the layout turned off");

  // A new document starts in the saved layout.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: buildLayoutSource({ enabled: true }) }, sessionId);
  await Promise.all([load("Page.reload", {}), wait(1200)]);
  await mirrored("the new document to be mirrored");
  const reloaded = await evaluate(measure);
  check(reloaded.dir === "rtl" && reloaded.mlRight === "16px" && reloaded.copies === 2, `A new document did not start mirrored: ${JSON.stringify(reloaded)}`);
  const loading = await evaluate(`document.documentElement.hasAttribute("data-t3-rtl-loading")`);
  check(loading === false, "The new document stayed hidden");

  // Two runs before the document has a root leave one layout, which still
  // gives everything back when it is turned off.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: buildLayoutSource({ enabled: true }) }, sessionId);
  await Promise.all([load("Page.reload", {}), wait(1200)]);
  await mirrored("the new document to be mirrored");
  await evaluate("globalThis.__t3RtlLayout.set(false)");
  await wait(300);
  const twice = await evaluate(measure);
  check(twice.dir === null && twice.copies === 0 && twice.disabled === 0 && twice.mlLeft === "16px",
    `Two early runs left the layout on: ${JSON.stringify(twice)}`);

  // A link that stops being a stylesheet loses its copy.
  await evaluate("globalThis.__t3RtlLayout.set(true)");
  await mirrored("the stylesheets to be mirrored again");
  await evaluate(`document.querySelector('link[href="/main.css"]').rel = "preload"`);
  await waitFor(copiesAre(1), "the copy of the link to be removed");
  const relinked = await evaluate(`document.querySelectorAll("[data-t3-rtl-mirror]").length`);
  check(relinked === 1, `A link that stopped being a stylesheet kept its copy: ${relinked} copies`);

  await evaluate(`document.documentElement.dir = "ltr"`);
  await wait(100);
  const kept = await evaluate(`document.documentElement.getAttribute("dir")`);
  check(kept === "rtl", `The root lost its direction when the page wrote its language's direction, as T3 Code 0.1.14 does: ${kept}`);
  await evaluate("globalThis.__t3RtlLayout.set(false)");
  await wait(300);
  const given = await evaluate(`document.documentElement.getAttribute("dir")`);
  check(given === "ltr", `Off did not give the page back the direction it wrote: ${given}`);

  await evaluate(`document.documentElement.dir = "auto"`);
  await evaluate(buildLayoutSource({ enabled: false }));
  await wait(300);
  const untouched = await evaluate(`document.documentElement.getAttribute("dir")`);
  check(untouched === "auto", `A layout injected while off took the page's own direction: ${untouched}`);
  await evaluate("globalThis.__t3RtlLayout.set(true)");
  await wait(300);
  await evaluate("globalThis.__t3RtlLayout.set(false)");
  await wait(300);
  const latest = await evaluate(`document.documentElement.getAttribute("dir")`);
  check(latest === "auto", `Off gave back an older direction than the page had when the layout turned on: ${latest}`);
}

server.listen(0, "127.0.0.1", () => {
  const { port } = server.address();
  run(port).then(
    () => {
      process.stdout.write("Right-to-left layout passed\n");
      finish(0);
    },
    (error) => {
      process.stderr.write(`Right-to-left layout failed: ${error.message}\n`);
      finish(1);
    },
  );
});

function finish(code) {
  server.close();
  if (child) {
    try {
      send("Browser.close").catch(() => {});
    } catch {}
  }
  setTimeout(() => {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {}
    process.exit(code);
  }, 500);
}
