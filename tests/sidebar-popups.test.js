"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { CARDS_URL, CARDS_URL_PATTERNS, WRAPPED_TITLE_MARKER, patchCardAlignment, patchSidebarPopups, patchWrappedTitles } = require("../src/sidebar-popups");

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
  assert.deepEqual(CARDS_URL_PATTERNS, ["t3code://app/assets/issuePresentation-*.js", "t3code://app/assets/issues-*.js"]);
  assert.ok(CARDS_URL.test("t3code://app/assets/issuePresentation-MEUMiYYk.js"));
  assert.ok(CARDS_URL.test("t3code://app/assets/issues-7LMblbKf.js"));
  assert.ok(!CARDS_URL.test("t3code://app/assets/issues-a/evil.js"));
  assert.ok(!CARDS_URL.test("t3code://app/assets/main-GgskcymW.js"));
});

const ROW =
  "function rowTitle(e,w,t){let qt;t[139]!==e.layout||t[140]!==w?(qt=w===`card`&&[`top`,`middle`,`bottom`].some(t=>e.layout[t].some(nB)),t[139]=e.layout,t[140]=w,t[141]=qt):qt=t[141];" +
  "let Jt=qt,Yt=1;return(Jt?`line-clamp-2 break-words whitespace-normal`:`truncate`)}" +
  "function nB(e){return e.id===`title`&&e.form===`wrap`}";
const titleIn = (source, variant, form) => {
  const line = [{ id: "title", form }];
  return new Function(`${source}\nreturn rowTitle;`)()({ layout: { top: [], middle: line, bottom: [] } }, variant, []);
};

test("when T3 Code's rows wrap a long title, the boring sidebar's one-line rows wrap it too, and its two-line and slim rows keep one line", () => {
  const result = patchWrappedTitles(ROW);
  assert.equal(result.applied, true, result.problem);
  assert.ok(ROW.includes(WRAPPED_TITLE_MARKER));
  const wrapped = "line-clamp-2 break-words whitespace-normal";
  for (const variant of ["card", "folder", "folder-multiline"]) {
    assert.equal(titleIn(ROW, variant, "wrap"), variant === "card" ? wrapped : "truncate", `T3 Code's own ${variant} row`);
    assert.equal(titleIn(result.source, variant, "wrap"), variant === "folder-multiline" ? "truncate" : wrapped, variant);
    assert.equal(titleIn(result.source, variant, null), "truncate", `${variant} without wrapping`);
  }
  assert.equal(titleIn(result.source, "slim", "wrap"), "truncate");
});

test("the title lines are changed only where every site is found exactly once", () => {
  for (const code of [
    ROW.replace("let Jt=qt,", "let Jt=qt;"),
    ROW.replace("(Jt?`line-clamp-2", "(Kt?`line-clamp-2"),
    ROW.replace("qt=w===`card`", "qt=w===`slim`"),
    ROW + ROW,
  ]) {
    const result = patchWrappedTitles(code);
    assert.equal(result.applied, false);
    assert.equal(result.source, code);
  }
});
