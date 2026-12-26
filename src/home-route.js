"use strict";

// Puts the Home page on T3 Code's start route, in place of the component that
// forwards to a new thread. That component stays in the code: Home shows it
// when there are no projects, and when Home itself fails.
//
// Home is added to T3 Code's own script for the route and gets T3 Code's own
// hooks, so its projects and threads are live. Every site must match exactly
// once. Otherwise the code is passed on byte for byte, so a T3 Code update
// turns Home off instead of breaking the start page. Names are read from the
// code around stable strings, because the minified names change with every
// build.

const { homeView, HOME_CSS } = require("./home-view");
const { GITHUB_MARK, ICONS } = require("./repo-status");

const ROW_ICONS = { github: GITHUB_MARK, states: { "issue-open": ICONS["issue-open"], "pull-open": ICONS["pull-open"], "pull-draft": ICONS["pull-draft"], security: ICONS.security, deployment: ICONS.deployment } };

const ID = "[\\w$]+";
const ROUTE_URL_PATTERN = "t3code://app/assets/_chat.index-*.js";
const ROUTE_URL = /^t3code:\/\/app\/assets\/_chat\.index-[^/]*\.js$/;

const escapeId = (name) => name.replace(/\$/g, "\\$");

function single(source, regex, label) {
  const found = [...source.matchAll(new RegExp(regex.source, "g"))];
  if (found.length !== 1) throw new Error(`${label}: ${found.length} matches`);
  return found[0];
}

function isModuleName(source, name) {
  const id = escapeId(name);
  return new RegExp(`\\bimport\\{(?:[^}]*[\\s,])?${id}[,}]|\\bfunction ${id}\\(|[;,]var (?:[^;]*,)?${id}=|;var ${id}=`).test(source);
}

// The source of the function that holds a place. Minified components are
// declared one after another at the top of the module.
function functionAt(source, index) {
  const start = source.lastIndexOf("function ", index);
  const next = source.slice(index).search(/}(?:function |export{)/);
  if (start < 0 || next < 0) throw new Error("no function around a place");
  return source.slice(start, index + next + 1);
}

function nameInForward(source, forward, place, name, label) {
  const holder = functionAt(source, place.index);
  if (holder === forward) return name;
  const [, helper, parameters] = /^function ([\w$]+)\(([^()]*)\)\{/.exec(holder) || [];
  if (!helper) throw new Error(`${label}: not in a helper`);
  const call = single(forward, new RegExp(`=${escapeId(helper)}\\((${ID}(?:,${ID})*)\\)`), `${label} helper call`);
  const passed = call[1].split(",")[parameters.split(",").indexOf(name)];
  if (!passed) throw new Error(`${label}: not passed to its helper`);
  return passed;
}

function names(source) {
  const react = single(source, new RegExp(`\\(0,(${ID})\\.useEffectEvent\\)`), "react");
  const forward = functionAt(source, react.index);
  const component = /^function ([\w$]+)\(\)\{/.exec(forward)?.[1];
  if (!component) throw new Error("forward: not a component");
  const hook = (variable, label) => single(forward, new RegExp(`[,; ]${escapeId(variable)}=(${ID})\\(\\)`), label)[1];
  const path = single(source, new RegExp(`(${ID})\\.state\\.location\\.pathname===\`/\``), "start path");
  const router = nameInForward(source, forward, path, path[1], "start path");
  const sorted = single(
    forward,
    new RegExp(`=${ID}\\((?:(${ID})\\.filter\\(${ID}\\),(${ID}),\`updated_at\`|\\{projects:(${ID}),threads:(${ID}),connectedEnvironmentIds:${ID},primary:${ID}\\})\\)`),
    "projects",
  );
  const opened = single(source, new RegExp(`(${ID})\\((?:(${ID})\\((${ID})\\)|(${ID})),\\{replace:!0\\}\\)\\.then\\(`), "new thread");
  const newThread = nameInForward(source, forward, opened, opened[1], "new thread");
  const readyMachine = opened[2];
  const reference = single(
    functionAt(source, opened.index),
    new RegExp(`let ${escapeId(opened[3] || opened[4])}=(${ID})\\((${ID})\\.environmentId,\\2\\.id\\)`),
    "project reference",
  );
  const empty = single(forward, new RegExp(`=(${ID})\\?\\(0,(${ID})\\.jsx\\)\\(${ID},\\{\\}\\):null`), "no projects");

  const framed = single(
    source,
    new RegExp(`\\(0,${escapeId(empty[2])}\\.jsxs\\)\\((${ID}),\\{\\.\\.\\.${ID},role:\`main\`,className:\`([^\`]*)\``),
    "page frame",
  );
  const failure = functionAt(source, framed.index);
  const header = single(failure, new RegExp(`=(${ID})\\?\\(0,${escapeId(empty[2])}\\.jsx\\)\\((${ID}),\\{electron:!0\\}\\):null`), "page header");

  const route = single(source, new RegExp(`\\(0,${escapeId(empty[2])}\\.jsx\\)\\(${escapeId(component)},\\{\\}\\)`), "route");
  const routeComponent = functionAt(source, route.index);
  return {
    route,
    component,
    jsx: empty[2],
    mainScript: single(source, /from"\.\/(main-[\w$-]+\.js)"/, "main script")[1],
    scripts: [...new Set([...source.matchAll(/from"\.\/([\w$.-]+\.js)"/g)].map((match) => match[1]))],
    frameClass: framed[2],
    module: {
      React: react[1],
      useProjects: hook(sorted[1] || sorted[3], "projects hook"),
      useThreads: hook(sorted[2] || sorted[4], "threads hook"),
      useBootstrapped: hook(empty[1], "bootstrap hook"),
      useNewThread: hook(newThread, "new thread hook"),
      useRouter: hook(router, "router hook"),
      useEnvironments: single(routeComponent, new RegExp(`\\{environments:${ID},isReady:${ID}\\}=(${ID})\\(\\)`), "environments hook")[1],
      projectReference: reference[1],
      ...(readyMachine ? { readyMachine } : {}),
      Frame: framed[1],
      focusProps: single(failure, new RegExp(`=(${ID})\\(\`home\`,1,`), "page focus")[1],
      Header: header[2],
      electron: header[1],
    },
  };
}

function patchHomeRoute(source, hiddenProjects = []) {
  try {
    const found = names(source);
    const foreign = Object.keys(found.module).find((key) => !isModuleName(source, found.module[key]));
    if (foreign) throw new Error(`${foreign} is not a name of the module`);
    const exported = single(source, /export\{[^}]*\};?\s*(?:\/\/[^\n]*\s*)?$/, "export");
    const given = Object.entries(found.module).map(([key, name]) => `${key}:${name}`).join(",");
    const scripts = [found.mainScript, ...found.scripts.filter((script) => script !== found.mainScript)];
    const added =
      scripts.map((script, index) => `import*as t3RtlHomeModule${index}$ from"./${script}";`).join("") +
      `const t3RtlHome$=(${homeView.toString()})({${given},modules:[${scripts.map((_, index) => `t3RtlHomeModule${index}$`).join(",")}],` +
      `frameClass:${JSON.stringify(found.frameClass)},css:${JSON.stringify(HOME_CSS)},rowIcons:${JSON.stringify(ROW_ICONS)},` +
      `hiddenProjects:${JSON.stringify(hiddenProjects)}});`;
    const { route } = found;
    return {
      applied: true,
      source:
        source.slice(0, route.index) +
        `(0,${found.jsx}.jsx)(t3RtlHome$,{native:${found.component}})` +
        source.slice(route.index + route[0].length, exported.index) +
        added +
        source.slice(exported.index),
    };
  } catch (error) {
    return { applied: false, source, problem: error.message };
  }
}

module.exports = { ROUTE_URL, ROUTE_URL_PATTERN, patchHomeRoute };
