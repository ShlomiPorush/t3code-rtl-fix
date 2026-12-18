"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { isChatWidth } = require("./chat-width");
const { PROJECT_ID } = require("./hidden-projects");

const INSTANCE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_FILE_BYTES = 256 * 1024;
const PREFERRED_FILE = "preferred-accounts.json";

const DEFAULTS = Object.freeze({
  rtlLayout: true,
  repoStatus: true,
  usageLimits: true,
  usageHiddenAccounts: Object.freeze([]),
  chatWidth: null,
  hideThreadDetailsWithPanel: false,
  boringWorkingShelf: false,
  boringDoneShelf: false,
  boringPlainPinned: false,
  homePage: false,
  groupAgentLaunches: false,
  hiddenProjects: Object.freeze([]),
});
const BOOLEAN_KEYS = new Set(["rtlLayout", "repoStatus", "usageLimits", "hideThreadDetailsWithPanel", "boringWorkingShelf", "boringDoneShelf", "boringPlainPinned", "homePage", "groupAgentLaunches"]);

// T3 Code reads its home from T3CODE_HOME, trimmed, with a leading ~ expanded
// and a relative path taken from the home folder. Empty means ~/.t3.
function resolveT3Home(env = process.env, homedir = os.homedir()) {
  const raw = typeof env.T3CODE_HOME === "string" ? env.T3CODE_HOME.trim() : "";
  if (!raw) return path.join(homedir, ".t3");
  if (raw === "~") return homedir;
  if (raw.startsWith("~/") || raw.startsWith("~\\")) return path.join(homedir, raw.slice(2));
  return path.resolve(homedir, raw);
}

function isInside(child, parent) {
  const relative = path.relative(parent, child);
  if (relative === "") return true;
  if (path.isAbsolute(relative)) return false;
  // A folder named like "..extras", or "..\extras" on macOS, where "\" is a
  // character of the name, is inside. Only a first part that is exactly ".."
  // leaves the parent.
  return relative.split(path.sep)[0] !== "..";
}

function sameFile(a, b) {
  return process.platform === "win32" || process.platform === "darwin"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}

function pick(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const validIds = (list, pattern) =>
    Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === "string" && pattern.test(id)))] : [];
  const hidden = validIds(source.usageHiddenAccounts, INSTANCE_ID);
  return {
    rtlLayout: typeof source.rtlLayout === "boolean" ? source.rtlLayout : DEFAULTS.rtlLayout,
    repoStatus: typeof source.repoStatus === "boolean" ? source.repoStatus : DEFAULTS.repoStatus,
    usageLimits: typeof source.usageLimits === "boolean" ? source.usageLimits : DEFAULTS.usageLimits,
    usageHiddenAccounts: hidden,
    chatWidth: isChatWidth(source.chatWidth) ? source.chatWidth : DEFAULTS.chatWidth,
    hideThreadDetailsWithPanel:
      typeof source.hideThreadDetailsWithPanel === "boolean" ? source.hideThreadDetailsWithPanel : DEFAULTS.hideThreadDetailsWithPanel,
    boringWorkingShelf:
      typeof source.boringWorkingShelf === "boolean" ? source.boringWorkingShelf : DEFAULTS.boringWorkingShelf,
    boringDoneShelf: typeof source.boringDoneShelf === "boolean" ? source.boringDoneShelf : DEFAULTS.boringDoneShelf,
    boringPlainPinned: typeof source.boringPlainPinned === "boolean" ? source.boringPlainPinned : DEFAULTS.boringPlainPinned,
    homePage: typeof source.homePage === "boolean" ? source.homePage : DEFAULTS.homePage,
    groupAgentLaunches:
      typeof source.groupAgentLaunches === "boolean" ? source.groupAgentLaunches : DEFAULTS.groupAgentLaunches,
    hiddenProjects: validIds(source.hiddenProjects, PROJECT_ID),
  };
}

// Reads the file. The result says whether it may be written: a missing file
// may, a file that cannot be read or parsed may not.
function readFile(filePath) {
  const refused = { raw: {}, writable: false, problem: "unreadable-file" };
  let text;
  let handle = null;
  try {
    // Only a plain file of its own: a link, symbolic or hard, could point at
    // T3 Code's files, and a save would copy their contents here. The file is
    // checked by its path, then read through a handle that must be the same
    // file, so a link put in its place between the two is refused.
    const before = fs.lstatSync(filePath, { bigint: true });
    if (!before.isFile() || before.nlink > 1n || before.size > BigInt(MAX_FILE_BYTES)) return refused;
    handle = fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const after = fs.fstatSync(handle, { bigint: true });
    if (!after.isFile() || after.nlink > 1n || after.dev !== before.dev || after.ino !== before.ino) return refused;
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = fs.readSync(handle, buffer, length, buffer.length - length, length);
      if (read === 0) break;
      length += read;
    }
    if (length > MAX_FILE_BYTES) return refused;
    text = buffer.toString("utf8", 0, length);
  } catch (error) {
    if (error.code === "ENOENT") return { raw: {}, writable: true, problem: null };
    return refused;
  } finally {
    if (handle !== null) {
      try {
        fs.closeSync(handle);
      } catch {}
    }
  }
  try {
    const raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { raw: {}, writable: false, problem: "unreadable-file" };
    }
    return { raw, writable: true, problem: null };
  } catch {
    return { raw: {}, writable: false, problem: "unreadable-file" };
  }
}

// Applies one page message to the raw file contents. Returns null for a
// message that is not allowed.
function applyChange(raw, message) {
  if (!message || typeof message !== "object") return null;
  const next = { ...raw };
  if (message.type === "set") {
    if (BOOLEAN_KEYS.has(message.key) && typeof message.value === "boolean") {
      next[message.key] = message.value;
      return next;
    }
    if (message.key === "chatWidth" && isChatWidth(message.value)) {
      next.chatWidth = message.value;
      return next;
    }
    return null;
  }
  if (message.type === "hideAccount") {
    if (typeof message.id !== "string" || !INSTANCE_ID.test(message.id) || typeof message.hidden !== "boolean") return null;
    const hidden = new Set(pick(raw).usageHiddenAccounts);
    if (message.hidden) hidden.add(message.id);
    else hidden.delete(message.id);
    next.usageHiddenAccounts = [...hidden];
    return next;
  }
  if (message.type === "hideProject") {
    if (typeof message.id !== "string" || !PROJECT_ID.test(message.id) || typeof message.hidden !== "boolean") return null;
    const hidden = new Set(pick(raw).hiddenProjects);
    if (message.hidden) hidden.add(message.id);
    else hidden.delete(message.id);
    next.hiddenProjects = [...hidden];
    return next;
  }
  return null;
}

function pickPreferred(raw) {
  const preferred = raw && typeof raw === "object" && !Array.isArray(raw) ? raw.preferred : null;
  if (!preferred || typeof preferred !== "object" || Array.isArray(preferred)) return {};
  const valid = (id) => typeof id === "string" && INSTANCE_ID.test(id);
  return Object.fromEntries(
    Object.entries(preferred)
      .filter(([driver, ids]) => INSTANCE_ID.test(driver) && Array.isArray(ids))
      .map(([driver, ids]) => [driver, [...new Set(ids.filter(valid))]])
      .filter(([, ids]) => ids.length > 0),
  );
}

function applyPreferred(raw, message) {
  if (!message || message.type !== "setPreferred") return null;
  if (typeof message.driver !== "string" || !INSTANCE_ID.test(message.driver)) return null;
  if (typeof message.id !== "string" || !INSTANCE_ID.test(message.id) || typeof message.preferred !== "boolean") return null;
  const preferred = pickPreferred(raw);
  const ids = new Set(Object.hasOwn(preferred, message.driver) ? preferred[message.driver] : []);
  if (message.preferred) ids.add(message.id);
  else ids.delete(message.id);
  const entries = Object.entries(preferred).filter(([driver]) => driver !== message.driver);
  if (ids.size) entries.push([message.driver, [...ids]]);
  return { preferred: Object.fromEntries(entries) };
}

const FILES = {
  settings: { name: "settings.json", apply: applyChange, unreadable: "unreadable-file" },
  preferred: { name: PREFERRED_FILE, apply: applyPreferred, unreadable: "unreadable-preferred" },
};

function readKind(folder, kind) {
  const result = readFile(path.join(folder, FILES[kind].name));
  return result.problem ? { ...result, problem: FILES[kind].unreadable } : result;
}

function createSettingsStore({
  directory,
  t3Home = resolveT3Home(),
  log = () => {},
  fileSystem = fs,
} = {}) {
  const listeners = new Set();
  const states = { settings: readKind(directory, "settings"), preferred: readKind(directory, "preferred") };
  let queue = Promise.resolve();

  for (const kind of Object.keys(FILES)) {
    if (states[kind].problem) log(`Extras settings: ${FILES[kind].name} could not be read; changes to it are off until it is fixed or deleted`);
  }

  function verifiedFolder(name) {
    let folder;
    let home;
    try {
      folder = fileSystem.realpathSync.native(directory);
      home = fileSystem.realpathSync.native(t3Home);
    } catch {
      return { problem: "path-unverified" };
    }
    if (isInside(folder, home)) return { problem: "inside-t3-home" };
    const userdata = path.join(t3Home, "userdata");
    if (fileSystem.existsSync(userdata)) {
      try {
        if (sameFile(fileSystem.realpathSync.native(userdata), folder)) return { problem: "inside-t3-home" };
      } catch {
        return { problem: "path-unverified" };
      }
    }
    const t3Settings = path.join(userdata, "settings.json");
    let t3Entry = null;
    try {
      t3Entry = fileSystem.lstatSync(t3Settings);
    } catch (error) {
      if (error.code !== "ENOENT") return { problem: "path-unverified" };
    }
    if (t3Entry) {
      let t3Real;
      try {
        t3Real = fileSystem.realpathSync.native(t3Settings);
      } catch {
        return { problem: "path-unverified" };
      }
      const ours = path.join(folder, name);
      let oursReal = ours;
      if (fileSystem.existsSync(ours)) {
        try {
          oursReal = fileSystem.realpathSync.native(ours);
        } catch {
          return { problem: "path-unverified" };
        }
      }
      if (sameFile(t3Real, oursReal)) return { problem: "inside-t3-home" };
    }
    return { folder };
  }

  function writeAtomically(folder, name, raw) {
    const target = path.join(folder, name);
    let text;
    try {
      // Deeply nested unknown keys can make this throw.
      text = `${JSON.stringify(raw, null, 2)}\n`;
    } catch {
      return false;
    }
    // A file the reader would refuse is not written.
    if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) return false;
    let mode = 0o644;
    try {
      mode = fileSystem.statSync(target).mode & 0o777;
    } catch {}
    const temp = path.join(folder, `.${name}.${crypto.randomBytes(6).toString("hex")}.tmp`);
    let handle = null;
    try {
      handle = fileSystem.openSync(temp, "wx", mode);
      fileSystem.writeFileSync(handle, text, "utf8");
      fileSystem.fsyncSync(handle);
      fileSystem.closeSync(handle);
      handle = null;
      fileSystem.renameSync(temp, target);
      return true;
    } catch {
      if (handle !== null) {
        try {
          fileSystem.closeSync(handle);
        } catch {}
      }
      try {
        fileSystem.unlinkSync(temp);
      } catch {}
      return false;
    }
  }

  function notify(settings) {
    for (const listener of listeners) {
      try {
        listener(settings);
      } catch {}
    }
  }

  const allowed = () => JSON.stringify(pick(states.settings.raw));

  function setState(kind, next) {
    const before = allowed();
    states[kind] = next;
    if (allowed() !== before) notify(snapshot());
  }

  function reload() {
    for (const kind of Object.keys(FILES)) setState(kind, readKind(directory, kind));
    return snapshot();
  }

  function snapshot() {
    const { settings, preferred } = states;
    return {
      ...pick(settings.raw),
      writable: settings.writable,
      problem: settings.problem,
      preferredAccounts: pickPreferred(preferred.raw),
      preferredWritable: preferred.writable,
      preferredProblem: preferred.problem,
    };
  }

  // Resolves to { ok, settings, error }. The answer depends only on the disk.
  function change(message) {
    const kind = message && message.type === "setPreferred" ? "preferred" : "settings";
    const { name, apply } = FILES[kind];
    const run = () => {
      const verified = verifiedFolder(name);
      if (verified.problem) return { ok: false, error: verified.problem, settings: snapshot() };
      const current = readKind(verified.folder, kind);
      if (!current.writable) {
        setState(kind, current);
        return { ok: false, error: current.problem, settings: snapshot() };
      }
      const next = apply(current.raw, message);
      if (!next) return { ok: false, error: "invalid", settings: snapshot() };
      if (!writeAtomically(verified.folder, name, next)) {
        setState(kind, current);
        log(`Extras settings: ${name} could not be written`);
        return { ok: false, error: "write-failed", settings: snapshot() };
      }
      setState(kind, { raw: next, writable: true, problem: null });
      return { ok: true, error: null, settings: snapshot() };
    };
    // Any failure answers, so the page never waits for an answer that does
    // not come.
    const safe = () => {
      try {
        return run();
      } catch {
        return { ok: false, error: "write-failed", settings: snapshot() };
      }
    };
    const result = queue.then(safe, safe);
    queue = result.catch(() => {});
    return result;
  }

  return {
    get: snapshot,
    reload,
    change,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

module.exports = {
  INSTANCE_ID,
  applyChange,
  createSettingsStore,
  pick,
  resolveT3Home,
};
