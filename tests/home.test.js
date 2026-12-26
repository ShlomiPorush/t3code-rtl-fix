"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROUTE_URL, ROUTE_URL_PATTERN, patchHomeRoute } = require("../src/home-route");
const { BACKGROUND_MS, FRESH_MS, LANES, createHomeGithub, readAlerts, readAnswer, readRequest, stageOf } = require("../src/home-github");
const { createWorkingShelfService, URL_PATTERN } = require("../src/working-shelf");
const { CARDS_URL_PATTERNS, SELECTION_URL_PATTERN } = require("../src/sidebar-popups");
const { MENU_URL_PATTERNS } = require("../src/page-menu");
const { GROUPS_URL_PATTERN } = require("../src/hidden-projects");
const { ISSUE_ROWS_URL_PATTERN } = require("../src/pull-request-rows");
const { createExtrasService } = require("../src/extras");
const { HOME_CSS, homeView } = require("../src/home-view");

// A small stand-in for T3 Code's start route, with every place the patch reads
// written the way T3 Code 0.1.11 minifies it.
const ROUTE = [
  'import{i as e}from"./rolldown-runtime-A.js";import{t}from"./react-B.js";import{n,t as r}from"./jsx-C.js";import{mi as c}from"./utils-D.js";' +
    'import{a as m}from"./useParams-E.js";import{H as g,h as _,o as v,w as y}from"./entities-F.js";import{I as S}from"./useSettings-G.js";' +
    'import{l as w}from"./workspaceFocus-H.js";import{o}from"./dist-I.js";import{o as E}from"./sidebar-J.js";import{H as I}from"./Sidebar.logic-K.js";' +
    'import{s as L}from"./useHandleNewThread-L.js";import{et as R,m as z}from"./main-Dfw4_UIy.js";import{t as B}from"./WorkspacePageHeader-M.js";' +
    'import{t as V}from"./NoProjectsHero-N.js";var H=e(t(),1),U=n(),W=e(r(),1);',
  "function K(){return 1}",
  "function ee(){let e=(0,U.c)(2),{authGateState:t}=z.useRouteContext(),{environments:n,isReady:r}=S();if(t.status===`hosted-static`){if(!r)return null}" +
    "let i;return e[1]===Symbol.for(`x`)?(i=(0,W.jsx)(te,{}),e[1]=i):i=e[1],i}",
  "function te(){let e=(0,U.c)(19),t=y(),n=g(),r=_(),i=L(),a=m(),s;s=()=>a.state.location.pathname===`/`;let c=(0,H.useEffectEvent)(s),l=(0,H.useRef)(null),p;" +
    "p=I(t.filter(ae),n,`updated_at`)[0]??null;let h=p,x=()=>{if(h===null||!c())return;let e=o(h.environmentId,h.id);v(e)!==null&&(i(e,{replace:!0}).then(e=>{e}).catch(()=>{}))};" +
    "(0,H.useEffect)(x,[]);let C;return C=r?(0,W.jsx)(V,{}):null,C}",
  "function ae(e){return e.archivedAt==null}",
  "function oe(e){let r=1,o=w(`home`,1,r),l=o,u=c?(0,W.jsx)(B,{electron:!0}):null,_;return _=(0,W.jsxs)(E,{...l,role:`main`,className:`h-dvh min-h-0`,children:[u,1]}),_}",
  "export{ee as component};\n//# sourceMappingURL=_chat.index-X.js.map",
].join("");

test("the route shows Home in place of the component that forwards to a draft, which stays as it was", () => {
  const { applied, source, problem } = patchHomeRoute(ROUTE);
  assert.equal(applied, true, problem);
  assert.ok(source.includes("(i=(0,W.jsx)(t3RtlHome$,{native:te}),e[1]=i)"));
  const forward = ROUTE.slice(ROUTE.indexOf("function te("), ROUTE.indexOf("function ae("));
  assert.ok(source.includes(forward));
  assert.ok(source.includes('import*as t3RtlHomeModule0$ from"./main-Dfw4_UIy.js";import*as t3RtlHomeModule1$ from"./rolldown-runtime-A.js";'));
  assert.ok(source.includes('t3RtlHomeModule14$],frameClass:"h-dvh min-h-0",'));
  assert.ok(
    source.includes(
      "({React:H,useProjects:y,useThreads:g,useBootstrapped:_,useNewThread:L,useRouter:m,useEnvironments:S," +
        'projectReference:o,Frame:E,focusProps:w,Header:B,electron:c,modules:[t3RtlHomeModule0$,t3RtlHomeModule1$,',
    ),
  );
  assert.ok(source.endsWith("export{ee as component};\n//# sourceMappingURL=_chat.index-X.js.map"));
});

test("the route gives Home the hidden projects", () => {
  assert.ok(patchHomeRoute(ROUTE).source.includes(',hiddenProjects:[]});'));
  assert.ok(patchHomeRoute(ROUTE, ["mcp:a-1"]).source.includes(',hiddenProjects:["mcp:a-1"]});'));
});

test("a route that is not recognized is passed on byte for byte", () => {
  const sites = [
    ".state.location.pathname===`/`",
    "I(t.filter(ae),n,`updated_at`)[0]",
    "i(e,{replace:!0}).then(",
    "let e=o(h.environmentId,h.id)",
    "C=r?(0,W.jsx)(V,{}):null",
    "(0,H.useEffectEvent)",
    "(0,W.jsxs)(E,{...l,role:`main`,className:`h-dvh min-h-0`",
    "u=c?(0,W.jsx)(B,{electron:!0}):null",
    "(0,W.jsx)(te,{})",
    "{environments:n,isReady:r}=S()",
    "o=w(`home`,1,",
    'from"./main-Dfw4_UIy.js"',
    "export{ee as component}",
  ];
  for (const site of sites) {
    assert.equal(ROUTE.split(site).length, 2, site);
    const missing = ROUTE.replace(site, () => "0");
    assert.deepEqual({ ...patchHomeRoute(missing), problem: "" }, { applied: false, source: missing, problem: "" }, `without ${site}`);
  }
  for (const site of ["(0,W.jsx)(te,{})", "u=c?(0,W.jsx)(B,{electron:!0}):null", "i(e,{replace:!0}).then("]) {
    const doubled = ROUTE.replace(site, () => `${site};${site}`);
    assert.equal(patchHomeRoute(doubled).applied, false, `twice ${site}`);
  }
  assert.equal(patchHomeRoute(ROUTE.replace("L as", "").replace("{s as L}", "{s as Q}")).applied, false, "a hook of another module");
  assert.equal(patchHomeRoute(patchHomeRoute(ROUTE).source).applied, false, "already changed");
  assert.equal(patchHomeRoute("export{a as component};").applied, false);
});

const ROUTE_0_1_18 = [
  [
    "s;s=()=>a.state.location.pathname===`/`;let c=(0,H.useEffectEvent)(s),l=(0,H.useRef)(null),p;p=I(t.filter(ae),n,`updated_at`)[0]??null;let h=p,",
    "q=ke(),s;s=le(a);let c=(0,H.useEffectEvent)(s),l=(0,H.useRef)(null),d=0,f=()=>{},p;p=I({projects:t,threads:n,connectedEnvironmentIds:q,primary:null});let h=p,",
  ],
  [
    "x=()=>{if(h===null||!c())return;let e=o(h.environmentId,h.id);v(e)!==null&&(i(e,{replace:!0}).then(e=>{e}).catch(()=>{}))};",
    "x=ce(h,l,d,c,i,f);",
  ],
  [
    "function ae(e){return e.archivedAt==null}",
    "function ce(e,t,n,r,m,a){return()=>{if(e===null||t.current===n||!r())return;let s=o(e.environmentId,e.id);v(s)!==null&&(t.current=n,m(O(s),{replace:!0}).then(e=>{e}).catch(()=>{a()}))}}" +
      "function le(e){return()=>e.state.location.pathname===`/`}",
  ],
  ['import{s as L}from"./useHandleNewThread-L.js";', 'import{o as O,s as L}from"./useHandleNewThread-L.js";'],
].reduce((source, [from, to]) => {
  assert.equal(source.split(from).length, 2, `the route has ${from} once`);
  return source.replace(from, () => to);
}, ROUTE);

test("T3 Code 0.1.18's route, which forwards through helpers and starts the draft on a computer that is ready, shows Home", () => {
  const { applied, source, problem } = patchHomeRoute(ROUTE_0_1_18);
  assert.equal(applied, true, problem);
  assert.ok(source.includes("(i=(0,W.jsx)(t3RtlHome$,{native:te}),e[1]=i)"));
  assert.ok(
    source.includes(
      "({React:H,useProjects:y,useThreads:g,useBootstrapped:_,useNewThread:L,useRouter:m,useEnvironments:S," +
        "projectReference:o,readyMachine:O,Frame:E,focusProps:w,Header:B,electron:c,",
    ),
  );
  for (const [site, change] of [
    ["s=le(a);", "s=le();"],
    ["x=ce(h,l,d,c,i,f);", "x=ce(h,l,d,c);"],
    ["x=ce(h,l,d,c,i,f);", "x=ce(h,l,d,c,i??t,f);"],
    ["x=ce(h,l,d,c,i,f);", "x=ce(h,l,d,c,i,f),z=ce(h,l,d,c,f,i);"],
    ["let s=o(e.environmentId,e.id);", "let s=o(e.environmentId,t.id);"],
    ["{projects:t,threads:n,connectedEnvironmentIds:q,primary:null}", "{projects:t,threads:n}"],
  ]) {
    assert.equal(ROUTE_0_1_18.split(site).length, 2, site);
    const variant = ROUTE_0_1_18.replace(site, () => change);
    assert.deepEqual({ ...patchHomeRoute(variant), problem: "" }, { applied: false, source: variant, problem: "" }, change);
  }
});

const paused = (url, overrides = {}) => ({ requestId: "r1", request: { url }, responseStatusCode: 200, responseHeaders: [], ...overrides });
const ROUTE_ADDRESS = "t3code://app/assets/_chat.index-B3kyQwF1.js";

function connection(body) {
  const calls = [];
  const gate = {};
  const send = async (method, params) => {
    calls.push({ method, params });
    if (method === "Fetch.getResponseBody") {
      if (gate.hold) await gate.hold;
      return { body: Buffer.from(body, "utf8").toString("base64"), base64Encoded: true };
    }
    return {};
  };
  return { calls, gate, send, methods: () => calls.map((call) => call.method) };
}

test("one watch covers T3 Code's main script and its start route", async () => {
  const { calls, send } = connection("");
  await createWorkingShelfService({ send, sections: () => ({}), home: () => true }).enable();
  assert.deepEqual(calls[0].params.patterns.map((pattern) => pattern.urlPattern), [URL_PATTERN, ROUTE_URL_PATTERN, ...CARDS_URL_PATTERNS, GROUPS_URL_PATTERN, ISSUE_ROWS_URL_PATTERN, SELECTION_URL_PATTERN, ...MENU_URL_PATTERNS]);
  assert.match(ROUTE_ADDRESS, ROUTE_URL);
  assert.doesNotMatch("t3code://app/assets/_chat.index-a/evil.js", ROUTE_URL);
});

test("each script follows its own switch, and the other passes unchanged", async () => {
  const none = { working: false, done: false, pinned: false };
  const home = connection(ROUTE);
  await createWorkingShelfService({ send: home.send, sections: () => none, home: () => true }).handlePaused(paused(ROUTE_ADDRESS));
  assert.deepEqual(home.methods(), ["Fetch.getResponseBody", "Fetch.fulfillRequest"]);
  assert.equal(Buffer.from(home.calls[1].params.body, "base64").toString("utf8"), patchHomeRoute(ROUTE).source);

  const main = connection(ROUTE);
  await createWorkingShelfService({ send: main.send, sections: () => none, home: () => true }).handlePaused(paused("t3code://app/assets/main-a.js"));
  assert.deepEqual(main.methods(), ["Fetch.getResponseBody", "Fetch.continueRequest"]);

  const off = connection(ROUTE);
  await createWorkingShelfService({ send: off.send, sections: () => ({ working: true }), home: () => false }).handlePaused(paused(ROUTE_ADDRESS));
  assert.deepEqual(off.methods(), ["Fetch.continueRequest"]);
});

test("Home turned off while the route is read passes the route unchanged, and an unknown route is logged", async () => {
  const held = connection(ROUTE);
  let release;
  held.gate.hold = new Promise((resolve) => (release = resolve));
  let home = true;
  const handled = createWorkingShelfService({ send: held.send, sections: () => ({}), home: () => home }).handlePaused(paused(ROUTE_ADDRESS));
  await new Promise((resolve) => setImmediate(resolve));
  home = false;
  release();
  await handled;
  assert.deepEqual(held.methods(), ["Fetch.getResponseBody", "Fetch.continueRequest"]);

  const logs = [];
  const unknown = connection("export{a as component};");
  await createWorkingShelfService({ send: unknown.send, sections: () => ({}), home: () => true, log: (line) => logs.push(line) }).handlePaused(paused(ROUTE_ADDRESS));
  assert.deepEqual(unknown.methods(), ["Fetch.getResponseBody", "Fetch.continueRequest"]);
  assert.match(logs.join("\n"), /start page code was not recognized/);
});

test("a request names repositories only", () => {
  assert.deepEqual(readRequest(["Owner/Repo", "owner/repo", "a_b/c.d"]), ["owner/repo", "a_b/c.d"]);
  for (const bad of [null, "a/b", [1], ["a"], ["a/b/c"], ["a/.."], ["a/b\"){x}"], ["a b/c"], ["-"]]) {
    assert.equal(readRequest(bad), null, JSON.stringify(bad)?.slice(0, 40));
  }
});

test("a failed check is said before a conflict, a conflict before a draft, and only a clean one is ready", () => {
  const clean = { mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", isDraft: false };
  const cases = [
    [{ ...clean, isDraft: true, mergeable: "CONFLICTING" }, "FAILURE", "open", "bad", "check failed"],
    [clean, "ERROR", "open", "bad", "check failed"],
    [{ ...clean, isDraft: true, mergeable: "CONFLICTING" }, "SUCCESS", "open", "warn", "conflicts"],
    [{ ...clean, mergeable: "UNKNOWN", mergeStateStatus: "DIRTY" }, "PENDING", "open", "warn", "conflicts"],
    [{ ...clean, isDraft: true }, "PENDING", "open", "", "draft"],
    [clean, "PENDING", "open", "", "checks running"],
    [clean, "EXPECTED", "open", "", "checks running"],
    [clean, "SUCCESS", "ready", "ok", ""],
    [clean, null, "ready", "ok", "no checks"],
    [{ ...clean, mergeStateStatus: "BLOCKED" }, "SUCCESS", "open", "", "blocked by the branch rules"],
    [{ ...clean, mergeStateStatus: "BEHIND" }, "SUCCESS", "open", "", "behind the base branch"],
    [{ ...clean, mergeStateStatus: "UNKNOWN", mergeable: "UNKNOWN" }, "SUCCESS", "open", "", "merge state unknown"],
  ];
  for (const [pull, checks, stage, tone, note] of cases) assert.deepEqual(stageOf(pull, checks), { stage, tone, note });
});

const pull = (number, login = "someone") => ({
  number, title: `Title ${number}`, isDraft: false, updatedAt: "2026-11-24T00:00:00Z", mergeable: "MERGEABLE", mergeStateStatus: "CLEAN",
  author: { login }, commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] },
});
const repository = (overrides = {}) => ({
  issues: { totalCount: 3 },
  pullRequests: { totalCount: 1, nodes: [pull(7)] },
  latestRelease: { tagName: "v1", publishedAt: "2026-11-23T00:00:00Z", tag: { compare: { aheadBy: 2 } } },
  defaultBranchRef: { target: { statusCheckRollup: { state: "SUCCESS" } } },
  ...overrides,
});
const answer = (node, errors) => JSON.stringify({ data: { repository: node }, ...(errors ? { errors } : {}) });

test("an answer tells apart what is absent, what is unknown, and what is cut", () => {
  const read = readAnswer(answer(repository()));
  assert.equal(read.failedField, false);
  assert.equal(read.cut, false);
  assert.equal(read.issues, 3);
  assert.equal(read.openPulls, 1);
  assert.deepEqual(read.release, { tag: "v1", at: Date.parse("2026-11-23T00:00:00Z"), ahead: 2 });
  assert.equal(read.pulls[0].number, 7);
  assert.equal(read.pulls[0].avatar, "");
  const pictured = { ...pull(8), author: { login: "a", avatarUrl: "https://avatars.githubusercontent.com/u/8?v=4" } };
  const strange = { ...pull(9), author: { login: "b", avatarUrl: "https://example.com/u/9" } };
  const avatars = readAnswer(answer(repository({ pullRequests: { totalCount: 2, nodes: [pictured, strange] } }))).pulls.map((item) => item.avatar);
  assert.deepEqual(avatars, ["https://avatars.githubusercontent.com/u/8?v=4", ""]);

  assert.equal(readAnswer(answer(repository({ latestRelease: null }))).release, null);
  const failed = readAnswer(answer(repository({ latestRelease: null }), [{ path: ["repository", "latestRelease"] }]));
  assert.equal(failed.release, undefined);
  assert.equal(failed.failedField, true);
  assert.equal(failed.cut, false);
  assert.equal(readAnswer(answer(repository({ latestRelease: { tagName: "v1", tag: null } }))).release.ahead, null);
  assert.equal(readAnswer(answer(repository({ pullRequests: { totalCount: 2, nodes: [pull(1)] } }))).cut, true);
  const lost = readAnswer(answer(repository({ pullRequests: { totalCount: 2, nodes: [pull(1), null] } }), [{ path: ["repository", "pullRequests", "nodes", 1] }]));
  assert.deepEqual([lost.cut, lost.failedField], [true, true], "a lost pull request is missing from the list");
  assert.equal(readAnswer(answer(repository({ pullRequests: { totalCount: 1, nodes: null } }))).cut, true);
  const none = readAnswer(answer(repository({ pullRequests: null }), [{ path: ["repository", "pullRequests"] }]));
  assert.deepEqual([none.cut, none.openPulls, none.pulls.length], [true, null, 0]);
  assert.equal(readAnswer(answer(repository({ defaultBranchRef: { target: { statusCheckRollup: { state: "FAILURE" } } } }))).mainFails, true);
  assert.equal(readAnswer(answer(null, [{ type: "NOT_FOUND" }])), null);
  assert.equal(readAnswer("<html>"), null);
});

const lines = (...list) => ({ error: null, stdout: list.map((item) => `${JSON.stringify(item)}\n`).join(""), stderr: "" });
const words = (...severities) => lines(...severities.map((severity, index) => ({ number: index + 1, severity, package: `p${index}` })));
const summary = (alerts) => alerts && { total: alerts.total, critical: alerts.critical, high: alerts.high, sources: alerts.sources };

test("a repository without releases has its newest tag as its version, and one with releases keeps its latest release", () => {
  const latestTag = { nodes: [{ name: "v2.4.2", compare: { aheadBy: 56 }, target: { committedDate: "2026-09-17T13:29:22Z" } }] };
  assert.deepEqual(readAnswer(answer(repository({ latestRelease: null, latestTag }))).release, { tag: "v2.4.2", at: Date.parse("2026-09-17T13:29:22Z"), ahead: 56, tagOnly: true });
  const annotated = { nodes: [{ name: "v1", compare: null, target: { target: { committedDate: "2026-01-01T00:00:00Z" } } }] };
  assert.deepEqual(readAnswer(answer(repository({ latestRelease: null, latestTag: annotated }))).release, { tag: "v1", at: Date.parse("2026-01-01T00:00:00Z"), ahead: null, tagOnly: true });
  assert.equal(readAnswer(answer(repository({ latestTag }))).release.tag, "v1");
  assert.equal(readAnswer(answer(repository({ latestRelease: null, latestTag: { nodes: [] } }))).release, null);
  const page = renderHome({ projects: [project("app", "o/app")], threads: [thread()], github: answered({ "o/app": facts({ release: { tag: "v2", at: Date.now(), ahead: 0, tagOnly: true } }) }) });
  assert.equal(page.links.find((item) => item.label?.startsWith("Version")).href, "https://github.com/o/app/releases/tag/v2");
});

test("alerts are counted from the sources that answer, and unknown when one failed", () => {
  const failed = (stderr) => ({ error: new Error("exit 1"), stdout: '{"message":"critical"}', stderr });
  const off = failed("gh: Dependabot alerts are disabled for this repository. (HTTP 403)");
  const absent = failed("gh: no analysis found (HTTP 404)");
  const read = readAlerts([words("critical", "high", "moderate", "high"), words("error", "note"), lines({ number: 4, type: "GitHub Token" })]);
  assert.deepEqual(summary(read), { total: 7, critical: 1, high: 3, sources: ["Dependabot", "code scanning", "secret scanning"] });
  assert.deepEqual(read.lists.dependabot.alerts.find((alert) => alert.number === 3), { number: 3, severity: "medium", package: "p2" });
  assert.deepEqual(read.lists.secretScanning, { value: 1, capped: false, alerts: [{ number: 4, type: "GitHub Token" }] });
  assert.deepEqual(summary(readAlerts([words(), absent, off])), { total: 0, critical: 0, high: 0, sources: ["Dependabot"] });
  const many = readAlerts([words(...Array.from({ length: 130 }, () => "high")), absent, off]);
  assert.deepEqual([many.total, many.high, many.lists.dependabot.value, many.lists.dependabot.alerts.length], [130, 130, 130, 100], "a long list is kept in part, and counted in full");
  const late = readAlerts([words(...Array.from({ length: 100 }, () => "low"), "critical"), absent, off]);
  assert.deepEqual([late.critical, late.lists.dependabot.alerts[0].severity], [1, "critical"], "the part kept holds the most severe");
  assert.equal(readAlerts([lines("x", [1]), absent, off]).total, 2, "an alert that cannot be read still counts");
  assert.equal(readAlerts([off, absent, off]), null);
  assert.equal(readAlerts([words("high"), failed("gh: API rate limit exceeded for user ID 1. (HTTP 403)"), off]), null);
  assert.equal(readAlerts([words("high"), off, failed("error connecting to api.github.com")]), null);
});

test("dependency updates are known by their author alone", () => {
  const logins = ["dependabot", "dependabot[bot]", "renovate", "renovate[bot]", "t3-code-bot", "github-actions"];
  const nodes = logins.map((login, index) => pull(index + 1, login));
  const read = readAnswer(answer(repository({ pullRequests: { totalCount: nodes.length, nodes } })));
  assert.deepEqual(read.pulls.map((item) => item.update), [true, true, true, true, false, false]);
});

const noDeployments = () => JSON.stringify({ data: { repository: { deployments: { pageInfo: { hasNextPage: false }, nodes: [] } } } });

function github({ answers = () => answer(repository()), alerts = () => "", deployments = noDeployments, ...options } = {}) {
  const calls = [];
  const alertCalls = [];
  const deploymentCalls = [];
  let time = 1e6;
  let active = 0;
  let most = 0;
  const run = async (file, args) => {
    if (args.includes("--paginate")) {
      alertCalls.push(args);
      await new Promise((resolve) => setImmediate(resolve));
      return { stdout: alerts(args), stderr: "", error: null };
    }
    if (args.some((arg) => arg.includes("deployments("))) {
      deploymentCalls.push(args);
      await new Promise((resolve) => setImmediate(resolve));
      return { stdout: deployments(args), stderr: "", error: null };
    }
    const owner = args.find((arg) => arg.startsWith("owner=")).slice(6);
    const name = args.find((arg) => arg.startsWith("name=")).slice(5);
    calls.push({ file, args, name: `${owner}/${name}` });
    most = Math.max(most, (active += 1));
    await new Promise((resolve) => setImmediate(resolve));
    active -= 1;
    const result = answers(`${owner}/${name}`);
    return typeof result === "string" ? { stdout: result, stderr: "", error: null } : result;
  };
  const service = createHomeGithub({ run, now: () => time, ...options });
  return { calls, alertCalls, deploymentCalls, service, most: () => most, pass: (ms) => (time += ms), now: () => time };
}
const settle = async () => {
  for (let i = 0; i < 120; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

test("a request is answered at once, and again as each repository is read", async () => {
  const { calls, deploymentCalls, service, most } = github();
  const names = Array.from({ length: 10 }, (_, index) => `o/r${index}`);
  const got = [];
  service.read("window", names, (facts) => got.push(facts));
  assert.deepEqual(got[0].repositories["o/r0"], { status: "waiting" });
  await settle();
  assert.equal(calls.length, 10);
  assert.equal(most(), LANES);
  assert.equal(got.length, 31);
  assert.ok(got.slice(0, 11).every((facts) => !Object.values(facts.repositories).some((item) => item.alerts)), "pull requests come before alerts");
  assert.equal(deploymentCalls.length, 10, "deployments come last, one question for a repository without any");
  assert.equal(got.at(-1).problem, null);
  assert.ok(names.every((name) => got.at(-1).repositories[name].status === "read"));
  assert.ok(calls.every((call) => call.file === "gh" && call.args.join(" ").includes("--hostname github.com")));
});

test("alerts leave gh with only the fields shown, secrets stay hidden, and alerts of a failed read do not stay", async () => {
  let broken = false;
  const { alertCalls, service, pass } = github({
    answers: () => (broken ? answer(null) : answer(repository())),
    alerts: (args) => (args.join(" ").includes("dependabot") ? words("critical", "low").stdout : ""),
  });
  const read = async () => {
    const got = [];
    service.read("a", ["o/one"], (facts) => got.push(facts));
    await settle();
    return got.at(-1).repositories["o/one"];
  };
  assert.deepEqual((await read()).alerts, { total: 2, critical: 1, high: 0, medium: 0, low: 1, sources: ["Dependabot", "code scanning", "secret scanning"] });
  assert.equal(alertCalls.length, 3);
  assert.ok(alertCalls.every((args) => args.includes("github.com") && args.includes("-q") && args.some((arg) => arg.startsWith("repos/o/one/"))));
  const secrets = alertCalls.find((args) => args.join(" ").includes("secret-scanning"));
  assert.ok(secrets.some((arg) => arg.includes("hide_secret=true")));
  assert.equal(secrets.at(-1), ".[] | {number, type: (.secret_type_display_name // .secret_type)} | tojson");
  pass(FRESH_MS);
  await read();
  assert.equal(alertCalls.length, 6);
  broken = true;
  pass(FRESH_MS);
  const stale = await read();
  assert.deepEqual([stale.status, stale.stale, stale.alerts], ["read", true, null]);
  assert.equal(alertCalls.length, 6);
  broken = false;
  pass(FRESH_MS);
  assert.equal((await read()).alerts.total, 2, "and are read again after a failure");
});

test("a window that asks while alerts are read does not wait for them, and an older read's alerts do not come back", async () => {
  const held = [];
  let broken = false;
  let time = 1e6;
  const run = (file, args) => {
    if (!args.includes("--paginate")) return Promise.resolve({ stdout: broken ? answer(null) : answer(repository()), stderr: "", error: null });
    return new Promise((resolve) => held.push(() => resolve({ stdout: "high\n", stderr: "", error: null })));
  };
  const service = createHomeGithub({ run, now: () => time });
  const ask = (key, name) => {
    const got = [];
    service.read(key, [name], (facts) => got.push(facts.repositories[name]));
    return got;
  };
  ask("a", "o/one");
  await settle();
  const second = ask("b", "o/two");
  await settle();
  assert.equal(second.at(-1).status, "read", "its pull requests are there, while the alerts of both are still read");
  time += FRESH_MS;
  broken = true;
  const failed = ask("a", "o/one");
  await settle();
  while (held.length) {
    held.shift()();
    await settle();
  }
  assert.deepEqual([failed.at(-1).stale, failed.at(-1).alerts], [true, null]);
});

test("facts are read again only when they are old, for every window together, failures included", async () => {
  const { calls, service, pass } = github({ answers: (name) => (name === "o/bad" ? answer(null) : answer(repository())) });
  const read = (key, names) => {
    const got = [];
    service.read(key, names, (facts) => got.push(facts));
    return got;
  };
  read("a", ["o/one", "o/bad"]);
  const second = read("b", ["o/one", "o/two"]);
  await settle();
  assert.deepEqual(calls.map((call) => call.name).sort(), ["o/bad", "o/one", "o/two"]);
  assert.equal(second.at(-1).repositories["o/two"].status, "read");
  assert.equal("o/bad" in second.at(-1).repositories, false, "a window gets only what it asked for");
  const cached = read("a", ["o/one", "o/bad"]);
  await settle();
  assert.equal(calls.length, 3);
  assert.equal(cached.length, 1);
  assert.equal(cached[0].repositories["o/bad"].status, "unavailable");
  pass(FRESH_MS);
  const again = read("a", ["o/one"]);
  pass(1000);
  await settle();
  assert.equal(calls.length, 4);
  assert.equal(again.at(-1).repositories["o/one"].readAt, 1e6 + FRESH_MS, "facts are from when their read started");
});

test("while Home is closed, facts are read again once an hour, for the windows that asked, and only while Home is on", async () => {
  let on = true;
  const { calls, service, pass } = github({ isOn: () => on });
  service.read("a", ["o/one"], () => {});
  await settle();
  const refreshed = async () => {
    service.refresh();
    await settle();
    return calls.length;
  };
  pass(BACKGROUND_MS - 1);
  assert.equal(await refreshed(), 1);
  pass(1);
  assert.equal(await refreshed(), 2);
  pass(BACKGROUND_MS);
  on = false;
  assert.equal(await refreshed(), 2);
  on = true;
  service.forget("a");
  assert.equal(await refreshed(), 2);
});

const folder = (t) => {
  const made = fs.mkdtempSync(path.join(os.tmpdir(), "t3-home-cache-"));
  t.after(() => fs.rmSync(made, { recursive: true, force: true }));
  return path.join(made, "home-cache.json");
};

test("a restart shows the saved facts at once, and reads only the old ones again", async (t) => {
  const file = folder(t);
  const first = github({ file });
  first.service.read("a", ["o/one", "o/gone"], () => {});
  await settle();
  first.service.read("a", ["o/one"], () => {});
  first.service.note("o/one", { issues: { value: 9 }, pulls: null });
  const next = github({ file });
  const got = [];
  next.service.read("a", ["o/one"], (facts) => got.push(facts.repositories["o/one"]));
  assert.deepEqual([got[0].status, got[0].issues, got[0].pulls.length], ["read", 9, 1]);
  await settle();
  assert.equal(next.calls.length, 0);
  const later = github({ file });
  later.pass(8 * 24 * 60 * 60 * 1000);
  later.service.forget("a");
  later.service.note("o/one", { issues: { value: 10 }, pulls: null });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).repositories["o/one"].facts.issues, 10, "the card updates the file before Home opens, and without a window");
  const old = [];
  github({ file, now: () => 1e6 + 8 * 24 * 60 * 60 * 1000 }).service.read("a", ["o/one"], (facts) => old.push(facts.repositories["o/one"].status));
  assert.equal(old[0], "waiting", "answers of last week are dropped");
  await settle();
  for (const damaged of ["{", '{"format":0,"repositories":{"o/one":{}}}', "null"]) {
    fs.writeFileSync(file, damaged);
    const empty = [];
    github({ file }).service.read("a", ["o/one"], (facts) => empty.push(facts.repositories["o/one"].status));
    assert.equal(empty[0], "waiting", damaged);
    await settle();
  }
});

test("the thread details card's counts update Home, keep what they do not say, and are not read again", async () => {
  const { alertCalls, calls, service, pass } = github({ alerts: (args) => (args.join(" ").includes("dependabot") ? words("critical").stdout : "") });
  const got = [];
  service.read("a", ["o/one"], (facts) => got.push(facts.repositories["o/one"]));
  await settle();
  assert.equal(alertCalls.length, 3);
  const item = (number, author = "someone", draft = false) => ({ number, title: `New ${number}`, author, time: 5, draft });
  const list = (...severities) => ({ value: severities.length, capped: false, alerts: severities.map((severity) => ({ severity })) });
  const counts = {
    issues: { value: 12 }, pulls: { value: 3, items: [item(8, "dependabot"), item(9, "someone", true), item(7)] },
    dependabot: list("high", "low"), codeScanning: list("high"), secretScanning: list(),
  };
  pass(FRESH_MS - 1);
  service.note("O/One", counts);
  let facts = got.at(-1);
  assert.deepEqual([facts.issues, facts.openPulls, facts.cut], [12, 3, false]);
  assert.deepEqual(facts.pulls.map(({ number, title, update, stage, note }) => [number, title, update, stage, note]), [
    [8, "New 8", true, "open", "merge state unknown"], [9, "New 9", false, "open", "draft"], [7, "New 7", false, "ready", ""],
  ]);
  assert.deepEqual(facts.alerts, { total: 3, critical: 0, high: 2, medium: 0, low: 1, sources: ["Dependabot", "code scanning", "secret scanning"] });
  assert.equal(facts.release.tag, "v1");
  service.note("o/one", { ...counts, pulls: { value: 1, items: [item(7, "someone", true)] } });
  assert.equal(got.at(-1).pulls[0].note, "draft", "a ready one that went back to draft");
  pass(1);
  service.read("a", ["o/one"], (next) => got.push(next.repositories["o/one"]));
  await settle();
  assert.deepEqual([calls.length, alertCalls.length], [2, 3], "the alerts are still fresh");

  for (const less of [{ ...counts, codeScanning: null }, { ...counts, dependabot: { value: 200, capped: false, alerts: [{ severity: "low" }] } }, { ...counts, secretScanning: { ...list(), capped: true } }]) {
    service.note("o/one", less);
    assert.equal(got.at(-1).alerts.total, 3, "counts that cover less do not replace them");
  }
  service.note("o/unknown", counts);
  service.note("o/one", { issues: null, pulls: null, dependabot: null, codeScanning: null, secretScanning: null });
  assert.equal(got.at(-1).issues, 12, "what could not be read changes nothing");
});

test("each count above zero has the popover of the thread details card, from Home's own reads and from the card's", async () => {
  const issue = (number) => ({ number, title: `Issue ${number}`, updatedAt: "2026-11-24T00:00:00Z", author: { login: "someone", avatarUrl: "https://avatars.githubusercontent.com/u/5?v=4" } });
  const node = repository({
    issues: { totalCount: 40, nodes: [issue(5), issue(4)] },
    pullRequests: { totalCount: 1, nodes: [{ ...pull(7), isDraft: true, reviewDecision: "APPROVED", author: { login: "p", avatarUrl: "https://avatars.githubusercontent.com/u/7?v=4" } }] },
  });
  const { service } = github({
    answers: () => answer(node),
    alerts: (args) => (args.join(" ").includes("dependabot") ? words("critical", "low").stdout : ""),
  });
  const got = [];
  service.read("a", ["o/one"], (facts) => got.push(facts.repositories["o/one"]));
  await settle();
  const { details, issueItems } = got.at(-1);
  assert.equal(issueItems, undefined, "the lists reach the page only as the popovers");
  assert.deepEqual([details.issue.title, details.issue.summary, details.issue.sections[0].more, details.issue.sections[0].link], ["Issues", "40 open", 38, "issues"]);
  assert.deepEqual(details.issue.sections[0].items[0], {
    lead: "#5", text: "Issue 5", meta: ["someone"], row: { icon: "issue-open", author: "someone", avatar: "https://avatars.githubusercontent.com/u/5?v=4" }, time: Date.parse("2026-11-24T00:00:00Z"), link: "issues/5",
  });
  assert.deepEqual(details.pull.sections[0].items[0].badges.map((badge) => badge.text), ["Draft", "Approved"]);
  assert.deepEqual(details.pull.sections[0].items[0].row, { icon: "pull-draft", author: "p", avatar: "https://avatars.githubusercontent.com/u/7?v=4" });
  assert.deepEqual(details.shield.sections.map((section) => section.title), ["Dependabot · 2"], "a source without alerts has no section");
  assert.deepEqual(details.shield.sections[0].items.map((item) => [item.text, item.link]), [["p0", "security/dependabot/1"], ["p1", "security/dependabot/2"]]);

  service.note("o/one", {
    issues: { value: 1, capped: false, items: [{ number: 9, title: "From the card", author: "a", time: 1 }] },
    pulls: { value: 1, items: [{ number: 7, title: "Seven", author: "b", avatar: "https://avatars.githubusercontent.com/u/2?v=4", time: 2, draft: false, review: "CHANGES_REQUESTED" }] },
  });
  const noted = got.at(-1).details;
  assert.deepEqual(noted.issue.sections[0].items.map((item) => item.text), ["From the card"]);
  assert.deepEqual(noted.pull.sections[0].items[0].badges.map((badge) => badge.text), ["Changes requested"]);
  assert.equal(noted.pull.sections[0].items[0].row.avatar, "https://avatars.githubusercontent.com/u/2?v=4");
  service.note("o/one", { issues: { value: 0, items: [] }, pulls: null });
  assert.equal(got.at(-1).details.issue, undefined, "no popover for nothing");
});

function deploymentAnswers(at, state = "FAILURE") {
  return (args) => {
    const time = new Date(at()).toISOString();
    if (!args.some((arg) => arg.includes("environments(names"))) {
      return JSON.stringify({ data: { repository: { deployments: { pageInfo: { hasNextPage: false }, nodes: [{ environment: "Production", createdAt: time }] } } } });
    }
    const deployment = { state, createdAt: time, commitOid: "a".repeat(40), ref: { name: "main" }, creator: { login: "someone" }, statuses: { nodes: [{ environmentUrl: "https://prod.example.com/?token=secret" }] } };
    return JSON.stringify({ data: { repository: { n0: { nodes: [{ name: "Production" }] }, e0: { nodes: [deployment] } } } });
  };
}

test("deployments are read after the rest, keep the last list when a read fails, and are not read again soon after the card's", async (t) => {
  const file = folder(t);
  let broken = false;
  let clock = () => 0;
  const answers = deploymentAnswers(() => clock());
  const { deploymentCalls, service, pass, now } = github({ file, deployments: (args) => (broken ? "" : answers(args)) });
  clock = now;
  const got = [];
  const read = async () => {
    service.read("a", ["o/one"], (facts) => got.push(facts.repositories["o/one"]));
    await settle();
    return got.at(-1);
  };
  const first = await read();
  assert.deepEqual(first.deployments, [{ name: "Production", state: "Failed", tone: "critical", time: now(), link: "deployments/activity_log?environments_filter=Production" }]);
  assert.deepEqual(first.details["deployment:Production"].sections[0].items[0].url, "https://prod.example.com/?token=secret");
  assert.equal(deploymentCalls.length, 2);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /prod\.example\.com/, "a site address can hold a token");
  assert.match(fs.readFileSync(file, "utf8"), /Production/);

  pass(FRESH_MS);
  broken = true;
  assert.equal((await read()).deployments[0].state, "Failed", "a failed read keeps the list");
  assert.equal(deploymentCalls.length, 3);
  pass(FRESH_MS - 1);
  await read();
  assert.equal(deploymentCalls.length, 3, "a failed read waits as long as a good one");
  broken = false;

  pass(FRESH_MS);
  service.note("o/one", { issues: null, pulls: null, deployments: null });
  assert.equal(got.at(-1).deployments.length, 1, "a card that could not read them changes nothing");
  service.note("o/one", { issues: null, pulls: null, deployments: [] });
  assert.deepEqual(got.at(-1).deployments, []);
  await read();
  assert.equal(deploymentCalls.length, 3, "the card read them just now");
  pass(FRESH_MS);
  await read();
  assert.equal(deploymentCalls.length, 5);
});

test("a restart shows the saved deployments at once without their sites, and reads them when the file has none yet", async (t) => {
  const file = folder(t);
  let clock = () => 0;
  const first = github({ file, deployments: deploymentAnswers(() => clock()) });
  clock = first.now;
  first.service.read("a", ["o/one"], () => {});
  await settle();
  const next = github({ file });
  const got = [];
  next.service.read("a", ["o/one"], (facts) => got.push(facts.repositories["o/one"]));
  assert.equal(got[0].deployments[0].name, "Production");
  assert.equal(got[0].details["deployment:Production"].sections[0].items[0].url, undefined);
  await settle();
  assert.equal(next.deploymentCalls.length, 0);

  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const entry of Object.values(saved.repositories)) {
    delete entry.deployments;
    delete entry.deploymentsAt;
  }
  fs.writeFileSync(file, JSON.stringify(saved));
  const older = github({ file });
  older.service.read("a", ["o/one"], () => {});
  await settle();
  assert.deepEqual([older.calls.length, older.deploymentCalls.length], [0, 1], "facts are fresh, deployments were never read");
});

test("facts from before a failed read stay, marked as old, and one failure is not a problem of all", async () => {
  let broken = false;
  const missing = { stdout: "", stderr: "", error: Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" }) };
  const { service, pass } = github({ answers: (name) => (broken && (broken === "all" || name === broken) ? missing : answer(repository())) });
  const read = async (names) => {
    const got = [];
    service.read("a", names, (facts) => got.push(facts));
    await settle();
    return got.at(-1);
  };
  await read(["o/one", "o/two"]);
  broken = "o/one";
  pass(FRESH_MS);
  const one = await read(["o/one", "o/two"]);
  assert.equal(one.problem, null);
  assert.equal(one.repositories["o/one"].stale, true);
  assert.equal(one.repositories["o/one"].readAt, 1e6);
  assert.equal(one.repositories["o/two"].stale, false);
  broken = "all";
  pass(FRESH_MS);
  assert.equal((await read(["o/one", "o/two"])).problem, "gh-missing");
});

function extras({ homePage = true } = {}) {
  const asked = [];
  const evaluated = [];
  const watched = [];
  const service = createExtrasService({
    send: async (method, params) => {
      if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "main" } } };
      if (method === "Page.createIsolatedWorld") return { executionContextId: 5 };
      if (method === "Runtime.evaluate") evaluated.push(params.expression);
      return { result: { value: true } };
    },
    store: { get: () => ({ homePage }), reload() {}, change: async () => ({ ok: true }) },
    reader: { read: async () => ({ accounts: [], problem: null }) },
    homeGithub: { read: (key, names, deliver) => (asked.push([key, names]), deliver({ problem: null, repositories: {} })), forget: (key) => asked.push(["forget", key]) },
    homeWorkflows: { read: (key, deliver) => (watched.push(key), deliver({ running: 1, needsYou: 0, finished: 0 })), forget: (key) => watched.push(["forget", key]) },
  });
  return { asked, evaluated, watched, service };
}

test("only the fix's own world can ask, only for repositories, and only while Home is on", async () => {
  const on = extras();
  await on.service.attach("s");
  const message = JSON.stringify({ type: "home", repositories: ["o/r"] });
  await on.service.handle("s", 6, message);
  await on.service.handle("s", 5, JSON.stringify({ type: "home", repositories: ["o/r x"] }));
  assert.deepEqual(on.asked, []);
  await on.service.handle("s", 5, message);
  assert.deepEqual(on.asked, [["s", ["o/r"]]]);
  assert.match(on.evaluated.at(-1), /"kind":"home"/);
  on.service.forget("s");
  assert.deepEqual(on.asked.at(-1), ["forget", "s"]);

  const off = extras({ homePage: false });
  await off.service.attach("s");
  await off.service.handle("s", 5, message);
  assert.deepEqual(off.asked, []);
});

test("only the fix's own world can ask for workflow runs, and only while Home is on", async () => {
  const on = extras();
  await on.service.attach("s");
  const message = JSON.stringify({ type: "homeWorkflows" });
  await on.service.handle("s", 6, message);
  assert.deepEqual(on.watched, []);
  await on.service.handle("s", 5, message);
  assert.deepEqual(on.watched, ["s"]);
  assert.match(on.evaluated.at(-1), /"kind":"homeWorkflows","workflows":{"running":1,"needsYou":0,"finished":0}/);
  on.service.forget("s");
  assert.deepEqual(on.watched.at(-1), ["forget", "s"]);

  const off = extras({ homePage: false });
  await off.service.attach("s");
  await off.service.handle("s", 5, message);
  assert.deepEqual(off.watched, []);
});

test("a list of many repositories fits, and other messages keep their small limit", async () => {
  const { asked, service } = extras();
  await service.attach("s");
  const names = Array.from({ length: 120 }, (_, index) => `an-owner/a-repository-with-a-name-${index}`);
  await service.handle("s", 5, JSON.stringify({ type: "home", repositories: names }));
  assert.equal(asked[0][1].length, 120);
  await service.handle("s", 5, JSON.stringify({ type: "home", repositories: names, filler: "x".repeat(40 * 1024) }));
  assert.equal(asked.length, 1);
});

function renderHome({ projects = [], threads = [], bootstrapped = true, connected = ["local"], search = {}, github = null, workflows = null, fail = false, opened = [], refs = [], main = {}, others = [], hiddenProjects = [], readyMachine } = {}) {
  const calls = [];
  let nextRef = 0;
  const listeners = {};
  globalThis.document = { addEventListener: (type, listener) => (listeners[type] = listener) };
  const React = {
    Component: class { constructor(props) { this.props = props; } },
    Fragment: ({ children }) => children,
    createElement: (type, props, ...children) => ({ type, props: { ...props, ...(children.length ? { children: children.length > 1 ? children : children[0] } : {}) } }),
    useState: (first) => {
      const value = typeof first === "function" ? first() : first;
      return [value instanceof Set ? new Set(opened) : value, () => {}];
    },
    useEffect() {},
    useLayoutEffect() {},
    useRef: (current) => (refs[nextRef++] ??= { current }),
    useCallback: (fn) => fn,
    useSyncExternalStore: (subscribe, read) => read(),
  };
  const Home = homeView({
    React,
    useProjects: () => projects,
    useThreads: () => {
      if (fail) throw new Error("another shape");
      return threads;
    },
    useBootstrapped: () => bootstrapped,
    useNewThread: () => (reference) => {
      calls.push(["new", reference]);
      return Promise.resolve({});
    },
    useRouter: () => ({ state: { location: { search } }, navigate: (to) => calls.push(["go", to]) }),
    useEnvironments: () => ({ environments: connected.map((environmentId) => ({ environmentId, connection: { phase: "connected" } })) }),
    projectReference: (environmentId, projectId) => ({ environmentId, projectId }),
    readyMachine,
    Frame: ({ children }) => children, focusProps: () => ({}), Header: ({ children }) => children, electron: true, modules: [main, ...others], frameClass: "", css: "",
    hiddenProjects,
  });
  if (github) listeners["t3-rtl-home:facts"]({ detail: JSON.stringify(github) });
  if (workflows !== null) listeners["t3-rtl-home:workflows"]({ detail: JSON.stringify(workflows) });
  const buttons = [];
  const links = [];
  const classes = [];
  const items = [];
  const text = (node) => {
    if (node == null || node === false || node === true) return "";
    if (Array.isArray(node)) return node.map(text).join("");
    if (typeof node !== "object") return String(node);
    const { type, props } = node;
    if (typeof type === "function") {
      if (!(type.prototype instanceof React.Component)) return text(type(props));
      const instance = new type(props);
      try {
        return text(instance.render());
      } catch (error) {
        instance.state = type.getDerivedStateFromError(error);
        return text(instance.render());
      }
    }
    const inner = text(props.children);
    if (props.className) classes.push([props.className, inner]);
    if (type === "button") buttons.push({ name: inner || props["aria-label"], label: props["aria-label"], click: props.onClick, props });
    if (type === "a") links.push({ name: inner, label: props["aria-label"], href: props.href, props });
    if (type === "li") items.push({ name: inner, props });
    return inner + (type === "i" ? "" : "\n");
  };
  const shown = text(React.createElement(Home, { native: () => "T3 Code's own page" })).replace(/\n+/g, "\n");
  const having = (name) => classes.filter(([className]) => className.split(" ").includes(name)).map(([, inner]) => inner.replace(/\n+/g, "\n").trim());
  return { shown, buttons, links, items, calls, having, cards: having("t3h-card"), tiles: having("t3h-tile") };
}

const HOUR = 60 * 60 * 1000;
const before = (hours) => new Date(Date.now() - hours * HOUR).toISOString();
const project = (id, repository, overrides = {}) => ({
  id, environmentId: "local", title: id, archivedAt: null, pinnedAt: null,
  ...(repository ? { repositoryIdentity: { canonicalKey: `github.com/${repository}` } } : {}), ...overrides,
});
const thread = (overrides = {}) => ({
  id: "t1", environmentId: "local", projectId: "app", title: "A thread", createdAt: before(2), archivedAt: null, settledOverride: null,
  runtime: null, latestRun: null, lineage: { relationshipToParent: null }, hasPendingApprovals: false, hasPendingUserInput: false, pullRequests: [], ...overrides,
});
const running = { runtime: { status: "running", activityStartedAt: before(1) } };
const facts = (overrides = {}) => ({
  status: "read", readAt: 1, stale: false, pulls: [], issues: 0, openPulls: 0, alerts: null, release: null, mainFails: false, failedField: false, cut: false, ...overrides,
});
const pullFact = (number, overrides = {}) => ({ number, title: `Pull ${number}`, at: Date.now(), stage: "ready", tone: "ok", note: "", update: false, ...overrides });
const answered = (repositories) => ({ problem: null, repositories });

test("T3 Code's own page shows only with no projects after they all loaded, and when Home fails", () => {
  assert.equal(renderHome({ bootstrapped: false }).shown, "");
  assert.equal(renderHome({ bootstrapped: true }).shown, "T3 Code's own page");
  assert.equal(renderHome({ projects: [project("old", null, { archivedAt: "2026-01-01" })] }).shown, "T3 Code's own page");
  assert.match(renderHome({ projects: [project("app")], bootstrapped: false }).shown, /No open work\n1 project\nAP\napp/);
  const silenced = console.error;
  console.error = () => {};
  try {
    assert.equal(renderHome({ projects: [project("app")], fail: true }).shown, "T3 Code's own page");
  } finally {
    console.error = silenced;
  }
});

test("a thread is open work until it is settled, archived, or snoozed, and never as a part of another thread", () => {
  const open = (overrides) => renderHome({ projects: [project("app")], threads: [thread(overrides)] }).cards.length === 1;
  assert.equal(open({}), true);
  assert.equal(open({ settledOverride: "active" }), true);
  assert.equal(open({ lineage: { relationshipToParent: "fork" } }), true);
  assert.equal(open({ settledOverride: "settled" }), false);
  assert.equal(open({ archivedAt: before(1) }), false);
  assert.equal(open({ lineage: { relationshipToParent: "subagent" } }), false);
  assert.equal(open({ lineage: { relationshipToParent: null, sideChat: true } }), false);
});

test("a snoozed thread comes back at its time, or when something new needs its owner", () => {
  const open = (overrides) =>
    renderHome({ projects: [project("app")], threads: [thread({ snoozedUntil: before(-5), snoozedAt: before(5), ...overrides })] }).cards.length === 1;
  assert.equal(open({}), false);
  assert.equal(open({ snoozedUntil: before(1) }), true);
  assert.equal(open(running), false);
  assert.equal(open({ hasPendingUserInput: true, pendingUserInputAt: before(6) }), false);
  assert.equal(open({ hasPendingUserInput: true, pendingUserInputAt: before(1) }), true);
  assert.equal(open({ hasPendingUserInput: true, pendingUserInputAt: before(6), snoozedAt: null }), true);
  assert.equal(open({ hasPendingApprovals: true }), true);
  assert.equal(open({ pendingSubagentRequest: "approval" }), true);
  assert.equal(open({ pendingGuestMessageCount: 1 }), true);
  assert.equal(open({ source: { pendingRuntimeRequest: { kind: "auth_refresh" } } }), true);
  assert.equal(open({ runtime: { status: "failed", updatedAt: before(9) }, latestRun: { status: "failed", completedAt: before(9) } }), false);
  assert.equal(open({ runtime: { status: "failed", updatedAt: before(1) }, latestRun: { status: "failed", completedAt: before(1) } }), true);
});

test("a card says what its agent does, and a computer that is not connected has no working agent", () => {
  const card = (overrides, connected) => renderHome({ projects: [project("app")], threads: [thread(overrides)], connected }).cards[0];
  for (const status of ["preparing", "queued", "starting", "running", "waiting"]) {
    assert.match(card({ runtime: { status, activityStartedAt: before(1) } }), /Working, 60m|Working, 1h/, status);
  }
  for (const status of ["completed", "failed", "interrupted", "idle"]) assert.doesNotMatch(card({ runtime: { status } }), /Working/, status);
  assert.match(card({ runtime: { status: "idle" }, pendingBackgroundTasks: [{}] }), /Working/);
  assert.doesNotMatch(card(running, []), /Working/);
  for (const waits of [{ hasPendingUserInput: true }, { hasPendingApprovals: true }, { pendingSubagentRequest: "approval" }, { pendingGuestMessageCount: 1 }]) {
    assert.match(card({ ...running, ...waits }), /Waiting for you/);
    assert.doesNotMatch(card({ ...running, ...waits }), /Working/);
  }
  assert.match(card({ latestRun: { status: "failed", completedAt: before(1) } }), /Error/);
  const done = { latestRun: { status: "completed", completedAt: before(1) } };
  assert.match(card({ ...done, lastVisitedAt: before(2) }), /Finished/);
  assert.doesNotMatch(card({ ...done, lastVisitedAt: before(0.5) }), /Finished/);
  assert.doesNotMatch(card(done), /Finished/);
  assert.doesNotMatch(card({ ...done, lastVisitedAt: before(2), source: { latestRunQuiet: true } }), /Finished/);
  assert.doesNotMatch(card({ latestRun: { status: "interrupted", completedAt: before(1) }, lastVisitedAt: before(2) }), /Finished/);
});

test("a card is colored by its most urgent thread, the same one its headline names", () => {
  const color = (...list) => {
    const page = renderHome({ projects: [project("app")], threads: list.map((overrides, index) => thread({ id: `t${index}`, ...overrides })) });
    return ["ask", "run", "done", "fail"].filter((state) => page.having(`t3h-card-${state}`).length);
  };
  const done = { latestRun: { status: "completed", completedAt: before(1) }, lastVisitedAt: before(2) };
  const failed = { latestRun: { status: "failed", completedAt: before(1) } };
  assert.deepEqual(color({}), []);
  assert.deepEqual(color(done), ["done"]);
  assert.deepEqual(color(failed), ["fail"]);
  assert.deepEqual(color(failed, done), ["done"]);
  assert.deepEqual(color(done, running), ["run"]);
  assert.deepEqual(color(running, { hasPendingApprovals: true }), ["ask"]);
});

test("pinned projects come first, then working ones, then the latest, and a pinned one always has a card", () => {
  const projects = [project("quiet"), project("new"), project("works"), project("pinned", null, { pinnedAt: before(1) }), project("old")];
  const threads = [
    thread({ id: "1", projectId: "old", createdAt: before(90) }),
    thread({ id: "2", projectId: "new", createdAt: before(1) }),
    thread({ id: "3", projectId: "works", createdAt: before(50), ...running }),
  ];
  const { cards, tiles } = renderHome({ projects, threads });
  assert.deepEqual(cards.map((card) => /(quiet|new|works|pinned|old)/.exec(card)[1]), ["pinned", "works", "new", "old"]);
  assert.equal(tiles.length, 1);
});

test("cards and their rows stay where they are while Home is open", () => {
  const refs = [];
  const projects = [project("a"), project("b"), project("c")];
  const of = (projectId, id, hours, overrides = {}) => thread({ id, title: id, projectId, createdAt: before(hours), ...overrides });
  const show = (threads, options = {}) => {
    const page = renderHome({ projects, threads, refs, ...options });
    return [page.cards.map((card) => card.split("\n")[1]), page.having("t3h-row").map((row) => row.split("\n")[0])];
  };
  assert.deepEqual(show([of("a", "a1", 1), of("a", "a2", 2), of("b", "b1", 3)]), [["a", "b"], ["a1", "a2", "b1"]]);
  assert.deepEqual(show([of("a", "a1", 1), of("a", "a2", 2, running), of("b", "b1", 3, running)]), [["a", "b"], ["a1", "a2", "b1"]], "agents start");
  const long = 24 * 20;
  const old = [1, 2, 3, 4].map((number) => of("a", `x${number}`, number)).concat(of("a", "y1", long), of("a", "y2", long + 1));
  const oldRefs = [];
  const order = show(old, { refs: oldRefs })[1];
  assert.deepEqual(order, ["x1", "x2", "x3", "x4", "y1"]);
  assert.deepEqual(show([...old.slice(0, 5), of("a", "y2", long + 1, { hasPendingApprovals: true })], { refs: oldRefs })[1], order, "an old thread wakes");
  assert.deepEqual(show([of("a", "a1", 1), of("a", "a2", 2), of("a", "a3", 0.1), of("b", "b1", 3), of("c", "c1", 0)]), [["a", "b", "c"], ["a3", "a1", "a2", "b1", "c1"]], "a new card is last, and a new thread first");
  assert.deepEqual(show([of("b", "b1", 3), of("c", "c1", 0)]), [["b", "c"], ["b1", "c1"]]);
  assert.deepEqual(show([of("b", "b1", 3), of("c", "c1", 0)], { refs: [] }), [["c", "b"], ["c1", "b1"]], "the next visit orders them again");
  const partly = [];
  show([of("b", "b1", 1), of("c", "c1", 2)], { bootstrapped: false, refs: partly });
  assert.deepEqual(show([of("b", "b1", 1), of("c", "c1", 2, running)], { refs: partly })[0], ["c", "b"], "the order is kept from when T3 Code loaded everything");
});

test("a pull request is on the row of the thread it is linked to, and otherwise has its own row", () => {
  const link = (number, overrides = {}) => ({ host: "github.com", repository: "O/App", number, linkedAt: before(9), snapshot: { state: "open" }, ...overrides });
  const pulls = [pullFact(1), pullFact(2, { stage: "open", tone: "warn", note: "conflicts" }), pullFact(3, { update: true })];
  const threads = [thread({ pullRequests: [link(1), link(7), link(8, { linkedAt: before(1) }), link(9, { snapshot: { state: "merged" } }), link(2, { repository: "o/other" })] })];
  const projects = [project("app", "o/app")];
  const page = renderHome({ projects, threads, github: answered({ "o/app": facts({ pulls, openPulls: 3, readAt: Date.parse(before(5)) }) }) });
  const rows = page.having("t3h-row");
  assert.match(rows[0], /^A thread\n2h\n#1 ready to merge\n#8 open$/);
  assert.match(rows[1], /^Pull 2\n1m\n#2 conflicts$/);
  assert.equal(rows.length, 2, "dependency updates have no row");
  assert.ok(page.links.some((item) => item.name.trim() === "#1 ready to merge" && item.href === "https://github.com/o/app/pull/1"));
  const left = [thread({ createdAt: before(24 * 20), pullRequests: [link(1)] })];
  const apart = renderHome({ projects, threads: left, github: answered({ "o/app": facts({ pulls: [pullFact(1)], openPulls: 1 }) }) }).having("t3h-row");
  assert.match(apart[0], /^Pull 1/, "a thread left long ago does not hide its pull request");
  assert.match(renderHome({ projects, threads }).having("t3h-row")[0], /#1 open\n#7 open\n#8 open$/, "T3 Code's links alone, until GitHub is read");
});

test("rows past the fifth are behind a button, and threads left long ago come last", () => {
  const threads = Array.from({ length: 8 }, (_, index) => thread({ id: `t${index}`, title: `Thread ${index}`, createdAt: before(index === 0 ? 24 * 20 : index) }));
  const closed = renderHome({ projects: [project("app")], threads });
  assert.deepEqual(closed.having("t3h-row").map((row) => row.split("\n")[0]), [1, 2, 3, 4, 5].map((number) => `Thread ${number}`));
  assert.ok(closed.buttons.some((button) => button.label === "3 more in app"));
  const open = renderHome({ projects: [project("app")], threads, opened: ["local:app"] });
  assert.equal(open.having("t3h-row").length, 8);
  assert.deepEqual(open.having("t3h-old").map((row) => row.split("\n")[0]), ["Thread 0"]);
});

test("a card counts issues, pull requests, and alerts, and leaves out what GitHub did not give", () => {
  const counts = (overrides) => renderHome({
    projects: [project("app", "o/app")], threads: [thread()], github: answered({ "o/app": facts(overrides) }),
  }).links.filter((item) => item.label).map((item) => [item.label, item.name.trim(), item.href.slice(24)]);
  const alerts = (total, critical, high, medium = 0, low = 0) => ({ total, critical, high, medium, low, sources: ["Dependabot"] });
  assert.deepEqual(counts({ issues: 2, openPulls: 3, pulls: [pullFact(1), pullFact(2, { update: true })], alerts: alerts(45, 4, 11, 22, 8) }), [
    ["2 issues", "2", "/issues"],
    ["3 pull requests: 3, 1 update", "3", "/pulls"],
    ["45 security alerts in Dependabot: 45, 4 critical, 11 high, 22 medium, 8 low", "4\n11\n22\n8", "/security"],
  ]);
  assert.deepEqual(counts({ openPulls: 2, pulls: [pullFact(1, { update: true }), pullFact(2, { update: true })], alerts: alerts(1, 0, 1) }).map((item) => item[0]), ["0 issues", "2 pull requests: 2 updates", "1 security alert in Dependabot: 1, 1 high"]);
  assert.deepEqual(counts({ alerts: alerts(0, 0, 0) }).map((item) => item[0]), ["0 issues", "0 pull requests", "0 security alerts in Dependabot"]);
  assert.deepEqual(counts({ alerts: alerts(5, 0, 0, 2) })[2].slice(0, 2), ["5 security alerts in Dependabot: 5, 2 medium, 3 without a severity", "2\n3"], "secrets have no severity");
  const parts = renderHome({ projects: [project("app", "o/app")], threads: [thread()], github: answered({ "o/app": facts({ alerts: alerts(12, 1, 0, 0, 11) }) }) }).having("t3h-severity");
  assert.deepEqual(parts, ["1", "11"]);
  assert.deepEqual(counts({ issues: null, openPulls: null }), []);
  assert.deepEqual(counts({ openPulls: 40, cut: true, pulls: [pullFact(1, { update: true })] })[1][0], "40 pull requests", "a part of the list does not count the updates");
});

test("a count with a list opens it on hover, and the others keep their plain tooltip", () => {
  const detail = { title: "Issues", summary: "2 open", sections: [] };
  const page = renderHome({
    projects: [project("app", "o/app")], threads: [thread()],
    github: answered({ "o/app": facts({ issues: 2, openPulls: 0, details: { issue: detail } }) }),
  });
  const [issues, pulls] = page.links.filter((item) => item.label);
  assert.deepEqual([issues.props["aria-haspopup"], issues.props.title, typeof issues.props.onPointerEnter], ["dialog", undefined, "function"]);
  assert.deepEqual([pulls.props["aria-haspopup"], pulls.props.title], [undefined, "0 pull requests"]);
  assert.equal(page.having("t3h-tip")[0], "", "the popover is closed until a count is hovered");
});

test("a part of T3 Code that is not in its main script is taken from the route's other scripts, and the main script wins", () => {
  const drawn = [];
  const icon = (name) => function ProjectIcon({ project }) {
    "projectIcon?.kind===`monogram` projectIcon?.kind===`emoji`";
    drawn.push([name, project.id]);
    return null;
  };
  const projects = [project("app", "o/app")];
  const threads = [thread()];
  const later = { ProjectIcon: icon("later") };
  renderHome({ projects, threads, others: [{}, later, { again: later.ProjectIcon }] });
  assert.ok(drawn.length > 0 && drawn.every(([name]) => name === "later"), JSON.stringify(drawn));
  drawn.length = 0;
  renderHome({ projects, threads, main: { ProjectIcon: icon("main") }, others: [later] });
  assert.ok(drawn.length > 0 && drawn.every(([name]) => name === "main"), JSON.stringify(drawn));
  const page = renderHome({ projects, threads, others: [{ a: icon("a"), b: icon("b") }] });
  assert.ok(page.having("t3h-letters").length > 0, "two candidates in one script are not guessed between");
});

test("T3 Code 0.1.16's project icon, which leaves the icon kinds to a helper of its own, is found by how it reads its props", () => {
  const drawn = [];
  const shared = {
    ProjectIcon(e) {
      "let n=Iq(e.project,e.className);if(e.defer)return 0";
      drawn.push(e.project.id);
      return null;
    },
  };
  renderHome({ projects: [project("app", "o/app")], threads: [thread()], others: [shared] });
  assert.ok(drawn.length > 0 && drawn.every((id) => id === "app"), JSON.stringify(drawn));
});

test("T3 Code 0.1.17's project icon, which passes only the project's icon to that helper, is found too", () => {
  const drawn = [];
  const shared = {
    ProjectIcon(e) {
      "let n=ZG(e.project.projectIcon,e.className);if(e.defer)return 0";
      drawn.push(e.project.id);
      return null;
    },
  };
  renderHome({ projects: [project("app", "o/app")], threads: [thread()], others: [shared] });
  assert.ok(drawn.length > 0 && drawn.every((id) => id === "app"), JSON.stringify(drawn));
});

test("until T3 Code's side panel is found, a pull request goes to T3 Code's own link handler, and a modified click to GitHub", () => {
  const opened = [];
  const main = {
    useOpenPullRequestLink() {
      "instanceof HTMLAnchorElement stopPropagation threadRef:";
      return (event, url) => opened.push(url);
    },
  };
  const page = renderHome({
    projects: [project("app", "o/app")], threads: [thread()], main,
    github: answered({ "o/app": facts({ pulls: [pullFact(4)], openPulls: 1 }) }),
  });
  const row = page.links.find((item) => item.href === "https://github.com/o/app/pull/4");
  const click = (overrides) => ({ button: 0, preventDefault() {}, ...overrides });
  row.props.onClick(click({}));
  assert.deepEqual(opened, ["https://github.com/o/app/pull/4"]);
  for (const modified of [{ ctrlKey: true }, { metaKey: true }, { button: 1 }]) row.props.onClick(click(modified));
  assert.equal(opened.length, 1, "the browser opens GitHub");
});

test("a right click on a thread is handed to T3 Code's thread menu, and a pull request keeps the browser's own", () => {
  const asked = [];
  const main = {
    useThreadActionsMenu(options) {
      "openMenu: readMenu:";
      asked.push(options);
      return { openMenu() {} };
    },
  };
  const projects = [project("app", "o/app", { workspaceRoot: "C:/app" })];
  const threads = [thread({ pullRequests: [{ host: "github.com", repository: "o/app", number: 4, linkedAt: before(9), snapshot: { state: "open" } }] })];
  const github = answered({ "o/app": facts({ pulls: [pullFact(4), pullFact(5)], openPulls: 2 }) });
  const page = renderHome({ projects, threads, main, github });
  const [threadRow, pullRow] = page.items;
  assert.match(threadRow.name.trim(), /^A thread/);
  assert.equal(pullRow.props.onContextMenu, undefined);
  const prevented = [];
  const click = (inside) => ({ target: { closest: (selector) => (selector === "a" && inside ? {} : null) }, clientX: 10, clientY: 20, preventDefault: () => prevented.push(inside) });
  threadRow.props.onContextMenu(click(false));
  threadRow.props.onContextMenu(click(true));
  assert.deepEqual(prevented, [false], "a pull request link on the thread's row keeps the browser's menu");
  assert.deepEqual(asked, [{ threadRef: null, projectCwd: undefined, canShareWithGuest: false }], "the menu is T3 Code's, asked once for the page");
  assert.equal(renderHome({ projects, threads }).items[0].props.onContextMenu, undefined, "without T3 Code's menu the row keeps the browser's");
});

test("a project's name keeps the browser's menu until T3 Code's project menu parts are found", () => {
  const main = { useSidebarProjectGroups() { "sidebarProjectGroupingMode sidebarProjectSortOrder"; return []; } };
  const page = renderHome({ projects: [project("app", "o/app"), project("idle")], threads: [thread()], main });
  const named = page.buttons.filter((button) => /\bt3h-(name|tile)\b/.test(button.props.className));
  assert.equal(named.length, 2);
  for (const button of named) assert.equal(button.props.onContextMenu, undefined);
});

test("a project has no open work only when its pull requests were read, and otherwise says why not", () => {
  const projects = ["read", "cut", "waiting", "failed"].map((id) => project(id, `o/${id}`)).concat(project("local"));
  const github = answered({ "o/read": facts(), "o/cut": facts({ cut: true }), "o/waiting": { status: "waiting" }, "o/failed": { status: "unavailable" } });
  const { shown } = renderHome({ projects, github });
  const [known, unknown] = shown.split("GitHub is not read");
  assert.match(known, /No open work\n2 projects/);
  assert.match(known, /read[\s\S]*local/);
  assert.match(unknown, /cut[\s\S]*waiting\nFetching from GitHub…[\s\S]*failed\nGitHub is not available/);
  const update = answered({ "o/read": facts({ pulls: [pullFact(1, { update: true })], openPulls: 1 }) });
  assert.equal(renderHome({ projects: [project("read", "o/read")], github: update }).tiles.length, 1, "updates alone are not open work");
});

test("the version is a tag at the end of the line of counts, with the commits since it", () => {
  const page = (overrides, options = {}) => renderHome({ projects: [project("app", "o/app")], threads: [thread()], github: answered({ "o/app": facts(overrides) }), ...options });
  const card = (overrides) => page(overrides).cards[0];
  const at = Date.now() - 3 * HOUR;
  assert.deepEqual(page({ release: { tag: "v1", at, ahead: 0 } }).having("t3h-counts"), ["0\n0\nv1"]);
  const ahead = page({ release: { tag: "v1.2", at, ahead: 3 } });
  assert.match(ahead.cards[0], /\nv1.2\n\+3$/);
  assert.deepEqual(page({ issues: null, openPulls: null, release: { tag: "v1", at, ahead: 0 } }).having("t3h-counts"), ["v1"], "the tag alone still has its line");
  assert.deepEqual(ahead.links.filter((item) => item.label?.startsWith("Version")).map(({ label, href }) => [label, href]), [
    ["Version v1.2, 3 commits since", "https://github.com/o/app/compare/v1.2...HEAD"],
  ]);
  assert.equal(page({ release: { tag: "v1", at, ahead: 0 } }).links.find((item) => item.label?.startsWith("Version")).label, "Version v1, released 3h ago");
  assert.match(page({ release: { tag: "v1", at, ahead: 0 } }, { search: { project: "o/app" } }).having("t3h-counts")[0], /\nv1$/, "and on the project's page");
  const tile = renderHome({ projects: [project("app", "o/app")], github: answered({ "o/app": facts({ release: { tag: "v1", at, ahead: 2 } }) }) });
  assert.match(tile.tiles[0], /^AP\napp\nv1\n\+2$/);
  assert.equal(tile.links.length, 0, "a tile is one button, so its tag is no link");
  assert.match(card({ release: { tag: "v1", at, ahead: null } }), /Read in part/);
  assert.doesNotMatch(card({ release: null }), /v1/);
  assert.match(card({ failedField: true }), /Read in part/);
  assert.match(card({ mainFails: true }), /The default branch fails its checks/);
});

test("a project's name opens T3 Code's project menu when each of its parts is in one of the route's scripts", () => {
  const groups = { useSidebarProjectGroups() { "sidebarProjectGroupingMode sidebarProjectSortOrder"; return []; } };
  const main = {
    ...groups,
    readLocalApi() { "Local API not found"; },
    useProjectPin() { "canPinProjectGroup: setProjectGroupPinned:"; return {}; },
  };
  const copying = () => ({ useCopyToClipboard() { "copyToClipboard: isCopied:"; return {}; } });
  const named = (others) =>
    renderHome({ projects: [project("app", "o/app"), project("idle")], threads: [thread()], main, others }).buttons.filter((button) => /\bt3h-(name|tile)\b/.test(button.props.className));
  for (const others of [[copying()], [copying(), copying()]]) {
    const buttons = named(others);
    assert.equal(buttons.length, 2);
    for (const button of buttons) assert.equal(typeof button.props.onContextMenu, "function");
  }
  for (const button of named([])) assert.equal(button.props.onContextMenu, undefined);
});

test("a new thread starts on the computer that T3 Code 0.1.18 picks for the project", () => {
  const page = renderHome({
    projects: [project("app", "o/app")], threads: [thread()],
    readyMachine: (reference) => ({ ...reference, environmentId: "ready" }),
  });
  page.buttons.find((button) => /^New thread in/.test(button.label)).click();
  assert.deepEqual(page.calls.at(-1), ["new", { environmentId: "ready", projectId: "app" }]);
});

test("projects of one repository are one card, whose new thread starts in the project used last", () => {
  const projects = [project("here", "o/app"), project("there", "O/App", { environmentId: "remote" })];
  const threads = [thread({ projectId: "here", createdAt: before(5) }), thread({ id: "t2", environmentId: "remote", projectId: "there", createdAt: before(1) })];
  const start = (connected) => {
    const page = renderHome({ projects, threads, connected });
    assert.equal(page.cards.length, 1);
    assert.equal(page.having("t3h-row").length, 2);
    page.buttons.find((button) => /^New thread in/.test(button.label)).click();
    return page.calls.at(-1);
  };
  assert.deepEqual(start(["local", "remote"]), ["new", { environmentId: "remote", projectId: "there" }]);
  assert.deepEqual(start(["local"]), ["new", { environmentId: "local", projectId: "here" }], "a connected computer comes first");
});

test("a project's page shows every row with the dependency updates, and Home leaves it", () => {
  const threads = Array.from({ length: 8 }, (_, index) => thread({ id: `t${index}`, title: `Thread ${index}` }));
  const github = answered({ "o/app": facts({ pulls: [pullFact(3, { update: true })], openPulls: 1 }) });
  const page = renderHome({ projects: [project("app", "o/app")], threads, github, search: { project: "o/app" } });
  assert.equal(page.having("t3h-row").length, 9);
  assert.match(page.shown, /Dependency updates\nPull 3/);
  page.buttons.find((button) => /Home/.test(button.name)).click();
  assert.deepEqual(page.calls.at(-1), ["go", { to: "/" }]);
  assert.match(renderHome({ projects: [project("app")], search: { project: "o/gone" } }).shown, /No open work/);
});

test("the first answers wait for each other, unless some came from the cache", () => {
  const projects = [project("a", "o/a"), project("b", "o/b")];
  const show = (repositories) => renderHome({ projects, github: answered(repositories) }).shown;
  assert.match(show({ "o/a": facts(), "o/b": { status: "waiting" } }), /No open work\n1 project/);
  assert.match(show({ "o/a": { status: "unavailable" }, "o/b": { status: "waiting" } }), /Fetching from GitHub…[\s\S]*Fetching from GitHub…/);
});

test("a project's page says that nothing is in the middle only when its pull requests were read", () => {
  const page = (repositories) => renderHome({ projects: [project("app", "o/app")], github: answered(repositories), search: { project: "o/app" } }).shown;
  assert.match(page({ "o/app": facts() }), /Nothing is in the middle/);
  for (const [unread, reason] of [[{ status: "waiting" }, /Fetching from GitHub…/], [{ status: "unavailable" }, /GitHub is not available/], [facts({ cut: true }), /Read in part/]]) {
    assert.doesNotMatch(page({ "o/app": unread }), /Nothing is in the middle/);
    assert.match(page({ "o/app": unread }), reason);
  }
});

test("Home says how many workflow runs need you, run, and finished, and opens T3 Code's Workflows page", () => {
  const projects = [project("app")];
  const counts = (running, needsYou, finished = 0) => ({ running, needsYou, finished });
  const line = (workflows) => renderHome({ projects, workflows }).having("t3h-workflows")[0] ?? null;
  assert.equal(line(null), null);
  assert.equal(line(counts(0, 0)), null);
  assert.equal(line(counts(2, 1, 1)), "Workflows\n1 needs you\n2 running\n1 finished");
  assert.equal(line(counts(1, 0)), "Workflows\n1 running");
  assert.equal(line(counts(0, 3)), "Workflows\n3 need you");
  assert.equal(line(counts(0, 0, 2)), "Workflows\n2 finished");
  const { buttons, calls } = renderHome({ projects, workflows: counts(1, 0) });
  buttons.find((button) => button.name.startsWith("Workflows")).click();
  assert.deepEqual(calls, [["go", { to: "/workflows" }]]);
  assert.equal(renderHome({ projects, workflows: counts(1, 1), search: { project: "local:app" } }).having("t3h-workflows").length, 0);
});

test("the deployments of every project are beside the cards, the most urgent first, and absent without any", () => {
  const environment = (name, state, tone, hours) => ({ name, state, tone, time: Date.now() - hours * HOUR, link: `deployments/activity_log?environments_filter=${name}` });
  const previews = Array.from({ length: 6 }, (_, index) => environment(`preview-${index}`, "Active", "success", index + 3));
  const page = (opened = []) => renderHome({
    projects: [project("app", "o/app"), project("site", "o/site"), project("quiet", "o/quiet")],
    threads: [thread()],
    opened,
    github: answered({
      "o/app": facts({ deployments: [environment("Production", "Active", "success", 1), environment("Staging", "Failed", "critical", 5)] }),
      "o/site": facts({ deployments: [...previews, environment("Production", "In progress", "info", 2)] }),
      "o/quiet": facts({ deployments: [] }),
    }),
  });
  const shown = page();
  const [sidebar] = shown.having("t3h-deploys");
  assert.equal(sidebar.split("\n").slice(0, 18).join(" | "),
    "Deployments | 9 environments | AP | app | Staging | Failed | 5h | Production | Active | 1h | SI | site | Production | In progress | 2h | preview-0 | Active | 3h");
  assert.doesNotMatch(sidebar, /quiet|preview-3/);
  assert.match(sidebar, /3 more$/);
  const staging = shown.links.find((link) => link.label === "Staging: Failed, 5h ago");
  assert.deepEqual([staging.href, staging.props["aria-haspopup"]], ["https://github.com/o/app/deployments/activity_log?environments_filter=Staging", "dialog"]);
  assert.equal(page(["o/site"]).having("t3h-deploys")[0].split("\n").slice(-4).join(" | "), "preview-5 | Active | 8h | Show less");
  assert.equal(renderHome({ projects: [project("app", "o/app")], threads: [thread()], github: answered({ "o/app": facts() }) }).having("t3h-deploys").length, 0);
  const opener = shown.buttons.find((button) => button.props.className === "t3h-deploy-project" && button.name.includes("site"));
  opener.click();
  assert.deepEqual(shown.calls.at(-1), ["go", { to: "/", search: { project: "o/site" } }], "the project's name opens its page");
});

test("the page's styles stay inside the page", () => {
  for (const line of HOME_CSS.split("\n").filter((item) => /^\S.*\{/.test(item) && !item.startsWith("@"))) {
    assert.match(line, /\.t3h/, line);
  }
  assert.doesNotMatch(homeView.toString(), /innerHTML|dangerouslySetInnerHTML/);
});

test("a hidden project has no card on Home, and is not listed among the projects without open work", () => {
  const projects = [project("app", "o/app"), project("quiet", "o/quiet"), project("site", "o/site")];
  const threads = [thread({ ...running }), thread({ id: "t2", projectId: "site", title: "Site work", ...running })];
  const all = renderHome({ projects, threads });
  assert.match(all.shown, /A thread/);
  assert.match(all.shown, /quiet/);
  const hidden = renderHome({ projects, threads, hiddenProjects: ["app", "quiet"] });
  assert.doesNotMatch(hidden.shown, /A thread/);
  assert.doesNotMatch(hidden.shown, /quiet/);
  assert.match(hidden.shown, /Site work/);
  assert.notEqual(renderHome({ projects, threads, hiddenProjects: ["app", "quiet", "site"] }).shown, "T3 Code's own page");
});
