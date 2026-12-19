"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ID = "[\\w$]+";
const PAGE_HOOK = "t3RtlFixUngroupThread$";
const POLL_MS = 1000;
const LOCAL_LAUNCH = /^spawn-group:launch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHILD = "spawn-group:child:";

const NEWEST = "SELECT max(sequence) AS sequence FROM orchestration_events";
const SPAWNS = `
  SELECT sequence, stream_id, command_id, payload_json FROM orchestration_events
  WHERE sequence > ? AND sequence <= ? AND command_id LIKE 'spawn-group:%'
  ORDER BY sequence`;

function parse(json) {
  try {
    const value = JSON.parse(json);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function groupOf(thread) {
  const group = thread?.group;
  return group && typeof group.id === "string" && typeof group.name === "string" ? { id: group.id, name: group.name } : null;
}

function agentGroupRemovals(made, spawns) {
  const removals = [];
  for (const row of spawns) {
    const group = groupOf(parse(row.payload_json));
    if (!group || typeof row.command_id !== "string") continue;
    if (LOCAL_LAUNCH.test(row.command_id)) made.add(group.id);
    else if (!row.command_id.startsWith(CHILD) || !made.has(group.id)) continue;
    removals.push({ threadId: row.stream_id, group });
  }
  return removals;
}

function createAgentGroupsWatcher({ send, log = () => {}, userdata, pages, isOn }) {
  const logged = new Set();
  const logOnce = (message) => {
    if (logged.has(message)) return;
    logged.add(message);
    log(`Groups of launched threads: ${message}`);
  };
  let last = null;
  let made = new Set();
  let busy = false;
  let timer = null;

  function read() {
    const { DatabaseSync } = require("node:sqlite");
    const database = new DatabaseSync(path.join(userdata, "statev2.sqlite"), { readOnly: true });
    try {
      const newest = database.prepare(NEWEST).get()?.sequence ?? 0;
      const spawns = last === null ? [] : database.prepare(SPAWNS).all(last, newest);
      last = newest;
      return agentGroupRemovals(made, spawns);
    } finally {
      database.close();
    }
  }

  async function ungroup(sessionId, environmentId, removal) {
    const request = JSON.stringify({ environmentId, threadId: removal.threadId, expectedGroup: removal.group });
    const expression = `typeof globalThis.${PAGE_HOOK}==="function"?globalThis.${PAGE_HOOK}(${request}):"missing"`;
    try {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (exceptionDetails || result?.value !== "Success") logOnce(`T3 Code did not take a thread out of a group: ${result?.value ?? exceptionDetails?.text}`);
    } catch (error) {
      logOnce(`a thread could not be taken out of a group: ${error.message}`);
    }
  }

  async function tick() {
    if (busy) return;
    const sessionId = pages()[0];
    if (!isOn() || !sessionId) {
      last = null;
      made = new Set();
      return;
    }
    busy = true;
    try {
      const removals = read();
      if (removals.length === 0) return;
      const environmentId = fs.readFileSync(path.join(userdata, "environment-id"), "utf8").trim();
      for (const removal of removals) await ungroup(sessionId, environmentId, removal);
    } catch (error) {
      logOnce(`T3 Code's database could not be read: ${error.message}`);
    } finally {
      busy = false;
    }
  }

  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(() => void tick(), POLL_MS);
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = null;
      last = null;
      made = new Set();
    },
  };
}

function patchAgentGroups(source) {
  const unchanged = (problem) => ({ source, applied: false, problem });
  if (typeof source !== "string") return unchanged("not text");
  if (source.includes(PAGE_HOOK)) return unchanged("already changed");
  const watcher = [...source.matchAll(new RegExp(`function ${ID}\\((${ID})\\)\\{let ${ID}=new Set(?:,${ID}=\\[\\])?;return \\1\\.subscribe\\(${ID}\\.threadShellsAtom,`, "g"))];
  if (watcher.length !== 1) return unchanged(`thread watcher: ${watcher.length} matches`);
  const [found, registry] = watcher[0];
  const bodyAt = watcher[0].index + found.indexOf("{") + 1;
  const visit = [
    ...source
      .slice(bodyAt, bodyAt + 1000)
      .matchAll(new RegExp(`(${ID})\\(${registry.replace(/\$/g, "\\$")},(${ID})\\.visit,\\{environmentId:${ID}\\.environmentId,input:\\{threadId:`, "g")),
  ];
  if (visit.length !== 1) return unchanged(`thread visit command: ${visit.length} matches`);
  const [, invoke, commands] = visit[0];
  const hook =
    `globalThis.${PAGE_HOOK}=t3RtlFixRequest$=>${invoke}(${registry},${commands}.setGroup,` +
    `{environmentId:t3RtlFixRequest$.environmentId,input:{threadId:t3RtlFixRequest$.threadId,group:null,expectedGroup:t3RtlFixRequest$.expectedGroup}},` +
    `{reportFailure:!1}).then(t3RtlFixExit$=>t3RtlFixExit$._tag);`;
  return { source: source.slice(0, bodyAt) + hook + source.slice(bodyAt), applied: true };
}

module.exports = { PAGE_HOOK, createAgentGroupsWatcher, patchAgentGroups };
