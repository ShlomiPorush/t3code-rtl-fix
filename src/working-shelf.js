"use strict";

// The Working and Done sections and the pinned rows in the boring sidebar.
//
// T3 Code folds working threads into a Working section, but turns it off when
// the boring sidebar (Labs, group by project) is on. Each part has its own
// switch. With one on, the launcher rewrites T3 Code's sidebar code as the page
// loads it, so that:
// - Working: T3 Code's Working section also shows with the boring sidebar,
//   still behind T3 Code's own "Working section" setting,
// - Done: the boring sidebar has a Done section of the threads that T3 Code
//   labels Input, which wait for the user's answer, or Done, which finished and
//   were not opened since,
// - Pinned: the pinned threads of the boring sidebar are plain rows, not cards, and
// - with the boring sidebar only, the sections sit at the top of the
//   sidebar, above Pinned, in the rows, in their keyboard order, and in the
//   spacing that keeps the other shelves at the bottom, and their rows look
//   like the rows in the project folders, with their project's icon.
//
// Every site must match exactly once before anything changes. Otherwise the
// code is passed on byte for byte, so a T3 Code update that changes this code
// turns the sections off instead of breaking the sidebar. Names are read from
// the code around stable strings, never written in here, because the minified
// names change with every build.
//
// The service at the end also answers for the script of the Home page's route
// (see home-route.js), because the browser takes one list of watched scripts.
//
// This module has no side effects when it is loaded, so tests can use it.

const { ROUTE_URL, ROUTE_URL_PATTERN, patchHomeRoute } = require("./home-route");
const {
  CARDS_MARKER,
  CARDS_URL,
  CARDS_URL_PATTERNS,
  ROW_EDITOR_MARKER,
  SELECTION_URL,
  SELECTION_URL_PATTERN,
  patchBoringCardRows,
  patchGrowingTopTitles,
  patchCardAlignment,
  patchSelectionActions,
  patchSidebarPopups,
} = require("./sidebar-popups");
const { ISSUE_ROW_MARKER, ISSUE_ROWS_URL, ISSUE_ROWS_URL_PATTERN, patchCardRows, patchIssueRows } = require("./pull-request-rows");
const { GROUPS_URL, GROUPS_URL_PATTERN, patchHiddenProjectGroups, patchHiddenProjects } = require("./hidden-projects");
const { MENU_URL, MENU_URL_PATTERNS, patchPageMenu } = require("./page-menu");
const { patchAgentGroups } = require("./agent-groups");

const ID = "[\\w$]+";
const URL_PATTERN = "t3code://app/assets/main-*.js";

function escapeId(name) {
  return name.replace(/\$/g, "\\$");
}

function allMatches(source, regex) {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  return [...source.matchAll(new RegExp(regex.source, flags))];
}

// The single match of regex in source[from, to), or a problem.
function single(source, regex, label, from = 0, to = source.length) {
  const found = allMatches(source.slice(from, to), regex);
  if (found.length !== 1) return { problem: `${label}: ${found.length} matches` };
  const match = found[0];
  match.index += from;
  return { match };
}

// Moves the Working header and its rows to the front of the sidebar's rows,
// keeping their order, with the Done header and rows d after them. A Done
// thread is also an active row in a, which goes, because T3 Code's drag and
// drop needs each thread once. Returns the same array when there are none, so
// React memoization keeps working meanwhile.
const REORDER =
  '((a,d)=>{const w=a.filter(e=>e.kind==="marker"?e.marker==="working-header":e.section==="working");' +
  'return w.length+d.length===0?a:[...w,...d,...a.filter(e=>!w.includes(e)&&!(e.kind==="thread"&&d.some(o=>o.key===e.key)))]})';

const GROUPS_TOGETHER =
  '(l=>{const g=new Map;for(const e of l)e.group&&(g.get(e.group.id)??g.set(e.group.id,[]).get(e.group.id)).push(e);' +
  "return g.size===0?l:[...[...g.values()].flat(),...l.filter(e=>!e.group)]})";

// The patch's own name for "the sidebar shows project folders".
const FOLDERS_FLAG = "t3RtlFixHasFolders$";

const DONE_HOOK = "t3RtlFixUseDone$";
const DONE = "t3RtlFixDone$";

const GROUP_LOOK_CLASS = "t3-rtl-fix-group-look";
const GROUPS_MARKER = "t3code:sidebar:collapsed-groups";
const PART_NAMES = { done: "Done", groups: "thread groups" };

// How far after the start of the sidebar hook its row lists are built.
const HOOK_WINDOW = 8000;
const ROWS_DECLARATION_GAP = 2000;
const ROWS_HELPER_LENGTH = 1000;

// How far before a row's status label its thread's visits are read.
const LABEL_WINDOW = 3000;

// Whether another function starts between two places, so that names read at
// one place may not be in scope at the other. "typeof x==`function`" is not one.
function hasFunction(source, from, to) {
  return /\bfunction[\s*(]/.test(source.slice(from, to));
}

// Whether a name is imported or a function, so that code added to the module
// means the same by it as the place it was read from.
function isModuleName(source, name) {
  const id = escapeId(name);
  return new RegExp(`\\bimport\\{(?:[^}]*[\\s,])?${id}[,}]|\\bfunction ${id}\\(`).test(source);
}

function translated(text, context) {
  return `(?:\`${text}\`,\\{\\$context:\`${context}\`\\}|\\{\\$_hash:\`[0-9a-f]+\`,\\$_tree:\`${text}\`,context:\`${context}\`\\})`;
}

function doneHook({ status, unread, lastVisited, visits }) {
  return (
    `function ${DONE_HOOK}(threads,keyOf,openKey,react,useStored,schema){` +
    `const visited=${visits}(e=>e.threadLastVisitedAtById),[expanded,setExpanded]=useStored("t3-rtl-fix:sidebar:done-expanded",!0,schema),` +
    "kept=react.useRef(new Set),finished=threads.filter(e=>{" +
    `const key=keyOf(e),thread={...e,lastVisitedAt:${lastVisited}(e.lastVisitedAt,visited[key])};` +
    `return ${status}(thread)==="ready"&&(key===openKey?kept.current.has(key):${unread}(thread)&&e.latestRun.status!=="failed")` +
    "}).sort((a,b)=>Date.parse(b.latestRun?.completedAt)-Date.parse(a.latestRun?.completedAt))," +
    `done=[...threads.filter(e=>["input","action"].includes(${status}(e))),...finished];` +
    "react.useLayoutEffect(()=>{kept.current=new Set(done.map(keyOf))});" +
    "const rows=expanded?done:done.filter(e=>keyOf(e)===openKey);" +
    `const count=done.filter(e=>keyOf(e)!==openKey||["input","action"].includes(${status}(e))).length;` +
    "return{threads:done,count,rows,expanded,toggle:()=>setExpanded(e=>!e),items:done.length===0?[]:" +
    '[{kind:"marker",marker:"done-header"},...rows.map(e=>({kind:"thread",key:keyOf(e),section:"done"}))]}}'
  );
}

function doneLabelSites(source) {
  const inRow = single(
    source,
    new RegExp(
      `[,;](${ID})=(${ID})\\(\\{\\.\\.\\.(${ID}),lastVisitedAt:(${ID})\\}\\),` +
        `(${ID})=(${ID})\\(\\{\\.\\.\\.\\3,lastVisitedAt:\\4\\}\\),`,
    ),
    "done label",
  );
  if (!inRow.problem) return doneLabelInRow(source, inRow.match);
  const helper = single(
    source,
    new RegExp(
      `function (${ID})\\((${ID}),(${ID}),${ID},${ID}\\)\\{let ${ID}=(${ID})\\(\\{\\.\\.\\.\\2,lastVisitedAt:\\3\\}\\),` +
        `${ID}=(${ID})\\(\\{\\.\\.\\.\\2,lastVisitedAt:\\3\\}\\),`,
    ),
    "done label",
  );
  if (helper.problem) return inRow;
  return doneLabelInHelper(source, helper.match);
}

function doneLabelInRow(source, match) {
  const [, isUnread, unread, thread, visited, rowStatus, status] = match;
  const text = single(
    source,
    new RegExp(
      `=${escapeId(rowStatus)}===\`preparing\`\\|\\|[^;]*?:${escapeId(isUnread)}\\?` +
        `\\{label:${ID}\\((${translated("Done", "thread status")})\\)`,
    ),
    "done label text",
    match.index,
    match.index + LABEL_WINDOW,
  );
  if (text.problem) return text;
  const visits = single(
    source,
    new RegExp(`let (${ID})=(${ID})\\(${ID}\\),${escapeId(visited)}=(${ID})\\(${escapeId(thread)}\\.lastVisitedAt,\\1\\)`),
    "done visits",
    Math.max(0, match.index - LABEL_WINDOW),
    match.index,
  );
  if (visits.problem) return visits;
  if (hasFunction(source, visits.match.index, text.match.index)) return { problem: "done label: not in one component" };
  return {
    status,
    unread,
    visits: visits.match[2],
    lastVisited: visits.match[3],
    doneLabel: (translate) => `${translate}(${text.match[1]})`,
  };
}

function doneLabelInHelper(source, match) {
  const [, helper, , , unread, status] = match;
  const text = single(source, new RegExp(`:${ID}\\.unread\\?\\{label:${ID}\\(\\{context:\`thread status\`\\}\\)\`Done\`,`), "done label text");
  if (text.problem) return text;
  const visits = single(
    source,
    new RegExp(`let (${ID})=(${ID})\\(${ID}\\),(${ID})=(${ID})\\((${ID})\\.lastVisitedAt,\\1\\)(?=[^]{0,${LABEL_WINDOW}}?=${escapeId(helper)}\\(\\5,\\3,)`),
    "done visits",
  );
  if (visits.problem) return visits;
  return {
    status,
    unread,
    visits: visits.match[2],
    lastVisited: visits.match[4],
    doneLabel: (translate) => `${translate}({context:\`thread status\`})\`Done\``,
  };
}

function doneHookSites(source, { inHook, call, groupsOn, expanded, openRow, hookAt }) {
  const stored = inHook("done state", new RegExp(`\\[${escapeId(expanded)},${ID}\\]=(${ID})\\(${ID},!1,(${ID})\\)`));
  if (stored.problem) return stored;
  const react = inHook("done react", new RegExp(`\\(0,(${ID})\\.useSyncExternalStore\\)`));
  if (react.problem) return react;
  const keyOf = inHook("done keys", new RegExp(`orderedThreadKeys:${ID}\\.map\\((${ID})\\)`));
  if (keyOf.problem) return keyOf;
  const sectionOf = inHook("done sections", new RegExp(`,\\[${ID},\`settled\`\\](?=\\]\\)for\\()`));
  if (sectionOf.problem) return sectionOf;

  const label = doneLabelSites(source);
  if (label.problem) return label;
  const { status, unread } = label;

  const names = {
    status,
    unread,
    visits: label.visits,
    lastVisited: label.lastVisited,
  };
  const foreign = Object.keys(names).find((key) => !isModuleName(source, names[key]));
  if (foreign) return { problem: `done hook: ${foreign} is not a name of the module` };

  const [, groupsName, activeName] = call.match;
  const sectionsEnd = sectionOf.match.index + sectionOf.match[0].length;
  return {
    doneLabel: label.doneLabel,
    edits: [
      { start: hookAt, end: hookAt, text: doneHook(names) },
      {
        start: call.match.index + 1,
        end: call.match.index + 1,
        text:
          `${DONE}=${DONE_HOOK}(${groupsName}===null?[]:${activeName}${groupsOn ? ".filter(e=>!e.group)" : ""},${keyOf.match[1]},${openRow},` +
          `${react.match[1]},${stored.match[1]},${stored.match[2]}),`,
      },
      { start: sectionsEnd, end: sectionsEnd, text: `,[${DONE}.threads,\`done\`]` },
    ],
  };
}

function doneListSites(source, { folderList, from, doneLabel }) {
  const taken = single(
    source,
    new RegExp(`,projectFolders:${escapeId(folderList)}(?=,[^;]*?\\}=${ID}\\(\\{projectScopeKey:)`),
    "done list",
    0,
    from,
  );
  if (taken.problem) return taken;
  const takenEnd = taken.match.index + taken.match[0].length;

  const header = single(
    source,
    new RegExp(
      `case\`working-header\`:(${ID})\\.push\\(\\(0,(${ID})\\.jsx\\)\\((${ID}),\\{marker:\`working-header\`,className:\`mt-auto\`,` +
        `label:(${ID})\\(${translated("Working", "sidebar section")}\\),count:${ID}\\.length,` +
        `toggle:\\{expanded:${ID},onToggle:${ID}\\}\\},\`working-shelf-header\`\\)\\);break(?: (${ID}))?;`,
    ),
    "done header",
    from,
  );
  if (header.problem) return header;
  if (hasFunction(source, taken.match.index, header.match.index)) return { problem: "done list: not in one component" };
  const [, list, jsx, component, translate, block] = header.match;

  const shelf = single(
    source,
    new RegExp(`function ${escapeId(component)}\\(e\\)\\{let ${ID}=\\(0,${ID}\\.c\\)\\(\\d+\\),${ID}=(?=e\\.marker===\`working-header\`\\?\`working\`:)`),
    "done shelf",
  );
  if (shelf.problem) return shelf;
  const shelfEnd = shelf.match.index + shelf.match[0].length;

  return {
    edits: [
      { start: takenEnd, end: takenEnd, text: `,${DONE}` },
      {
        start: header.match.index,
        end: header.match.index,
        text:
          `case\`done-header\`:${list}.push((0,${jsx}.jsx)(${component},{marker:\`done-header\`,className:\`${GROUP_LOOK_CLASS}\`,` +
          `label:${doneLabel(translate)},count:${DONE}.count,` +
          `toggle:{expanded:${DONE}.expanded,onToggle:${DONE}.toggle}},\`done-shelf-header\`));break${block ? ` ${block}` : ""};`,
      },
      { start: shelfEnd, end: shelfEnd, text: "e.marker===`done-header`?`done`:" },
    ],
  };
}

function workingRowsIn(inHook, working) {
  const before0114 = inHook("working rows", new RegExp(`[,;](${ID})=(${ID})\\?${working}:${ID}\\(${working},(${ID})\\)[,;]`));
  if (!before0114.problem) {
    const [, workingRows, expanded, openRow] = before0114.match;
    return { workingRows, expanded, openRow };
  }
  const shelves = inHook(
    "working shelves",
    new RegExp(`[,;](${ID})=${ID}\\(\\{workingThreads:${working},[^;]*?workingShelfExpanded:(${ID}),[^;]*?workingRouteThreadKey:(${ID})[,}]`),
  );
  if (shelves.problem) return shelves;
  const [, built, expanded, openRow] = shelves.match;
  const rows = inHook("working rows", new RegExp(`[{,]visibleWorkingThreads:(${ID})\\}=${escapeId(built)}[,;]`));
  if (rows.problem) return rows;
  return { workingRows: rows.match[1], expanded, openRow };
}

function rowLookSite(source) {
  const rendered = (variant) => `;return\\(0,${ID}\\.jsx\\)\\(${ID},\\{(?:[^{}]*?,)?variant:\\${variant}[,}]`;
  const before0116 = single(
    source,
    new RegExp(
      `[,;](${ID})=(${ID})\\?${ID}\\?\`folder-multiline\`:\`folder\`:(${ID})===\`active\`\\|\\|\\3===\`pinned\`\\|\\|\\3===\`working\`\\?\`card\`:\`slim\`` +
        rendered(1),
    ),
    "row look",
  );
  if (!before0116.problem) {
    const { match } = before0116;
    return { match, folderParent: match[2], section: match[3], folderAt: match.index + 2 + match[1].length };
  }
  const grouped = single(
    source,
    new RegExp(
      `[,;](${ID})=(${ID})===\`active\`\\|\\|\\2===\`pinned\`\\|\\|\\2===\`working\`,(${ID})=${ID}\\.get\\(${ID}\\),` +
        `(${ID})=\\3\\?\`outline\`:(${ID})\\?${ID}\\?\`folder-multiline\`:\`folder\`:\\1\\?\`card\`:\`slim\`` +
        rendered(4),
    ),
    "row look",
  );
  if (grouped.problem) return grouped;
  const { match } = grouped;
  return { match, folderParent: match[5], section: match[2], folderAt: match.index + match[0].indexOf("`outline`:") + "`outline`:".length };
}

function activeGroupSites(source, { folders, hasFolders }) {
  const input = single(
    source,
    new RegExp(
      `\\((${ID})=${escapeId(folders)}===null\\?(${ID}):\\[\\],` +
        `(?=[^;]*;let ${ID};${ID}\\[\\d+\\]===\\1\\?${ID}=${ID}\\[\\d+\\]:\\(${ID}=\\[\`active\`,\\1\\])`,
    ),
    "groups of active threads",
  );
  if (input.problem) return input;
  const active = input.match[2];
  const place = single(
    source,
    new RegExp(
      `(?:\\((${ID})=${ID}\\(${escapeId(active)},\`active\`\\),[^;]*?;let (${ID})=\\1|let (${ID})=${ID}\\(${escapeId(active)},\`active\`\\)),(${ID});` +
        `if\\(${ID}\\[\\d+\\]===Symbol\\.for\\(\`react\\.memo_cache_sentinel\`\\)\\?\\(\\4=\\{kind:\`marker\`,marker:\`active-placeholder\`\\},${ID}\\[\\d+\\]=\\4\\):\\4=${ID}\\[\\d+\\],` +
        `((${ID})\\.push\\(\\4\\),\\6\\.push\\(\\.\\.\\.(${ID})\\))`,
    ),
    "groups place",
  );
  if (place.problem) return place;
  const rows = single(source, new RegExp(`\\{kind:\`thread\`,key:${ID},section:${ID},group:${ID}[,}]`), "group rows");
  if (rows.problem) return rows;
  const inOrder = input.match.index < rows.match.index && rows.match.index < place.match.index;
  if (!inOrder || hasFunction(source, input.match.index, place.match.index)) {
    return { problem: "groups: not in one component" };
  }
  const [, , rowsBefore0118, rowsSince0118, marker, pushes, list, rowsOfActive] = place.match;
  if (rowsOfActive !== (rowsBefore0118 || rowsSince0118)) return { problem: "groups place: not the active rows" };
  const pushesAt = place.match.index + place.match[0].length - pushes.length;
  const inputAt = input.match.index + 1 + input.match[1].length + 1;
  const rowsInputAt = place.match.index + place.match[0].indexOf(`(${active},\`active\`)`) + 1;
  return {
    edits: [
      { start: inputAt, end: input.match.index + input.match[0].length - 1, text: active },
      { start: rowsInputAt, end: rowsInputAt + active.length, text: `(${hasFolders}?${GROUPS_TOGETHER}(${active}):${active})` },
      {
        start: pushesAt,
        end: pushesAt + pushes.length,
        text: `${hasFolders}?(${list}.push(...${rowsOfActive}),${list}.push(${marker})):(${pushes})`,
      },
    ],
  };
}

function patchSidebarChunk(source, sections) {
  const unchanged = (problem, part) => ({ source, applied: false, problem, ...(part ? { part } : {}) });
  if (typeof source !== "string") return unchanged("not text");

  const selector = single(source, new RegExp(`function (${ID})\\(e\\)\\{return e\\.sidebarWorkingShelfEnabled\\}`), "setting");
  if (selector.problem) return unchanged(selector.problem);
  const setting = escapeId(selector.match[1]);

  const gate = single(
    source,
    new RegExp(`folderGroups:(${ID})(?:,${ID}:${ID})*\\}=e,(?:${ID}=[^,;{}()]*,)*?(${ID})=${ID}\\(${setting}\\)(&&(${ID})===null),`),
    "gate",
  );
  if (gate.problem) return unchanged(gate.problem);
  if (gate.match[1] !== gate.match[4]) return unchanged("gate: not the folder groups");
  const groups = escapeId(gate.match[1]);
  const gateStart = gate.match.index + gate.match[0].lastIndexOf(gate.match[3]);
  const hookEnd = Math.min(source.length, gate.match.index + HOOK_WINDOW);
  const inHook = (label, regex) => single(source, regex, label, gate.match.index, hookEnd);

  const nameInHook = (name) => {
    const found = new Set(allMatches(source.slice(gate.match.index, hookEnd), new RegExp(`[{,]${name}:(${ID})[,}]`)).map((match) => match[1]));
    return found.size === 1 ? { name: [...found][0] } : { problem: `${name}: ${found.size} names` };
  };
  const lists = {};
  for (const name of ["pinnedThreads", "activeThreads", "workingThreads"]) {
    const found = nameInHook(name);
    if (found.problem) return unchanged(found.problem);
    lists[name] = escapeId(found.name);
  }
  const folders = inHook("folders", new RegExp(`[,;](${ID})=${groups}===null\\?null:`));
  if (folders.problem) return unchanged(folders.problem);
  const folderList = escapeId(folders.match[1]);
  const shown = workingRowsIn(inHook, lists.workingThreads);
  if (shown.problem) return unchanged(shown.problem);
  const { workingRows } = shown;
  const callPart = sections.done ? "done" : sections.groups ? "groups" : null;
  const call = callPart
    ? inHook("folder call", new RegExp(`[,;]${folderList}=(${groups})===null\\?null:${ID}\\(${groups},(${lists.activeThreads}),${ID}\\)\\.map\\(`))
    : null;
  if (call?.problem) return unchanged(call.problem, callPart);
  const doneHooked = sections.done
    ? doneHookSites(source, {
        inHook,
        call,
        groupsOn: sections.groups,
        expanded: shown.expanded,
        openRow: shown.openRow,
        hookAt: selector.match.index,
      })
    : { edits: [] };
  if (doneHooked.problem) return unchanged(doneHooked.problem, "done");
  const keys = inHook(
    "keys",
    new RegExp(
      `[,;](${ID})=\\[(\\.\\.\\.${lists.pinnedThreads},\\.\\.\\.${folderList}===null\\?${lists.activeThreads}:)(${folderList}\\.flatMap\\(${ID}\\)),` +
        `\\.\\.\\.${escapeId(workingRows)},`,
    ),
  );
  if (keys.problem) return unchanged(keys.problem);
  if (hasFunction(source, gate.match.index, keys.match.index)) return unchanged("keys: not in the sidebar hook");
  const returned = inHook(
    "keyboard order",
    new RegExp(
      `\\{\\.\\.\\.${ID},(?:${ID}:${ID},)*?threads:${ID},[^{}]*?projectFolders:${folderList},` +
        `[^{}]*?orderedThreadKeys:${escapeId(keys.match[1])}\\.map\\(`,
    ),
  );
  if (returned.problem) return unchanged(returned.problem);
  // Nothing else in the hook sets the keyboard order over it.
  if (allMatches(source.slice(gate.match.index, hookEnd), /orderedThreadKeys:/).length !== 1) {
    return unchanged("keyboard order: set more than once");
  }
  const keysStart = keys.match.index + 1 + keys.match[1].length;

  const declared = single(
    source,
    new RegExp(
      `\\blet ((?:[^;{}()\`'"]*?,)?(${ID})=(${ID})!==null&&\\3\\.length>0),(?:${ID}=[^]{0,${ROWS_DECLARATION_GAP}}?,)?(${ID});` +
        `(?=${ID}:\\{let ${ID}=(?:${ID}|\\(${ID},${ID}\\)=>[^]{0,${ROWS_HELPER_LENGTH}}?);if\\(!\\2&&)`,
    ),
    "rows",
  );
  if (declared.problem) return unchanged(declared.problem);
  if (source.includes(FOLDERS_FLAG)) return unchanged("already changed");
  const F = declared.match[3];
  const rowList = declared.match[4];
  const K = escapeId(rowList);
  const flagEnd = declared.match.index + "let ".length + declared.match[1].length;
  const rows = single(
    source,
    new RegExp(`${K}=${ID}\\}let (${ID})=${K},(${ID});${ID}\\[\\d+\\]===\\1\\?\\2=${ID}\\[\\d+\\]:\\(\\2=\\1\\.map\\(`),
    "rows hand-off",
  );
  if (rows.problem) return unchanged(rows.problem);
  const render = single(source, new RegExp(`if\\(${escapeId(F)}!==null&&(${ID})\\.section===\`active\`\\)continue`), "render");
  if (render.problem) return unchanged(render.problem);

  // The spacing that keeps the shelves at the bottom of the sidebar.
  const working = single(source, /marker:`working-header`,className:`mt-auto`/, "working header");
  if (working.problem) return unchanged(working.problem);
  const snoozed = single(
    source,
    new RegExp(`marker:\`snoozed-header\`,className:(${ID})\\((${ID})\\.length===0&&\`mt-auto\`\\)`),
    "snoozed header",
  );
  if (snoozed.problem) return unchanged(snoozed.problem);
  const settled = single(
    source,
    new RegExp(`marker:\`settled-header\`,className:(${ID})\\((${ID})\\.length\\+(${ID})\\.length===0&&\`mt-auto\`\\)`),
    "settled header",
  );
  if (settled.problem) return unchanged(settled.problem);

  const look = rowLookSite(source);
  if (look.problem) return unchanged(look.problem);
  const parent = single(
    source,
    new RegExp(
      `(?<=[{,])navigationParent:(?:${ID}\\?\\.id\\?\\?)?(${ID})\\?\\?\\((${ID})===\`working\`(?:\\|\\|\\2===\`\\w+\`)*\\?\`shelf:\\$\\{\\2\\}\`:void 0\\)[,}]`,
    ),
    "working parent",
  );
  if (parent.problem) return unchanged(parent.problem);
  const lookEnd = look.match.index + look.match[0].length;
  const propsBetween = parent.match.index >= lookEnd ? source.slice(lookEnd, parent.match.index) : null;
  if (
    parent.match[1] !== look.folderParent ||
    parent.match[2] !== look.section ||
    !look.match[0].endsWith(",") ||
    propsBetween === null ||
    /[;{}]|\.jsxs?\)\(/.test(propsBetween)
  ) {
    return unchanged("working parent: not the rendered row's");
  }

  const flags = single(
    source,
    new RegExp(
      `if\\((${ID})!==\`card\`\\)\\{let (?:(${ID})=\\1===\`outline\`,)?(${ID})=\\1===\`folder-multiline\`(?:\\|\\|\\2)?,(${ID})=\\1===\`folder\`\\|\\|\\3,`,
    ),
    "row flags",
  );
  if (flags.problem) return unchanged(flags.problem);
  const [, , outline, twoLines, folderFlag] = flags.match;
  const A = escapeId(folderFlag);
  const icon = single(
    source,
    new RegExp(
      `(${ID})\\[(\\d+)\\]!==${A}\\|\\|(?:\\1\\[\\d+\\]!==${ID}\\|\\|)*\\1\\[\\d+\\]!==(${ID})\\.isActive\\|\\|\\1\\[\\d+\\]!==\\3\\.project\\|\\|(?:\\1\\[\\d+\\]!==${ID}\\|\\|)?\\1\\[\\d+\\]!==(${ID})\\?` +
        `\\(${ID}=${A}(\\|\\|!${ID}\\(\`projectIcon\`\\))?\\?null:\\(0,${ID}\\.jsx\\)\\(\`span\`,\\{className:${ID}\\(\`flex shrink-0 items-center transition-opacity\`,` +
        `\\(!\\3\\.isActive\\|\\|\\4===\`unsettle\`\\)&&(?:\`[^\`]*\`|${ID})\\),` +
        `children:\\3\\.project\\?\\(0,${ID}\\.jsx\\)\\(${ID},\\{project:\\3\\.project,(?:${ID}:${ID},)*className:\`size-4\`\\}\\):null\\}\\),\\1\\[\\2\\]=${A},`,
    ),
    "row icon",
  );
  if (icon.problem) return unchanged(icon.problem);
  const props = icon.match[3];
  const iconTurnedOff = icon.match[5] || "";
  const indent = single(
    source,
    new RegExp(
      `"data-sidebar-parent":(${ID})\\.navigationParent,[^{}]*?className:${ID}\\(${ID},` +
        (outline ? `${escapeId(outline)}&&${ID},` : "") +
        `${escapeId(twoLines)}\\?\`[^\`]*\`:\`[^\`]*\`,` +
        (outline ? `${escapeId(outline)}\\?\`ps-3\`:` : "") +
        `${A}&&\`ps-9\`\\)`,
    ),
    "row indent",
  );
  if (indent.problem) return unchanged(indent.problem);
  if (indent.match[1] !== props) return unchanged("row indent: not the row's own");
  const indentEnd = indent.match.index + indent.match[0].length;
  if (!(flags.match.index < icon.match.index && icon.match.index < indent.match.index) || hasFunction(source, flags.match.index, indentEnd)) {
    return unchanged("row: sites not in one component");
  }

  const componentSites = [rows, render, working, snoozed, settled, look].map((site) => site.match.index);
  if (componentSites.some((index) => index < declared.match.index)) return unchanged("rows: sites out of order");
  if (hasFunction(source, declared.match.index, Math.max(...componentSites))) return unchanged("rows: not in one component");

  const doneListed = sections.done ? doneListSites(source, { folderList: F, from: declared.match.index, doneLabel: doneHooked.doneLabel }) : { edits: [] };
  if (doneListed.problem) return unchanged(doneListed.problem, "done");

  // Whether there are project folders is recorded in the statement where
  // T3 Code itself reads them, in a name of the patch's own that no minified
  // name can be. The places that read it do so inside try, so a place that
  // cannot see it keeps T3 Code's own layout instead of failing. Every other
  // name is already used at the place it is added to, or checked by the Done
  // section's sites.
  const hasFolders = `(()=>{try{return ${FOLDERS_FLAG}===!0}catch{return!1}})()`;

  const grouped = sections.groups ? activeGroupSites(source, { folders: F, hasFolders }) : { edits: [] };
  if (grouped.problem) return unchanged(grouped.problem, "groups");
  const renderEnd = render.match.index + render.match[0].length - ")continue".length;
  const groupEdits = [...grouped.edits, { start: renderEnd, end: renderEnd, text: `&&!${render.match[1]}.group` }];

  // The rows hand-off: "}let Q=K,J;" becomes "}let Q=hasFolders?reorder(K):K,J;".
  const handOffStart = rows.match.index + rows.match[0].indexOf("}let ");
  const handOff = { index: handOffStart, Q: rows.match[1], J: rows.match[2] };

  const inSection = `([\`shelf:working\`,\`shelf:done\`,\`shelf:pinned\`].includes(${props}.navigationParent))`;
  const [cache, slot] = [icon.match[1], icon.match[2]];
  const a = folderFlag;
  const iconParts = [
    [`${cache}[${slot}]!==${a}||`, `${cache}[${slot}]!==""+${a}+${inSection}||`],
    [`=${a}${iconTurnedOff}?null:`, `=${a}&&!${inSection}${iconTurnedOff}?null:`],
    [`(!${props}.isActive||`, `(!${props}.isActive&&!${a}||`],
    [`${cache}[${slot}]=${a},`, `${cache}[${slot}]=""+${a}+${inSection},`],
  ];
  let iconText = icon.match[0];
  for (const [from, to] of iconParts) {
    if (iconText.split(from).length !== 2) return unchanged("row icon: not read once");
    iconText = iconText.replace(from, () => to);
  }
  const indentFrom = `${a}&&\`ps-9\`)`;
  const indentAt = indent.match.index + indent.match[0].length - indentFrom.length;

  const workingEdits = [
    // Show the Working section with the boring sidebar too.
    { start: gateStart, end: gateStart + gate.match[3].length, text: "" },
    // The first shelf at the bottom is Snoozed or Settled when there are folders.
    {
      start: working.match.index,
      end: working.match.index + working.match[0].length,
      text: `marker:\`working-header\`,className:${hasFolders}?\`${GROUP_LOOK_CLASS}\`:\`mt-auto\``,
    },
    {
      start: snoozed.match.index,
      end: snoozed.match.index + snoozed.match[0].length,
      text: `marker:\`snoozed-header\`,className:${snoozed.match[1]}((${hasFolders}||${snoozed.match[2]}.length===0)&&\`mt-auto\`)`,
    },
    {
      start: settled.match.index,
      end: settled.match.index + settled.match[0].length,
      text: `marker:\`settled-header\`,className:${settled.match[1]}(((${hasFolders}?0:${settled.match[2]}.length)+${settled.match[3]}.length===0)&&\`mt-auto\`)`,
    },
  ];

  const returnAt = returned.match.index + returned.match[0].lastIndexOf(",orderedThreadKeys:");
  const parentAt = parent.match.index + parent.match[0].indexOf(`${parent.match[1]}??(`) + `${parent.match[1]}??(`.length;
  const doneEdits = [
    ...doneHooked.edits,
    ...doneListed.edits,
    { start: returnAt, end: returnAt, text: `,${DONE}` },
  ];

  const plain = ["working", ...(sections.done ? ["done"] : []), ...(sections.pinned ? ["pinned"] : [])];
  const isPlain = plain.map((name) => `${look.section}===\`${name}\``).join("||");

  const lookEdits = [
    { start: icon.match.index, end: icon.match.index + icon.match[0].length, text: iconText },
    { start: indentAt, end: indentEnd, text: `${a}&&!${inSection}&&\`ps-9\`)` },
    {
      start: look.folderAt,
      end: look.folderAt + `${look.folderParent}?`.length,
      text: `${look.folderParent}||${hasFolders}&&(${isPlain})?`,
    },
    { start: parentAt, end: parentAt, text: `${hasFolders}&&(${isPlain})||` },
  ];
  const folderThreads = sections.groups ? `[...${GROUPS_TOGETHER}(${call.match[2]}).filter(e=>e.group),...${keys.match[3]}]` : keys.match[3];
  const hidden = [...(sections.done ? [`!${DONE}.threads.includes(e)`] : []), ...(sections.groups ? ["!e.group"] : [])];
  const callArguments = call && `(${call.match[1]},${call.match[2]}`;
  const callActiveEnd = call && call.match.index + call.match[0].indexOf(`${callArguments},`) + callArguments.length;

  const edits = [
    ...(sections.working ? workingEdits : []),
    ...(sections.done ? doneEdits : []),
    ...(sections.groups ? groupEdits : []),
    ...(sections.working || sections.done || sections.pinned ? lookEdits : []),
    ...(hidden.length > 0 ? [{ start: callActiveEnd, end: callActiveEnd, text: `.filter(e=>${hidden.join("&&")})` }] : []),
    { start: flagEnd, end: flagEnd, text: `,${FOLDERS_FLAG}=${F}!==null` },
    {
      start: keysStart,
      end: keys.match.index + keys.match[0].length,
      text:
        `=[...${folders.match[1]}!==null?${workingRows}:[],${sections.done ? `...${DONE}.rows,` : ""}` +
        `${keys.match[2]}${folderThreads},...${folders.match[1]}!==null?[]:${workingRows},`,
    },
    {
      start: handOff.index,
      end: handOff.index + `}let ${handOff.Q}=${rowList},${handOff.J};`.length,
      text:
        `}let ${handOff.Q}=${hasFolders}?${REORDER}(${rowList},${sections.done ? `${DONE}.items` : "[]"})` +
        `:${rowList},${handOff.J};`,
    },
  ].sort((a, b) => a.start - b.start);

  for (let i = 1; i < edits.length; i += 1) {
    if (edits[i].start < edits[i - 1].end) return unchanged("sites overlap");
  }
  let patched = "";
  let cursor = 0;
  for (const edit of edits) {
    patched += source.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  patched += source.slice(cursor);
  return { source: patched, applied: true };
}

// Page.reload without the cache covers the scripts of the load itself. T3 Code
// loads its start page's script later, so the browser must forget its copy too.
async function forgetScripts(send, sessionId) {
  await send("Network.setCacheDisabled", { cacheDisabled: true }, sessionId);
  await send("Network.setCacheDisabled", { cacheDisabled: false }, sessionId);
}

function createWorkingShelfService({ send, sections, home = () => false, hidden = () => [], ungroupAgentLaunches = () => false, log = () => {} } = {}) {
  const logged = new Set();
  const logOnce = (message) => {
    if (logged.has(message)) return;
    logged.add(message);
    log(`T3 Code's scripts: ${message}`);
  };

  const isOn = (wanted) => wanted.working || wanted.done || wanted.pinned || wanted.groups;

  function patchSidebar(text, wanted) {
    const result = patchSidebarChunk(text, wanted);
    if (result.applied || !result.part) return result;
    const rest = { ...wanted, [result.part]: false };
    if (!isOn(rest)) return result;
    logOnce(`T3 Code's sidebar code was not recognized for ${PART_NAMES[result.part]} (${result.problem})`);
    return patchSidebar(text, rest);
  }
  function applySteps(text, steps) {
    let result = { applied: false, source: text, changed: [] };
    for (const step of steps) {
      const next = step.patch(result.source);
      if (!next.applied) {
        logOnce(`T3 Code's ${step.name} code was not recognized (${next.problem})`);
        continue;
      }
      result = { applied: true, source: next.source, changed: [...result.changed, step.changed] };
    }
    return result.applied ? result : null;
  }
  const pullRequestRows = "the pull request cards show their rows like the issue cards";
  const issueRowStep = { name: "issue row", patch: patchIssueRows, changed: pullRequestRows };
  function patchMain(text) {
    const rowEditor = text.includes(ROW_EDITOR_MARKER);
    const wanted = { ...sections(), ...(rowEditor ? { pinned: false } : {}), groups: text.includes(GROUPS_MARKER) };
    return applySteps(text, [
      ...(isOn(wanted) ? [{ name: "sidebar", patch: (code) => patchSidebar(code, wanted), changed: "changed in the boring sidebar" }] : []),
      { name: "sidebar popup", patch: patchSidebarPopups, changed: "the sidebar's popups open toward the conversation" },
      ...(rowEditor
        ? [
            { name: "card row", patch: patchBoringCardRows, changed: "the boring sidebar shows its threads in the rows set in T3 Code's row editor" },
            { name: "growing title", patch: patchGrowingTopTitles, changed: "a wrapped title on the top line takes a second line only when it needs one" },
          ]
        : []),
      ...(text.includes(ISSUE_ROW_MARKER) ? [issueRowStep] : []),
      ...(hidden().length > 0
        ? [{ name: "hidden projects", patch: (code) => patchHiddenProjects(code, hidden()), changed: "the hidden projects left the sidebar" }]
        : []),
      ...(ungroupAgentLaunches()
        ? [{ name: "thread watcher", patch: patchAgentGroups, changed: "the fix can take a launched thread out of the group T3 Code made for it" }]
        : []),
    ]);
  }
  function patchCards(text) {
    if (!text.includes(CARDS_MARKER)) return null;
    return applySteps(text, [
      { name: "card alignment", patch: patchCardAlignment, changed: "the issue and pull request cards keep their alignment on either side" },
      { name: "pull request row", patch: patchCardRows, changed: pullRequestRows },
      ...(text.includes(ISSUE_ROW_MARKER) ? [issueRowStep] : []),
    ]);
  }
  const scripts = {
    sidebar: { name: "sidebar", isOn: () => true, patch: patchMain },
    home: { name: "start page", isOn: home, patch: (text) => (home() ? patchHomeRoute(text, hidden()) : null), changed: "the Home page was added" },
    cards: { name: "card", isOn: () => true, patch: patchCards },
    issueRows: { name: "issue row", isOn: () => true, patch: (text) => (text.includes(ISSUE_ROW_MARKER) ? applySteps(text, [issueRowStep]) : null) },
    selection: {
      name: "selection actions",
      isOn: () => true,
      patch: patchSelectionActions,
      changed: "the actions on selected text open above the selection",
    },
    menu: { name: "context menu", isOn: () => true, patch: patchPageMenu, changed: "right-click menus open in T3 Code's own menu" },
    groups: {
      name: "project groups",
      isOn: () => hidden().length > 0,
      patch: (text) => patchHiddenProjectGroups(text, hidden()),
      changed: "the hidden projects left the sidebar",
    },
  };

  async function enable() {
    try {
      await send("Fetch.enable", {
        patterns: [URL_PATTERN, ROUTE_URL_PATTERN, ...CARDS_URL_PATTERNS, GROUPS_URL_PATTERN, ISSUE_ROWS_URL_PATTERN, SELECTION_URL_PATTERN, ...MENU_URL_PATTERNS].map((urlPattern) => ({ urlPattern, resourceType: "Script", requestStage: "Response" })),
      });
      return true;
    } catch (error) {
      logOnce(`could not watch T3 Code's script: ${error.message}`);
      return false;
    }
  }

  async function handlePaused(params = {}) {
    const requestId = params.requestId;
    if (!requestId) return;
    const pass = () =>
      send("Fetch.continueRequest", { requestId }).catch((error) => {
        logOnce(`could not pass T3 Code's script on: ${error.message}`);
      });
    const url = params.request?.url || "";
    const script = ROUTE_URL.test(url)
      ? scripts.home
      : CARDS_URL.test(url)
        ? scripts.cards
        : GROUPS_URL.test(url)
          ? scripts.groups
          : ISSUE_ROWS_URL.test(url)
            ? scripts.issueRows
            : SELECTION_URL.test(url)
              ? scripts.selection
              : MENU_URL.test(url)
                ? scripts.menu
                : scripts.sidebar;
    try {
      if (!script.isOn() || params.responseStatusCode !== 200 || params.responseErrorReason) return await pass();
      const body = await send("Fetch.getResponseBody", { requestId });
      const text = body.base64Encoded ? Buffer.from(body.body || "", "base64").toString("utf8") : body.body || "";
      const result = script.patch(text);
      if (!result) return await pass();
      if (!result.applied) {
        logOnce(`T3 Code's ${script.name} code was not recognized (${result.problem})`);
        return await pass();
      }

      const responseHeaders = (params.responseHeaders || []).filter(
        (header) => !/^(content-length|content-encoding)$/i.test(header.name || ""),
      );
      await send("Fetch.fulfillRequest", {
        requestId,
        responseCode: params.responseStatusCode,
        responseHeaders,
        body: Buffer.from(result.source, "utf8").toString("base64"),
      });
      for (const message of result.changed || [script.changed]) logOnce(message);
    } catch (error) {
      logOnce(`T3 Code's script was passed on unchanged: ${error.message}`);
      await pass();
    }
  }

  // Reloads T3 Code's windows without the cache, so each one loads the
  // sidebar script again and gets it as the switch now says. Only the windows
  // reload: T3 Code's server, and the sessions it runs, keep running.
  async function reloadWindows(sessionIds) {
    let reloaded = 0;
    for (const sessionId of sessionIds) {
      try {
        await forgetScripts(send, sessionId);
        await send("Page.reload", { ignoreCache: true }, sessionId);
        reloaded += 1;
      } catch (error) {
        logOnce(`a window could not be reloaded: ${error.message}`);
      }
    }
    return reloaded;
  }

  return { enable, handlePaused, reloadWindows };
}

module.exports = { URL_PATTERN, GROUP_LOOK_CLASS, GROUPS_MARKER, patchSidebarChunk, createWorkingShelfService, forgetScripts };
