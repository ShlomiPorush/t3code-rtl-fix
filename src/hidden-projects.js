"use strict";

const path = require("node:path");

const ID = "[\\w$]+";
const PROJECT_ID = /^[A-Za-z0-9:_-]{1,128}$/;
const HIDE = "t3RtlFixHideProjects$";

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

function patchHiddenProjects(source, hidden) {
  const unchanged = (problem) => ({ source, applied: false, problem });
  if (typeof source !== "string") return unchanged("not text");
  if (!Array.isArray(hidden) || hidden.length === 0) return unchanged("no hidden projects");
  if (source.includes(HIDE)) return unchanged("already changed");

  const returned = single(
    source,
    new RegExp(`\\(${ID}=\\{projects:${ID},serverConfigs:${ID},projectGroups:(${ID}),environmentLabelById:${ID},`),
    "project groups",
  );
  if (returned.problem) return unchanged(returned.problem);
  const hookAt = source.lastIndexOf("function ", returned.match.index);
  const hook = source.slice(hookAt, returned.match.index);
  if (!/^function [\w$]+\(\)\{/.test(hook) || !hook.includes("`Add project`") || !hook.includes("`All projects`")) {
    return unchanged("project groups: not the sidebar's hook");
  }
  const built = single(hook, new RegExp(`,${escapeId(returned.match[1])}=(${ID})\\(\\),`), "project groups builder");
  if (built.problem) return unchanged(built.problem);
  const builder = single(source, new RegExp(`function ${escapeId(built.match[1])}\\(\\)\\{`), "project groups builder function");
  if (builder.problem) return unchanged(builder.problem);
  const builderAt = builder.match.index;
  const builderLength = source.slice(builderAt + 1).search(/\}\s*function /);
  if (builderLength < 0) return unchanged("project groups builder: no end");
  const builderEnd = builderAt + 1 + builderLength;
  const grouped = single(
    source,
    new RegExp(`\\{projects:${ID}===\`manual\`\\?${ID}:(${ID}),groupScratchProjects:`),
    "grouped projects",
    builderAt,
    builderEnd,
  );
  if (grouped.problem) return unchanged(grouped.problem);
  const listed = single(
    source,
    new RegExp(`,${escapeId(grouped.match[1])}=(${ID}\\(\\)),`),
    "grouped projects declaration",
    builderAt,
    grouped.match.index,
  );
  if (listed.problem) return unchanged(listed.problem);
  const projectsAt = listed.match.index + `,${grouped.match[1]}=`.length;

  const taken = single(
    source,
    new RegExp(`[,;]\\{projects:(${ID}),serverConfigs:${ID},projectGroups:${ID},environmentLabelById:${ID},`),
    "sidebar projects",
  );
  if (taken.problem) return unchanged(taken.problem);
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
  const declared = single(
    source,
    new RegExp(`,${escapeId(scope)}=(${ID}\\?null:${ID}),`),
    "sidebar scope",
    taken.match.index,
    rows.match.index,
  );
  if (declared.problem) return unchanged(declared.problem);
  const scopeAt = declared.match.index + `,${scope}=`.length;

  const edits = [
    { start: builderAt, end: builderAt, text: hideFunction(hidden) },
    { start: projectsAt, end: projectsAt + listed.match[1].length, text: `${HIDE}(\`projects\`,${listed.match[1]})` },
    {
      start: scopeAt,
      end: scopeAt + declared.match[1].length,
      text: `${HIDE}(\`scope\`,${declared.match[1]},${taken.match[1]})`,
    },
  ].sort((a, b) => a.start - b.start);

  let patched = "";
  let cursor = 0;
  for (const edit of edits) {
    patched += source.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return { source: patched + source.slice(cursor), applied: true };
}

module.exports = { PROJECT_ID, patchHiddenProjects, readProjects };
