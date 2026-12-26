"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PROJECT_ID, patchHiddenProjectGroups, patchHiddenProjects, readProjects } = require("../src/hidden-projects");
const { applyChange, pick } = require("../src/extras-settings");
const { createExtrasService } = require("../src/extras");
const { createWorkingShelfService } = require("../src/working-shelf");

const HIDDEN = "mcp:5032d181-1589-4ab9-841c-d27254653514";
const SHOWN = "0e53c3b5-00a0-46e3-868b-c9c8f50369e2";

const SIDEBAR = [
  "const Q={c:n=>new Array(n)},Ht=()=>s=>s,Bg=g=>g.filter(e=>!e.archived),EU=e=>e.projectKey,fe=()=>({}),JH=0;",
  "let PROJECTS=[],SCOPE=null;",
  "function setData(projects,scope=null){PROJECTS=projects;SCOPE=scope}",
  "function ll(){return PROJECTS}",
  "function Hg(e){const g=new Map;for(const p of e.projects){if(!g.has(p.repo))g.set(p.repo,{projectKey:p.repo,memberProjects:[],memberProjectRefs:[]});" +
    "const k=g.get(p.repo);k.memberProjects.push(p);k.memberProjectRefs.push({environmentId:p.environmentId,projectId:p.id})}return[...g.values()]}",
  "function zL(){let e=(0,Q.c)(13),t=ll(),a=`auto`,u=t,d=u,f;f=Hg({projects:a===`manual`?d:t,groupScratchProjects:!0});return f}",
  "function TU(){let e=(0,Q.c)(30),t=Ht(),n=ll(),i=new Map,a=fe(JH),o=zL(),s,c=new Map;" +
    "let g=t(`Add project`),v=t(`All projects`),y=[g,v,...Bg(o).map(EU)],b=y,x;" +
    "return(x={projects:n,serverConfigs:i,projectGroups:o,environmentLabelById:c,providerEntriesByEnvironment:a,projectScopeItems:b}),x}",
  "function lU(e){return{scope:e.scopedProjectKeys}}",
  "function zU(){let r=1,{projects:l,serverConfigs:u,projectGroups:d,environmentLabelById:p,projectScopeItems:v}=TU(),Qt=!1,Bt=SCOPE;" +
    "let _n=1,bn=Qt?null:Bt,Kt=[],ce=[],od=null;" +
    "let{scope:S}=lU({projectScopeKey:null,scopedProjectKeys:bn,serverConfigs:u,connectedEnvironmentIds:ce,optimisticDrop:od,threads:Kt,delegatedUnderParent:null});" +
    "return{items:v,scope:S,groups:d}}",
].join("\n");

function load(source) {
  return new Function(`${source}\nreturn { setData, zU };`)();
}

const project = (id, repo) => ({ id, environmentId: "env", repo });

test("a project id is T3 Code's own, with or without the mcp prefix, and nothing else", () => {
  assert.ok(PROJECT_ID.test(HIDDEN));
  assert.ok(PROJECT_ID.test(SHOWN));
  for (const bad of ["", "../x", "a b", "a\"b", "x".repeat(129)]) assert.equal(PROJECT_ID.test(bad), false, bad);
});

test("hiding and showing a project changes only the list of hidden projects", () => {
  assert.deepEqual(applyChange({ keep: 1 }, { type: "hideProject", id: HIDDEN, hidden: true }), { keep: 1, hiddenProjects: [HIDDEN] });
  assert.deepEqual(applyChange({ hiddenProjects: [HIDDEN, SHOWN] }, { type: "hideProject", id: HIDDEN, hidden: false }), { hiddenProjects: [SHOWN] });
  assert.deepEqual(applyChange({ hiddenProjects: [HIDDEN] }, { type: "hideProject", id: HIDDEN, hidden: true }), { hiddenProjects: [HIDDEN] });
  assert.equal(applyChange({}, { type: "hideProject", id: "../x", hidden: true }), null);
  assert.equal(applyChange({}, { type: "hideProject", id: HIDDEN, hidden: "yes" }), null);
  assert.deepEqual(pick({ hiddenProjects: [HIDDEN, HIDDEN, 5, "a b"] }).hiddenProjects, [HIDDEN]);
  assert.deepEqual(pick({ hiddenProjects: "x" }).hiddenProjects, []);
});

test("the list in Extras has the projects of T3 Code's database that are neither deleted nor archived", (t) => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require("node:sqlite"));
  } catch {
    t.skip("node:sqlite is unavailable in this Node.js");
    return;
  }
  const userdata = fs.mkdtempSync(path.join(os.tmpdir(), "t3-hidden-projects-"));
  t.after(() => fs.rmSync(userdata, { recursive: true, force: true }));
  const database = new DatabaseSync(path.join(userdata, "statev2.sqlite"));
  database.exec("CREATE TABLE projection_projects (project_id TEXT PRIMARY KEY, title TEXT NOT NULL, workspace_root TEXT NOT NULL, deleted_at TEXT, archived_at TEXT)");
  const insert = database.prepare("INSERT INTO projection_projects VALUES (?, ?, ?, ?, ?)");
  insert.run(SHOWN, "t3code-rtl-fix", "C:\\code\\t3code-rtl-fix", null, null);
  insert.run(HIDDEN, "adiutor", "C:\\code\\mikud", null, null);
  insert.run("gone", "Deleted", "C:\\gone", "2026-01-01", null);
  insert.run("stored", "Archived", "C:\\stored", null, "2026-01-01");
  insert.run("bad id", "Odd", "C:\\odd", null, null);
  database.close();
  assert.deepEqual(readProjects(userdata), [
    { id: HIDDEN, title: "adiutor", root: "C:\\code\\mikud" },
    { id: SHOWN, title: "t3code-rtl-fix", root: "C:\\code\\t3code-rtl-fix" },
  ]);
});

test("a hidden project leaves the sidebar's folders, project filter, and scope, and a folder it shares keeps only its other project", () => {
  const result = patchHiddenProjects(SIDEBAR, [HIDDEN, "twin"]);
  assert.equal(result.applied, true, result.problem);
  const sidebar = load(result.source);
  const projects = [project(SHOWN, "app"), project(HIDDEN, "alone"), project("twin", "shared"), project("other", "shared")];
  sidebar.setData(projects);
  const all = sidebar.zU();
  assert.deepEqual(all.items, ["Add project", "All projects", "app", "shared"]);
  assert.deepEqual(all.groups.map((group) => [group.projectKey, group.memberProjects.map((member) => member.id)]), [["app", [SHOWN]], ["shared", ["other"]]]);
  assert.deepEqual([...all.scope], [`env:${SHOWN}`, "env:other"]);
  assert.equal(sidebar.zU().scope, all.scope, "the same projects give the same scope, so memoized parts keep their cache");

  sidebar.setData(projects, new Set([`env:${HIDDEN}`, "env:other"]));
  assert.deepEqual([...sidebar.zU().scope], ["env:other"]);
});

const SIDEBAR_0_1_16 = [
  ["let g=t(`Add project`),v=t(`All projects`),y=[g,v,...Bg(o).map(EU)],b=y,x;", "let x;"],
  [",providerEntriesByEnvironment:a,projectScopeItems:b}),x}", ",providerEntriesByEnvironment:a}),x}"],
  [",projectScopeItems:v}=TU()", "}=TU()"],
  ["return{items:v,", "return{items:[],"],
].reduce((source, [from, to]) => {
  assert.equal(source.split(from).length, 2, `the fixture has ${from} once`);
  return source.replace(from, () => to);
}, SIDEBAR);

test("T3 Code 0.1.16's sidebar, whose projects hook has no project filter, still loses a hidden project", () => {
  const result = patchHiddenProjects(SIDEBAR_0_1_16, [HIDDEN]);
  assert.equal(result.applied, true, result.problem);
  const sidebar = load(result.source);
  sidebar.setData([project(SHOWN, "app"), project(HIDDEN, "alone")]);
  const all = sidebar.zU();
  assert.deepEqual(all.groups.map((group) => group.projectKey), ["app"]);
  assert.deepEqual([...all.scope], [`env:${SHOWN}`]);
  const otherHook = SIDEBAR_0_1_16.replace("}=TU(),", "}=zL(),");
  assert.equal(patchHiddenProjects(otherHook, [HIDDEN]).applied, false, "the hook the sidebar reads its projects from is the one changed");
});

const SIDEBAR_0_1_18 = [
  ["bn=Qt?null:Bt,Kt=[]", "un=Bt,Yt={projectScopeKeys:[],projectGroups:[],scopedProjectKeys:null},Jt=e=>({projectScopeKeys:[],projectGroups:[],scopedProjectKeys:e}),{projectScopeKeys:dn,projectGroups:fn,scopedProjectKeys:bn}=un===null?Yt:Jt(un),mn=JSON.stringify([dn]),Kt=[]"],
].reduce((source, [from, to]) => {
  assert.equal(source.split(from).length, 2, `the fixture has ${from} once`);
  return source.replace(from, () => to);
}, SIDEBAR_0_1_16);

test("T3 Code 0.1.18's sidebar, which reads the scope together with its folders, still loses a hidden project", () => {
  const result = patchHiddenProjects(SIDEBAR_0_1_18, [HIDDEN]);
  assert.equal(result.applied, true, result.problem);
  const sidebar = load(result.source);
  const projects = [project(SHOWN, "app"), project(HIDDEN, "alone")];
  sidebar.setData(projects);
  const all = sidebar.zU();
  assert.deepEqual(all.groups.map((group) => group.projectKey), ["app"]);
  assert.deepEqual([...all.scope], [`env:${SHOWN}`]);
  assert.equal(sidebar.zU().scope, all.scope, "the same projects give the same scope, so memoized parts keep their cache");
  sidebar.setData(projects, new Set([`env:${HIDDEN}`, `env:${SHOWN}`]));
  assert.deepEqual([...sidebar.zU().scope], [`env:${SHOWN}`]);
  const twice = SIDEBAR_0_1_18.replace("Kt=[]", "other=()=>{let e=1,bn=Qt?null:Bt,t=1;return bn},Kt=[]");
  assert.notEqual(twice, SIDEBAR_0_1_18);
  assert.equal(patchHiddenProjects(twice, [HIDDEN]).source, twice, "two scopes are not guessed between");
  for (const change of ["scopedProjectKeys:other}=un===null", "scopedProjectKeys:bn}=un===void 0"]) {
    const variant = SIDEBAR_0_1_18.replace("scopedProjectKeys:bn}=un===null", () => change);
    assert.notEqual(variant, SIDEBAR_0_1_18);
    assert.equal(patchHiddenProjects(variant, [HIDDEN]).source, variant, change);
  }
});

test("the sidebar code is passed on unchanged without hidden projects, and when any site is not recognized", () => {
  assert.deepEqual(patchHiddenProjects(SIDEBAR, []), { source: SIDEBAR, applied: false, problem: "no hidden projects" });
  const broken = [
    SIDEBAR.replace("(x={projects:n,", "(x={list:n,"),
    SIDEBAR.replace("}=TU(),", "}=zL(),"),
    SIDEBAR.replace("o=zL(),", "o=GROUPS,"),
    SIDEBAR.replace("groupScratchProjects:!0", "scratch:!0"),
    SIDEBAR.replace("function zL(){let e=(0,Q.c)(13),t=ll(),", "function zL(){let e=(0,Q.c)(13),t=PROJECTS,"),
    SIDEBAR.replace(",{projects:l,", ",{list:l,"),
    SIDEBAR.replace("bn=Qt?null:Bt,", "bn=Bt,"),
    SIDEBAR.replace("scopedProjectKeys:bn,", "scopedProjectKeys:Bt,"),
    `${SIDEBAR}\n${SIDEBAR.slice(SIDEBAR.indexOf("function zU("))}`,
  ];
  for (const source of broken) {
    const result = patchHiddenProjects(source, [HIDDEN]);
    assert.equal(result.applied, false);
    assert.equal(result.source, source);
  }
  const patched = patchHiddenProjects(SIDEBAR, [HIDDEN]).source;
  assert.equal(patchHiddenProjects(patched, [HIDDEN]).applied, false, "already changed");
});

const BUILDER = SIDEBAR.slice(SIDEBAR.indexOf("function Hg("), SIDEBAR.indexOf("function TU("));
const SPLIT_MAIN = 'import{t as zL}from"./useSidebarProjectGroups-a.js";\n' + SIDEBAR.replace(BUILDER, "");
const SPLIT_GROUPS = `${BUILDER}function K(e){return e}export{zL as t};`;

function loadSplit(main, groups) {
  const body = (source) => source.replace(/^import\{[^}]*\}from"[^"]*";\n/, "").replace(/export\{[^}]*\};$/, "");
  return new Function(`${body(groups)}\n${body(main)}\nreturn { setData, zU };`)();
}

test("in T3 Code 0.1.14, which builds the project folders in a script of their own, a hidden project still leaves the folders and the scope", () => {
  const main = patchHiddenProjects(SPLIT_MAIN, [HIDDEN]);
  assert.equal(main.applied, true, main.problem);
  const groups = patchHiddenProjectGroups(SPLIT_GROUPS, [HIDDEN]);
  assert.equal(groups.applied, true, groups.problem);
  const sidebar = loadSplit(main.source, groups.source);
  sidebar.setData([project(SHOWN, "app"), project(HIDDEN, "alone")]);
  const all = sidebar.zU();
  assert.deepEqual(all.items, ["Add project", "All projects", "app"]);
  assert.deepEqual([...all.scope], [`env:${SHOWN}`]);
});

test("the folders' script is changed only where the grouping is recognized, and the main script only when it imports the folders from it", () => {
  assert.deepEqual(patchHiddenProjectGroups(SPLIT_GROUPS, []), { source: SPLIT_GROUPS, applied: false, problem: "no hidden projects" });
  for (const source of ["let x=1;", SPLIT_GROUPS.replace("groupScratchProjects:!0", "scratch:!0"), SPLIT_GROUPS + SPLIT_GROUPS]) {
    const result = patchHiddenProjectGroups(source, [HIDDEN]);
    assert.equal(result.applied, false);
    assert.equal(result.source, source);
  }
  const elsewhere = SPLIT_MAIN.replace("./useSidebarProjectGroups-a.js", "./other-a.js");
  assert.equal(patchHiddenProjects(elsewhere, [HIDDEN]).applied, false);
  assert.equal(patchHiddenProjectGroups(patchHiddenProjectGroups(SPLIT_GROUPS, [HIDDEN]).source, [HIDDEN]).applied, false, "already changed");
});

test("the folders' script of T3 Code 0.1.14 is changed while a project is hidden", async () => {
  const calls = [];
  const send = async (method, params) => {
    calls.push({ method, params });
    if (method === "Fetch.getResponseBody") return { body: SPLIT_GROUPS, base64Encoded: false };
    return {};
  };
  let hidden = [];
  const service = createWorkingShelfService({ send, sections: () => ({ working: false, done: false, pinned: false }), hidden: () => hidden });
  const paused = { requestId: "r", request: { url: "t3code://app/assets/useSidebarProjectGroups-x.js" }, responseStatusCode: 200, responseHeaders: [] };
  await service.handlePaused(paused);
  assert.deepEqual(calls.map((call) => call.method), ["Fetch.continueRequest"]);
  hidden = [HIDDEN];
  await service.handlePaused(paused);
  const fulfilled = calls.find((call) => call.method === "Fetch.fulfillRequest");
  assert.equal(Buffer.from(fulfilled.params.body, "base64").toString("utf8"), patchHiddenProjectGroups(SPLIT_GROUPS, [HIDDEN]).source);
});

test("the sidebar script is changed only while a project is hidden", async () => {
  let hidden = [];
  const calls = [];
  const send = async (method, params) => {
    calls.push({ method, params });
    if (method === "Fetch.getResponseBody") return { body: SIDEBAR, base64Encoded: false };
    return {};
  };
  const service = createWorkingShelfService({ send, sections: () => ({ working: false, done: false, pinned: false }), hidden: () => hidden });
  const paused = { requestId: "r", request: { url: "t3code://app/assets/main-x.js" }, responseStatusCode: 200, responseHeaders: [] };
  await service.handlePaused(paused);
  assert.equal(calls.some((call) => call.method === "Fetch.fulfillRequest"), false);
  hidden = [HIDDEN];
  await service.handlePaused(paused);
  const fulfilled = calls.find((call) => call.method === "Fetch.fulfillRequest");
  assert.equal(Buffer.from(fulfilled.params.body, "base64").toString("utf8"), patchHiddenProjects(SIDEBAR, [HIDDEN]).source);
});

test("Extras lists the projects, keeps a row for a hidden project that is gone, and saves a hidden project", async () => {
  let settings = { repoStatus: true, usageLimits: true, usageHiddenAccounts: [], hiddenProjects: ["gone"], writable: true, problem: null };
  const changes = [];
  const store = {
    get: () => settings,
    reload: () => settings,
    change: async (message) => {
      changes.push(message);
      return { ok: true, error: null, settings };
    },
  };
  const sent = [];
  const pending = [];
  let context = 10;
  const send = (method, params) => {
    sent.push({ method, params });
    if (method === "Page.getFrameTree") return Promise.resolve({ frameTree: { frame: { id: "main" } } });
    if (method === "Page.createIsolatedWorld") return Promise.resolve({ executionContextId: context++ });
    if (method === "Runtime.evaluate" && params.expression.startsWith("(() => { const receive = window[")) {
      return new Promise((resolve) => pending.push(resolve));
    }
    return Promise.resolve({ result: { value: true } });
  };
  const service = createExtrasService({
    send,
    store,
    reader: { read: async () => ({ accounts: [], problem: null }) },
    projects: () => [{ id: SHOWN, title: "t3code-rtl-fix", root: "C:\\code\\t3code-rtl-fix" }],
  });
  await service.attach("s");
  const done = service.handle("s", 10, JSON.stringify({ type: "check" }));
  await new Promise((resolve) => setImmediate(resolve));
  pending[0]({ result: { value: true } });
  await done;
  const push = sent.at(-1).params.expression;
  const data = JSON.parse(push.slice(push.indexOf("receive(") + 8, push.lastIndexOf(") === true")));
  assert.deepEqual(data.projects, [{ id: SHOWN, title: "t3code-rtl-fix", root: "C:\\code\\t3code-rtl-fix" }, { id: "gone", title: "gone", root: "" }]);
  assert.deepEqual(data.settings.hiddenProjects, ["gone"]);

  const saved = service.handle("s", 10, JSON.stringify({ type: "hideProject", id: SHOWN, hidden: true }));
  await saved;
  assert.deepEqual(changes, [{ type: "hideProject", id: SHOWN, hidden: true }]);
});

test("projects that cannot be read leave the list empty and are logged once", async () => {
  const logs = [];
  const sent = [];
  const pending = [];
  const send = (method, params) => {
    sent.push({ method, params });
    if (method === "Page.getFrameTree") return Promise.resolve({ frameTree: { frame: { id: "main" } } });
    if (method === "Page.createIsolatedWorld") return Promise.resolve({ executionContextId: 10 });
    if (method === "Runtime.evaluate" && params.expression.startsWith("(() => { const receive = window[")) {
      return new Promise((resolve) => pending.push(resolve));
    }
    return Promise.resolve({ result: { value: true } });
  };
  const settings = { usageHiddenAccounts: [], hiddenProjects: [], writable: true, problem: null };
  const service = createExtrasService({
    send,
    log: (message) => logs.push(message),
    store: { get: () => settings, reload: () => settings, change: async () => ({ ok: true }) },
    reader: { read: async () => ({ accounts: [], problem: null }) },
    projects: () => {
      throw new Error("no such table: projection_projects");
    },
  });
  await service.attach("s");
  for (let round = 0; round < 2; round += 1) {
    const done = service.handle("s", 10, JSON.stringify({ type: "check" }));
    await new Promise((resolve) => setImmediate(resolve));
    pending[round]({ result: { value: true } });
    await done;
  }
  const push = sent.at(-1).params.expression;
  const data = JSON.parse(push.slice(push.indexOf("receive(") + 8, push.lastIndexOf(") === true")));
  assert.equal(data.projects, null);
  assert.deepEqual(logs, ["Extras: the projects could not be read: no such table: projection_projects"]);
});
