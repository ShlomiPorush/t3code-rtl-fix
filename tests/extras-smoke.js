"use strict";

// Verifies Extras end to end in headless Edge over a debugging pipe, as the
// launcher runs it: the isolated world, the binding, the dispatch, the
// settings store on disk, the usage chips in a sidebar footer shaped like
// T3 Code's, and the Extras section on a Labs page shaped like T3 Code's.
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createDispatch } = require("../src/cdp-dispatch");
const { createSettingsStore } = require("../src/extras-settings");
const { EXTRAS_BINDING, createExtrasService } = require("../src/extras");
const { createUpdateService } = require("../src/updates");

const edgePath = path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe");
if (process.platform !== "win32" || !fs.existsSync(edgePath)) {
  process.stdout.write("Extras smoke test skipped: Microsoft Edge is unavailable\n");
  process.exit(0);
}

// The page draws T3 Code's sidebar on a thread and its settings page on
// /settings/labs, and switches between them without a reload, like T3 Code.
const fixture = `<!doctype html><html><head><title>fixture</title><style>
  :root { --background:#111; --foreground:#eee; --card:#181818; --card-foreground:#eee; --popover:#1c1c1c;
    --popover-foreground:#eee; --border:#333; --muted-foreground:#999; --primary:#3b82f6; --primary-foreground:#fff;
    --secondary:#222; --accent:#2a2a2a; --accent-foreground:#fff; --input:#444; --ring:#3b82f6;
    --warning:#f59e0b; --destructive:#ef4444; --success:#10b981; }
  body { margin:0; background:var(--background); color:var(--foreground); font:13px sans-serif; }
  aside { position:fixed; left:0; bottom:0; width:300px; }
  [data-slot=sidebar-footer] { padding:8px; }
  .row { display:flex; align-items:center; gap:4px; margin:0; padding:0; list-style:none; }
  .row li { flex:none; }
  .row button { width:28px; height:28px; flex:none; }
</style></head><body>
  <div id="app"></div>
  <iframe id="frame" sandbox="allow-scripts" srcdoc="<script>const tell = () => parent.postMessage({ saw: typeof window.__t3Extras }, '*'); addEventListener('message', (event) => { if (event.data === 'probe') tell(); }); tell();</script>"></iframe>
  <script>
    window.addEventListener("message", (event) => { window.__frameSaw = event.data; });
    const app = document.getElementById("app");
    const draw = () => {
      if (location.pathname.startsWith("/settings/labs")) {
        app.innerHTML = '<div data-settings-page-scroll><div id="content"><section id="t3-own">Linked environments</section></div></div>';
      } else {
        app.innerHTML = '<span data-thread-panel-toggle><button id="details-toggle" data-slot="toggle" aria-pressed="' + thread().details + '">d</button></span><button id="panel-toggle">p</button>' + (thread().panel ? '<div data-right-panel-surface-content></div>' : '') + '<aside><div data-slot="sidebar-footer" style="display:flex;flex-direction:column"><div id="notice">Codex update <button id="notice-button">Update</button></div><ul class="row" data-slot="sidebar-menu"><li data-slot="sidebar-menu-item"><button id="b1" data-slot="sidebar-menu-button">s</button></li><li data-slot="sidebar-menu-item"><button id="b2" data-slot="sidebar-menu-button">p</button></li><li id="b3-item" data-slot="sidebar-menu-item"><button id="b3" data-slot="sidebar-menu-button">c</button></li><li id="refresh-item" data-slot="sidebar-menu-item" data-sidebar-update style="margin-left:auto"><button id="refresh">r</button></li></ul></div></aside>';
      }
    };
    const threads = {};
    const thread = () => (threads[location.pathname] ||= { details: true, panel: false });
    app.addEventListener("click", (event) => {
      if (event.target.id === "details-toggle") thread().details = !thread().details;
      else if (event.target.id === "panel-toggle") thread().panel = !thread().panel;
      else return;
      draw();
    });
    window.go = (to) => { history.pushState(null, "", to); draw(); };
    draw();
  </script>
</body></html>`;

const server = http.createServer((request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(fixture);
});

const NOW = Date.now();
const accounts = [
  { id: "claudeAgent", driver: "claudeAgent", configured: true, provider: "Claude", name: "Claude 1", accent: "#e06d14", checkedAt: NOW - 60000, windows: [
    { label: "Weekly", usedPercent: 100, resetsAt: NOW + 21 * 3600000, windowDurationMins: 10080 },
    { label: "Weekly · Fable", usedPercent: 41, resetsAt: NOW + 21 * 3600000, windowDurationMins: 10080 },
  ], resets: null },
  { id: "claude_ai2", driver: "claudeAgent", configured: true, provider: "Claude", name: "Claude 2", accent: "#cc1717", checkedAt: NOW - 60000, windows: [{ label: "Weekly", usedPercent: 83, resetsAt: NOW + 38 * 3600000 }], resets: {
    count: 2, nextExpiresAt: NOW + 10 * 86400000, options: [
      { label: "Weekly reset", count: 1, expiresAt: NOW + 10 * 86400000 },
      { label: "Fable reset", count: 1, expiresAt: NOW + 99 * 86400000 },
    ],
  } },
  { id: "codex", driver: "codex", configured: true, provider: "Codex", name: "Codex Ai", accent: "#2dc666", checkedAt: NOW - 60000, windows: [{ label: "Monthly", usedPercent: 7, resetsAt: null }], resets: null },
  { id: "ai2", driver: "codex", configured: true, provider: "Codex", name: "Codex Ai2", accent: "#1d4db5", checkedAt: NOW - 60000, windows: [{ label: "Weekly", usedPercent: 29, resetsAt: NOW + 24 * 3600000 }], resets: { count: 4, nextExpiresAt: NOW + 3 * 3600000 + 60000, options: [] } },
  { id: "odd", driver: "constructor", configured: true, provider: "constructor", name: "Odd", accent: null, reportsUsage: true, checkedAt: null, windows: [], resets: null },
];

const root = fs.mkdtempSync(path.join(os.tmpdir(), "t3-extras-smoke-"));
const testProfile = path.join(root, "profile");
const fixDirectory = path.join(root, "fix");
const t3Home = path.join(root, "t3home");
fs.mkdirSync(fixDirectory);
fs.mkdirSync(path.join(t3Home, "userdata"), { recursive: true });
const settingsFile = path.join(fixDirectory, "settings.json");
const preferredFile = path.join(fixDirectory, "preferred-accounts.json");
fs.writeFileSync(preferredFile, JSON.stringify({ preferred: { codex: ["ai2"] } }));
const versionFile = path.join(fixDirectory, "version.txt");
fs.writeFileSync(versionFile, "1.8.0 first");
let latest = { tag_name: "v1.8.0", body: "" };
const installs = [];
let finishInstall = null;
let holdCheck = false;
let releaseCheck = null;

let child;
const pending = new Map();
const handled = [];
let nextId = 1;
let incoming = Buffer.alloc(0);
let dispatch;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const message = { id, method, params };
  if (sessionId) message.sessionId = sessionId;
  child.stdio[3].write(`${JSON.stringify(message)}\0`);
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

function onData(chunk) {
  incoming = Buffer.concat([incoming, chunk]);
  while (true) {
    const separator = incoming.indexOf(0);
    if (separator === -1) break;
    const raw = incoming.subarray(0, separator).toString("utf8");
    incoming = incoming.subarray(separator + 1);
    if (!raw) continue;
    const message = JSON.parse(raw);
    if (dispatch.handle(message)) continue;
    if (!message.id || !pending.has(message.id)) continue;
    const request = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result || {});
  }
}

async function evaluate(sessionId, expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true }, sessionId);
  return result.result?.value;
}

async function waitFor(sessionId, expression, description) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await evaluate(sessionId, expression)) return;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function clickOn(sessionId, selector) {
  const point = JSON.parse(await evaluate(sessionId, `JSON.stringify((() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    node.scrollIntoView({ block: "nearest" });
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })())`));
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: point.x, y: point.y, button: "left", clickCount: 1 }, sessionId);
  }
}

async function press(sessionId, key, code, keyCode) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode }, sessionId);
}

const disk = () => (fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, "utf8")) : {});
const STRIP = `document.querySelector("[data-t3-extras-usage]")`;
const AFTER_RENDER = `(window.__rendered = false, requestAnimationFrame(() => requestAnimationFrame(() => { window.__rendered = true; })), 1)`;
const STRIP_TEXT = `(${STRIP} ? ${STRIP}.innerText.replace(/\\s+/g, " ").trim() : null)`;

// Asks the frame again, after the step under test, what it can reach.
async function probeFrame(sessionId) {
  await evaluate(sessionId, `(window.__frameSaw = null, document.getElementById("frame").contentWindow.postMessage("probe", "*"), 1)`);
  await waitFor(sessionId, "!!window.__frameSaw", "the frame's answer");
  return evaluate(sessionId, "window.__frameSaw.saw");
}

async function run() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  child = spawn(edgePath, ["--headless=new", "--no-first-run", `--user-data-dir=${testProfile}`, "--remote-debugging-pipe", "about:blank"], {
    stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
  });
  child.stdio[4].on("data", onData);

  const store = createSettingsStore({ directory: fixDirectory, t3Home });
  const updates = createUpdateService({
    directory: fixDirectory,
    fetchLatest: async () => {
      if (holdCheck) {
        holdCheck = false;
        await new Promise((resolve) => {
          releaseCheck = resolve;
        });
      }
      return latest;
    },
    runInstall: (version) => new Promise((resolve) => {
      installs.push(version);
      finishInstall = resolve;
    }),
  });
  const service = createExtrasService({
    send,
    store,
    reader: { read: async () => ({ accounts, problem: null }) },
    repoStatusAvailable: () => true,
    updates,
    homeGithub: { read: (key, repositories, deliver) => deliver({ problem: null, repositories: { [repositories[0]]: { status: "waiting" } } }) },
    protocol: "http:",
  });
  dispatch = createDispatch({
    bindings: { [EXTRAS_BINDING]: (sessionId, params) => handled.push(service.handle(sessionId, params?.executionContextId, params?.payload)) },
    navigated: [(sessionId, frame) => service.navigated(sessionId, frame)],
  });

  const { targetInfos } = await send("Target.getTargets");
  const page = targetInfos.find((target) => target.type === "page");
  const { sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Page.navigate", { url: `${base}/env/thread` }, sessionId);
  await waitFor(sessionId, `document.readyState === "complete" && !!document.getElementById("refresh") && !!window.__frameSaw`, "the fixture");
  const before = JSON.parse(await evaluate(sessionId, `JSON.stringify(["b1","b2","b3","refresh"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().left)))`));
  await service.attach(sessionId);

  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 83%")`, "the usage chips");
  const placed = JSON.parse(await evaluate(sessionId, `JSON.stringify({
    before: ${STRIP}.nextElementSibling.id,
    top: Math.round(${STRIP}.getBoundingClientRect().top + ${STRIP}.getBoundingClientRect().height / 2),
    refreshTop: Math.round(document.getElementById("refresh").getBoundingClientRect().top + document.getElementById("refresh").getBoundingClientRect().height / 2),
    tag: ${STRIP}.tagName,
    buttons: ["b1","b2","b3","refresh"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().left)),
    label: ${STRIP}.querySelector("button").getAttribute("aria-label"),
  })`));
  if (placed.before !== "b3-item" || placed.top !== placed.refreshTop) throw new Error(`The chips are not before the last button: ${JSON.stringify(placed)}`);
  if (placed.buttons[0] !== before[0] || placed.buttons[1] !== before[1]) {
    throw new Error(`The chips moved T3 Code's left buttons: ${JSON.stringify([before, placed.buttons])}`);
  }
  if (!placed.label.includes("Claude 1 100%") || !placed.label.includes("Codex Ai 7%")) throw new Error(`Unexpected label: ${placed.label}`);

  // Neither T3 Code's main world nor a frame gets the binding or the receiver.
  const reach = JSON.parse(await evaluate(sessionId, `JSON.stringify({
    main: typeof window.${EXTRAS_BINDING},
    receivers: Object.getOwnPropertyNames(window).filter((name) => name.startsWith("__t3Extras")),
    frame: window.__frameSaw,
  })`));
  if (reach.main !== "undefined" || reach.receivers.length || reach.frame.saw !== "undefined") {
    throw new Error(`The binding leaked: ${JSON.stringify(reach)}`);
  }
  if ((await probeFrame(sessionId)) !== "undefined") throw new Error("The frame reached the binding after the start");

  // A second start in the same document, as after a return from the back and
  // forward cache: one copy owns the chips, and changes still work.
  const { frameTree } = await send("Page.getFrameTree", {}, sessionId);
  const ownerBefore = await evaluate(sessionId, `document.documentElement.getAttribute("data-t3-extras-owner")`);
  await service.navigated(sessionId, { id: frameTree.frame.id });
  await waitFor(sessionId, `document.documentElement.getAttribute("data-t3-extras-owner") !== ${JSON.stringify(ownerBefore)}`, "the new owner");
  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 83%") && document.querySelectorAll("[data-t3-extras-usage]").length === 1`, "one copy of the chips after a second start");

  // The popover opens from the keyboard and closes with Escape.
  await evaluate(sessionId, `${STRIP}.querySelector("button").focus(), 1`);
  await press(sessionId, "Enter", "Enter", 13);
  await waitFor(sessionId, `!!document.querySelector("[data-t3-extras-usage-pop]")`, "the popover");
  const pop = await evaluate(sessionId, `document.querySelector("[data-t3-extras-usage-pop]").innerText`);
  if (!pop.includes("Claude 2") || !pop.includes("Weekly · Fable") || !pop.includes("41%") || !pop.includes("resets in") || pop.includes("Checked")) {
    throw new Error(`Unexpected popover: ${pop}`);
  }
  const marks = JSON.parse(await evaluate(sessionId, `JSON.stringify([...document.querySelectorAll("[data-t3-extras-usage-pop] .t3x-acct")].map((row) => [
    row.querySelector(".t3x-acct-name").innerText.trim(),
    !!row.querySelector('[role=img][aria-label="Preferred account"]'),
    row.innerText.includes("Banked"),
  ]))`));
  const expectedMarks = [
    ["Claude 1", false, false],
    ["Claude 2", false, false],
    ["Codex Ai", false, false],
    ["Codex Ai2", true, false],
  ];
  if (JSON.stringify(marks) !== JSON.stringify(expectedMarks)) throw new Error(`Unexpected preferred marks or banked resets in the usage list: ${JSON.stringify(marks)}`);
  // Each limit has its own line, and the pace arrows follow T3 Code's rule:
  // 100% used with seven eighths of the week gone is ahead, 41% is under.
  const lines = JSON.parse(await evaluate(sessionId, `JSON.stringify([...document.querySelectorAll("[data-t3-extras-usage-pop] .t3x-window-line")].map((line) => [line.innerText.replace(/\\s+/g, " ").trim(), line.querySelector("[data-pace]")?.getAttribute("data-pace") ?? null]))`));
  const expectedLines = [["Weekly 100%", "blocked"], ["Weekly · Fable 41%", "under"], ["Weekly 83%", null], ["Monthly 7%", null], ["Weekly 29%", null]];
  if (JSON.stringify(lines) !== JSON.stringify(expectedLines)) throw new Error(`Unexpected limit lines: ${JSON.stringify(lines)}`);
  const chipPace = await evaluate(sessionId, `${STRIP}.querySelector(".t3x-chip [data-pace]")?.getAttribute("data-pace") ?? null`);
  if (chipPace !== "blocked") throw new Error(`Unexpected chip pace: ${chipPace}`);
  await press(sessionId, "Escape", "Escape", 27);
  await waitFor(sessionId, `!document.querySelector("[data-t3-extras-usage-pop]")`, "the popover to close");

  // The version line of the usage list: Tab reaches its button, a check shows
  // its result in place, and the focus stays on the button.
  const FOOT = "[data-t3-extras-usage-pop] .t3x-pop-foot";
  const footText = `(() => {
    const foot = document.querySelector("${FOOT}");
    return foot && [foot.innerText.trim(), foot.querySelector("[role=img]")?.getAttribute("aria-label"), foot.querySelector("button").getAttribute("aria-label")].join(" | ");
  })()`;
  await evaluate(sessionId, `${STRIP}.querySelector("button").focus(), 1`);
  await press(sessionId, "Enter", "Enter", 13);
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 | Up to date | Check for Updates"`, "the version in the usage list");
  // A press on "Check" that is released after an update was found installs nothing.
  const check = JSON.parse(await evaluate(sessionId, `JSON.stringify((() => {
    const rect = document.querySelector("${FOOT} button").getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, button: "left", clickCount: 1 };
  })())`));
  latest = { tag_name: "v1.9.0", body: "" };
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...check }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...check }, sessionId);
  await updates.check();
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 → 1.9.0 |  | Install"`, "the version found during the press");
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...check }, sessionId);
  await wait(300);
  if (installs.length) throw new Error("A press on Check installed the update");
  latest = { tag_name: "v1.8.0", body: "" };
  await updates.check();
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 | Up to date | Check for Updates"`, "the version without an update");
  await evaluate(sessionId, `${STRIP}.querySelector("button").focus(), 1`);

  // Holding Enter on "Check" installs nothing either.
  latest = { tag_name: "v1.9.0", body: "" };
  await press(sessionId, "Tab", "Tab", 9);
  await waitFor(sessionId, `document.activeElement.classList.contains("t3x-pop-btn")`, "the focus on the version button");
  const enter = { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" };
  await send("Input.dispatchKeyEvent", enter, sessionId);
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 → 1.9.0 |  | Install"`, "the version found by Enter");
  for (let i = 0; i < 3; i += 1) await send("Input.dispatchKeyEvent", { ...enter, autoRepeat: true }, sessionId);
  await send("Input.dispatchKeyEvent", { ...enter, type: "keyUp", text: undefined }, sessionId);
  await wait(300);
  if (installs.length) throw new Error("Holding Enter on Check installed the update");
  latest = { tag_name: "v1.8.0", body: "" };
  await updates.check();
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 | Up to date | Check for Updates"`, "the version without an update again");
  await evaluate(sessionId, `${STRIP}.querySelector("button").focus(), 1`);

  latest = { tag_name: "v1.9.0", body: "* Show one thing by @someone in https://github.com/o/r/pull/1" };
  await press(sessionId, "Tab", "Tab", 9);
  await waitFor(sessionId, `document.activeElement.classList.contains("t3x-pop-btn")`, "the focus on the version button");
  await press(sessionId, " ", "Space", 32);
  await waitFor(sessionId, `${footText} === "RTL Fix 1.8.0 → 1.9.0 |  | Install"`, "the available version in the usage list");
  if (!(await evaluate(sessionId, `document.activeElement.classList.contains("t3x-pop-btn")`))) throw new Error("The version button lost the focus");
  await press(sessionId, "Escape", "Escape", 27);
  await waitFor(sessionId, `!document.querySelector("[data-t3-extras-usage-pop]") && document.activeElement === ${STRIP}.querySelector("button")`, "the list to close from its button");

  const stripCenter = await evaluate(sessionId, `(() => {
    const rect = ${STRIP}.querySelector("button").getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  await evaluate(sessionId, `(document.activeElement.blur(), 1)`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...stripCenter }, sessionId);
  await waitFor(sessionId, `!!document.querySelector("[data-t3-extras-usage-pop]")`, "the list opened by pointing");
  await wait(400);
  const pointedLists = await evaluate(sessionId, `document.querySelectorAll("[data-t3-extras-usage-pop]").length`);
  if (pointedLists !== 1) throw new Error(`Pointing opened ${pointedLists} lists`);
  await evaluate(sessionId, `(${STRIP}.parentElement.insertBefore(${STRIP}, ${STRIP}.nextSibling), ${STRIP}.style.transform = "translateY(-300px)", 1)`);
  await wait(100);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 }, sessionId);
  await waitFor(sessionId, `!document.querySelector("[data-t3-extras-usage-pop]")`, "the list to close when the pointer left its moved button");
  await evaluate(sessionId, `(${STRIP}.style.transform = "", 1)`);

  // A popover whose button React replaced closes with it.
  await evaluate(sessionId, `${STRIP}.querySelector("button").focus(), 1`);
  await press(sessionId, "Enter", "Enter", 13);
  await waitFor(sessionId, `!!document.querySelector("[data-t3-extras-usage-pop]")`, "the popover again");
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await waitFor(sessionId, `!document.querySelector("[data-t3-extras-usage-pop]") && !!${STRIP}`, "the popover to close with its button");

  // The free width sets how many chips show: fewer in a narrow sidebar, more
  // in a wide one, and the buttons stay where they are.
  const CHIPS = `document.querySelectorAll("[data-t3-extras-usage] .t3x-chip").length`;
  const normal = await evaluate(sessionId, CHIPS);
  await evaluate(sessionId, `(document.querySelector("aside").style.width = "520px", 1)`);
  await waitFor(sessionId, `${CHIPS} === 4`, "every account in a wide sidebar");
  if (normal >= 4) throw new Error(`The normal sidebar already showed ${normal} chips`);
  await evaluate(sessionId, `(document.querySelector("aside").style.width = "175px", 1)`);
  await waitFor(sessionId, `${CHIPS} < ${normal}`, "fewer chips");
  const narrow = JSON.parse(await evaluate(sessionId, `JSON.stringify(["b1","b2"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().left)))`));
  if (JSON.stringify(narrow) !== JSON.stringify(before.slice(0, 2))) throw new Error(`Narrow sidebar moved the buttons: ${narrow}`);
  await evaluate(sessionId, `(document.querySelector("aside").style.width = "300px", 1)`);
  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 83%")`, "the chips to come back");

  // React redraws the footer: the chips come back.
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 83%") && document.querySelectorAll("[data-t3-extras-usage]").length === 1`, "the chips after a redraw");

  await evaluate(sessionId, `(document.querySelector('[data-slot="sidebar-menu"]').insertAdjacentHTML("beforeend", '<li id="settle-notice" data-slot="sidebar-menu-item" class="flex-1"><button>Undo</button></li>'), ${AFTER_RENDER})`);
  await waitFor(sessionId, `window.__rendered && !!document.getElementById("settle-notice") && getComputedStyle(${STRIP}).display === "none"`, "the chips to make room for a notice");
  await evaluate(sessionId, `(document.getElementById("settle-notice").setAttribute("aria-hidden", "true"), ${AFTER_RENDER})`);
  await waitFor(sessionId, `window.__rendered && getComputedStyle(${STRIP}).display !== "none"`, "the chips while the notice fades");
  await evaluate(sessionId, `(document.getElementById("settle-notice").remove(), ${AFTER_RENDER})`);
  await waitFor(sessionId, `window.__rendered && !document.getElementById("settle-notice") && getComputedStyle(${STRIP}).display !== "none" && ${STRIP}.nextElementSibling?.id === "b3-item"`, "the chips before the last button after the notice");

  // The Labs page, reached without a reload, shows one Extras section last.
  await evaluate(sessionId, `(go("/settings/labs"), 1)`);
  await waitFor(sessionId, `!!document.querySelector("[data-t3-extras-settings]") && !document.querySelector("[data-t3-extras-usage]")`, "the Extras section");
  const section = JSON.parse(await evaluate(sessionId, `JSON.stringify({
    last: document.getElementById("content").lastElementChild.hasAttribute("data-t3-extras-settings"),
    count: document.querySelectorAll("[data-t3-extras-settings]").length,
    text: document.querySelector("[data-t3-extras-settings]").innerText,
  })`));
  if (!section.last || section.count !== 1 || !section.text.includes("Added by t3code-rtl-fix") || !section.text.includes("All accounts")) {
    throw new Error(`Unexpected Extras section: ${JSON.stringify(section)}`);
  }

  // The version row of the section installs on a real click only.
  const row = `[...document.querySelectorAll("[data-t3-extras-settings] .t3x-row")].find((node) => node.querySelector(".t3x-btn"))`;
  const rowText = `${row}.innerText.replace(/\\s+/g, " ").trim()`;
  const rowButton = "[data-t3-extras-settings] .t3x-btn";
  const offered = await evaluate(sessionId, rowText);
  if (!offered.startsWith("RTL Fix 1.8.0 Version 1.9.0 is available.") || !offered.includes("What's changed in 1.9.0 Show one thing Install")) {
    throw new Error(`Unexpected version row: ${offered}`);
  }
  // A check and an install change only the row, without moving what is around it.
  const layout = `JSON.stringify([document.querySelector("[data-t3-extras-settings]") === window.__section, Math.round(${row}.getBoundingClientRect().height)])`;
  const widthOf = `Math.round(document.querySelector("${rowButton}").getBoundingClientRect().width)`;
  await evaluate(sessionId, `(window.__section = document.querySelector("[data-t3-extras-settings]"), 1)`);
  const offeredLayout = await evaluate(sessionId, layout);
  const offeredWidth = await evaluate(sessionId, widthOf);
  latest = { tag_name: "v1.8.0", body: "" };
  holdCheck = true;
  const checking = updates.check();
  await waitFor(sessionId, `document.querySelector("${rowButton}").innerText === "Checking…"`, "the check in the row");
  if ((await evaluate(sessionId, widthOf)) !== offeredWidth) throw new Error("The check changed the width of the button");
  if (!(await evaluate(sessionId, rowText)).includes("Version 1.9.0 is available.")) throw new Error("The check changed the text of the row before its result");
  releaseCheck();
  await checking;
  await waitFor(sessionId, `${rowText}.includes("Up to date.")`, "the result in the row");
  if ((await evaluate(sessionId, widthOf)) !== offeredWidth) throw new Error("The result changed the width of the button");
  if (!(await evaluate(sessionId, "document.querySelector('[data-t3-extras-settings]') === window.__section"))) throw new Error("The check drew the whole section again");
  latest = { tag_name: "v1.9.0", body: "* Show one thing by @someone in https://github.com/o/r/pull/1" };
  await updates.check();
  await waitFor(sessionId, `${rowText}.includes("Version 1.9.0 is available.")`, "the offer again");

  await evaluate(sessionId, `(document.querySelector("${rowButton}").click(), 1)`);
  await wait(300);
  if (installs.length) throw new Error("A synthetic click installed the update");
  await clickOn(sessionId, rowButton);
  await waitFor(sessionId, `${rowText}.includes("Installing…") && document.querySelector("${rowButton}").getAttribute("aria-disabled") === "true"`, "the install");
  const installingLayout = await evaluate(sessionId, layout);
  if (installingLayout !== offeredLayout) throw new Error(`The install moved the page: ${offeredLayout} became ${installingLayout}`);
  await clickOn(sessionId, rowButton);
  await wait(300);
  if (installs.join() !== "1.9.0") throw new Error(`Unexpected installs: ${installs}`);
  finishInstall();
  await waitFor(sessionId, `${rowText}.includes("The update was not installed.") && document.querySelector("${rowButton}").innerText === "Try again"`, "the failed install");
  await clickOn(sessionId, rowButton);
  await waitFor(sessionId, `${rowText}.includes("Installing…")`, "the second install");
  fs.writeFileSync(versionFile, "1.9.0 second");
  finishInstall();
  await waitFor(sessionId, `${rowText}.startsWith("RTL Fix 1.9.0 Version 1.9.0 is installed.")`, "the finished install");

  // A click made by a script writes nothing.
  const usageSwitch = `[data-t3-extras-settings] [role=switch][aria-label="Usage limits in the sidebar"]`;
  await evaluate(sessionId, `(document.querySelector(${JSON.stringify(usageSwitch)}).click(), 1)`);
  await wait(400);
  await Promise.all(handled);
  if (fs.existsSync(settingsFile)) throw new Error("A synthetic click wrote the settings");

  // A real click turns the chips off, and the thread's sidebar follows.
  await clickOn(sessionId, usageSwitch);
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(usageSwitch)}).getAttribute("aria-checked") === "false"`, "the switch to turn off");
  await Promise.all(handled);
  if (disk().usageLimits !== false) throw new Error(`The switch was not saved: ${JSON.stringify(disk())}`);
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await wait(300);
  if (await evaluate(sessionId, `!!${STRIP}`)) throw new Error("The chips stayed after they were turned off");
  await evaluate(sessionId, `(go("/settings/labs"), 1)`);
  await waitFor(sessionId, `!!document.querySelector(${JSON.stringify(usageSwitch)})`, "the section again");
  await clickOn(sessionId, usageSwitch);
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(usageSwitch)}).getAttribute("aria-checked") === "true"`, "the switch to turn on");

  for (const [name, key] of [
    ["Hide thread details while the side panel is open", "hideThreadDetailsWithPanel"],
    ["Home page", "homePage"],
    ["Working section in the boring sidebar", "boringWorkingShelf"],
    ["Done section in the boring sidebar", "boringDoneShelf"],
    ["Plain pinned threads in the boring sidebar", "boringPlainPinned"],
    ["Group threads an agent launches", "groupAgentLaunches"],
  ]) {
    const shelfSwitch = `[data-t3-extras-settings] [role=switch][aria-label="${name}"]`;
    if (await evaluate(sessionId, `document.querySelector(${JSON.stringify(shelfSwitch)}).getAttribute("aria-checked")`) !== "false") {
      throw new Error(`The ${name} switch is not off by default`);
    }
    for (const on of [true, false]) {
      await clickOn(sessionId, shelfSwitch);
      await waitFor(sessionId, `document.querySelector(${JSON.stringify(shelfSwitch)}).getAttribute("aria-checked") === "${on}"`, `the ${name} switch to turn ${on ? "on" : "off"}`);
      await Promise.all(handled);
      if (disk()[key] !== on) throw new Error(`The ${name} switch was not saved as ${on}: ${JSON.stringify(disk())}`);
    }
  }

  const DETAILS_OPEN = `document.querySelector("#details-toggle").getAttribute("aria-pressed") === "true"`;
  const PANEL_OPEN = `!!document.querySelector("[data-right-panel-surface-content]")`;
  const togglePanel = async (open) => {
    await clickOn(sessionId, "#panel-toggle");
    await waitFor(sessionId, open ? PANEL_OPEN : `!${PANEL_OPEN}`, "the panel to " + (open ? "open" : "close"));
    await wait(300);
  };
  const expectDetails = async (open, problem) => {
    if (await evaluate(sessionId, DETAILS_OPEN) !== open) throw new Error(problem);
  };
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await togglePanel(true);
  await expectDetails(true, "The details closed while the switch was off");
  await togglePanel(false);
  const hideSwitch = `[data-t3-extras-settings] [role=switch][aria-label="Hide thread details while the side panel is open"]`;
  const flipHideSwitch = async (on) => {
    await evaluate(sessionId, `(go("/settings/labs"), 1)`);
    await waitFor(sessionId, `!!document.querySelector(${JSON.stringify(hideSwitch)})`, "the section again");
    await clickOn(sessionId, hideSwitch);
    await waitFor(sessionId, `document.querySelector(${JSON.stringify(hideSwitch)}).getAttribute("aria-checked") === "${on}"`, "the hide switch to turn " + (on ? "on" : "off"));
    await Promise.all(handled);
    await evaluate(sessionId, `(go("/env/thread"), 1)`);
    await wait(300);
  };
  await flipHideSwitch(true);
  await togglePanel(true);
  await expectDetails(false, "The details stayed open when the panel opened");
  await togglePanel(false);
  await expectDetails(true, "The details did not come back when the panel closed");
  await togglePanel(true);
  await expectDetails(false, "The details stayed open when the panel opened again");
  await clickOn(sessionId, "#details-toggle");
  await wait(300);
  await expectDetails(true, "Details opened by hand while the panel is open closed again");
  await clickOn(sessionId, "#details-toggle");
  await togglePanel(false);
  await expectDetails(false, "Details closed by hand came back when the panel closed");
  await clickOn(sessionId, "#details-toggle");
  await togglePanel(true);
  await expectDetails(false, "The details stayed open before switching threads");
  await evaluate(sessionId, `(go("/env/other"), 1)`);
  await wait(300);
  await clickOn(sessionId, "#details-toggle");
  await wait(300);
  await expectDetails(false, "The other thread's details did not close by hand");
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await wait(300);
  await togglePanel(false);
  await expectDetails(true, "The details did not come back in their own thread");
  await evaluate(sessionId, `(go("/env/other"), 1)`);
  await wait(300);
  await expectDetails(false, "Closing the panel in one thread opened the details of another");
  await clickOn(sessionId, "#details-toggle");
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await wait(300);
  await flipHideSwitch(false);
  await togglePanel(true);
  await flipHideSwitch(true);
  await expectDetails(true, "A panel that was already open when the page first looked closed the details");
  await togglePanel(false);
  await flipHideSwitch(false);
  await evaluate(sessionId, `(go("/settings/labs"), 1)`);
  await waitFor(sessionId, "!!document.querySelector('[data-t3-extras-settings] .t3x-trigger')", "the section again");

  // The account list: open it, move down, and hide the second account.
  await clickOn(sessionId, "[data-t3-extras-settings] .t3x-trigger");
  await waitFor(sessionId, `document.activeElement && document.activeElement.getAttribute("role") === "option"`, "the account list");
  await press(sessionId, "ArrowDown", "ArrowDown", 40);
  await press(sessionId, " ", "Space", 32);
  await waitFor(sessionId, `document.querySelector("[data-t3-extras-settings] .t3x-trigger").innerText.includes("4 of 5 accounts")`, "the hidden account");
  await Promise.all(handled);
  if (JSON.stringify(disk().usageHiddenAccounts) !== JSON.stringify(["claude_ai2"])) throw new Error(`Unexpected hidden accounts: ${JSON.stringify(disk())}`);
  const listOpen = await evaluate(sessionId, `!!document.querySelector("[data-t3-extras-settings] [role=listbox]") && document.activeElement.getAttribute("role") === "option"`);
  if (!listOpen) throw new Error("The account list closed after a change");
  await press(sessionId, "Escape", "Escape", 27);
  await waitFor(sessionId, `!document.querySelector("[role=listbox]") && document.activeElement.classList.contains("t3x-trigger")`, "the list to close");

  const PREFERRED = `[data-t3-extras-settings] .t3x-trigger[data-list="preferred"]`;
  const preferredDisk = () => JSON.parse(fs.readFileSync(preferredFile, "utf8"));
  if (await evaluate(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim()`) !== "Codex Ai2") throw new Error("The preferred account is not on its button");
  await clickOn(sessionId, PREFERRED);
  await waitFor(sessionId, `document.activeElement && document.activeElement.getAttribute("role") === "option"`, "the preferred account list");
  const preferredList = JSON.parse(await evaluate(sessionId, `JSON.stringify([...document.querySelectorAll("#t3-extras-preferred [role=option]")].map((option) => [option.querySelector(".t3x-option-name").innerText, option.getAttribute("aria-selected"), option.querySelector(".t3x-option-lines")?.innerText ?? ""]))`));
  const names = preferredList.map((entry) => entry[0] + ":" + entry[1]).join(",");
  if (names !== "Claude 1:false,Claude 2:false,Codex Ai:false,Codex Ai2:true,Odd:false") throw new Error(`Unexpected preferred list: ${names}`);
  if (!preferredList[1][2].startsWith("Weekly 83%\nBanked: Weekly reset, Fable reset · next expires ")) throw new Error(`Unexpected note: ${JSON.stringify(preferredList[1][2])}`);
  await evaluate(sessionId, `(document.querySelector("#t3-extras-preferred [role=option]").click(), 1)`);
  await wait(300);
  await Promise.all(handled);
  if (JSON.stringify(preferredDisk()) !== '{"preferred":{"codex":["ai2"]}}') throw new Error("A synthetic click chose an account");
  const steady = `JSON.stringify([document.querySelector("#t3-extras-preferred") === window.__preferredList, Math.round(document.querySelector(${JSON.stringify(PREFERRED)}).getBoundingClientRect().width), Math.round(document.querySelector(${JSON.stringify(PREFERRED)}).closest(".t3x-row").getBoundingClientRect().height)])`;
  await evaluate(sessionId, `(window.__preferredList = document.querySelector("#t3-extras-preferred"), 1)`);
  const steadyBefore = await evaluate(sessionId, steady);
  await press(sessionId, " ", "Space", 32);
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim() === "Claude 1, Codex Ai2"`, "Claude 1 chosen from the keyboard");
  const steadyAfter = await evaluate(sessionId, steady);
  if (steadyAfter !== steadyBefore || !steadyBefore.startsWith("[true,")) throw new Error(`A choice redrew the list or moved the row: ${steadyBefore} became ${steadyAfter}`);
  await Promise.all(handled);
  if (JSON.stringify(preferredDisk()) !== '{"preferred":{"codex":["ai2"],"claudeAgent":["claudeAgent"]}}') throw new Error(`Unexpected preferred file: ${JSON.stringify(preferredDisk())}`);
  const codexOption = `[...document.querySelectorAll("#t3-extras-preferred [role=option]")].find((option) => option.dataset.id === "codex")`;
  await evaluate(sessionId, `(${codexOption}.id = "t3x-test-codex", 1)`);
  await clickOn(sessionId, "#t3x-test-codex");
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim() === "Claude 1, Codex Ai, Codex Ai2"`, "Codex Ai added beside Codex Ai2");
  await evaluate(sessionId, `(${codexOption}.id = "t3x-test-codex", 1)`);
  await clickOn(sessionId, "#t3x-test-codex");
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim() === "Claude 1, Codex Ai2"`, "Codex Ai removed");
  await Promise.all(handled);
  if (JSON.stringify(preferredDisk()) !== '{"preferred":{"claudeAgent":["claudeAgent"],"codex":["ai2"]}}') throw new Error(`Unexpected preferred file after removing: ${JSON.stringify(preferredDisk())}`);
  await press(sessionId, "Escape", "Escape", 27);
  await waitFor(sessionId, `!document.querySelector("[role=listbox]") && document.activeElement.dataset.list === "preferred"`, "the preferred list to close");

  fs.writeFileSync(preferredFile, JSON.stringify({ preferred: { claudeAgent: ["claudeAgent"], codex: ["gone"] } }));
  await evaluate(sessionId, `(window.dispatchEvent(new Event("focus")), 1)`);
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim() === "Claude 1, gone"`, "the stored account that T3 Code no longer lists");
  await clickOn(sessionId, PREFERRED);
  await waitFor(sessionId, `!!document.querySelector('#t3-extras-preferred [role=option][data-id="gone"][aria-selected="true"]')`, "the not found option");
  if (!(await evaluate(sessionId, `document.querySelector('#t3-extras-preferred [role=option][data-id="gone"]').innerText.includes("Not found")`))) throw new Error("The stored account is not marked as not found");
  await clickOn(sessionId, '#t3-extras-preferred [role=option][data-id="gone"]');
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).innerText.trim() === "Claude 1"`, "the not found account cleared");
  await press(sessionId, "Escape", "Escape", 27);

  fs.writeFileSync(preferredFile, "{ broken", "utf8");
  await evaluate(sessionId, `(window.dispatchEvent(new Event("focus")), 1)`);
  await waitFor(sessionId, `document.querySelector(${JSON.stringify(PREFERRED)}).disabled && document.querySelector("[data-t3-extras-settings]").innerText.includes("preferred-accounts.json could not be read")`, "the unreadable preferred file");
  if (await evaluate(sessionId, `document.querySelector(${JSON.stringify(usageSwitch)}).disabled`)) throw new Error("An unreadable preferred file locked the settings");
  if (fs.readFileSync(preferredFile, "utf8") !== "{ broken") throw new Error("A broken preferred file was overwritten");

  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 29%")`, "the chips without the hidden account");

  // A settings file that cannot be read is never overwritten, and says so.
  fs.writeFileSync(settingsFile, "{ broken", "utf8");
  await evaluate(sessionId, `(go("/settings/labs"), 1)`);
  await waitFor(sessionId, `!!document.querySelector(${JSON.stringify(usageSwitch)})`, "the section");
  await clickOn(sessionId, usageSwitch);
  await waitFor(sessionId, `document.querySelector("[data-t3-extras-settings]").innerText.includes("settings.json could not be read")`, "the error");
  if (fs.readFileSync(settingsFile, "utf8") !== "{ broken") throw new Error("A broken settings file was overwritten");
  fs.writeFileSync(settingsFile, "{}", "utf8");

  // A reload starts a new world, and the chips come back.
  await evaluate(sessionId, `(go("/env/thread"), 1)`);
  await evaluate(sessionId, "(window.__oldDocument = true, 1)");
  await send("Page.reload", {}, sessionId);
  // The checks below run on the new document and its frame.
  await waitFor(sessionId, `!window.__oldDocument && document.readyState === "complete" && !!window.__frameSaw`, "the new document");
  await waitFor(sessionId, `(${STRIP_TEXT} || "").startsWith("100% 83%")`, "the chips after a reload");
  // The Home page, in the main world, gets its facts through DOM events only.
  await store.change({ type: "set", key: "homePage", value: true });
  await evaluate(sessionId, `(document.addEventListener("t3-rtl-home:facts", (event) => { window.__homeFacts = event.detail; }), document.addEventListener("t3-rtl-home:ready", () => { window.__homeReady = true; }), 1)`);
  await evaluate(sessionId, `(document.dispatchEvent(new CustomEvent("t3-rtl-home:ask", { detail: "not json" })), document.dispatchEvent(new CustomEvent("t3-rtl-home:ask", { detail: JSON.stringify(["o/r"]) })), 1)`);
  await waitFor(sessionId, `window.__homeFacts === '{"problem":null,"repositories":{"o/r":{"status":"waiting"}}}'`, "the facts of the Home page");
  await service.attach(sessionId);
  await waitFor(sessionId, "window.__homeReady === true", "the ready event after a second start");
  const afterReload = await evaluate(sessionId, `typeof window.${EXTRAS_BINDING}`);
  if (afterReload !== "undefined") throw new Error("The binding reached the main world after a reload");
  if ((await probeFrame(sessionId)) !== "undefined") throw new Error("The frame reached the binding after a reload");
  await Promise.all(handled);
}

function clean() {
  const resolved = path.resolve(root);
  const tempRoot = `${path.resolve(os.tmpdir())}${path.sep}`;
  if (resolved.startsWith(tempRoot) && path.basename(resolved).startsWith("t3-extras-smoke-")) {
    try {
      fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    } catch {
      // A browser that is still releasing its profile must not fail the test.
    }
  }
}

const timeout = setTimeout(() => {
  process.stderr.write("Extras smoke test timed out\n");
  server.close();
  child?.kill();
  process.exitCode = 1;
}, 120000);

run().then(() => {
  process.stdout.write("Extras smoke test passed\n");
}, (error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
}).finally(() => {
  clearTimeout(timeout);
  server.close();
  if (child) {
    child.once("exit", clean);
    child.kill();
  } else clean();
});
