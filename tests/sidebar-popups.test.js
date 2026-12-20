"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CARDS_URL,
  CARDS_URL_PATTERNS,
  SELECTION_URL,
  SELECTION_URL_PATTERN,
  patchBoringCardRows,
  patchCardAlignment,
  patchGrowingTopTitles,
  patchSelectionActions,
  patchSidebarPopups,
} = require("../src/sidebar-popups");

const POPUPS = [
  "function sidebarPopupSides(n,$,xt,pv,iv,jV,Qn,Pt,Yt){return[",
  "(0,$.jsx)(xt,{side:`right`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Un-settle thread`),onClick:Yt})}).side,",
  "(0,$.jsx)(xt,{side:`right`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Settle thread`),onClick:Yt})}).side,",
  "(0,$.jsxs)(xt,{side:`right`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Settle thread`),onClick:Yt})}).side,",
  "(0,$.jsx)(pv,{render:(0,$.jsx)(Qn,{}),onOpenList:Yt,onOpenPullRequest:Pt,side:`right`}).side,",
  "(0,$.jsxs)(iv,{text:1,side:`right`,children:[(0,$.jsx)(jV,{links:[].slice(0,8),compact:!1,mountScope:`sidebar-tooltip`})]}).side,",
  "(0,$.jsx)(xt,{side:`right`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Rename thread`)})}).side,",
  "(0,$.jsx)(xt,{side:`left`,render:(0,$.jsx)(`button`,{type:`button`,\"aria-label\":n(`Settle thread`)})}).side",
  "]}",
].join("\n");

function sidesIn(source, layout) {
  const document = {
    documentElement: { getAttribute: (name) => (name === "data-t3-rtl-app" ? layout : null) },
  };
  const sides = new Function("document", `${source}\nreturn sidebarPopupSides;`)(document);
  const jsx = (type, props) => props;
  return sides((text) => text, { jsx, jsxs: jsx }, "xt", "pv", "iv", "jV", "Qn", () => {}, () => {});
}

const T3_SIDES = ["right", "right", "right", "right", "right", "right", "left"];

test("the popups of a sidebar row open toward the conversation in the mirrored layout", () => {
  const result = patchSidebarPopups(POPUPS);
  assert.equal(result.applied, true, result.problem);
  assert.deepEqual(sidesIn(POPUPS, "on"), T3_SIDES);
  assert.deepEqual(sidesIn(result.source, "on"), ["left", "left", "left", "left", "left", "right", "left"]);
});

test("the settle buttons of T3 Code 0.1.14, which translates by hash, open toward the conversation too", () => {
  const hashed = POPUPS.replace(/n\(`(Un-settle thread|Settle thread)`\)/g, (_, label) => `n({$_hash:\`62430a10261a50af\`,$_tree:\`${label}\`})`);
  assert.notEqual(hashed, POPUPS);
  const result = patchSidebarPopups(hashed);
  assert.equal(result.applied, true, result.problem);
  const translate = (text) => text;
  const jsx = (type, props) => props;
  const document = { documentElement: { getAttribute: () => "on" } };
  const sides = new Function("document", `${result.source}\nreturn sidebarPopupSides;`)(document);
  assert.deepEqual(sides(translate, { jsx, jsxs: jsx }, "xt", "pv", "iv", "jV", "Qn", () => {}, () => {}), ["left", "left", "left", "left", "left", "right", "left"]);
});

test("outside the mirrored layout the popups keep T3 Code's side", () => {
  const { source } = patchSidebarPopups(POPUPS);
  for (const layout of ["off", null]) assert.deepEqual(sidesIn(source, layout), T3_SIDES, String(layout));
});

test("T3 Code 0.1.16's issues badge, which passes its side to a component of its own, opens toward the conversation too", () => {
  const badge = "(0,$.jsx)(uu,{render:(0,$.jsx)(Qn,{}),environmentId:S.environmentId,threadRef:E,issues:S.issues??[],liveStatus:I,onOpenList:Yt,side:`right`,onActivate:()=>{}}).side,";
  const withBadge = POPUPS.replace(/\(0,\$\.jsxs\)\(iv,[^\n]*\n/, () => `${badge}\n`);
  assert.notEqual(withBadge, POPUPS);
  const result = patchSidebarPopups(withBadge);
  assert.equal(result.applied, true, result.problem);
  const document = { documentElement: { getAttribute: () => "on" } };
  const sides = new Function("document", "S", "E", "I", "uu", `${result.source}\nreturn sidebarPopupSides;`)(document, { issues: [] }, null, true, "uu");
  const jsx = (type, props) => props;
  assert.deepEqual(sides((text) => text, { jsx, jsxs: jsx }, "xt", "pv", "iv", "jV", "Qn", () => {}, () => {}), ["left", "left", "left", "left", "left", "right", "left"]);
});

test("code without such popups, as in T3 Code 0.1.12, is left as it is", () => {
  const code = "let I=(0,$.jsx)(C,{side:`right`,align:`start`,sideOffset:4,children:F});";
  assert.deepEqual(patchSidebarPopups(code), { applied: false, source: code, problem: "no popup of a sidebar row opens to the right" });
  const patched = patchSidebarPopups(POPUPS).source;
  assert.equal(patchSidebarPopups(patched).applied, false);
});

const CARD =
  "function sn(e){let t=[],{side:o}=e,c=o===void 0?`top`:o,l;t[0]===c?l=t[1]:(l=c===`right`?{align:`start`}:{},t[0]=c,t[1]=l);return l}";
const alignmentIn = (source, side) => new Function(`${source}\nreturn sn;`)()({ side });

test("an issue or pull request card that opens to the left keeps the alignment T3 Code gives it on the right", () => {
  const result = patchCardAlignment(CARD);
  assert.equal(result.applied, true, result.problem);
  assert.deepEqual(alignmentIn(CARD, "left"), {});
  for (const side of ["right", "left"]) assert.deepEqual(alignmentIn(result.source, side), { align: "start" }, side);
  for (const side of ["top", undefined]) assert.deepEqual(alignmentIn(result.source, side), {}, String(side));
});

test("the card alignment is changed only where it is found exactly once", () => {
  for (const code of ["let l={};", `${CARD}${CARD.replace("function sn", "function sm")}`]) {
    const result = patchCardAlignment(code);
    assert.equal(result.applied, false);
    assert.equal(result.source, code);
  }
  assert.equal(patchCardAlignment(patchCardAlignment(CARD).source).applied, false);
});

test("the card script's address matches the pattern the browser watches", () => {
  assert.deepEqual(CARDS_URL_PATTERNS, [
    "t3code://app/assets/issuePresentation-*.js",
    "t3code://app/assets/issues-*.js",
    "t3code://app/assets/collapsible-*.js",
    "t3code://app/assets/PierreEntryIcon-*.js",
  ]);
  assert.ok(CARDS_URL.test("t3code://app/assets/issuePresentation-MEUMiYYk.js"));
  assert.ok(CARDS_URL.test("t3code://app/assets/issues-7LMblbKf.js"));
  assert.ok(CARDS_URL.test("t3code://app/assets/collapsible-DDFZ63O2.js"));
  assert.ok(CARDS_URL.test("t3code://app/assets/PierreEntryIcon-CBgEP0BP.js"));
  assert.ok(!CARDS_URL.test("t3code://app/assets/issues-a/evil.js"));
  assert.ok(!CARDS_URL.test("t3code://app/assets/main-GgskcymW.js"));
});

const ROW_KIND = "function rowKind(n,t,oe){let r=1,a=n?oe?`folder-multiline`:`folder`:t===`active`||t===`pinned`||t===`working`?`card`:`slim`;return a}";
const kindIn = (source) => new Function(`${source}\nreturn rowKind;`)();

test("the boring sidebar's folders show T3 Code's card rows, with or without its multiline rows, and the other rows keep their kind", () => {
  const result = patchBoringCardRows(ROW_KIND);
  assert.equal(result.applied, true, result.problem);
  const kind = kindIn(result.source);
  assert.equal(kind(true, "folder", false), "card");
  assert.equal(kind(true, "folder", true), "card");
  assert.equal(kind(false, "active", false), "card");
  assert.equal(kind(false, "settled", true), "slim");
  assert.equal(kindIn(ROW_KIND)(true, "folder", false), "folder");
});

test("in T3 Code 0.1.16, which gives a thread in a group its own row first, the folders show card rows and grouped threads keep theirs", () => {
  const grouped = "function rowKind(n,t,pe,g){let o=t===`active`||t===`pinned`||t===`working`,c=g,m=c?`outline`:n?pe?`folder-multiline`:`folder`:o?`card`:`slim`;return m}";
  const result = patchBoringCardRows(grouped);
  assert.equal(result.applied, true, result.problem);
  const kind = kindIn(result.source);
  assert.equal(kind(true, "folder", false, null), "card");
  assert.equal(kind(true, "folder", true, null), "card");
  assert.equal(kind(true, "folder", false, { id: 1 }), "outline");
  assert.equal(kind(false, "settled", false, null), "slim");
});

test("the row kind is changed only where it is found exactly once", () => {
  for (const code of [
    ROW_KIND.replace("t===`active`||", "t===`pinned`||"),
    ROW_KIND.replace("`folder-multiline`", "`folder-tall`"),
    ROW_KIND + ROW_KIND,
  ]) {
    const result = patchBoringCardRows(code);
    assert.equal(result.applied, false);
    assert.equal(result.source, code);
  }
});

const CARD_LINES =
  "function cardLines(Jt,e,$n){let er=Jt&&$n!==`top`&&e.layout.keepLines.length===0,tr=1,Pr=Jt&&$n===`top`?`h-10 items-start`:`h-5 items-center`;return[er,Pr]}";
const linesIn = (source) => new Function(`${source}\nreturn cardLines;`)();

test("a wrapped title on the top line grows its row only when it needs a second line, unless the row keeps its lines", () => {
  const result = patchGrowingTopTitles(CARD_LINES);
  assert.equal(result.applied, true, result.problem);
  const lines = linesIn(result.source);
  const free = { layout: { keepLines: [] } };
  const kept = { layout: { keepLines: ["bottom"] } };
  assert.deepEqual(linesIn(CARD_LINES)(true, free, "top"), [false, "h-10 items-start"]);
  assert.deepEqual(lines(true, free, "top"), [true, "min-h-5 items-start"]);
  assert.deepEqual(lines(true, kept, "top"), [false, "h-10 items-start"]);
  assert.deepEqual(lines(true, free, "middle"), [true, "h-5 items-center"]);
  assert.deepEqual(lines(false, free, "top"), [false, "h-5 items-center"]);
});

test("the top title line is changed only where both sites are found exactly once", () => {
  for (const code of [
    CARD_LINES.replace("$n!==`top`&&", ""),
    CARD_LINES.replace("Pr=Jt&&$n===`top`", "Pr=Kt&&$n===`top`"),
    CARD_LINES + CARD_LINES,
  ]) {
    const result = patchGrowingTopTitles(code);
    assert.equal(result.applied, false);
    assert.equal(result.source, code);
  }
});

const TOOLBAR_PLACEMENT =
  "function placeToolbar(Ic,l,s){let e=l.current;if(!e||!s)return;let t={width:1300,height:850};e.style.left=`0px`;" +
  "let n=Ic({...s.placement,size:{width:e.offsetWidth,height:e.offsetHeight},viewport:t});e.style.left=`${n.x}px`;return n.x}";

const T3_TOOLBAR_PLACE = ({ bounds, anchorLeft, size, viewport }) => ({
  x: Math.max(Math.max(bounds.left, 0) + 8, Math.min(anchorLeft, Math.min(bounds.right, viewport.width) - 8 - size.width)),
});

function toolbarX(source, { lines = [], bounding = { left: 600, right: 700 }, bounds = { left: 300, right: 980 } } = {}) {
  const selection = {
    placement: { bounds, selection: bounding, anchorLeft: 376 },
    sourceAnchor: { range: { getClientRects: () => lines } },
  };
  const toolbar = { current: { offsetWidth: 220, offsetHeight: 38, style: {} } };
  const place = new Function(`${source}\nreturn placeToolbar;`)();
  return place(T3_TOOLBAR_PLACE, toolbar, selection);
}

test("the actions on selected text open centered over the selection's first line", () => {
  const result = patchSelectionActions(TOOLBAR_PLACEMENT);
  assert.equal(result.applied, true, result.problem);
  const lines = [{ left: 600, right: 700 }, { left: 376, right: 924 }];
  assert.equal(toolbarX(TOOLBAR_PLACEMENT, { lines }), 376);
  assert.equal(toolbarX(result.source, { lines }), 650 - 110);
});

test("a selection without line boxes centers the actions over its bounding box", () => {
  const { source } = patchSelectionActions(TOOLBAR_PLACEMENT);
  assert.equal(toolbarX(source, { bounding: { left: 500, right: 560 } }), 530 - 110);
});

test("the actions over a selection near the thread's edge stay inside the thread", () => {
  const { source } = patchSelectionActions(TOOLBAR_PLACEMENT);
  assert.equal(toolbarX(source, { lines: [{ left: 900, right: 970 }] }), 980 - 8 - 220);
  assert.equal(toolbarX(source, { lines: [{ left: 305, right: 330 }] }), 300 + 8);
});

const TOOLBAR_PLACEMENT_017 = TOOLBAR_PLACEMENT.replace(
  "function placeToolbar(Ic,l,s){",
  "function placeToolbar(Ic,l,s,a){",
)
  .replace("{...s.placement,size:", "{...s.placement,release:a?s.placement.release??null:null,size:")
  .replace("return n.x}", "return n}");

function T3_017_TOOLBAR_PLACE({ bounds, selection, anchorLeft, release, size, viewport }) {
  const pointer = { x: 16, y: 14 };
  const left = Math.max(bounds.left, 0) + 8;
  const right = Math.min(bounds.right, viewport.width) - 8 - size.width;
  const top = Math.max(bounds.top, 0) + 8;
  const bottom = Math.min(bounds.bottom, viewport.height) - 8 - size.height;
  const x = Math.max(left, Math.min(release ? release.x - pointer.x : anchorLeft, right));
  if (release) {
    const y = release.y - pointer.y;
    if (release.x - pointer.x <= right && y >= top && y <= bottom) return { x, y };
    const below = release.y + 6;
    const above = release.y - 6 - size.height;
    return { x, y: Math.max(top, Math.min(below <= bottom ? below : above, bottom)) };
  }
  const above = Math.max(selection.top, bounds.top) - 6 - size.height;
  const below = Math.min(selection.bottom, bounds.bottom) + 6;
  return { x, y: above >= top ? above : below <= bottom ? below : top };
}

function toolbar017(source, { canCite = true } = {}) {
  const line = { left: 600, right: 700, top: 300, bottom: 340 };
  const selection = {
    placement: {
      bounds: { left: 300, right: 980, top: 100, bottom: 800 },
      selection: line,
      anchorLeft: 376,
      release: { x: 640, y: 330 },
    },
    sourceAnchor: { range: { getClientRects: () => [line] } },
  };
  const toolbar = { current: { offsetWidth: 220, offsetHeight: 38, style: {} } };
  const place = new Function(`${source}\nreturn placeToolbar;`)();
  return place(T3_017_TOOLBAR_PLACE, toolbar, selection, canCite);
}

test("in T3 Code 0.1.17 the actions open above the selection, not over the text where the pointer let go", () => {
  const result = patchSelectionActions(TOOLBAR_PLACEMENT_017);
  assert.equal(result.applied, true, result.problem);
  assert.deepEqual(toolbar017(TOOLBAR_PLACEMENT_017), { x: 624, y: 316 });
  assert.deepEqual(toolbar017(result.source), { x: 650 - 110, y: 300 - 6 - 38 });
  assert.deepEqual(toolbar017(result.source, { canCite: false }), { x: 650 - 110, y: 300 - 6 - 38 });
});

test("the placement of the selection's actions is changed only where it is found exactly once", () => {
  const older = "let n=Ic({...s.placement,size:{width:e.offsetWidth,height:a.offsetHeight},viewport:t});";
  for (const code of [older, TOOLBAR_PLACEMENT + TOOLBAR_PLACEMENT]) {
    const result = patchSelectionActions(code);
    assert.equal(result.applied, false);
    assert.equal(result.source, code);
  }
  assert.equal(patchSelectionActions(patchSelectionActions(TOOLBAR_PLACEMENT).source).applied, false);
});

test("the thread timeline's script address matches the pattern the browser watches", () => {
  assert.equal(SELECTION_URL_PATTERN, "t3code://app/assets/ReadOnlyThreadTimeline-*.js");
  assert.ok(SELECTION_URL.test("t3code://app/assets/ReadOnlyThreadTimeline-CiBrpDmJ.js"));
  assert.ok(!SELECTION_URL.test("t3code://app/assets/ReadOnlyThreadTimeline-a/evil.js"));
  assert.ok(!SELECTION_URL.test("t3code://app/assets/main-GgskcymW.js"));
});
