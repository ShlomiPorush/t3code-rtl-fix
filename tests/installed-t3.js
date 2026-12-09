"use strict";

const fs = require("node:fs");
const path = require("node:path");

function installedServerAsar() {
  if (process.env.T3_SERVER_ASAR) return process.env.T3_SERVER_ASAR;
  const candidates = process.platform === "win32"
    ? [path.join(process.env.LOCALAPPDATA || "", "Programs", "t3code", "resources", "server.asar")]
    : process.platform === "darwin"
      ? ["/Applications/T3 Code (Beta).app/Contents/Resources/server.asar", "/Applications/T3 Code.app/Contents/Resources/server.asar"]
      : [];
  return candidates.find((candidate) => {
    try {
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

function readInstalledChunks(asarPath, wanted) {
  const fd = fs.openSync(asarPath, "r");
  try {
    const sizes = Buffer.alloc(16);
    fs.readSync(fd, sizes, 0, 16, 0);
    const headerSize = sizes.readUInt32LE(12);
    const header = Buffer.alloc(headerSize);
    fs.readSync(fd, header, 0, headerSize, 16);
    const base = 8 + sizes.readUInt32LE(4);
    let node = JSON.parse(header.toString("utf8"));
    for (const part of ["apps", "server", "dist", "client", "assets"]) node = node?.files?.[part];
    const chunks = [];
    for (const [name, entry] of Object.entries(node?.files || {})) {
      if (!wanted.test(name) || entry.unpacked || entry.files) continue;
      const buffer = Buffer.alloc(entry.size);
      fs.readSync(fd, buffer, 0, entry.size, base + Number(entry.offset));
      chunks.push({ name, source: buffer.toString("utf8") });
    }
    return chunks;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = { installedServerAsar, readInstalledChunks };
