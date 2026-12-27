"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { installedServerAsar, readInstalledChunks } = require("./installed-t3");
const { URL_PATTERN, GROUP_LOOK_CLASS, GROUPS_MARKER, patchSidebarChunk, createWorkingShelfService } = require("../src/working-shelf");
const { ROUTE_URL_PATTERN, patchHomeRoute } = require("../src/home-route");
const { MENU_URL_PATTERNS } = require("../src/page-menu");
const { CARDS_MARKER, CARDS_URL_PATTERNS, ROW_EDITOR_MARKER, SELECTION_URL_PATTERN, patchBoringCardRows, patchCardAlignment, patchGrowingTopTitles, patchSelectionActions, patchSidebarPopups } = require("../src/sidebar-popups");
const { GROUPS_URL_PATTERN, patchHiddenProjectGroups, patchHiddenProjects } = require("../src/hidden-projects");
const { ISSUE_ROW_MARKER, ISSUE_ROWS_URL_PATTERN, ROW_GLOBAL, patchCardRows, patchIssueRows } = require("../src/pull-request-rows");

// A small stand-in for T3 Code's sidebar code, with every site the patch
// changes written the way T3 Code 0.0.3 minifies it, and runnable, so a
// patch that breaks a name fails here and not only in the app.
//
// T3 Code's row component for rows that are not cards, cut down to the
// project icon and the row's class, with its cache t kept across renders.
const ROW_FLAGS = "if(C!==`card`){let r=C===`folder-multiline`,a=C===`folder`||r,";
const ROW_ICON =
  "t[195]!==a||t[196]!==e.isActive||t[197]!==e.project||t[198]!==w?(d=a?null:(0,Z.jsx)(`span`,{className:Y(`flex shrink-0 items-center transition-opacity`," +
  "(!e.isActive||w===`unsettle`)&&`opacity-40 grayscale`),children:e.project?(0,Z.jsx)(Lw,{project:e.project,className:`size-4`}):null})," +
  "t[195]=a,t[196]=e.isActive,t[197]=e.project,t[198]=w,t[199]=d):d=t[199];";
const ROW_INDENT =
  '"data-sidebar-parent":e.navigationParent,"data-testid":a?`sidebar-row-folder`:`sidebar-row-slim`,' +
  "className:Y(Ft,r?`flex flex-col justify-center px-2.5 py-1.5`:`flex h-9 items-center gap-2.5 px-2.5`,a&&`ps-9`)";
const ROW_COMPONENT =
  "function rowLook(t,C,e,w){const Z={jsx:(c,p)=>p},Lw=0,Ft=`row`,Y=(...v)=>v.filter(Boolean).join(` `);" +
  `${ROW_FLAGS}d;${ROW_ICON}return{icon:d,row:{${ROW_INDENT}}}}return null}`;

const FIXTURE = [
  ROW_COMPONENT,
  "let SETTINGS={sidebarWorkingShelfEnabled:true};",
  "function setWorking(v){SETTINGS={sidebarWorkingShelfEnabled:v}}",
  "function DK(e){return e.sidebarWorkingShelfEnabled}",
  "function dp(e){return e(SETTINGS)}",
  "function wK(e){return e.threads}",
  "function hK(e,t){return t===null?[]:e.filter(n=>n===t)}",
  "function gK(e){let t=0,{threads:s,routeRowThreadKey:l,folderGroups:u,keepEmptyFolders:d}=e,f=dp(DK)&&u===null,p=1;",
  "let{pinnedThreads:k,activeThreads:A,workingThreads:j,snoozedThreads:M,settledThreads:N}=e.lists,b=e.expanded,",
  "ee=M,V=N,H=b?j:hK(j,l),U=u===null?null:u.map(g=>({group:g,collapsed:!1,threads:g.threads,hiddenThreads:[]}))," +
    "W=[...k,...U===null?A:U.flatMap(wK),...H,...ee,...V],te=0;" +
    "return{...e,threads:s,workingShelfEnabled:f,projectFolders:U,orderedThreadKeys:W.map(x=>x)}}",
  "function GK(Un,r,Dn,On,Y){let t=[],Gi=Un!==null&&Un.length>0,Ki;bb0:{let e=0;if(!Gi&&e){Ki=[];break bb0}let p={kind:`marker`,marker:`settled-placeholder`},z=[...r,p];Ki=z}let qi=Ki,Ji;" +
    "t[0]===qi?Ji=t[1]:(Ji=qi.map(e=>e.kind===`thread`?e.key:e.marker),t[0]=qi,t[1]=Ji);",
  "const rendered=[];for(let i of qi)if(i.kind===`thread`){if(Un!==null&&i.section===`active`)continue;rendered.push(i.key)}",
  "const headers=[{marker:`working-header`,className:`mt-auto`},{marker:`snoozed-header`,className:Y(Dn.length===0&&`mt-auto`)},{marker:`settled-header`,className:Y(Dn.length+On.length===0&&`mt-auto`)}];",
  "const ce=!1,Z={jsx:(c,p)=>p.variant},xG=0,look=(e,t,n)=>{let r=1,a=n?ce?`folder-multiline`:`folder`:t===`active`||t===`pinned`||t===`working`?`card`:`slim`;return(0,Z.jsx)(xG,{thread:e,variant:a,navigationParent:n??(t===`working`||t===`snoozed`||t===`settled`?`shelf:${t}`:void 0)})};",
  "return{Ji,rendered,headers,Gi,look}}",
].join("\n");

const WORKING = { working: true, done: false };

function load(source) {
  const loaded = new Function(`${source}\nreturn { setWorking, gK, GK, rowLook };`)();
  const Y = (value) => value || undefined;
  return {
    setWorking: loaded.setWorking,
    gK: loaded.gK,
    rowsOf: (folders, list) => loaded.GK(folders, list, [], [], Y),
    render: (folders, list) => loaded.GK(folders, list, [], [], Y).rendered,
    headers: (folders, working, snoozed) => loaded.GK(folders, [], working, snoozed, Y).headers,
    look: (folders, section, inFolder, thread = {}) => loaded.GK(folders, [], [], [], Y).look(thread, section, inFolder),
    rowLook: loaded.rowLook,
  };
}

const rows = [
  { kind: "marker", marker: "pinned-header" },
  { kind: "thread", key: "p1", section: "pinned" },
  { kind: "marker", marker: "pinned-divider" },
  { kind: "marker", marker: "active-placeholder" },
  { kind: "thread", key: "a1", section: "active" },
  { kind: "marker", marker: "working-header" },
  { kind: "thread", key: "w1", section: "working" },
  { kind: "thread", key: "w2", section: "working" },
  { kind: "marker", marker: "settled-header" },
];
const hookInput = (folderGroups) => ({
  threads: [],
  routeRowThreadKey: null,
  folderGroups,
  expanded: true,
  lists: { pinnedThreads: ["p1"], activeThreads: ["a1"], workingThreads: ["w1", "w2"], snoozedThreads: ["s1"], settledThreads: ["d1"] },
});

test("the patch shows the Working section with project folders and keeps T3 Code's own setting", () => {
  const result = patchSidebarChunk(FIXTURE, WORKING);
  assert.equal(result.applied, true, result.problem);
  const original = load(FIXTURE);
  const patched = load(result.source);
  const folders = [{ threads: ["a1"] }];

  assert.equal(original.gK(hookInput(folders)).workingShelfEnabled, false);
  assert.equal(patched.gK(hookInput(folders)).workingShelfEnabled, true);
  assert.equal(patched.gK(hookInput(null)).workingShelfEnabled, true);
  patched.setWorking(false);
  assert.equal(patched.gK(hookInput(folders)).workingShelfEnabled, false, "T3 Code's own setting still turns it off");
  assert.equal(patched.gK(hookInput(null)).workingShelfEnabled, false);
});

test("the gate is found when T3 Code declares other names before it, as T3 Code 0.1.12 does", () => {
  const declaredFirst = FIXTURE.replace("=e,f=dp(DK)&&u===null,", "=e,o=l===d?null:l,f=dp(DK)&&u===null,");
  const result = patchSidebarChunk(declaredFirst, WORKING);
  assert.equal(result.applied, true, result.problem);
  const patched = load(result.source);
  assert.equal(patched.gK(hookInput([{ threads: ["a1"] }])).workingShelfEnabled, true);
  patched.setWorking(false);
  assert.equal(patched.gK(hookInput([{ threads: ["a1"] }])).workingShelfEnabled, false);
});

test("with project folders, Working comes first in the keyboard order; without, the order is T3 Code's", () => {
  const { source } = patchSidebarChunk(FIXTURE, WORKING);
  const original = load(FIXTURE);
  const patched = load(source);
  const folders = [{ threads: ["a1"] }];
  assert.deepEqual(patched.gK(hookInput(folders)).orderedThreadKeys, ["w1", "w2", "p1", "a1", "s1", "d1"]);
  assert.deepEqual(patched.gK(hookInput(null)).orderedThreadKeys, original.gK(hookInput(null)).orderedThreadKeys);
  assert.deepEqual(patched.gK(hookInput(null)).orderedThreadKeys, ["p1", "a1", "w1", "w2", "s1", "d1"]);
});

test("with project folders, the Working header and rows move above Pinned; without, nothing moves", () => {
  const { source } = patchSidebarChunk(FIXTURE, WORKING);
  const original = load(FIXTURE);
  const patched = load(source);
  assert.deepEqual(patched.rowsOf([], rows).Ji, [
    "working-header", "w1", "w2", "pinned-header", "p1", "pinned-divider", "active-placeholder", "a1", "settled-header", "settled-placeholder",
  ]);
  assert.deepEqual(patched.rowsOf(null, rows).Ji, original.rowsOf(null, rows).Ji);
  const noWorking = rows.filter((row) => row.section !== "working" && row.marker !== "working-header");
  assert.deepEqual(patched.rowsOf([], noWorking).Ji, original.rowsOf([], noWorking).Ji);
  // The rows rendered in folders skip active threads as before.
  assert.deepEqual(patched.render([], rows), ["w1", "w2", "p1"]);
  assert.deepEqual(patched.render(null, rows), original.render(null, rows));
});

test("with project folders, Working has the group look and the first shelf at the bottom is Snoozed or Settled", () => {
  const { source } = patchSidebarChunk(FIXTURE, WORKING);
  const original = load(FIXTURE);
  const patched = load(source);
  const classes = (fn, folders, working, snoozed) => fn(folders, working, snoozed).map((header) => header.className);
  assert.deepEqual(classes(patched.headers, [], [1], [1]), [GROUP_LOOK_CLASS, "mt-auto", undefined]);
  assert.deepEqual(classes(patched.headers, [], [1], []), [GROUP_LOOK_CLASS, "mt-auto", "mt-auto"]);
  for (const [working, snoozed] of [[[1], [1]], [[], [1]], [[], []], [[1], []]]) {
    assert.deepEqual(classes(patched.headers, null, working, snoozed), classes(original.headers, null, working, snoozed));
  }
});

test("with project folders, Working rows look like folder rows; without, rows look as T3 Code has them", () => {
  const { source } = patchSidebarChunk(FIXTURE, WORKING);
  const original = load(FIXTURE);
  const patched = load(source);
  assert.equal(original.look([], "working", false), "card");
  assert.equal(patched.look([], "working", false), "folder");
  for (const folders of [[], null]) {
    for (const section of ["active", "pinned", "working", "snoozed", "settled"]) {
      for (const inFolder of [true, false]) {
        if (folders !== null && section === "working" && !inFolder) continue;
        assert.equal(patched.look(folders, section, inFolder), original.look(folders, section, inFolder), `${section} ${inFolder}`);
      }
    }
  }
});

test("a Working folder row shows its project icon in the place of the indent; other rows look as T3 Code has them", () => {
  const { source } = patchSidebarChunk(FIXTURE, WORKING);
  const original = load(FIXTURE);
  const patched = load(source);
  const props = (navigationParent, isActive) => ({ navigationParent, isActive, project: "P" });
  for (const variant of ["folder", "folder-multiline"]) {
    for (const isActive of [true, false]) {
      const row = patched.rowLook([], variant, props("shelf:working", isActive), "settle");
      assert.deepEqual(row.icon, { className: "flex shrink-0 items-center transition-opacity", children: { project: "P", className: "size-4" } });
      assert.doesNotMatch(row.row.className, /ps-9/);
      assert.equal(original.rowLook([], variant, props("shelf:working", isActive), "settle").icon, null);
    }
  }
  for (const variant of ["folder", "folder-multiline", "slim"]) {
    for (const parent of ["project:x", "shelf:snoozed", "shelf:settled", undefined]) {
      for (const isActive of [true, false]) {
        for (const action of ["settle", "unsettle", "unsnooze"]) {
          const args = [variant, props(parent, isActive), action];
          assert.deepEqual(patched.rowLook([], ...args), original.rowLook([], ...args), `${args.join(" ")}`);
        }
      }
    }
  }
  // T3 Code keeps a row when its thread moves between Working and its folder.
  const cache = [];
  assert.notEqual(patched.rowLook(cache, "folder", props("shelf:working", false), "settle").icon, null);
  assert.equal(patched.rowLook(cache, "folder", props("project:x", false), "settle").icon, null);
  assert.notEqual(patched.rowLook(cache, "folder", props("shelf:working", false), "settle").icon, null);
});

test("the patch changes nothing unless every site matches exactly once", () => {
  // Each site: the text in the fixture, a change that breaks it, and a second
  // copy that matches it again.
  const sites = [
    ["return e.sidebarWorkingShelfEnabled}", "return e.sidebarWorkingShelfOn}", "function DK2(e){return e.sidebarWorkingShelfEnabled}"],
    ["f=dp(DK)&&u===null,", "f=dp(DK)&&u==null,", "function g2(e){let{folderGroups:u}=e,f=dp(DK)&&u===null,p=1}"],
    ["pinnedThreads:k,", "pinnedThreadz:k,", ";let{pinnedThreads:z}=0;"],
    ["activeThreads:A,", "activeThreadz:A,", ";let{activeThreads:z}=0;"],
    ["workingThreads:j,", "workingThreadz:j,", ";let{workingThreads:z}=0;"],
    ["H=b?j:hK(j,l)", "H=b?j:hK(M,l)", ";H2=b?j:hK(j,l);"],
    ["U=u===null?null:", "U=u==null?null:", ";U=u===null?null:0;"],
    ["W=[...k,...U===null?A:U.flatMap(wK),...H,", "W=[...k,...U==null?A:U.flatMap(wK),...H,", ";W=[...k,...U===null?A:U.flatMap(wK),...H,0];"],
    ["Gi=Un!==null&&Un.length>0,Ki;", "Gi=Un!=null&&Un.length>0,Ki;", ";let Gx=Un!==null&&Un.length>0,Kx;bb1:{let e=0;if(!Gx&&e)break bb1}"],
    ["if(!Gi&&e)", "if(Gi&&e)", ";let Gx=Un!==null&&Un.length>0,Kx;bb1:{let e=0;if(!Gx&&e)break bb1}"],
    ["}let qi=Ki,Ji;", "}var qi=Ki,Ji;", "Ki=z}let qi=Ki,Ji;t[0]===qi?Ji=t[1]:(Ji=qi.map(0));"],
    ["if(Un!==null&&i.section===`active`)continue", "if(Un!=null&&i.section===`active`)continue", "if(Un!==null&&i.section===`active`)continue;"],
    ["marker:`working-header`,className:`mt-auto`", "marker:`working-header`,className:`mt-4`", "[{marker:`working-header`,className:`mt-auto`}];"],
    ["Y(Dn.length===0&&`mt-auto`)", "Y(Dn.length<1&&`mt-auto`)", "[{marker:`snoozed-header`,className:Y(Dn.length===0&&`mt-auto`)}];"],
    ["Y(Dn.length+On.length===0&&`mt-auto`)", "Y(Dn.length+On.length<1&&`mt-auto`)", "[{marker:`settled-header`,className:Y(Dn.length+On.length===0&&`mt-auto`)}];"],
    [
      "t===`active`||t===`pinned`||t===`working`?`card`:`slim`",
      "t===`active`||t===`pinned`?`card`:`slim`",
      ";const l2=(e,t,n)=>{let r=0,a=n?ce?`folder-multiline`:`folder`:t===`active`||t===`pinned`||t===`working`?`card`:`slim`;return(0,Z.jsx)(xG,{variant:a})};",
    ],
    [
      "navigationParent:n??(t===`working`",
      "navigationParent:n??(t===`busy`",
      ";const p2={navigationParent:n??(t===`working`?`shelf:${t}`:void 0)};",
    ],
    [ROW_FLAGS, ROW_FLAGS.replace("||r,", ","), `;function rl2(C){${ROW_FLAGS}d}}`],
    ["(d=a?null:", "(d=a?void 0:", `;function rl3(t,C,e,w){${ROW_FLAGS}d;${ROW_ICON}}}`],
    ["a&&`ps-9`)", "a&&`ps-8`)", `;function rl4(e,r,a){return{${ROW_INDENT}}}`],
  ];
  for (const [site, broken, copy] of sites) {
    assert.equal(FIXTURE.split(site).length, 2, `the fixture has ${site} once`);
    const missing = FIXTURE.replace(site, broken);
    const result = patchSidebarChunk(missing, WORKING);
    assert.equal(result.applied, false, `missing ${site}`);
    assert.equal(result.source, missing, `missing ${site} leaves the code byte for byte`);
    const doubled = `${FIXTURE}\n${copy}`;
    const twice = patchSidebarChunk(doubled, WORKING);
    assert.equal(twice.applied, false, `doubled ${site}`);
    assert.equal(twice.source, doubled, `doubled ${site} leaves the code byte for byte`);
  }
  // Names read at one place must be the ones used at the other: the gate
  // tests the folder groups, the keyboard order moves the Working rows, and
  // the sidebar's sites share one function.
  const variants = [
    FIXTURE.replace("f=dp(DK)&&u===null,", "f=dp(DK)&&d===null,"),
    FIXTURE.replace("W=[...k,...U===null?A:U.flatMap(wK),...H,", "W=[...k,...U===null?A:U.flatMap(wK),...ee,"),
    FIXTURE.replace("ee=M,V=N,H=b?j:hK(j,l),", "ee=M,V=N,H=b?j:hK(j,l),Z=[],").replace("U.flatMap(wK),...H,", "U.flatMap(wK),...Z,...H,"),
    FIXTURE.replace("const rendered=[];", "function inner(Un){}const rendered=[];"),
    FIXTURE.replace("let qi=Ki,Ji;", "let x=0,y;let qi=Ki,Ji;"),
    FIXTURE.replace("W=[...k,", "W=function(){},X=[...k,"),
    // The keyboard order is built elsewhere, so the moved list is not it.
    FIXTURE.replace("orderedThreadKeys:W.map(x=>x)", "orderedThreadKeys:k.concat(A,H)"),
    FIXTURE.replace(
      "return{...e,threads:s,workingShelfEnabled:f,projectFolders:U,orderedThreadKeys:W.map(x=>x)}",
      "let helper={orderedThreadKeys:W.map(x=>x)};return{...e,threads:s,workingShelfEnabled:f,projectFolders:U,orderedThreadKeys:k.concat(A,H)}",
    ),
    FIXTURE.replace(
      "return{...e,threads:s,workingShelfEnabled:f,projectFolders:U,orderedThreadKeys:W.map(x=>x)}",
      "let base={...e,threads:s,workingShelfEnabled:f,projectFolders:U,orderedThreadKeys:W.map(x=>x)};return{...base,orderedThreadKeys:k.concat(A,H)}",
    ),
    // The rows and folders are not declared together by let.
    FIXTURE.replace("let t=[],Gi=Un!==null&&Un.length>0,Ki;", "let t=[],Ki;t=0,Gi=Un!==null&&Un.length>0,Ki;"),
    // The look is not the one the row is rendered with.
    FIXTURE.replace("{thread:e,variant:a,", "{thread:e,variant:r,"),
    FIXTURE.replace("{thread:e,variant:a,", "{savedvariant:a,variant:r,"),
    FIXTURE.replace("`slim`;return(0,Z.jsx)", "`slim`;a=`card`;return(0,Z.jsx)"),
    // The Working parent is not the rendered row's.
    FIXTURE.replace("navigationParent:n??(t===`working`", "navigationParent:r??(t===`working`"),
    FIXTURE.replace("variant:a,navigationParent:", "variant:a},{navigationParent:"),
    FIXTURE.replace("variant:a,navigationParent:", "variant:a,savednavigationParent:"),
    // The Working parent belongs to another condition.
    FIXTURE.replace("t===`working`||t===`snoozed`||t===`settled`?`shelf:${t}`", "t===`working`||t===`snoozed`?void 0:t===`settled`?`shelf:${t}`"),
    FIXTURE.replace("`shelf:${t}`:void 0)})", "`shelf:${t}`:void 0)?.replace(`shelf`,`section`)})"),
    // The row's icon, flag, and indent are not one component's.
    FIXTURE.replace("(d=a?null:", "(d=r?null:"),
    FIXTURE.replace('"data-sidebar-parent":e.navigationParent', '"data-sidebar-parent":q.navigationParent'),
    FIXTURE.replace("return{icon:d,row:{", "return{icon:d,row:function(){},x:{"),
  ];
  for (const variant of variants) {
    assert.notEqual(variant, FIXTURE);
    const result = patchSidebarChunk(variant, WORKING);
    assert.equal(result.applied, false, result.problem);
    assert.equal(result.source, variant);
  }
});

test("a site that cannot see the project folders gets T3 Code's layout, not an error", () => {
  // The headers are built by an arrow function outside the sidebar component,
  // where the folders' name is missing, not yet set, or another value.
  const headers = "[{marker:`working-header`,className:`mt-auto`},{marker:`snoozed-header`,className:Y(Dn.length===0&&`mt-auto`)},{marker:`settled-header`,className:Y(Dn.length+On.length===0&&`mt-auto`)}]";
  const bodies = {
    missing: `(Dn,On,Y)=>${headers}`,
    "not yet set": `(Dn,On,Y)=>{const h=${headers};let Un=[];return h}`,
    "another value": `(Dn,On,Y)=>{let Un=[1,{a:1}];return ${headers}}`,
    "another null": `(Dn,On,Y)=>{let Un=[];Un=null;return ${headers}}`,
    "another empty list": `(Dn,On,Y)=>{let Un=[];return ${headers}}`,
  };
  for (const [name, body] of Object.entries(bodies)) {
    const variant = FIXTURE.replace(`const headers=${headers};`, "const headers=mk(Dn,On,Y);") + `\nconst mk=${body};`;
    assert.notEqual(variant, FIXTURE);
    const result = patchSidebarChunk(variant, WORKING);
    assert.equal(result.applied, true, `${name}: ${result.problem}`);
    const original = load(variant);
    const patched = load(result.source);
    for (const folders of [[], null]) {
      for (const [working, snoozed] of [[[1], [1]], [[], [1]], [[], []], [[1], []]]) {
        let expected;
        try {
          expected = original.headers(folders, working, snoozed);
        } catch (error) {
          expected = error.constructor.name;
        }
        let actual;
        try {
          actual = patched.headers(folders, working, snoozed);
        } catch (error) {
          actual = error.constructor.name;
        }
        assert.deepEqual(actual, expected, `${name}: the headers are T3 Code's own`);
      }
    }
    assert.deepEqual(patched.render([], rows), ["w1", "w2", "p1"], name);
  }
});

test("patched code is not patched again, and other scripts are left alone", () => {
  const once = patchSidebarChunk(FIXTURE, WORKING);
  const twice = patchSidebarChunk(once.source, WORKING);
  assert.equal(twice.applied, false);
  assert.equal(twice.source, once.source);
  assert.equal(patchSidebarChunk("console.log(1)", WORKING).source, "console.log(1)");
  assert.equal(patchSidebarChunk(undefined, WORKING).applied, false);
});

// The same sidebar code with the places the Done section changes, and stand-ins
// for what it takes from T3 Code: the visit times, the status, the saved state
// of a shelf, and React's refs and effects, which run when a render commits.
// The component is far after the hook, as in T3 Code.
function replaced(text, pairs) {
  for (const [from, to] of pairs) {
    assert.equal(text.split(from).length, 2, `the fixture has ${from} once`);
    text = text.replace(from, () => to);
  }
  return text;
}

const DONE_FIXTURE = [
  replaced(FIXTURE, [
    ["f=dp(DK)&&u===null,p=1;", "f=dp(DK)&&u===null,p=(0,Q.useSyncExternalStore)(),[b,x]=Ar(lK,!1,zo);"],
    ["=e.lists,b=e.expanded,", "=e.lists,"],
    ["function hK(e,t){return t===null?[]:e.filter(n=>n===t)}", "function hK(e,t){return t===null?[]:e.filter(n=>fK(n)===t)}"],
    ["U=u===null?null:u.map(g=>(", "U=u===null?null:Wee(u,A,d).map(g=>("],
    ["W=[...k,...U===null?A:U.flatMap(wK),...H,...ee,...V],te=0;", "W=[...k,...U===null?A:U.flatMap(wK),...H,...ee,...V],te=new Map;for(let[e,t]of[[k,`pinned`],[A,`active`],[j,`working`],[M,`snoozed`],[N,`settled`]])for(let n of e)te.set(fK(n),t);"],
    ["orderedThreadKeys:W.map(x=>x)}", "orderedThreadKeys:W.map(fK),sectionByThreadKey:te}"],
    ["function GK(Un,r,Dn,On,Y){let t=[],", `/*${" ".repeat(8000)}*/`+"function GK(input,r,Dn,On,Y,Vn,Hn){let{workingShelfEnabled:Sn,projectFolders:Un,toggleProjectFolder:Wn,orderedThreadKeys:Jn,sectionByThreadKey:$n}=gK({projectScopeKey:0,...input});let t=[],"],
    ["const headers=[{marker:`working-header`,className:`mt-auto`},", "const translate=(e,c)=>e+`|`+c.$context,n=[],el={jsx:(c,p)=>c(p)};for(let i of qi)if(i.kind===`thread`)n.push(i.section+`:`+i.key);else bb2248:switch(i.marker){case`working-header`:n.push((0,el.jsx)(eK,{marker:`working-header`,className:`mt-auto`,label:translate(`Working`,{$context:`sidebar section`}),count:Dn.length,toggle:{expanded:Vn,onToggle:Hn}},`working-shelf-header`));break bb2248;default:n.push(i.marker)}const headers=["],
    ["return{Ji,rendered,headers,Gi,look}}", "return{Ji,rendered,headers,Gi,look,n,Jn,$n}}"],
  ]),
  "let STORED={working:true},VISITS={},REF,EFFECTS=[];const lK=`working`;",
  "function Q(){}Q.useSyncExternalStore=()=>1;Q.useRef=v=>REF??={current:v};Q.useLayoutEffect=run=>{EFFECTS.push(run)};",
  "function zo(){}function Ar(key,fallback,schema){if(schema!==zo)throw Error(`schema`);return[STORED[key]??fallback,next=>{STORED[key]=next(STORED[key]??fallback)}]}",
  "function wv(select){return select({threadLastVisitedAtById:VISITS})}",
  "function zv(server,local){return local??server}",
  "function fK(e){return e.id??e}",
  "function Wee(groups,threads){return groups.map(g=>({...g,threads:threads.filter(e=>g.ids.includes(fK(e)))})).filter(g=>g.threads.length>0)}",
  "function Pee(e){return!!e.latestRun?.completedAt&&Date.parse(e.latestRun.completedAt)>Date.parse(e.lastVisitedAt)}",
  "function Kee(e){return e.status}",
  "function rowLabel(S,n,I){let L=wv(I),R=zv(S.lastVisitedAt,L),z;let _e=0,ve=Pee({...S,lastVisitedAt:R}),ye=Kee({...S,lastVisitedAt:R}),be=0,Te=ye===`preparing`||ye===`working`?{label:n(`Working`,{$context:`thread status`})}:ve?{label:n(`Done`,{$context:`thread status`})}:null;return Te}",
  "function eK(e){let t=(0,$.c)(17),n=e.marker===`working-header`?`working`:e.marker===`snoozed-header`?`snoozed`:`settled`;return{...e,shelf:n}}const $={c:()=>[]};",
].join("\n");
const DONE = { working: false, done: true };
const BOTH = { working: true, done: true };
const PINNED = { working: false, done: false, pinned: true };

// Renders the sidebar of threads in one project folder, as T3 Code does.
function doneSidebar(sections, source = DONE_FIXTURE) {
  const result = patchSidebarChunk(source, sections);
  assert.equal(result.applied, true, result.problem);
  const sidebar = new Function(
    `${result.source}\nreturn {GK,rowLook,visit(k,v){VISITS[k]=v},commit(){for(const run of EFFECTS.splice(0))run()},abandon(){EFFECTS=[]}};`,
  )();
  return {
    ...sidebar,
    draw(threads, { open = null, working = [], folders = true } = {}) {
      const ids = threads.map((item) => item.id);
      const lists = { pinnedThreads: ["p1"], activeThreads: threads, workingThreads: working, snoozedThreads: [], settledThreads: [] };
      const input = { threads: [], routeRowThreadKey: open, folderGroups: folders ? [{ ids }] : null, lists };
      const rowsOf = (list, section) => list.map((item) => ({ kind: "thread", key: item.id ?? item, section }));
      const list = [
        { kind: "marker", marker: "pinned-header" },
        ...rowsOf(["p1"], "pinned"),
        { kind: "marker", marker: "active-placeholder" },
        ...rowsOf(threads, "active"),
        ...(working.length ? [{ kind: "marker", marker: "working-header" }, ...rowsOf(working, "working")] : []),
      ];
      const drawn = sidebar.GK(input, list, working, [], (value) => value || undefined, true, () => {});
      return {
        keys: drawn.Jn,
        sections: Object.fromEntries(drawn.$n),
        rows: drawn.n.map((item) => (typeof item === "string" ? item : item.marker)),
        header: drawn.n.find((item) => item.marker === "done-header"),
        look: drawn.look,
      };
    },
    show(threads, options) {
      const drawn = this.draw(threads, options);
      sidebar.commit();
      return drawn;
    },
  };
}
const ended = (id, minute, more = {}) => ({
  id,
  status: "ready",
  latestRun: { status: "completed", completedAt: `2026-01-01T10:${minute}:00Z` },
  lastVisitedAt: "2026-01-01T09:00:00Z",
  ...more,
});
const READ = "2026-01-01T11:00:00Z";

test("Done threads leave their folder for the section, latest first, below Working and above Pinned", () => {
  const threads = [ended("a", "01"), ended("b", "05"), ended("c", "03", { lastVisitedAt: READ })];
  const done = doneSidebar(DONE).show(threads);
  assert.deepEqual(done.rows, ["done-header", "done:b", "done:a", "pinned-header", "pinned:p1", "active-placeholder", "active:c", "settled-placeholder"]);
  assert.deepEqual(done.keys, ["b", "a", "p1", "c"]);
  assert.deepEqual(done.sections, { p1: "pinned", a: "done", b: "done", c: "active" });
  assert.deepEqual([done.header.label, done.header.count, done.header.shelf, done.header.className], ["Done|thread status", 2, "done", GROUP_LOOK_CLASS]);

  const both = doneSidebar(BOTH).show(threads, { working: ["w"] });
  assert.deepEqual(both.rows.slice(0, 5), ["working-header", "working:w", "done-header", "done:b", "done:a"]);
  assert.deepEqual(both.keys, ["w", "b", "a", "p1", "c"]);
});

test("only a thread that T3 Code labels Done or Input is in the section", () => {
  const sidebar = doneSidebar(BOTH);
  for (const status of ["working", "preparing", "waiting", "approval", "request", "failed", "limited"]) {
    assert.equal(sidebar.show([ended("a", "01", { status })]).header, undefined, status);
  }
  const failed = ended("a", "01");
  failed.latestRun.status = "failed";
  assert.equal(sidebar.show([failed]).header, undefined, "a failed run that T3 Code reports as ready");
  assert.equal(sidebar.show([ended("a", "01", { lastVisitedAt: READ })]).header, undefined, "already read");
  assert.equal(sidebar.show([ended("a", "01", { latestRun: null })]).header, undefined, "never ran");
  sidebar.visit("a", READ);
  assert.equal(sidebar.show([ended("a", "01")]).header, undefined, "read in this window");
});

test("a thread that waits for input, or for the user to act outside it, is in the section until it is answered, above the Done ones", () => {
  const sidebar = doneSidebar(BOTH);
  const input = (id, more) => ended(id, "01", { status: "input", latestRun: { status: "waiting", completedAt: null }, ...more });
  const threads = [ended("a", "05"), input("i"), ended("b", "09"), input("j", { lastVisitedAt: READ }), input("x", { status: "action" }), ended("c", "03", { status: "approval" })];
  const shown = sidebar.show(threads);
  assert.deepEqual(shown.keys, ["i", "j", "x", "b", "a", "p1", "c"], "also when it was read");
  assert.equal(shown.header.count, 5);
  assert.equal(shown.sections.i, "done");
  assert.equal(shown.sections.x, "done");
  assert.deepEqual(sidebar.show(threads, { open: "i" }).keys, shown.keys, "opened");
  assert.equal(sidebar.show(threads, { open: "x" }).header.count, 5, "still counted while open");
  assert.deepEqual(sidebar.show(threads, { open: "a" }).keys, shown.keys, "left unanswered");
  assert.deepEqual(sidebar.show([input("k")], { open: "k" }).keys, ["k", "p1"], "asked while open");
  assert.equal(sidebar.show([input("k", { status: "working" })], { open: "k" }).header, undefined, "answered");
});

test("a thread opened from Done stays until it is left, and one that finishes while open does not enter", () => {
  const sidebar = doneSidebar(BOTH);
  const unread = [ended("a", "01"), ended("b", "02")];
  const aRead = [ended("a", "01", { lastVisitedAt: READ }), ended("b", "02")];
  assert.deepEqual(sidebar.show(unread).keys, ["b", "a", "p1"]);
  assert.deepEqual(sidebar.show(unread, { open: "a" }).keys, ["b", "a", "p1"], "opened");
  const readOpen = sidebar.show(aRead, { open: "a" });
  assert.deepEqual(readOpen.keys, ["b", "a", "p1"], "read");
  assert.equal(readOpen.header.count, 1, "the open thread is not counted");
  assert.equal(sidebar.show([ended("a", "01", { lastVisitedAt: READ })], { open: "a" }).header.count, 0, "only the open thread");
  sidebar.draw(aRead, { open: "b" });
  sidebar.abandon();
  assert.deepEqual(sidebar.show(aRead, { open: "a" }).keys, ["b", "a", "p1"], "a render that did not commit changes nothing");
  const aReverted = [ended("a", "01", { latestRun: null }), ended("b", "02")];
  assert.equal(sidebar.show(aReverted, { open: "a" }).keys.length, 3, "its run was reverted");
  assert.deepEqual(sidebar.show(aRead, { open: "b" }).keys, ["b", "p1", "a"], "left");
  assert.deepEqual(sidebar.show(aRead, { open: "a" }).keys, ["b", "p1", "a"], "opened again from its folder");
  const aWorks = [ended("a", "01", { status: "working" })];
  assert.equal(sidebar.show(aWorks, { open: "a" }).header, undefined);
  assert.equal(sidebar.show([ended("a", "09")], { open: "a" }).header, undefined, "finished while open");
  assert.notEqual(sidebar.show([ended("a", "09")], { open: null }).header, undefined, "left unread");
});

test("a collapsed Done section keeps its count and the open thread's row, and is remembered", () => {
  const sidebar = doneSidebar(DONE);
  const threads = [ended("a", "01"), ended("b", "02")];
  const open = sidebar.show(threads);
  assert.equal(open.header.toggle.expanded, true);
  open.header.toggle.onToggle();
  const collapsed = sidebar.show(threads);
  assert.equal(collapsed.header.toggle.expanded, false);
  assert.equal(collapsed.header.count, 2);
  assert.deepEqual(collapsed.keys, ["p1"]);
  assert.deepEqual(sidebar.show(threads, { open: "a" }).keys, ["a", "p1"]);
});

test("Done rows look like folder rows, with their project's icon and the Done header as parent", () => {
  for (const sections of [DONE, BOTH]) {
    const sidebar = doneSidebar(sections);
    assert.equal(sidebar.show([ended("a", "01")]).look({}, "done"), "folder");
    const { icon, row } = sidebar.rowLook([], "folder", { navigationParent: "shelf:done", isActive: false, project: "P" }, "settle");
    assert.deepEqual(icon.children, { project: "P", className: "size-4" });
    assert.doesNotMatch(row.className, /ps-9/);
  }
  assert.equal(doneSidebar(DONE, DONE_FIXTURE.replace("jsx:(c,p)=>p.variant", "jsx:(c,p)=>p.navigationParent")).show([ended("a", "01")]).look({}, "done"), "shelf:done");
});

test("with project folders, pinned rows look like folder rows with their icon when their switch is on; otherwise as T3 Code has them", () => {
  const original = load(FIXTURE);
  const parents = (source) => load(source.replace("jsx:(c,p)=>p.variant", "jsx:(c,p)=>p.navigationParent"));
  const { source } = patchSidebarChunk(FIXTURE, PINNED);
  assert.equal(load(source).look([], "pinned"), "folder");
  assert.equal(parents(source).look([], "pinned"), "shelf:pinned");
  assert.equal(load(source).look(null, "pinned"), "card");
  assert.equal(parents(source).look(null, "pinned"), undefined);
  assert.equal(load(patchSidebarChunk(FIXTURE, WORKING).source).look([], "pinned"), "card");
  for (const section of ["active", "snoozed", "settled"]) {
    assert.equal(load(source).look([], section, section === "active"), original.look([], section, section === "active"), section);
  }
  const { icon, row } = load(source).rowLook([], "folder", { navigationParent: "shelf:pinned", isActive: false, project: "P" }, "settle");
  assert.deepEqual(icon.children, { project: "P", className: "size-4" });
  assert.doesNotMatch(row.className, /ps-9/);
  assert.ok(source.includes("f=dp(DK)&&u===null,"), "Working stays as T3 Code has it");
});

test("without project folders there is no Done section, and a section that is off changes nothing of its own", () => {
  const threads = [ended("a", "01"), ended("b", "02")];
  assert.deepEqual(doneSidebar(DONE).show(threads, { folders: false }).keys, ["p1", "a", "b"]);
  assert.deepEqual(doneSidebar({ working: true, done: false }).show(threads).rows, ["pinned-header", "pinned:p1", "active-placeholder", "active:a", "active:b", "settled-placeholder"]);
  assert.doesNotMatch(patchSidebarChunk(DONE_FIXTURE, { working: true, done: false }).source, /t3RtlFix\w*Done/);
  const gate = "f=dp(DK)&&u===null,";
  assert.ok(patchSidebarChunk(DONE_FIXTURE, DONE).source.includes(gate), "Done alone leaves Working as T3 Code has it");
  assert.ok(!patchSidebarChunk(DONE_FIXTURE, BOTH).source.includes(gate));
});

const IN_0_1_14 = [
  ["H=b?j:hK(j,l),", "R0=Fm({workingThreads:j,snoozedThreads:M,workingShelfExpanded:b,workingRouteThreadKey:l}),{visibleWorkingThreads:H}=R0,"],
  ["function wK(e){return e.threads}", "function wK(e){return e.threads}function Fm(e){return{visibleWorkingThreads:e.workingShelfExpanded?e.workingThreads:hK(e.workingThreads,e.workingRouteThreadKey)}}"],
  ["variant:a,navigationParent:", "variant:a,layout:xG,navigationParent:"],
  ["t[195]!==a||t[196]!==e.isActive", "t[195]!==a||t[200]!==Ge||t[196]!==e.isActive"],
  ["{project:e.project,className:`size-4`}", "{project:e.project,fallbackProjects:Ge,className:`size-4`}"],
  ["Lw=0,Ft=`row`", "Lw=0,Ge=null,Ft=`row`"],
];
const FIXTURE_0_1_14 = replaced(FIXTURE, IN_0_1_14);
const DONE_FIXTURE_0_1_14 = replaced(DONE_FIXTURE, [
  ...IN_0_1_14,
  ["const translate=(e,c)=>e+`|`+c.$context,", "const translate=e=>e.$_tree+`|`+e.context,"],
  ["label:translate(`Working`,{$context:`sidebar section`})", "label:translate({$_hash:`abfca5724188e907`,$_tree:`Working`,context:`sidebar section`})"],
  ["{label:n(`Working`,{$context:`thread status`})}", "{label:n({$_hash:`5e6bc1d2a0f0c0de`,$_tree:`Working`,context:`thread status`})}"],
  ["{label:n(`Done`,{$context:`thread status`})}", "{label:n({$_hash:`3289313a9cc92802`,$_tree:`Done`,context:`thread status`})}"],
]);

test("T3 Code 0.1.14's sidebar, which builds the shelves in a helper and translates by hash, gets the same Working section", () => {
  const result = patchSidebarChunk(FIXTURE_0_1_14, { working: true, done: false, pinned: true });
  assert.equal(result.applied, true, result.problem);
  const patched = load(result.source);
  const folders = [{ threads: ["a1"] }];
  assert.equal(patched.gK(hookInput(folders)).workingShelfEnabled, true);
  assert.deepEqual(patched.gK(hookInput(folders)).orderedThreadKeys, ["w1", "w2", "p1", "a1", "s1", "d1"]);
  assert.deepEqual(patched.gK(hookInput(null)).orderedThreadKeys, load(FIXTURE_0_1_14).gK(hookInput(null)).orderedThreadKeys);
  assert.equal(patched.look([], "working"), "folder");
  assert.equal(patched.look([], "pinned"), "folder");
  const { icon, row } = patched.rowLook([], "folder", { navigationParent: "shelf:working", isActive: false, project: "P" }, "settle");
  assert.deepEqual(icon.children, { project: "P", fallbackProjects: null, className: "size-4" });
  assert.doesNotMatch(row.className, /ps-9/);
});

test("T3 Code 0.1.14's sidebar gets the Done section, with T3 Code's own translation of Done", () => {
  const threads = [ended("a", "01"), ended("b", "05"), ended("c", "03", { lastVisitedAt: READ })];
  const done = doneSidebar(BOTH, DONE_FIXTURE_0_1_14).show(threads, { working: ["w"] });
  assert.deepEqual(done.rows.slice(0, 5), ["working-header", "working:w", "done-header", "done:b", "done:a"]);
  assert.deepEqual(done.keys, ["w", "b", "a", "p1", "c"]);
  assert.deepEqual([done.header.label, done.header.count, done.header.shelf, done.header.className], ["Done|thread status", 2, "done", GROUP_LOOK_CLASS]);
  const unread = doneSidebar(DONE, DONE_FIXTURE_0_1_14).show(threads);
  assert.deepEqual(unread.sections, { p1: "pinned", a: "done", b: "done", c: "active" });
  const untranslated = replaced(DONE_FIXTURE_0_1_14, [["$_tree:`Done`,context:`thread status`", "$_tree:`Done`,context:`thread`"]]);
  assert.equal(patchSidebarChunk(untranslated, BOTH).applied, false);
  assert.equal(patchSidebarChunk(untranslated, WORKING).applied, true);
});

const IN_0_1_15 = [
  ["return{...e,threads:s,workingShelfEnabled:f,projectFolders:U,", "return{...e,threads:s,projectFolders:U,"],
  ["Gi=Un!==null&&Un.length>0,Ki;", "Gi=Un!==null&&Un.length>0,va=!Gi&&r.length===0,ya=(e=>{let[n,o]=e;return va&&n})([0,0]),Ki;"],
];
const FIXTURE_0_1_15 = replaced(FIXTURE_0_1_14, IN_0_1_15);
const DONE_FIXTURE_0_1_15 = replaced(DONE_FIXTURE_0_1_14, [
  ...IN_0_1_15,
  ["else bb2248:switch(i.marker)", "else switch(i.marker)"],
  ["`working-shelf-header`));break bb2248;", "`working-shelf-header`));break;"],
]);

test("T3 Code 0.1.15's sidebar, which declares more names beside the rows and returns no shelf switch, gets the same Working section", () => {
  const result = patchSidebarChunk(FIXTURE_0_1_15, { working: true, done: false, pinned: true });
  assert.equal(result.applied, true, result.problem);
  const patched = load(result.source);
  const folders = [{ threads: ["a1"] }];
  assert.deepEqual(patched.gK(hookInput(folders)).orderedThreadKeys, ["w1", "w2", "p1", "a1", "s1", "d1"]);
  assert.deepEqual(patched.gK(hookInput(null)).orderedThreadKeys, load(FIXTURE_0_1_15).gK(hookInput(null)).orderedThreadKeys);
  assert.deepEqual(patched.rowsOf([], rows).Ji, [
    "working-header", "w1", "w2", "pinned-header", "p1", "pinned-divider", "active-placeholder", "a1", "settled-header", "settled-placeholder",
  ]);
  assert.equal(patched.look([], "working"), "folder");
});

test("the folders flag is declared beside the folder check, not beside an earlier name that ends the same way", () => {
  const source = replaced(FIXTURE_0_1_15, [["let t=[],Gi=", "let t=[],dummyGi=Un!==null&&Un.length>0&&!1,Gi="]]);
  const result = patchSidebarChunk(source, WORKING);
  assert.equal(result.applied, true, result.problem);
  assert.deepEqual(load(result.source).rowsOf([], rows).Ji.slice(0, 4), ["working-header", "w1", "w2", "pinned-header"]);
});

test("T3 Code 0.1.15's sidebar, whose section headers end without a label, gets the Done section", () => {
  const threads = [ended("a", "01"), ended("b", "05"), ended("c", "03", { lastVisitedAt: READ })];
  const done = doneSidebar(BOTH, DONE_FIXTURE_0_1_15).show(threads, { working: ["w"] });
  assert.deepEqual(done.rows.slice(0, 5), ["working-header", "working:w", "done-header", "done:b", "done:a"]);
  assert.deepEqual(done.keys, ["w", "b", "a", "p1", "c"]);
  assert.deepEqual([done.header.label, done.header.count, done.header.shelf, done.header.className], ["Done|thread status", 2, "done", GROUP_LOOK_CLASS]);
});

const IN_0_1_16 = [
  ["bb0:{let e=0;if(!Gi&&e)", "bb0:{let e=(e,t)=>e.flatMap(n=>{let r=GR.get(n);if(!r)return[n];return[r.id,n]}),g=0;if(!Gi&&g)"],
  [
    "let r=1,a=n?ce?`folder-multiline`:`folder`:t===`active`||t===`pinned`||t===`working`?`card`:`slim`;",
    "let r=1,o=t===`active`||t===`pinned`||t===`working`,c=GR.get(e),a=c?`outline`:n?ce?`folder-multiline`:`folder`:o?`card`:`slim`;",
  ],
  [
    "variant:a,layout:xG,navigationParent:n??(",
    "variant:a,lastInGroup:c?.collapsed===!0||c?.members.at(-1)===e,dragInGroup:c?(c.active?`settled`:null):null,layout:xG,section:t,navigationParent:c?.id??n??(",
  ],
  ["const ce=!1,", "const ce=!1,GR={get:e=>e?.grouped?{id:`group:1`,collapsed:!1,members:[e]}:void 0},"],
  ["if(C!==`card`){let r=C===`folder-multiline`,a=C===`folder`||r,", "if(C!==`card`){let o=C===`outline`,r=C===`folder-multiline`||o,a=C===`folder`||r,"],
  ["className:Y(Ft,r?", "className:Y(Ft,o&&Ft,r?"],
  [",a&&`ps-9`)", ",o?`ps-3`:a&&`ps-9`)"],
  ["&&`opacity-40 grayscale`)", "&&SO)"],
  ["Lw=0,Ge=null,Ft=`row`", "Lw=0,Ge=null,SO=`opacity-40 grayscale`,Ft=`row`"],
];
const FIXTURE_0_1_16 = replaced(FIXTURE_0_1_15, IN_0_1_16);
const DONE_FIXTURE_0_1_16 = replaced(DONE_FIXTURE_0_1_15, IN_0_1_16);

test("T3 Code 0.1.16's sidebar, with thread groups and a helper that builds the rows, gets the same Working section", () => {
  const result = patchSidebarChunk(FIXTURE_0_1_16, { working: true, done: false, pinned: true });
  assert.equal(result.applied, true, result.problem);
  const patched = load(result.source);
  const folders = [{ threads: ["a1"] }];
  assert.deepEqual(patched.gK(hookInput(folders)).orderedThreadKeys, ["w1", "w2", "p1", "a1", "s1", "d1"]);
  assert.deepEqual(patched.gK(hookInput(null)).orderedThreadKeys, load(FIXTURE_0_1_16).gK(hookInput(null)).orderedThreadKeys);
  assert.deepEqual(patched.rowsOf([], rows).Ji.slice(0, 4), ["working-header", "w1", "w2", "pinned-header"]);
  assert.equal(patched.look([], "working"), "folder");
  assert.equal(patched.look([], "working", undefined, { grouped: true }), "outline", "a thread in a group keeps T3 Code's group row");
  const working = patched.rowLook([], "folder", { navigationParent: "shelf:working", isActive: false, project: "P" }, "settle");
  assert.deepEqual(working.icon.children, { project: "P", fallbackProjects: null, className: "size-4" });
  assert.doesNotMatch(working.row.className, /ps-9/);
  const inFolder = patched.rowLook([], "folder", { navigationParent: "project:x", isActive: false, project: "P" }, "settle");
  assert.equal(inFolder.icon, null);
  assert.match(inFolder.row.className, /ps-9/);
  const grouped = patched.rowLook([], "outline", { navigationParent: "group:1", isActive: false, project: "P" }, "settle");
  assert.equal(grouped.icon, null);
  assert.match(grouped.row.className, /ps-3/);
  assert.doesNotMatch(grouped.row.className, /ps-9/);
});

test("T3 Code 0.1.16's sidebar gets the Done section", () => {
  const threads = [ended("a", "01"), ended("b", "05"), ended("c", "03", { lastVisitedAt: READ })];
  const done = doneSidebar(BOTH, DONE_FIXTURE_0_1_16).show(threads, { working: ["w"] });
  assert.deepEqual(done.rows.slice(0, 5), ["working-header", "working:w", "done-header", "done:b", "done:a"]);
  assert.deepEqual(done.keys, ["w", "b", "a", "p1", "c"]);
});

test("in T3 Code 0.1.16, a Working parent that is not a property of the rendered row is refused", () => {
  const saved = replaced(FIXTURE_0_1_16, [["section:t,navigationParent:", "section:t,savednavigationParent:"]]);
  assert.equal(patchSidebarChunk(saved, WORKING).applied, false);
  const nested = replaced(FIXTURE_0_1_16, [["layout:xG,section:t,", "layout:xG,section:{t},"]]);
  assert.equal(patchSidebarChunk(nested, WORKING).applied, false);
});

const IN_0_1_18 = [
  ["t[198]!==w?(d=a?null:", "t[200]!==xr||t[198]!==w?(d=a||!xr(`projectIcon`)?null:"],
  ["t[197]=e.project,t[198]=w,", "t[197]=e.project,t[200]=xr,t[198]=w,"],
  ["SO=`opacity-40 grayscale`,", "SO=`opacity-40 grayscale`,xr=part=>!HIDDEN_PARTS.has(part),"],
  ["let SETTINGS=", "let HIDDEN_PARTS=new Set;function hidePart(part){HIDDEN_PARTS.add(part)}let SETTINGS="],
];
const FIXTURE_0_1_18 = replaced(FIXTURE_0_1_16, IN_0_1_18);

test("T3 Code 0.1.18's rows, whose project icon can be turned off, show it in Working unless it is off", () => {
  const { applied, source, problem } = patchSidebarChunk(FIXTURE_0_1_18, WORKING);
  assert.equal(applied, true, problem);
  const patched = new Function(`${source}\nreturn {rowLook,hidePart};`)();
  const icon = (parent, variant = "folder") => patched.rowLook([], variant, { navigationParent: parent, isActive: false, project: "P" }, "settle").icon;
  assert.deepEqual(icon("shelf:working").children, { project: "P", fallbackProjects: null, className: "size-4" });
  assert.equal(icon("project:x"), null);
  assert.notEqual(icon("shelf:snoozed", "slim"), null);
  patched.hidePart("projectIcon");
  assert.equal(icon("shelf:working"), null);
  assert.equal(icon("shelf:snoozed", "slim"), null);
});

test("Done is refused unless each of its places is recognized, and Working is not", () => {
  const broken = [
    ["[b,x]=Ar(lK,!1,zo)", "[b,x]=Ar(lK,!0,zo)"],
    ["(0,Q.useSyncExternalStore)()", "Q.useSyncExternalStore()"],
    ["Wee(u,A,d).map(", "Wee(u,j,d).map("],
    ["Wee(u,A,d).map(", "memo(u,A,d,"],
    ["[N,`settled`]])for(", "[N,`settled`],[0,0]])for("],
    ["ye=Kee({...S,lastVisitedAt:R})", "ye=Kee(S)"],
    [":ve?{label:n(`Done`", ":be?{label:n(`Done`"],
    ["let L=wv(I),R=zv(S.lastVisitedAt,L)", "let L=wv(I),R=zv(S.visitedAt,L)"],
    ["L),z;let _e=0", "L),z;function inner(){}let _e=0"],
    ["function Pee(e)", "const Pee=e=>0;function unrelated(e)"],
    ["function Pee(e)", "const Pee=e=>0;// export{unrelated as Pee};\nfunction unrelated(e)"],
    ["projectFolders:Un,", "projectFolderz:Un,"],
    ["toggle:{expanded:Vn,onToggle:Hn}},`working-shelf-header`", "toggle:{expanded:Vn,onToggle:Hn}},`working-shelf`"],
    ["n=e.marker===`working-header`?`working`", "n=e.kind===`working-header`?`working`"],
  ];
  for (const [site, change] of broken) {
    const variant = replaced(DONE_FIXTURE, [[site, change]]);
    const result = patchSidebarChunk(variant, BOTH);
    assert.equal(result.applied, false, site);
    assert.equal(result.source, variant, `${site}: the code is left byte for byte`);
    const working = patchSidebarChunk(variant, { working: true, done: false });
    assert.equal(working.applied, true, `${site}: ${working.problem}`);
  }
});

const GROUP_INPUT =
  "let ur;T2[57]!==Ac||T2[58]!==Un?(ur=Un===null?Ac:[],T2[57]=Ac,T2[58]=Un,T2[59]=ur):ur=T2[59];" +
  "let fr;T2[60]===ur?fr=T2[61]:(fr=[`active`,ur],T2[60]=ur,T2[61]=fr);";
const GROUP_PLACE = "R.push(l),R.push(...c)";
const GROUPS_FIXTURE = replaced(DONE_FIXTURE_0_1_16, [
  [
    "=gK({projectScopeKey:0,...input});let t=[],",
    "=gK({projectScopeKey:0,...input});const Ac=input.lists?.activeThreads??[],Tn=input.lists?.pinnedThreads??[],Ut=input.routeRowThreadKey,T2=[];" +
      `${GROUP_INPUT}const xr=sk([[\`pinned\`,Tn],fr],Ut);let t=[],`,
  ],
  [
    "let e=(e,t)=>e.flatMap(n=>{let r=GR.get(n);if(!r)return[n];return[r.id,n]}),g=0;",
    "let e=(e,t)=>e.flatMap(e=>{let n=fK(e),r=xr.get(n);if(!r)return[{kind:`thread`,key:n,section:t}];let i=r.group.id;" +
      "return[...r.members[0]===e?[{kind:`group`,key:r.id,section:t,group:i}]:[],{kind:`thread`,key:n,section:t,group:i,...r.collapsed&&n!==Ut?{hidden:!0}:{}}]}),g=0;",
  ],
  [
    "let p={kind:`marker`,marker:`settled-placeholder`},z=[...r,p];Ki=z}",
    "let p={kind:`marker`,marker:`settled-placeholder`},R=[{kind:`marker`,marker:`pinned-header`},...e(Tn,`pinned`),{kind:`marker`,marker:`pinned-divider`}],s;t[206]=Symbol.for(`react.memo_cache_sentinel`);" +
      "t[203]!==Ac?(s=e(Ac,`active`),t[203]=Ac,t[205]=s):s=t[205];let c=s,l;" +
      `if(t[206]===Symbol.for(\`react.memo_cache_sentinel\`)?(l={kind:\`marker\`,marker:\`active-placeholder\`},t[206]=l):l=t[206],${GROUP_PLACE},0){}let z=[...R,...r,p];Ki=z}`,
  ],
  [
    "const rendered=[];for(let i of qi)if(i.kind===`thread`){if(Un!==null&&i.section===`active`)continue;rendered.push(i.key)}",
    "const rendered=[];for(let i of qi)if(i.kind===`group`)rendered.push(i.key);else if(i.kind===`thread`){if(Un!==null&&i.section===`active`)continue;" +
      "i.hidden||rendered.push(i.section+`:`+i.key)}else if(Un!==null&&i.marker===`active-placeholder`)rendered.push(`folders`);else rendered.push(i.marker)",
  ],
  ["return{Ji,rendered,headers,Gi,look,n,Jn,$n}}", "return{Ji,rendered,headers,Gi,look,n,Jn,$n,xr,Un}}"],
  [
    "function fK(e){return e.id??e}",
    "function fK(e){return e.id??e}let COLLAPSED=new Set;" +
      "function sk(sections){const i=new Map;for(const[sec,list]of sections){const by=new Map;for(const e of list)if(e.group){by.has(e.group.id)||by.set(e.group.id,[]);by.get(e.group.id).push(e)}" +
      "for(const[id,members]of by){const c={id:`group:${sec}:${id}`,group:members[0].group,section:sec,members,collapsed:COLLAPSED.has(id)};for(const m of members)i.set(fK(m),c)}}return i}" +
      `const GROUPS_MARKER=${JSON.stringify(GROUPS_MARKER)};`,
  ],
]);
const GROUPS_FIXTURE_0_1_18 = replaced(GROUPS_FIXTURE, [
  ...IN_0_1_18,
  [
    "s;t[206]=Symbol.for(`react.memo_cache_sentinel`);t[203]!==Ac?(s=e(Ac,`active`),t[203]=Ac,t[205]=s):s=t[205];let c=s,l;",
    "s;t[206]=Symbol.for(`react.memo_cache_sentinel`);let c=e(Ac,`active`),l;",
  ],
]);
const GROUPS = { working: false, done: false, pinned: false, groups: true };

function groupSidebar(sections, fixture = GROUPS_FIXTURE) {
  const result = sections ? patchSidebarChunk(fixture, sections) : { applied: true, source: fixture };
  assert.equal(result.applied, true, result.problem);
  const sidebar = new Function(`${result.source}\nreturn {GK,collapse(id){COLLAPSED.add(id)},commit(){for(const run of EFFECTS.splice(0))run()}};`)();
  return {
    source: result.source,
    collapse: sidebar.collapse,
    show(threads, { open = null, working = [], folders = [threads.map((item) => item.id)] } = {}) {
      const lists = { pinnedThreads: ["p1"], activeThreads: threads, workingThreads: working, snoozedThreads: [], settledThreads: [] };
      const input = { threads: [], routeRowThreadKey: open, folderGroups: folders && folders.map((ids) => ({ ids })), lists };
      const workingRows = working.length ? [{ kind: "marker", marker: "working-header" }, ...working.map((key) => ({ kind: "thread", key, section: "working" }))] : [];
      const drawn = sidebar.GK(input, workingRows, working, [], (value) => value || undefined, true, () => {});
      sidebar.commit();
      return {
        rendered: drawn.rendered,
        keys: drawn.Jn.filter((key) => key === open || !drawn.xr.get(key)?.collapsed),
        folders: drawn.Un && drawn.Un.map((folder) => folder.threads.map((item) => item.id)),
        sections: Object.fromEntries(drawn.$n),
      };
    },
  };
}
const inGroup = (id, group, more = {}) => ended(id, "01", { lastVisitedAt: READ, group: { id: group }, ...more });
const loose = (id, more = {}) => ended(id, "01", { lastVisitedAt: READ, ...more });

test("with project folders, threads in a group leave their folder and their group draws between Pinned and the folders", () => {
  const threads = [inGroup("g1a", "g1"), inGroup("g1b", "g1"), inGroup("g2a", "g2"), loose("x"), loose("y")];
  for (const sections of [GROUPS, { ...BOTH, groups: true }]) {
    const sidebar = groupSidebar(sections).show(threads, { folders: [["g1a", "x"], ["g1b", "g2a", "y"]] });
    assert.deepEqual(sidebar.rendered, [
      "pinned-header", "pinned:p1", "pinned-divider",
      "group:active:g1", "active:g1a", "active:g1b", "group:active:g2", "active:g2a",
      "folders", "settled-placeholder",
    ]);
    assert.deepEqual(sidebar.folders, [["x"], ["y"]]);
    assert.deepEqual(sidebar.keys, ["p1", "g1a", "g1b", "g2a", "x", "y"]);
  }
});

test("T3 Code 0.1.18's sidebar, which builds the active rows without a cache, draws the same groups", () => {
  const threads = [inGroup("g1a", "g1"), inGroup("g2a", "g2"), loose("x"), inGroup("g1b", "g1")];
  for (const sections of [GROUPS, { ...BOTH, groups: true }]) {
    for (const options of [undefined, { folders: null }, { folders: [["g1a", "x"], ["g2a", "g1b"]] }]) {
      const drawn = groupSidebar(sections, GROUPS_FIXTURE_0_1_18).show(threads, options);
      assert.deepEqual(drawn, groupSidebar(sections).show(threads, options));
    }
  }
  const otherRows = replaced(GROUPS_FIXTURE_0_1_18, [[GROUP_PLACE, "R.push(l),R.push(...r)"]]);
  assert.equal(patchSidebarChunk(otherRows, GROUPS).part, "groups");
});

test("with project folders, each group's threads draw under their own group however recently each was sent", () => {
  const threads = [inGroup("g1a", "g1"), inGroup("g2a", "g2"), loose("x"), inGroup("g1b", "g1"), inGroup("g2b", "g2")];
  for (const sections of [GROUPS, { ...BOTH, groups: true }]) {
    const sidebar = groupSidebar(sections).show(threads);
    assert.deepEqual(sidebar.rendered.slice(3, 10), [
      "group:active:g1", "active:g1a", "active:g1b", "group:active:g2", "active:g2a", "active:g2b", "folders",
    ]);
    assert.deepEqual(sidebar.keys, ["p1", "g1a", "g1b", "g2a", "g2b", "x"]);
  }
});

test("a collapsed group hides its threads, except the open one, from the rows and the keyboard", () => {
  const threads = [inGroup("g1a", "g1"), inGroup("g1b", "g1"), loose("x")];
  const sidebar = groupSidebar(GROUPS);
  sidebar.collapse("g1");
  const closed = sidebar.show(threads);
  assert.deepEqual(closed.rendered.slice(3, 5), ["group:active:g1", "folders"]);
  assert.deepEqual(closed.keys, ["p1", "x"]);
  const open = sidebar.show(threads, { open: "g1b" });
  assert.deepEqual(open.rendered.slice(3, 6), ["group:active:g1", "active:g1b", "folders"]);
  assert.deepEqual(open.keys, ["p1", "g1b", "x"]);
});

test("a thread in a group that finishes or waits for an answer stays in its group, not in Done", () => {
  const threads = [inGroup("g1a", "g1", { status: "input" }), inGroup("g1b", "g1", { lastVisitedAt: "2026-01-01T09:00:00Z" }), loose("x", { status: "input" })];
  const sidebar = groupSidebar({ ...BOTH, groups: true }).show(threads);
  assert.deepEqual(sidebar.rendered.slice(0, 7), ["done-header", "done:x", "pinned-header", "pinned:p1", "pinned-divider", "group:active:g1", "active:g1a"]);
  assert.equal(sidebar.rendered[7], "active:g1b");
  assert.deepEqual(sidebar.keys, ["x", "p1", "g1a", "g1b"]);
  assert.deepEqual(sidebar.sections, { p1: "pinned", g1a: "active", g1b: "active", x: "done" });
});

test("without project folders, or with groups off, the rows are T3 Code's own", () => {
  const threads = [inGroup("g1a", "g1"), loose("x"), inGroup("g1b", "g1")];
  const original = groupSidebar(null);
  for (const sections of [GROUPS, { ...BOTH, groups: true }]) {
    const patched = groupSidebar(sections).show(threads, { folders: null });
    const own = original.show(threads, { folders: null });
    assert.deepEqual(patched.rendered, own.rendered);
    assert.deepEqual(patched.keys, own.keys);
  }
  const off = groupSidebar({ ...BOTH, groups: false }).show(threads);
  assert.deepEqual(off.rendered.slice(3), ["folders", "settled-placeholder"], "T3 Code keeps active threads in their folders");
  assert.deepEqual(off.folders, [["g1a", "x", "g1b"]]);
});

test("with groups alone, the rows keep T3 Code's look and the Working section stays T3 Code's", () => {
  const { source } = groupSidebar(GROUPS);
  assert.doesNotMatch(source, /`shelf:pinned`\]\.includes/);
  assert.doesNotMatch(source, new RegExp(GROUP_LOOK_CLASS));
  assert.match(source, /f=dp\(DK\)&&u===null/);
});

test("a group site that is missing or doubled turns off only the groups, and the folder call only Done and the groups", () => {
  const broken = [
    [GROUP_INPUT, GROUP_INPUT.replace("?Ac:[],", "?Ac:null,")],
    [GROUP_INPUT, GROUP_INPUT + GROUP_INPUT],
    [GROUP_PLACE, "R.push(...c),R.push(l)"],
    ["s=e(Ac,`active`)", "s=e(Tn,`active`)"],
    ["{kind:`thread`,key:n,section:t,group:i,", "{kind:`thread`,key:n,section:t,groupId:i,"],
  ];
  for (const [site, change] of broken) {
    const variant = replaced(GROUPS_FIXTURE, [[site, change]]);
    for (const sections of [GROUPS, { ...BOTH, groups: true }]) {
      const result = patchSidebarChunk(variant, sections);
      assert.equal(result.applied, false, change);
      assert.equal(result.part, "groups", change);
    }
    assert.equal(patchSidebarChunk(variant, BOTH).applied, true, change);
  }
  const call = replaced(GROUPS_FIXTURE, [["Wee(u,A,d).map(", "Wee(u,A).map("]]);
  assert.equal(patchSidebarChunk(call, { ...BOTH, groups: true }).part, "done");
  assert.equal(patchSidebarChunk(call, { working: true, done: false, groups: true }).part, "groups");
  assert.equal(patchSidebarChunk(call, { working: true, done: false, groups: false }).applied, true);
});

test("the installed T3 Code's sidebar code is recognized and stays valid", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunk = readInstalledChunks(asarPath, /^main-.*\.js$/).find((item) => item.source.includes("sidebarWorkingShelfEnabled}"));
  assert.ok(chunk, "the installed T3 Code has a main script with the sidebar");
  const groups = chunk.source.includes(GROUPS_MARKER);
  for (const sections of [WORKING, DONE, PINNED, { ...BOTH, pinned: true }, ...(groups ? [GROUPS, { ...DONE, groups }] : [])]) {
    const alone = patchSidebarChunk(chunk.source, sections);
    assert.equal(alone.applied, true, `${chunk.name}: ${alone.problem}`);
  }
  const shelf = patchSidebarChunk(chunk.source, { ...BOTH, groups });
  assert.equal(shelf.applied, true, `${chunk.name}: ${shelf.problem}`);
  const popups = patchSidebarPopups(shelf.source);
  assert.equal(popups.applied, true, `${chunk.name}: ${popups.problem}`);
  assert.equal(popups.source.split('getAttribute("data-t3-rtl-app")==="on"?`left`:`right`').length - 1, 5, "the settle buttons and the issue and pull request badges");
  const rows = popups.source.includes(ISSUE_ROW_MARKER) ? patchIssueRows(popups.source) : { applied: true, source: popups.source };
  assert.equal(rows.applied, true, `${chunk.name}: ${rows.problem}`);
  const cards = rows.source.includes(ROW_EDITOR_MARKER) ? patchBoringCardRows(rows.source) : { applied: true, source: rows.source };
  assert.equal(cards.applied, true, `${chunk.name}: ${cards.problem}`);
  const result = rows.source.includes(ROW_EDITOR_MARKER) ? patchGrowingTopTitles(cards.source) : cards;
  assert.equal(result.applied, true, `${chunk.name}: ${result.problem}`);
  const setting = /function ([\w$]+)\(e\)\{return e\.sidebarWorkingShelfEnabled\}/.exec(result.source)[1].replace(/\$/g, "\\$");
  assert.match(result.source, new RegExp(`folderGroups:[\\w$]+(?:,[\\w$]+:[\\w$]+)*\\}=e,(?:[\\w$]+=[^,;{}()]*,)*?[\\w$]+=[\\w$]+\\(${setting}\\),`));
  assert.equal((result.source.match(/t3RtlFixHasFolders\$/g) || []).length, groups ? 9 : 7, "the flag is set once and read at each added place");
  assert.equal(
    (result.source.match(/`shelf:pinned`\]\.includes\([\w$]+\.navigationParent\)/g) || []).length,
    4,
    "the row component reads the section in the icon's cache key, the icon, its cache, and the indent",
  );
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-working-shelf-"));
  try {
    const file = path.join(directory, "main.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the installed T3 Code's sidebar hides a project, also where it builds the folders in a script of their own", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunks = readInstalledChunks(asarPath, /^(?:main|useSidebarProjectGroups)-.*\.js$/);
  const main = chunks.find((item) => item.name.startsWith("main-") && item.source.includes("sidebarWorkingShelfEnabled}"));
  const patched = [patchHiddenProjects(main.source, ["hidden"])];
  assert.equal(patched[0].applied, true, `${main.name}: ${patched[0].problem}`);
  const groups = chunks.find((item) => item.name.startsWith("useSidebarProjectGroups-"));
  if (groups) {
    patched.push(patchHiddenProjectGroups(groups.source, ["hidden"]));
    assert.equal(patched[1].applied, true, `${groups.name}: ${patched[1].problem}`);
  }
  const filters = patched.map((result) => result.source.split("t3RtlFixHideProjects$(`projects`").length - 1);
  assert.equal(filters.reduce((a, b) => a + b), 1, "the folders are filtered once");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-hidden-"));
  try {
    patched.forEach((result, index) => {
      const file = path.join(directory, `chunk${index}.mjs`);
      fs.writeFileSync(file, result.source);
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the installed T3 Code's start route is recognized and stays valid", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const [chunk] = readInstalledChunks(asarPath, /^_chat\.index-.*\.js$/);
  const result = patchHomeRoute(chunk.source);
  assert.equal(result.applied, true, `${chunk.name}: ${result.problem}`);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-home-route-"));
  try {
    const file = path.join(directory, "route.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the installed T3 Code's issue row is recognized in the one script that has it and stays valid", async (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunks = readInstalledChunks(asarPath, /^(?:main|LinkPullRequestDialog|collapsible|PierreEntryIcon)-.*\.js$/).filter((item) => item.source.includes(ISSUE_ROW_MARKER));
  assert.equal(chunks.length, 1, "one script has the issue row");
  const result = patchIssueRows(chunks[0].source);
  assert.equal(result.applied, true, `${chunks[0].name}: ${result.problem}`);
  const connection = fakeConnection({ body: chunks[0].source });
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(
    paused({ request: { url: `t3code://app/assets/${chunks[0].name}` } }),
  );
  assert.match(decode(connection.calls.at(-1).params.body), new RegExp(`globalThis\\.${ROW_GLOBAL}=`));
  assert.match(logs.join("\n"), /pull request cards show their rows like the issue cards/);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-issue-row-"));
  try {
    const file = path.join(directory, "rows.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the installed T3 Code's issue and pull request cards are recognized and stay valid", (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const chunk = readInstalledChunks(asarPath, /^(?:issuePresentation|issues|collapsible|PierreEntryIcon)-.*\.js$/).find((item) => item.source.includes(CARDS_MARKER));
  assert.ok(chunk, "the installed T3 Code has a script with the cards");
  const aligned = patchCardAlignment(chunk.source);
  assert.equal(aligned.applied, true, `${chunk.name}: ${aligned.problem}`);
  const result = patchCardRows(aligned.source);
  assert.equal(result.applied, true, `${chunk.name}: ${result.problem}`);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-cards-"));
  try {
    const file = path.join(directory, "cards.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("the installed T3 Code's actions on selected text are recognized, answered patched, and stay valid", async (t) => {
  if (process.env.T3_CHECK_INSTALLED !== "1") return t.skip("set T3_CHECK_INSTALLED=1 to check the installed T3 Code");
  const asarPath = installedServerAsar();
  if (!asarPath) return t.skip("T3 Code is not installed here");
  const [chunk] = readInstalledChunks(asarPath, /^ReadOnlyThreadTimeline-.*\.js$/);
  assert.ok(chunk, "the installed T3 Code has a thread timeline script");
  const result = patchSelectionActions(chunk.source);
  assert.equal(result.applied, true, `${chunk.name}: ${result.problem}`);
  const connection = fakeConnection({ body: chunk.source });
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(
    paused({ request: { url: `t3code://app/assets/${chunk.name}` } }),
  );
  assert.equal(decode(connection.calls.at(-1).params.body), result.source);
  assert.match(logs.join("\n"), /selected text open above the selection/);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-selection-"));
  try {
    const file = path.join(directory, "timeline.mjs");
    fs.writeFileSync(file, result.source);
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// A stand-in for the browser's DevTools connection.
function fakeConnection({ body = FIXTURE, failBody = false, failEnable = false } = {}) {
  const calls = [];
  let release = null;
  const gate = { hold: false };
  const send = async (method, params) => {
    calls.push({ method, params });
    if (method === "Fetch.enable" && failEnable) throw new Error("Fetch.enable: not allowed");
    if (method === "Fetch.getResponseBody") {
      if (gate.hold) await new Promise((resolve) => (release = resolve));
      if (failBody) throw new Error("Fetch.getResponseBody: gone");
      return { body: Buffer.from(body, "utf8").toString("base64"), base64Encoded: true };
    }
    return {};
  };
  return { send, calls, gate, release: () => release?.() };
}

const paused = (overrides = {}) => ({
  requestId: "r1",
  responseStatusCode: 200,
  responseHeaders: [
    { name: "content-type", value: "text/javascript" },
    { name: "Content-Length", value: "10" },
    { name: "content-encoding", value: "gzip" },
  ],
  ...overrides,
});

test("the browser watches T3 Code's main script and start route, and a refusal is only logged", async () => {
  const ok = fakeConnection();
  assert.equal(await createWorkingShelfService({ send: ok.send, sections: () => WORKING }).enable(), true);
  assert.deepEqual(ok.calls[0], {
    method: "Fetch.enable",
    params: { patterns: [URL_PATTERN, ROUTE_URL_PATTERN, ...CARDS_URL_PATTERNS, GROUPS_URL_PATTERN, ISSUE_ROWS_URL_PATTERN, SELECTION_URL_PATTERN, ...MENU_URL_PATTERNS].map((urlPattern) => ({ urlPattern, resourceType: "Script", requestStage: "Response" })) },
  });
  const refused = fakeConnection({ failEnable: true });
  const logs = [];
  const service = createWorkingShelfService({ send: refused.send, sections: () => WORKING, log: (m) => logs.push(m) });
  assert.equal(await service.enable(), false);
  assert.match(logs.join("\n"), /could not watch/);
});

test("a recognized script is answered with the patched code and without its length", async () => {
  const connection = fakeConnection();
  await createWorkingShelfService({ send: connection.send, sections: () => WORKING }).handlePaused(paused());
  const methods = connection.calls.map((call) => call.method);
  assert.deepEqual(methods, ["Fetch.getResponseBody", "Fetch.fulfillRequest"]);
  const fulfill = connection.calls[1].params;
  assert.equal(fulfill.requestId, "r1");
  assert.equal(fulfill.responseCode, 200);
  assert.deepEqual(fulfill.responseHeaders, [{ name: "content-type", value: "text/javascript" }]);
  assert.equal(Buffer.from(fulfill.body, "base64").toString("utf8"), patchSidebarChunk(FIXTURE, WORKING).source);
});

test("the script passes unchanged when the switch is off, the answer is not 200, or the code is unknown", async () => {
  const cases = [
    { name: "off", enabled: false, params: paused(), reads: true },
    { name: "304", enabled: true, params: paused({ responseStatusCode: 304 }), reads: false },
    { name: "error", enabled: true, params: paused({ responseStatusCode: undefined, responseErrorReason: "Failed" }), reads: false },
    { name: "unknown", enabled: true, params: paused(), reads: true, body: "export const sidebarWorkingShelfEnabled = 1;" },
    { name: "unreadable", enabled: true, params: paused(), reads: true, failBody: true },
  ];
  for (const item of cases) {
    const connection = fakeConnection({ body: item.body, failBody: item.failBody });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => ({ working: item.enabled, done: false }), log: (m) => logs.push(m) }).handlePaused(item.params);
    const methods = connection.calls.map((call) => call.method);
    assert.deepEqual(methods, item.reads ? ["Fetch.getResponseBody", "Fetch.continueRequest"] : ["Fetch.continueRequest"], item.name);
    assert.deepEqual(connection.calls.at(-1).params, { requestId: "r1" }, item.name);
    if (item.name === "unknown") assert.match(logs.join("\n"), /not recognized/);
  }
});

test("turning the switch off while the script is read passes it unchanged", async () => {
  const connection = fakeConnection();
  connection.gate.hold = true;
  let enabled = true;
  const handled = createWorkingShelfService({ send: connection.send, sections: () => ({ working: enabled, done: false }) }).handlePaused(paused());
  await new Promise((resolve) => setImmediate(resolve));
  enabled = false;
  connection.release();
  await handled;
  assert.deepEqual(connection.calls.map((call) => call.method), ["Fetch.getResponseBody", "Fetch.continueRequest"]);
});

test("when only Done is not recognized, Working is still shown, and the log says which", async () => {
  const connection = fakeConnection();
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => BOTH, log: (m) => logs.push(m) }).handlePaused(paused());
  const answer = connection.calls.at(-1);
  assert.equal(answer.method, "Fetch.fulfillRequest");
  assert.equal(Buffer.from(answer.params.body, "base64").toString("utf8"), patchSidebarChunk(FIXTURE, WORKING).source);
  assert.match(logs.join("\n"), /not recognized for Done/);
});

const POPUP = "function popup(n,$,xt){return(0,$.jsx)(xt,{side:`right`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Settle thread`)})})}";
const OFF = { working: false, done: false };
const decode = (body) => Buffer.from(body, "base64").toString("utf8");

test("a T3 Code with thread groups gets the groups with every switch off, and a part that is not recognized turns off alone", async () => {
  const cases = [
    { sections: OFF, body: GROUPS_FIXTURE, expected: GROUPS },
    {
      sections: { working: false, done: true },
      body: replaced(GROUPS_FIXTURE, [["[b,x]=Ar(lK,!1,zo)", "[b,x]=Ar(lK,!0,zo)"]]),
      expected: { working: false, done: false, groups: true },
      log: /not recognized for Done/,
    },
    {
      sections: BOTH,
      body: replaced(GROUPS_FIXTURE, [[GROUP_PLACE, "R.push(...c),R.push(l)"]]),
      expected: { ...BOTH, groups: false },
      log: /not recognized for thread groups \(groups place: 0 matches\)/,
    },
    { sections: BOTH, body: DONE_FIXTURE_0_1_16, expected: { ...BOTH, groups: false } },
  ];
  for (const item of cases) {
    const connection = fakeConnection({ body: item.body });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => item.sections, log: (m) => logs.push(m) }).handlePaused(paused());
    const answer = connection.calls.at(-1);
    assert.equal(answer.method, "Fetch.fulfillRequest", logs.join("\n"));
    assert.equal(decode(answer.params.body), patchSidebarChunk(item.body, item.expected).source);
    if (item.log) assert.match(logs.join("\n"), item.log);
    else assert.doesNotMatch(logs.join("\n"), /sidebar code was not recognized/);
  }
  assert.ok(GROUPS_FIXTURE.includes(GROUPS_MARKER) && !DONE_FIXTURE_0_1_16.includes(GROUPS_MARKER));
});

test("the boring sidebar's folders show card rows only in a T3 Code with the row editor, and code that is not recognized is only logged", async () => {
  const serve = async (body, wanted = WORKING) => {
    const connection = fakeConnection({ body });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => wanted, log: (m) => logs.push(m) }).handlePaused(paused());
    return { body: decode(connection.calls.at(-1).params.body), logs: logs.join("\n") };
  };
  const withoutEditor = await serve(`${FIXTURE}\n${POPUP}`);
  assert.doesNotMatch(withoutEditor.logs, /card row|row editor/);
  assert.match(withoutEditor.body, /`folder-multiline`:`folder`:/);

  const editor = `\nlet x=e.${ROW_EDITOR_MARKER};`;
  const withEditor = await serve(`${FIXTURE}\n${POPUP}${editor}`);
  assert.match(withEditor.logs, /rows set in T3 Code's row editor/);
  assert.doesNotMatch(withEditor.body, /`folder-multiline`:`folder`:/);

  const pinnedWithEditor = await serve(`${FIXTURE}\n${POPUP}${editor}`, PINNED);
  assert.doesNotMatch(pinnedWithEditor.logs, /changed in the boring sidebar/);
  assert.match((await serve(`${FIXTURE}\n${POPUP}`, PINNED)).logs, /changed in the boring sidebar/);

  const unrecognized = await serve(`${FIXTURE.replace("`folder-multiline`:`folder`:", "`folder-tall`:`folder`:")}\n${POPUP}${editor}`);
  assert.match(unrecognized.logs, /card row code was not recognized/);
  assert.match(unrecognized.logs, /popups open toward the conversation/);
});

test("the sidebar's popups are changed, with or without the boring sidebar", async () => {
  const body = `${FIXTURE}\n${POPUP}`;
  for (const sections of [OFF, WORKING]) {
    const connection = fakeConnection({ body });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => sections, log: (m) => logs.push(m) }).handlePaused(paused());
    const answer = connection.calls.at(-1);
    assert.equal(answer.method, "Fetch.fulfillRequest");
    const shelf = sections === WORKING ? patchSidebarChunk(body, WORKING).source : body;
    assert.equal(decode(answer.params.body), patchSidebarPopups(shelf).source);
    assert.match(logs.join("\n"), /popups open toward the conversation/);
  }
});

test("popups that are not recognized leave the boring sidebar's changes, and are only logged", async () => {
  const connection = fakeConnection();
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => WORKING, log: (m) => logs.push(m) }).handlePaused(paused());
  assert.equal(decode(connection.calls.at(-1).params.body), patchSidebarChunk(FIXTURE, WORKING).source);
  assert.match(logs.join("\n"), /sidebar popup code was not recognized/);

  const alone = fakeConnection();
  await createWorkingShelfService({ send: alone.send, sections: () => OFF }).handlePaused(paused());
  assert.deepEqual(alone.calls.map((call) => call.method), ["Fetch.getResponseBody", "Fetch.continueRequest"]);
});

test("the script of the issue and pull request cards gets its alignment for either side", async () => {
  const card = "let l=c===`right`?{align:`start`}:{};";
  const connection = fakeConnection({ body: card });
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(
    paused({ request: { url: "t3code://app/assets/issuePresentation-a.js" } }),
  );
  assert.equal(decode(connection.calls.at(-1).params.body), patchCardAlignment(card).source);
  assert.match(logs.join("\n"), /cards keep their alignment/);
});

test("T3 Code 0.1.15's cards, in a script shared with other parts, get their alignment, and the shared script without cards passes", async () => {
  const serve = async (body) => {
    const connection = fakeConnection({ body });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(
      paused({ request: { url: "t3code://app/assets/collapsible-DDFZ63O2.js" } }),
    );
    return { last: connection.calls.at(-1), logs: logs.join("\n") };
  };
  const card = "let l=c===`right`?{align:`start`}:{};";
  const withCards = await serve(card);
  assert.equal(decode(withCards.last.params.body), patchCardAlignment(card).source);
  const withoutCards = await serve("let l=0;");
  assert.equal(withoutCards.last.method, "Fetch.continueRequest");
  assert.equal(withoutCards.logs, "");
});

test("T3 Code 0.1.16's shared script, which has both the cards and the issue row, gets the pull request row built from that row", async () => {
  const issueRow = [
    "function AV(n,l,v,S,O,k){let u;(u=ov(n.tracker));let T=(0,$.jsx)(`span`,{className:Hc,children:n.displayKey});",
    "let E=l?.author?(0,$.jsx)(Fp,{actor:l.author,tooltip:!1}):null;let A=(0,$.jsx)(Uc,{number:T,title:v,status:S,meta:O,updatedAt:k});",
    "return(0,$.jsx)(`a`,{className:ur(Gc,`px-2 hover:bg-accent/60 focus-visible:outline-2`),children:A})}",
  ].join("\n");
  const body = `var $={};function Uc(){}function Fp(){}function ur(){}function ov(){}var Gc=\`a\`,Hc=\`b\`;let l=c===\`right\`?{align:\`start\`}:{};\n${issueRow}\nexport{AV as a};`;
  assert.ok(body.includes(CARDS_MARKER) && body.includes(ISSUE_ROW_MARKER));
  const connection = fakeConnection({ body });
  const logs = [];
  await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(
    paused({ request: { url: "t3code://app/assets/collapsible-W_gtMjcM.js" } }),
  );
  const served = decode(connection.calls.at(-1).params.body);
  assert.match(served, new RegExp(`globalThis\\.${ROW_GLOBAL}=`));
  assert.match(served, /\(c===`right`\|\|c===`left`\)\?\{align:`start`\}/);
  assert.match(logs.join("\n"), /pull request cards show their rows like the issue cards/);
  assert.match(logs.join("\n"), /cards keep their alignment/);
});

test("an issue row that is not recognized is only logged, and a script without the row says nothing of it", async () => {
  const serve = async (body, url) => {
    const connection = fakeConnection({ body });
    const logs = [];
    await createWorkingShelfService({ send: connection.send, sections: () => OFF, log: (m) => logs.push(m) }).handlePaused(paused({ request: { url } }));
    return { last: connection.calls.at(-1), logs: logs.join("\n") };
  };
  const dialog = "t3code://app/assets/LinkPullRequestDialog-CKPfhY-M.js";
  const unknownRow = await serve(`let c=x(y,${ISSUE_ROW_MARKER}\`);`, dialog);
  assert.equal(unknownRow.last.method, "Fetch.continueRequest");
  assert.match(unknownRow.logs, /issue row code was not recognized/);
  const noRow = await serve("let c=0;", dialog);
  assert.equal(noRow.last.method, "Fetch.continueRequest");
  assert.doesNotMatch(noRow.logs, /issue row/);
  const mainWithoutRow = await serve(`${FIXTURE}\n${POPUP}`, "t3code://app/assets/main-a.js");
  assert.doesNotMatch(mainWithoutRow.logs, /issue row/);
});

test("a switch changed while the script is read decides what it gets", async () => {
  const connection = fakeConnection({ body: DONE_FIXTURE });
  connection.gate.hold = true;
  let sections = WORKING;
  const handled = createWorkingShelfService({ send: connection.send, sections: () => sections }).handlePaused(paused());
  await new Promise((resolve) => setImmediate(resolve));
  sections = DONE;
  connection.release();
  await handled;
  assert.equal(Buffer.from(connection.calls.at(-1).params.body, "base64").toString("utf8"), patchSidebarChunk(DONE_FIXTURE, DONE).source);
});

test("two windows loading at once each get one answer", async () => {
  const connection = fakeConnection();
  const service = createWorkingShelfService({ send: connection.send, sections: () => WORKING });
  await Promise.all([service.handlePaused(paused({ requestId: "a" })), service.handlePaused(paused({ requestId: "b" }))]);
  const answers = connection.calls.filter((call) => call.method !== "Fetch.getResponseBody").map((call) => call.params.requestId).sort();
  assert.deepEqual(answers, ["a", "b"]);
});

test("windows reload without the cache, and one that cannot reload is only logged", async () => {
  const calls = [];
  const logs = [];
  const send = async (method, params, sessionId) => {
    calls.push({ method, params, sessionId });
    if (sessionId === "gone" && method === "Page.reload") throw new Error("Page.reload: no session");
    return {};
  };
  const service = createWorkingShelfService({ send, sections: () => WORKING, log: (m) => logs.push(m) });
  assert.equal(await service.reloadWindows(["a", "gone", "b"]), 2);
  // The route script loads after the reload, so its cached copy goes first.
  const evict = (sessionId) => [true, false].map((cacheDisabled) => ({ method: "Network.setCacheDisabled", params: { cacheDisabled }, sessionId }));
  assert.deepEqual(calls.filter((call) => call.sessionId !== "gone"), ["a", "b"].flatMap((sessionId) => [...evict(sessionId), { method: "Page.reload", params: { ignoreCache: true }, sessionId }]));
  assert.match(logs.join("\n"), /could not be reloaded/);
  assert.equal(await service.reloadWindows([]), 0);
});

test("a change of a switch reloads only after the browser watches the script", () => {
  const core = fs.readFileSync(path.join(__dirname, "..", "src", "launcher-core.js"), "utf8");
  const start = core.indexOf("async function switchScripts(");
  assert.ok(start > 0);
  const body = core.slice(start, core.indexOf("\n  }\n", start));
  assert.match(body, /const same = nextHome === homePage && sameHidden && nextGroupLaunches === groupAgentLaunches;/);
  assert.match(body, /if \(same && Object\.keys\(next\)\.every\(\(name\) => next\[name\] === sidebarSections\[name\]\)\) return;/);
  const watched = body.indexOf("await watchWorkingShelf()");
  assert.ok(watched > 0 && watched < body.indexOf("reloadWindows"), "watching starts before the reload");
  assert.match(body, /if \(!watching\) return;/);
  assert.match(core, /void switchScripts\(sectionsOf\(settings\), settings\.homePage === true, settings\.hiddenProjects, settings\.groupAgentLaunches === true\)/);
  assert.match(body, /reloadWindows\(\[\.\.\.appPages\.values\(\)\]\)/);
});

test("the fix watches before the first window and keeps the RTL fix when watching fails", () => {
  const core = fs.readFileSync(path.join(__dirname, "..", "src", "launcher-core.js"), "utf8");
  const launcher = fs.readFileSync(path.join(__dirname, "..", "src", "t3-rtl-launcher.js"), "utf8");
  const start = core.indexOf("async function start()");
  assert.ok(start > 0);
  const body = core.slice(start, core.indexOf("\n  }\n", start));
  assert.ok(body.indexOf("await watchWorkingShelf()") < body.indexOf("Target.setDiscoverTargets"), "watching starts before targets are found");
  assert.match(core, /function watchWorkingShelf\(\) \{\n    if \(!workingShelf\) return Promise\.resolve\(false\);/);
  assert.match(core, /message\.method === "Fetch\.requestPaused" && !message\.sessionId/);
  assert.match(launcher, /message\.method === "Fetch\.requestPaused" && !message\.sessionId/);
  assert.doesNotMatch(core + launcher, /Fetch\.disable/);
  assert.match(launcher, /if \(cdpClosed\) return Promise\.reject/);
});
