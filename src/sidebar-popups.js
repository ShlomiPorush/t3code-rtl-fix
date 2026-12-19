"use strict";

const ID = "[\\w$]+";
const RIGHT = "side:`right`";
const MIRRORED = 'side:(document.documentElement.getAttribute("data-t3-rtl-app")==="on"?`left`:`right`)';

const SITES = [
  new RegExp(`side:\`right\`,render:\\(0,${ID}\\.jsx\\)\\(\`button\`,\\{type:\`button\`,"aria-label":${ID}\\((?:\`(?:Un-s|S)ettle thread\`|\\{\\$_hash:\`[0-9a-f]+\`,\\$_tree:\`(?:Un-s|S)ettle thread\`\\})\\)`, "g"),
  new RegExp(`onOpenPullRequest:${ID},side:\`right\`\\}`, "g"),
  new RegExp(`side:\`right\`,children:\\[\\(0,${ID}\\.jsx\\)\\(${ID},\\{links:[^{}]*?mountScope:\`sidebar-tooltip\``, "g"),
  new RegExp(`issues:${ID}\\.issues\\?\\?\\[\\],(?:${ID}:${ID},)*side:\`right\`,onActivate:`, "g"),
];

function patchSidebarPopups(source) {
  const places = SITES.flatMap((site) => [...source.matchAll(site)].map((match) => match.index + match[0].indexOf(RIGHT)));
  if (places.length === 0) return { applied: false, source, problem: "no popup of a sidebar row opens to the right" };
  let patched = "";
  let cursor = 0;
  for (const place of places.sort((a, b) => a - b)) {
    patched += source.slice(cursor, place) + MIRRORED;
    cursor = place + RIGHT.length;
  }
  return { applied: true, source: patched + source.slice(cursor) };
}

const CARDS_URL_PATTERNS = [
  "t3code://app/assets/issuePresentation-*.js",
  "t3code://app/assets/issues-*.js",
  "t3code://app/assets/collapsible-*.js",
  "t3code://app/assets/PierreEntryIcon-*.js",
];
const CARDS_URL = /^t3code:\/\/app\/assets\/(?:issuePresentation|issues|collapsible|PierreEntryIcon)-[^/]*\.js$/;
const CARDS_MARKER = "{align:`start`}";
const CARD_ALIGNMENT = new RegExp(`(${ID})===\`right\`\\?\\{align:\`start\`\\}:\\{\\}`, "g");

function patchCardAlignment(source) {
  const found = [...source.matchAll(CARD_ALIGNMENT)];
  if (found.length !== 1) return { applied: false, source, problem: `card alignment: ${found.length} matches` };
  const [match] = found;
  const side = match[1];
  return {
    applied: true,
    source:
      source.slice(0, match.index) +
      `(${side}===\`right\`||${side}===\`left\`)?{align:\`start\`}:{}` +
      source.slice(match.index + match[0].length),
  };
}

const ROW_EDITOR_MARKER = "sidebarRowLayout";
const FOLDER_ROW_KIND = new RegExp(`\\?${ID}\\?\`folder-multiline\`:\`folder\`:(?=${ID}===\`active\`|${ID}\\?\`card\`:\`slim\`)`, "g");

function patchBoringCardRows(source) {
  const found = [...source.matchAll(FOLDER_ROW_KIND)];
  if (found.length !== 1) return { applied: false, source, problem: `folder row kind: ${found.length} matches` };
  const [match] = found;
  return { applied: true, source: source.slice(0, match.index) + "?`card`:" + source.slice(match.index + match[0].length) };
}

function patchGrowingTopTitles(source) {
  const grows = [...source.matchAll(new RegExp(`(${ID})=(${ID})&&(${ID})!==\`top\`&&(${ID})\\.layout\\.keepLines\\.length===0`, "g"))];
  if (grows.length !== 1) return { applied: false, source, problem: `growing title: ${grows.length} matches` };
  const [grow] = grows;
  const [, grown, wraps, titleLine, props] = grow;
  const lineRegex = new RegExp(`${wraps.replace(/\$/g, "\\$")}&&${titleLine.replace(/\$/g, "\\$")}===\`top\`\\?\`h-10 items-start\`:`, "g");
  const lines = [...source.matchAll(lineRegex)];
  if (lines.length !== 1) return { applied: false, source, problem: `top title line: ${lines.length} matches` };
  const [line] = lines;
  const edits = [
    { at: grow.index, length: grow[0].length, text: `${grown}=${wraps}&&${props}.layout.keepLines.length===0` },
    { at: line.index, length: line[0].length, text: `${wraps}&&${titleLine}===\`top\`?${grown}?\`min-h-5 items-start\`:\`h-10 items-start\`:` },
  ].sort((a, b) => b.at - a.at);
  let patched = source;
  for (const edit of edits) patched = patched.slice(0, edit.at) + edit.text + patched.slice(edit.at + edit.length);
  return { applied: true, source: patched };
}

const SELECTION_URL_PATTERN = "t3code://app/assets/ReadOnlyThreadTimeline-*.js";
const SELECTION_URL = /^t3code:\/\/app\/assets\/ReadOnlyThreadTimeline-[^/]*\.js$/;
const SELECTION_PLACEMENT = new RegExp(
  `\\(\\{\\.\\.\\.(${ID})\\.placement,(?:release:[^,{}]*,)?(?=size:\\{width:(${ID})\\.offsetWidth,height:\\2\\.offsetHeight\\})`,
  "g",
);

function centeredOverFirstLine(selection, toolbarWidth) {
  const line = selection.sourceAnchor.range.getClientRects()[0] ?? selection.placement.selection;
  return { anchorLeft: (line.left + line.right - toolbarWidth) / 2, release: null };
}

function patchSelectionActions(source) {
  const found = [...source.matchAll(SELECTION_PLACEMENT)];
  if (found.length !== 1) return { applied: false, source, problem: `selection actions placement: ${found.length} matches` };
  const [match] = found;
  const [, selection, toolbar] = match;
  const centered = `...(${centeredOverFirstLine})(${selection},${toolbar}.offsetWidth),`;
  const at = match.index + match[0].length;
  return { applied: true, source: source.slice(0, at) + centered + source.slice(at) };
}

module.exports = {
  CARDS_MARKER,
  CARDS_URL,
  CARDS_URL_PATTERNS,
  ROW_EDITOR_MARKER,
  SELECTION_URL,
  SELECTION_URL_PATTERN,
  patchSelectionActions,
  patchBoringCardRows,
  patchGrowingTopTitles,
  patchCardAlignment,
  patchSidebarPopups,
};
