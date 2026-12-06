"use strict";

const ID = "[\\w$]+";
const RIGHT = "side:`right`";
const MIRRORED = 'side:(document.documentElement.getAttribute("data-t3-rtl-app")==="on"?`left`:`right`)';

const SITES = [
  new RegExp(`side:\`right\`,render:\\(0,${ID}\\.jsx\\)\\(\`button\`,\\{type:\`button\`,"aria-label":${ID}\\((?:\`(?:Un-s|S)ettle thread\`|\\{\\$_hash:\`[0-9a-f]+\`,\\$_tree:\`(?:Un-s|S)ettle thread\`\\})\\)`, "g"),
  new RegExp(`onOpenPullRequest:${ID},side:\`right\`\\}`, "g"),
  new RegExp(`side:\`right\`,children:\\[\\(0,${ID}\\.jsx\\)\\(${ID},\\{links:[^{}]*?mountScope:\`sidebar-tooltip\``, "g"),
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

const CARDS_URL_PATTERNS = ["t3code://app/assets/issuePresentation-*.js", "t3code://app/assets/issues-*.js"];
const CARDS_URL = /^t3code:\/\/app\/assets\/(?:issuePresentation|issues)-[^/]*\.js$/;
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

const ROW_EDITOR_MARKER = "`line-clamp-2 break-words whitespace-normal`:`truncate`";
const FOLDER_ROW_KIND = new RegExp(`\\?${ID}\\?\`folder-multiline\`:\`folder\`:(?=${ID}===\`active\`)`, "g");

function patchBoringCardRows(source) {
  const found = [...source.matchAll(FOLDER_ROW_KIND)];
  if (found.length !== 1) return { applied: false, source, problem: `folder row kind: ${found.length} matches` };
  const [match] = found;
  return { applied: true, source: source.slice(0, match.index) + "?`card`:" + source.slice(match.index + match[0].length) };
}

module.exports = {
  CARDS_MARKER,
  CARDS_URL,
  CARDS_URL_PATTERNS,
  ROW_EDITOR_MARKER,
  patchBoringCardRows,
  patchCardAlignment,
  patchSidebarPopups,
};
