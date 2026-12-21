"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sourceDirectory = path.join(__dirname, "..", "src");
const rootHasPattern = /(?:^|[\s,{}(>+~])(?::root|html|body)(?:\[[^\]]*\]|\.[\w-]+|:not\([^)]*\))*:has\(/;

test("no rule asks :has() of the root, which restyles the whole page whenever a popup opens", () => {
  const offenders = fs
    .readdirSync(sourceDirectory)
    .filter((file) => /\.(js|css)$/.test(file))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(sourceDirectory, file), "utf8")
        .split("\n")
        .map((line, index) => ({ file, line: index + 1, text: line.trim() }))
        .filter(({ text }) => rootHasPattern.test(text)),
    );
  assert.deepEqual(offenders, []);
});
