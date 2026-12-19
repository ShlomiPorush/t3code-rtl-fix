"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { PAGE_HOOK, createAgentGroupsWatcher, patchAgentGroups } = require("../src/agent-groups");
const { createWorkingShelfService } = require("../src/working-shelf");
const { installedServerAsar, readInstalledChunks } = require("./installed-t3");

const ENVIRONMENT = "2c5778f6-e899-401c-9ad7-25079c5611e5";

const EVENTS_TABLE = `
  CREATE TABLE orchestration_events (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL UNIQUE,
    aggregate_kind TEXT NOT NULL,
    stream_id TEXT NOT NULL,
    stream_version INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    command_id TEXT,
    causation_event_id TEXT,
    correlation_id TEXT,
    actor_kind TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    application_event_version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_orch_events_stream_sequence ON orchestration_events(aggregate_kind, stream_id, sequence);`;

function fullThread(id, title, group) {
  return {
    createdBy: id.startsWith("mcp:") ? "agent" : "user",
    creationSource: id.startsWith("mcp:") ? "mcp" : "web",
    id,
    projectId: "c6f2be1c-2f39-46ce-b78a-8ef7e1105b12",
    title,
    runtimeMode: "full-access",
    branch: "master",
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: id },
    createdAt: "2026-12-18T01:55:56.026Z",
    updatedAt: "2026-12-18T01:55:56.026Z",
    ...(group === undefined ? {} : { group }),
    lastVisitedAt: null,
    deletedAt: null,
  };
}

function t3Home(t) {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require("node:sqlite"));
  } catch {
    t.skip("node:sqlite is unavailable in this Node.js");
    return null;
  }
  const userdata = fs.mkdtempSync(path.join(os.tmpdir(), "t3-agent-groups-"));
  fs.writeFileSync(path.join(userdata, "environment-id"), `${ENVIRONMENT}\n`);
  const database = new DatabaseSync(path.join(userdata, "statev2.sqlite"));
  database.exec(EVENTS_TABLE);
  t.after(() => {
    database.close();
    fs.rmSync(userdata, { recursive: true, force: true });
  });
  const versions = new Map();
  const titles = new Map();
  const insert = database.prepare(`
    INSERT INTO orchestration_events
      (event_id, aggregate_kind, stream_id, stream_version, event_type, occurred_at, command_id, correlation_id, actor_kind, payload_json, metadata_json, application_event_version)
    VALUES (?, 'thread', ?, ?, ?, '2026-12-18T01:55:56.026Z', ?, ?, 'server', ?, '{"providerInstanceId":"claudeAgent"}', 2)`);
  const event = (threadId, type, command, payload) => {
    const version = versions.get(threadId) ?? 0;
    versions.set(threadId, version + 1);
    insert.run(`event:${threadId}:${version}`, threadId, version, type, command, command, JSON.stringify(payload));
  };
  return {
    userdata,
    created: (threadId, title, group) => {
      titles.set(threadId, title);
      event(threadId, "thread.created", threadId, fullThread(threadId, title, group));
    },
    grouped: (threadId, command, group) => event(threadId, "thread.tags-updated", command, fullThread(threadId, titles.get(threadId), group)),
    renamed: (threadId, group) => event(threadId, "thread.metadata-updated", "2d4c6e8a-1b3f-4a5d-9e7c-0f2b4d6a8c1e", fullThread(threadId, titles.get(threadId), group)),
    visited: (threadId) => event(threadId, "thread.visit-recorded", "884ae3cd-7a71-490b-bd16-52be0f9b71a7", { lastVisitedAt: "2026-12-18T00:33:31.617Z" }),
    message: (threadId) => event(threadId, "message.updated", "", { id: `message:${threadId}`, threadId, title: "not a thread" }),
  };
}

function watch(home, { answer = "Success", on = () => true, pages = () => ["page-1"] } = {}) {
  const removed = [];
  const logs = [];
  const send = async (method, params, sessionId) => {
    assert.equal(method, "Runtime.evaluate");
    assert.equal(sessionId, "page-1");
    assert.equal(params.awaitPromise, true);
    const page = {
      [PAGE_HOOK]: (request) => {
        removed.push(request);
        return Promise.resolve(answer);
      },
    };
    return { result: { value: await new Function("globalThis", `return ${params.expression}`)(page) } };
  };
  const watcher = createAgentGroupsWatcher({ send, log: (line) => logs.push(line), userdata: home.userdata, pages, isOn: on });
  return { watcher, removed, logs, names: () => removed.map((request) => `${request.threadId}:${request.expectedGroup.id}`) };
}

const made = { id: "g-made", name: "Fix the login" };
const LAUNCH = "spawn-group:launch:6f1b6e2c-6d3b-4b7c-9a43-1f3d2c1a0b9e";
const child = (id) => `spawn-group:child:${id}`;

test("a launch from a thread outside a group takes the launching thread and the launched one out of the made group", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  const { watcher, removed, names } = watch(home);
  await watcher.tick();
  home.created("mcp:child", "Fix the login");
  home.grouped("parent", LAUNCH, made);
  home.visited("parent");
  home.message("parent");
  home.grouped("mcp:child", child("mcp:child"), made);
  await watcher.tick();
  assert.deepEqual(names(), ["parent:g-made", "mcp:child:g-made"], "the same title for both does not matter");
  assert.deepEqual(removed[0], { environmentId: ENVIRONMENT, threadId: "parent", expectedGroup: made });
});

test("every thread of a batch launch leaves the made group, also one that joins after the launching thread left it", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Plan the release");
  const { watcher, names } = watch(home);
  await watcher.tick();
  home.created("mcp:a", "Docs");
  home.grouped("parent", LAUNCH, made);
  home.grouped("mcp:a", child("mcp:a"), made);
  home.created("mcp:b", "Tests");
  home.grouped("mcp:b", child("mcp:b"), made);
  await watcher.tick();
  home.grouped("parent", "1c9f0c55-3c34-4a43-b1c3-0f7a5f4e2d10", null);
  home.created("mcp:c", "Notes");
  home.grouped("mcp:c", child("mcp:c"), made);
  await watcher.tick();
  assert.deepEqual(names(), ["parent:g-made", "mcp:a:g-made", "mcp:b:g-made", "mcp:c:g-made"]);
});

test("another change of the launching thread while it is still in the made group does not keep the launched threads in it", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  const { watcher, names } = watch(home);
  await watcher.tick();
  home.created("mcp:child", "Child");
  home.grouped("parent", LAUNCH, made);
  home.renamed("parent", made);
  home.grouped("mcp:child", child("mcp:child"), made);
  await watcher.tick();
  assert.deepEqual(names(), ["parent:g-made", "mcp:child:g-made"]);
});

test("a launch from a thread that is already in a group keeps both in it", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  const main = { id: "g-main", name: "Main work" };
  home.created("parent", "Fix the login", main);
  const { watcher, names } = watch(home);
  await watcher.tick();
  home.created("mcp:child", "Child");
  home.grouped("mcp:child", child("mcp:child"), main);
  await watcher.tick();
  assert.deepEqual(names(), []);
});

test("a launch into a linked environment keeps T3 Code's group, also when it made a new one", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  const main = { id: "g-main", name: "Main work" };
  home.created("parent", "Fix the login", main);
  home.created("other", "Other work");
  const { watcher, names } = watch(home);
  await watcher.tick();
  home.grouped("parent", `spawn-group:launch:${ENVIRONMENT}:mcp:remote-a`, main);
  home.grouped("other", `spawn-group:launch:${ENVIRONMENT}:mcp:remote-b`, made);
  await watcher.tick();
  assert.deepEqual(names(), []);
});

test("a group set by any other command is kept, even one named like the launching thread and set at once", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  const { watcher, names } = watch(home);
  await watcher.tick();
  const explicit = { id: "g-explicit", name: "Fix the login" };
  home.created("mcp:child", "Fix the login");
  home.grouped("parent", "mcp:b296127e-44e8-4506-b0dd-f43ed7e0557d", explicit);
  home.grouped("mcp:child", "mcp:b296127e-44e8-4506-b0dd-f43ed7e0557d", explicit);
  home.grouped("parent", "3f0c2b1a-9e8d-4c7b-a6f5-e4d3c2b1a098", made);
  home.grouped("mcp:child", "spawn-group:undo:7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d", made);
  await watcher.tick();
  assert.deepEqual(names(), []);
});

test("a launch made before the watch started is left alone, with the threads that join its group later", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  home.created("mcp:early", "Early");
  home.grouped("parent", LAUNCH, made);
  home.grouped("mcp:early", child("mcp:early"), made);
  const { watcher, names } = watch(home);
  await watcher.tick();
  await watcher.tick();
  home.created("mcp:late", "Late");
  home.grouped("mcp:late", child("mcp:late"), made);
  await watcher.tick();
  assert.deepEqual(names(), []);
});

test("while the switch is on or no window is open, nothing is read, and the watch starts again from the newest event", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  let on = false;
  let pages = [];
  const { watcher, names } = watch(home, { on: () => on, pages: () => pages });
  await watcher.tick();
  home.created("mcp:missed", "Missed");
  home.grouped("parent", LAUNCH, made);
  home.grouped("mcp:missed", child("mcp:missed"), made);
  on = true;
  await watcher.tick();
  pages = ["page-1"];
  await watcher.tick();
  await watcher.tick();
  assert.deepEqual(names(), []);
});

test("a removal that T3 Code refuses is dropped and logged once", async (t) => {
  const home = t3Home(t);
  if (!home) return;
  home.created("parent", "Fix the login");
  const { watcher, names, logs } = watch(home, { answer: "Failure" });
  await watcher.tick();
  home.created("mcp:child", "Child");
  home.grouped("parent", LAUNCH, made);
  home.grouped("mcp:child", child("mcp:child"), made);
  await watcher.tick();
  await watcher.tick();
  assert.deepEqual(names(), ["parent:g-made", "mcp:child:g-made"]);
  assert.deepEqual(logs, ["Groups of launched threads: T3 Code did not take a thread out of a group: Failure"]);
});

const T3_WATCHER =
  "function nE(){return 1}" +
  "function iE(e){let t=new Set;return e.subscribe(kl.threadShellsAtom,n=>{for(let r of n){if(r.lastVisitedAt!==null)continue;" +
  "let n=r.id;if(t.has(n))continue;t.add(n);let i=r.at;if(!i)continue;Rs(e,pd.visit,{environmentId:r.environmentId,input:{threadId:r.id,visitedAt:i}},{reportFailure:!1})}},{immediate:!0})}" +
  "var aE=1;";

test("the patched thread watcher lets the fix ask T3 Code to take a thread out of a group, without a failure message", async (t) => {
  const result = patchAgentGroups(T3_WATCHER);
  assert.equal(result.applied, true, result.problem);
  assert.equal(
    result.source.slice(result.source.indexOf("function iE(e){") + 15, result.source.indexOf("let t=new Set")),
    "globalThis.t3RtlFixUngroupThread$=t3RtlFixRequest$=>Rs(e,pd.setGroup,{environmentId:t3RtlFixRequest$.environmentId," +
      "input:{threadId:t3RtlFixRequest$.threadId,group:null,expectedGroup:t3RtlFixRequest$.expectedGroup}},{reportFailure:!1})" +
      ".then(t3RtlFixExit$=>t3RtlFixExit$._tag);",
  );
  t.after(() => delete globalThis[PAGE_HOOK]);
  const sent = [];
  const subscribers = [];
  const registry = { subscribe: (atom) => subscribers.push(atom) };
  new Function("kl", "pd", "Rs", `${result.source}\nreturn iE;`)(
    { threadShellsAtom: "shells" },
    { visit: "visit", setGroup: "setGroup" },
    async (registryArgument, command, input, options) => {
      sent.push({ registry: registryArgument === registry, command, input, options });
      return { _tag: "Success" };
    },
  )(registry);
  assert.deepEqual(subscribers, ["shells"]);
  const answer = await globalThis[PAGE_HOOK]({ environmentId: ENVIRONMENT, threadId: "parent", expectedGroup: made });
  assert.equal(answer, "Success");
  assert.deepEqual(sent, [
    {
      registry: true,
      command: "setGroup",
      input: { environmentId: ENVIRONMENT, input: { threadId: "parent", group: null, expectedGroup: made } },
      options: { reportFailure: false },
    },
  ]);
});

test("the thread watcher of T3 Code 0.1.17, which also keeps the previous threads, is changed too", () => {
  const result = patchAgentGroups(T3_WATCHER.replace("let t=new Set;", "let t=new Set,p=[];"));
  assert.equal(result.applied, true, result.problem);
  assert.match(result.source, /function iE\(e\)\{globalThis\.t3RtlFixUngroupThread\$=.*;let t=new Set,p=\[\];return/);
});

test("the thread watcher is changed only when its places are found exactly once", () => {
  assert.equal(patchAgentGroups(T3_WATCHER.replace("kl.threadShellsAtom", "kl.threadRefsAtom")).problem, "thread watcher: 0 matches");
  assert.equal(patchAgentGroups(T3_WATCHER + T3_WATCHER).problem, "thread watcher: 2 matches");
  assert.equal(patchAgentGroups(T3_WATCHER.replace("pd.visit", "pd.open")).problem, "thread visit command: 0 matches");
  assert.equal(patchAgentGroups(patchAgentGroups(T3_WATCHER).source).problem, "already changed");
});

test("the main script is changed only while T3 Code's groups for agent launches are off", async () => {
  const answer = async (ungroup) => {
    const calls = [];
    const send = async (method, params) => {
      calls.push({ method, params });
      return method === "Fetch.getResponseBody" ? { body: T3_WATCHER, base64Encoded: false } : {};
    };
    await createWorkingShelfService({ send, sections: () => ({ working: false, done: false, pinned: false }), ungroupAgentLaunches: () => ungroup }).handlePaused({
      requestId: "r1",
      request: { url: "t3code://app/assets/main-C8BplcH2.js" },
      responseStatusCode: 200,
      responseHeaders: [],
    });
    const fulfilled = calls.find((call) => call.method === "Fetch.fulfillRequest");
    return fulfilled ? Buffer.from(fulfilled.params.body, "base64").toString("utf8") : null;
  };
  assert.equal(await answer(true), patchAgentGroups(T3_WATCHER).source);
  assert.equal(await answer(false), null);
});

test("the installed T3 Code's thread watcher is recognized and stays valid", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunks = readInstalledChunks(asarPath, /^main-.*\.js$/).filter((item) => item.source.includes(".threadShellsAtom,"));
  assert.equal(chunks.length, 1, "one main script watches the threads");
  const result = patchAgentGroups(chunks[0].source);
  assert.equal(result.applied, true, `${chunks[0].name}: ${result.problem}`);
  assert.match(result.source, /globalThis\.t3RtlFixUngroupThread\$=t3RtlFixRequest\$=>[\w$]+\([\w$]+,[\w$]+\.setGroup,/);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-agent-groups-"));
  try {
    const file = path.join(directory, "main.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
