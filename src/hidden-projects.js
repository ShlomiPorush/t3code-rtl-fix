"use strict";

const path = require("node:path");

const ID = "[\\w$]+";
const PROJECT_ID = /^[A-Za-z0-9:_-]{1,128}$/;
const HIDE = "t3RtlFixHideProjects$";
const SCOPE = "t3RtlFixScope$";

const PROJECTS = `
  SELECT project_id AS id, title, workspace_root AS root FROM projection_projects
  WHERE deleted_at IS NULL AND archived_at IS NULL
  ORDER BY title COLLATE NOCASE, project_id`;

function readProjects(userdata) {
  const { DatabaseSync } = require("node:sqlite");
  const database = new DatabaseSync(path.join(userdata, "statev2.sqlite"), { readOnly: true });
  try {
    return database
      .prepare(PROJECTS)
      .all()
      .filter((row) => typeof row.id === "string" && PROJECT_ID.test(row.id) && typeof row.title === "string")
      .map((row) => ({ id: row.id, title: row.title, root: typeof row.root === "string" ? row.root : "" }));
  } finally {
    database.close();
  }
}

function escapeId(name) {
  return name.replace(/\$/g, "\\$");
}

function single(source, regex, label, from = 0, to = source.length) {
  const found = [...source.slice(from, to).matchAll(new RegExp(regex.source, "g"))];
  if (found.length !== 1) return { problem: `${label}: ${found.length} matches` };
  found[0].index += from;
  return { match: found[0] };
}

function hideFunction(hidden) {
  return (
    `function ${HIDE}(kind,value,projects){` +
    `const state=${HIDE}.state||(${HIDE}.state={hidden:new Set(${JSON.stringify(hidden)}),projects:new WeakMap,scope:new WeakMap});` +
    "const hidden=state.hidden,source=kind===`scope`&&value===null?projects:value;" +
    "if(source===null||typeof source!==`object`)return value;" +
    "const cache=state[kind];let kept=cache.get(source);if(kept)return kept;" +
    "if(kind===`projects`)kept=source.filter(p=>!hidden.has(p.id));" +
    "else if(value===null)kept=new Set(source.filter(p=>!hidden.has(p.id)).map(p=>`${p.environmentId}:${p.id}`));" +
    "else kept=new Set([...source].filter(k=>!hidden.has(k.slice(k.indexOf(`:`)+1))));" +
    "cache.set(source,kept);return kept}"
  );
}

const GROUPS_URL_PATTERN = "t3code://app/assets/useSidebarProjectGroups-*.js";
const GROUPS_URL = /^t3code:\/\/app\/assets\/useSidebarProjectGroups-[^/]*\.js$/;

function refused(source, hidden) {
  if (typeof source !== "string") return "not text";
  if (!Array.isArray(hidden) || hidden.length === 0) return "no hidden projects";
  if (source.includes(HIDE)) return "already changed";
  return null;
}

function applyEdits(source, edits) {
  let patched = "";
  let cursor = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    patched += source.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return patched + source.slice(cursor);
}

function builderEdit(source, builderAt) {
  const builderLength = source.slice(builderAt + 1).search(/\}\s*function /);
  if (builderLength < 0) return { problem: "project groups builder: no end" };
  const builderEnd = builderAt + 1 + builderLength;
  const grouped = single(
    source,
    new RegExp(`\\{projects:${ID}===\`manual\`\\?${ID}:(${ID}),(?:excludedEnvironmentIds:${ID},)?groupScratchProjects:`),
    "grouped projects",
    builderAt,
    builderEnd,
  );
  if (grouped.problem) return grouped;
  const listed = single(
    source,
    new RegExp(`,${escapeId(grouped.match[1])}=(${ID}\\(\\)),`),
    "grouped projects declaration",
    builderAt,
    grouped.match.index,
  );
  if (listed.problem) return listed;
  const projectsAt = listed.match.index + `,${grouped.match[1]}=`.length;
  return { edit: { start: projectsAt, end: projectsAt + listed.match[1].length, text: `${HIDE}(\`projects\`,${listed.match[1]})` } };
}

function patchHiddenProjectGroups(source, hidden) {
  const unchanged = (problem) => ({ source, applied: false, problem });
  const refusal = refused(source, hidden);
  if (refusal) return unchanged(refusal);
  const grouped = single(source, new RegExp(`\\{projects:${ID}===\`manual\`\\?${ID}:${ID},(?:excludedEnvironmentIds:${ID},)?groupScratchProjects:`), "grouped projects");
  if (grouped.problem) return unchanged(grouped.problem);
  const builderAt = source.lastIndexOf("function ", grouped.match.index);
  if (!/^function [\w$]+\((?:[\w$]+)?\)\{/.test(source.slice(builderAt))) return unchanged("grouped projects: not in a hook");
  const projects = builderEdit(source, builderAt);
  if (projects.problem) return unchanged(projects.problem);
  return {
    source: applyEdits(source, [{ start: builderAt, end: builderAt, text: hideFunction(hidden) }, projects.edit]),
    applied: true,
  };
}

function scopeEdits(source, { scope, hiddenScope, from, to }) {
  const name = escapeId(scope);
  const before0118 = single(source, new RegExp(`,${name}=(${ID}\\?null:${ID}),`), "sidebar scope", from, to);
  if (!before0118.problem) {
    const [, value] = before0118.match;
    const start = before0118.match.index + `,${scope}=`.length;
    return { edits: [{ start, end: start + value.length, text: hiddenScope(value) }] };
  }
  const destructured = single(
    source,
    new RegExp(`,\\{projectScopeKeys:${ID},projectGroups:${ID},scopedProjectKeys:(${name})\\}=(${ID})===null\\?${ID}:${ID}\\(\\2\\)(?=,)`),
    "sidebar scope",
    from,
    to,
  );
  if (destructured.problem) return destructured;
  const { match } = destructured;
  const taken = match.index + match[0].indexOf(`${scope}}=`);
  const end = match.index + match[0].length;
  return {
    edits: [
      { start: taken, end: taken + scope.length, text: SCOPE },
      { start: end, end, text: `,${scope}=${hiddenScope(SCOPE)}` },
    ],
  };
}

function patchHiddenProjects(source, hidden) {
  const unchanged = (problem) => ({ source, applied: false, problem });
  const refusal = refused(source, hidden);
  if (refusal) return unchanged(refusal);

  const returned = single(
    source,
    new RegExp(`\\(${ID}=\\{(?:environments:${ID},)?projects:${ID},serverConfigs:${ID},projectGroups:(${ID}),environmentLabelById:${ID},`),
    "project groups",
  );
  if (returned.problem) return unchanged(returned.problem);
  const hookAt = source.lastIndexOf("function ", returned.match.index);
  const hook = source.slice(hookAt, returned.match.index);
  const taken = single(
    source,
    new RegExp(`[,;]\\{(?:environments:${ID},)?projects:(${ID}),serverConfigs:${ID},projectGroups:${ID},environmentLabelById:${ID}(?:,[^{}]*)?\\}=(${ID})\\((?:${ID})?\\)`),
    "sidebar projects",
  );
  if (taken.problem) return unchanged(taken.problem);
  if (!new RegExp(`^function ${escapeId(taken.match[2])}\\((?:${ID})?\\)\\{`).test(hook)) return unchanged("project groups: not the sidebar's hook");
  const built = single(hook, new RegExp(`,${escapeId(returned.match[1])}=(${ID})\\((?:${ID})?\\),`), "project groups builder");
  if (built.problem) return unchanged(built.problem);
  const builderName = escapeId(built.match[1]);
  const builder = single(source, new RegExp(`function ${builderName}\\((?:${ID})?\\)\\{`), "project groups builder function");
  let projects = null;
  if (builder.problem) {
    const imported = new RegExp(`import\\{[^}]* as ${builderName}[,}][^;]*?from"\\./useSidebarProjectGroups-[^"/]*\\.js"`);
    if (!imported.test(source)) return unchanged(builder.problem);
  } else {
    projects = builderEdit(source, builder.match.index);
    if (projects.problem) return unchanged(projects.problem);
  }
  const hideAt = builder.problem ? hookAt : builder.match.index;

  const rows = single(
    source,
    new RegExp(
      `\\}=${ID}\\(\\{projectScopeKey:${ID},scopedProjectKeys:(${ID}),serverConfigs:${ID},connectedEnvironmentIds:${ID},` +
        `optimisticDrop:${ID},threads:${ID},`,
    ),
    "sidebar rows",
  );
  if (rows.problem) return unchanged(rows.problem);
  if (rows.match.index < taken.match.index) return unchanged("sidebar rows: before the sidebar's projects");
  const scope = rows.match[1];
  const hiddenScope = (value) => `${HIDE}(\`scope\`,${value},${taken.match[1]})`;
  const scoped = scopeEdits(source, { scope, hiddenScope, from: taken.match.index, to: rows.match.index });
  if (scoped.problem) return unchanged(scoped.problem);

  const edits = [
    { start: hideAt, end: hideAt, text: hideFunction(hidden) },
    ...(projects ? [projects.edit] : []),
    ...scoped.edits,
  ];
  return { source: applyEdits(source, edits), applied: true };
}

module.exports = { GROUPS_URL, GROUPS_URL_PATTERN, PROJECT_ID, patchHiddenProjectGroups, patchHiddenProjects, readProjects };
