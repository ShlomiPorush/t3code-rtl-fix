"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { MENU_URL, MENU_URL_PATTERNS, patchPageMenu } = require("../src/page-menu");
const { createWorkingShelfService } = require("../src/working-shelf");
const { installedServerAsar, readInstalledChunks } = require("./installed-t3");

const T3_MENU = [
  "function O(e=!0){closed.push(e)}",
  "function T(e,t,n){let r=e.getBoundingClientRect(),i=Math.min(Math.max(4,t),Math.max(4,window.innerWidth-r.width-4)),a=Math.min(Math.max(4,n),Math.max(4,window.innerHeight-r.height-4));e.style.left=`${i}px`,e.style.top=`${a}px`}",
  "function K(e,t,n){return O(),new Promise(r=>{let m=e=>{let i;switch(e.key){case`ArrowDown`:i=`next`;break;case`ArrowRight`:i=`open`;break;case`ArrowLeft`:i=`close`;break;default:return}return i}," +
    "b=(e,t,n,r,i)=>{let a=e;a.style.left=`${t}px`;requestAnimationFrame(()=>{if(!i){T(a,t,n);return}a.style.width=`max-content`,a.style.maxWidth=`min(24rem, calc(100vw - 0.5rem))`;" +
    "let{width:e}=a.getBoundingClientRect(),r=i.getBoundingClientRect().left-4,o=window.innerWidth-t;T(a,e>o&&r>o?r-e:t,n)})}," +
    "h=(s,r,i)=>{let e=i.getBoundingClientRect(),n=e.right+4,a=e.top;b(s,n,a,r+1,i)};b(e.menu,t?.x??0,t?.y??0,0),e.submenu&&h(e.submenu,0,e.opener),r({press:m,via:n})})}",
  "const api={contextMenu:{show:async(e,t,n)=>window.desktopBridge?window.desktopBridge.showContextMenu(e,t,n):K(e,t,n),close:async()=>{window.desktopBridge||O()}}};",
].join("\n");

const T3_017_MENU = T3_MENU.replace(
  "function T(e,t,n){let r=e.getBoundingClientRect(),i=Math.min(Math.max(4,t),Math.max(4,window.innerWidth-r.width-4)),a=Math.min(Math.max(4,n),Math.max(4,window.innerHeight-",
  "function T(e,t,n,s){let r=e.getBoundingClientRect(),i=Math.min(Math.max(4,t),Math.max(4,s.innerWidth-r.width-4)),a=Math.min(Math.max(4,n),Math.max(4,s.innerHeight-",
)
  .replace("requestAnimationFrame(()=>{if(!i){T(a,t,n);return}a.style.width=`max-content`,a.style.maxWidth=`min(24rem, calc(100vw - 0.5rem))`;", "requestAnimationFrame(()=>{if(!i){T(a,t,n,window);return}a.style.width=`max-content`;")
  .replace("o=window.innerWidth-t;T(a,e>o&&r>o?r-e:t,n)})", "o=s.innerWidth-t;T(a,e>o&&r>o?r-e:t,n,s)})")
  .replace("function K(e,t,n){", "function K(e,t,n,w){")
  .replace("b=(e,t,n,r,i)=>{let a=e;", "b=(e,t,n,r,i)=>{let s=w,a=e;")
  .replace(
    "show:async(e,t,n)=>window.desktopBridge?window.desktopBridge.showContextMenu(e,t,n):K(e,t,n),close:async()=>{window.desktopBridge||O()}",
    "show:async(e,t,n,r)=>{let i=await P();return window.desktopBridge&&window.desktopBridge.getClientPlatform()!==`darwin`?window.desktopBridge.showContextMenu(e,t,n):K(e,t,n,i,r?.minWidth)},close:async()=>{O()}",
  )
  .replace("function O(e=!0){", "async function P(){return owner}function O(e=!0){");

function box(width) {
  const element = { style: {} };
  element.getBoundingClientRect = () => {
    const left = Number.parseFloat(element.style.left) || 0;
    return { width: element.style.width === "max-content" ? width : Math.min(width, 1000 - left), height: 100, left, top: 0 };
  };
  return element;
}

function opener(left, right) {
  return { getBoundingClientRect: () => ({ left, right, top: 200 }) };
}

function load(source, layout, { focused = true, platform = "win32", owner = null } = {}) {
  const closed = [];
  const window = { innerWidth: 1000, innerHeight: 800, desktopBridge: { showContextMenu: async () => "native", getClientPlatform: () => platform } };
  const document = { hasFocus: () => focused, documentElement: { getAttribute: (name) => (name === "data-t3-rtl-app" ? layout : null) } };
  const { contextMenu } = new Function("window", "document", "requestAnimationFrame", "closed", "owner", `${source}\nreturn api;`)(
    window,
    document,
    (run) => run(),
    closed,
    owner ?? window,
  );
  return { contextMenu, closed };
}

async function open(source, layout, { x, submenu = null, at = null, window = {} }) {
  const menu = box(200);
  const sub = submenu === null ? null : box(submenu);
  const shown = await load(source, layout, window).contextMenu.show({ menu, submenu: sub, opener: at }, { x, y: 10 }, "pointer");
  return { menu: Number.parseFloat(menu.style.left), submenu: sub && Number.parseFloat(sub.style.left), press: shown.press };
}

const patched = (source = T3_MENU) => {
  const result = patchPageMenu(source);
  assert.equal(result.applied, true, result.problem);
  return result.source;
};

const VERSIONS = [
  ["0.1.16", T3_MENU],
  ["0.1.17", T3_017_MENU],
];

for (const [version, menuSource] of VERSIONS) {
  test(`right-click menus open in T3 Code's own menu in the desktop app, in either layout, in T3 Code ${version}`, async () => {
    assert.equal(await load(menuSource, "on").contextMenu.show({ menu: box(200) }, { x: 0, y: 0 }), "native");
    for (const layout of ["on", "off"]) {
      const { contextMenu, closed } = load(patched(menuSource), layout);
      const shown = await contextMenu.show({ menu: box(200) }, { x: 500, y: 10 }, "keyboard");
      assert.equal(shown.via, "keyboard");
      await contextMenu.close();
      assert.deepEqual(closed, [true, true]);
    }
  });

  test(`a right click in a pop-out window keeps the system menu, which opens in that window, in T3 Code ${version}`, async () => {
    const { contextMenu, closed } = load(patched(menuSource), "on", { focused: false });
    assert.equal(await contextMenu.show({ menu: box(200) }, { x: 500, y: 10 }), "native");
    await contextMenu.close();
    assert.deepEqual(closed, [true]);
  });

  test(`in the normal layout the menu keeps T3 Code's sides and keys, in T3 Code ${version}`, async () => {
    const source = patched(menuSource);
    assert.equal((await open(source, "off", { x: 500 })).menu, 500);
    assert.equal((await open(source, "off", { x: 500, submenu: 150, at: opener(500, 700) })).submenu, 704);
    assert.equal((await open(source, "off", { x: 500, submenu: 150, at: opener(800, 950) })).submenu, 646);
    const { press } = await open(source, "off", { x: 500 });
    assert.deepEqual(["ArrowRight", "ArrowLeft", "ArrowDown"].map((key) => press({ key })), ["open", "close", "next"]);
  });

  test(`in the mirrored layout the menu and its submenus open to the left, and the arrow keys turn too, in T3 Code ${version}`, async () => {
    const source = patched(menuSource);
    assert.equal((await open(source, "on", { x: 500 })).menu, 300);
    assert.equal((await open(source, "on", { x: 100 })).menu, 4, "near the left edge the menu stays in the window");
    assert.equal((await open(source, "on", { x: 900 })).menu, 700, "near the right edge the menu is measured at its full width");
    assert.equal((await open(source, "on", { x: 500, submenu: 150, at: opener(300, 500) })).submenu, 146);
    assert.equal((await open(source, "on", { x: 500, submenu: 150, at: opener(50, 250) })).submenu, 254, "with no room on the left it opens to the right");
    const { press } = await open(source, "on", { x: 500 });
    assert.deepEqual(["ArrowLeft", "ArrowRight", "ArrowDown"].map((key) => press({ key })), ["open", "close", "next"]);
  });
}

test("on macOS a submenu in a wider pop-out window measures the room in that window, in T3 Code 0.1.17", async () => {
  const popOut = { platform: "darwin", focused: false, owner: { innerWidth: 1440, innerHeight: 800 } };
  const source = patched(T3_017_MENU);
  assert.equal((await open(source, "on", { x: 500, submenu: 350, at: opener(300, 700), window: popOut })).submenu, 704);
  assert.equal((await open(source, "on", { x: 500, submenu: 350, at: opener(300, 700) })).submenu, 4);
});

test("the menu is changed only when each of its places is found exactly once, inside T3 Code's page menu", () => {
  const broken = [
    ["window.desktopBridge?window.desktopBridge.showContextMenu(e,t,n):", "window.desktopBridge?.showContextMenu(e,t,n)??"],
    ["switch(e.key){", "switch(e.code){"],
    ["n=e.right+4", "n=e.right+8"],
    ["requestAnimationFrame(()=>{if(!i){T(a,t,n);return}", "requestAnimationFrame(()=>{if(i===null){T(a,t,n);return}"],
    ["o=window.innerWidth-t;", "o=innerWidth-t;"],
  ];
  for (const [site, change] of broken) {
    const result = patchPageMenu(T3_MENU.replace(site, change));
    assert.equal(result.applied, false, change);
    assert.match(result.problem, /^context menu /);
  }
  assert.equal(patchPageMenu(`${T3_MENU}\n${T3_MENU}`).applied, false, "a doubled menu");
  const outside = T3_MENU.replace("function K(e,t,n){", "function K(e,t,n){function inner(){}");
  assert.equal(patchPageMenu(outside).problem, "context menu: not in T3 Code's page menu");
  assert.equal(patchPageMenu(patched()).applied, false, "a menu that is already changed");
  assert.equal(patchPageMenu(patched(T3_017_MENU)).applied, false, "a T3 Code 0.1.17 menu that is already changed");
  const native017 = T3_017_MENU.replace("window.desktopBridge&&window.desktopBridge.getClientPlatform()!==`darwin`?", "window.desktopBridge?.getClientPlatform()!==`darwin`?");
  assert.match(patchPageMenu(native017).problem, /^context menu switch/);
});

test("the script with T3 Code's page menu is watched by its name in T3 Code 0.1.16 and 0.1.17", () => {
  assert.deepEqual(MENU_URL_PATTERNS, ["t3code://app/assets/diffRendering-*.js", "t3code://app/assets/ownerWindow-*.js"]);
  assert.ok(MENU_URL.test("t3code://app/assets/diffRendering-C4CKImKg.js"));
  assert.ok(MENU_URL.test("t3code://app/assets/ownerWindow-C16ireSR.js"));
  assert.ok(!MENU_URL.test("t3code://app/assets/diffRendering-a/evil.js"));
  assert.ok(!MENU_URL.test("t3code://app/assets/main-C8BplcH2.js"));
});

test("the script service answers T3 Code's menu script with the page menu, with every sidebar switch off", async () => {
  const calls = [];
  const logs = [];
  const send = async (method, params) => {
    calls.push({ method, params });
    return method === "Fetch.getResponseBody" ? { body: T3_MENU, base64Encoded: false } : {};
  };
  await createWorkingShelfService({ send, sections: () => ({ working: false, done: false, pinned: false }), log: (m) => logs.push(m) }).handlePaused({
    requestId: "r1",
    request: { url: "t3code://app/assets/diffRendering-C4CKImKg.js" },
    responseStatusCode: 200,
    responseHeaders: [],
  });
  const fulfilled = calls.find((call) => call.method === "Fetch.fulfillRequest");
  assert.equal(Buffer.from(fulfilled.params.body, "base64").toString("utf8"), patched());
  assert.match(logs.join("\n"), /right-click menus open in T3 Code's own menu/);
});

test("the installed T3 Code's page menu is recognized and stays valid", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunks = readInstalledChunks(asarPath, /^(?:diffRendering|ownerWindow)-.*\.js$/);
  assert.equal(chunks.length, 1, "one script holds the switch to the system menu");
  const result = patchPageMenu(chunks[0].source);
  assert.equal(result.applied, true, `${chunks[0].name}: ${result.problem}`);
  assert.equal(result.source.split("!document.hasFocus()&&window.desktopBridge").length - 1, 1);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-page-menu-"));
  try {
    const file = path.join(directory, "menu.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
