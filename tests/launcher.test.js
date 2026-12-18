"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildInjectionSource } = require("../src/injection");

const root = path.resolve(__dirname, "..");

test("the launcher uses a debugging pipe and does not open a TCP port", () => {
  const launcher = fs.readFileSync(
    path.join(root, "src", "t3-rtl-launcher.js"),
    "utf8",
  );
  assert.match(launcher, /--remote-debugging-pipe/);
  assert.doesNotMatch(launcher, /--remote-debugging-port/);
});

test("the launcher uses T3 Code's bundled Node runtime", () => {
  const launcher = fs.readFileSync(
    path.join(root, "src", "t3-rtl-launcher.js"),
    "utf8",
  );
  const vbscript = fs.readFileSync(
    path.join(root, "windows", "launch-t3-rtl.vbs"),
    "utf8",
  );
  const installer = fs.readFileSync(path.join(root, "windows", "install.ps1"), "utf8");
  assert.match(vbscript, /ELECTRON_RUN_AS_NODE/);
  assert.match(launcher, /delete t3Environment\.ELECTRON_RUN_AS_NODE/);
  assert.doesNotMatch(installer, /Get-Command node/);
});

test("the installers can run as one-line commands without a local clone", () => {
  const windowsInstaller = fs.readFileSync(path.join(root, "windows", "install.ps1"), "utf8");
  const macInstaller = fs.readFileSync(path.join(root, "macos", "install.sh"), "utf8");
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  assert.match(windowsInstaller, /t3code-rtl-fix\/releases\/latest\/download\/t3code-rtl-fix\.zip/);
  assert.match(windowsInstaller, /-UseBasicParsing/);
  assert.match(windowsInstaller, /SecurityProtocolType\]::Tls12/);
  assert.match(macInstaller, /t3code-rtl-fix\/releases\/latest\/download\/t3code-rtl-fix\.zip/);
  assert.match(macInstaller, /\.\.\/src\/injection\.js/);
  assert.match(readme, /irm 'https:\/\/github\.com\/ShlomiPorush\/t3code-rtl-fix\/releases\/latest\/download\/install\.ps1' \| iex/);
  assert.match(readme, /curl -fsSL 'https:\/\/github\.com\/ShlomiPorush\/t3code-rtl-fix\/releases\/latest\/download\/install\.sh' \| bash/);
});

test("each platform keeps its scripts in its own folder", () => {
  for (const file of ["install.ps1", "uninstall.ps1", "launch-t3-rtl.vbs", "install-mac.sh", "uninstall-mac.sh"]) {
    assert.equal(fs.existsSync(path.join(root, file)), false, `${file} is still in the repository root`);
  }
  for (const file of ["windows/install.ps1", "windows/uninstall.ps1", "windows/launch-t3-rtl.vbs", "macos/install.sh", "macos/uninstall.sh"]) {
    assert.equal(fs.existsSync(path.join(root, file)), true, `${file} is missing`);
  }
});

test("the stylesheet uses content-aware alignment and logical RTL layout", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  assert.match(css, /\.chat-markdown,[\s\S]*text-align:\s*start\s*!important/);
  assert.match(css, /pre,[\s\S]*code[\s\S]*direction:\s*ltr\s*!important/);
  assert.match(css, /padding-inline-start:/);
  assert.match(css, /border-inline-start:/);
  assert.match(css, /text-align:\s*start\s*!important/);
  assert.match(css, /data-t3-rtl-plan-card/);
  assert.match(
    css,
    /data-slot="collapsible-panel"\]\s*button:dir\(rtl\)\s*> div\s*\{\s*order:\s*1;/,
  );
  assert.doesNotMatch(css, /button\[dir=/);
  assert.doesNotMatch(css, /direction:\s*rtl\s*!important/);
});

test("quoted text comments follow the direction of the typed comment", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(css, /\[data-citation-comment-editor="true"\] textarea[\s\S]*unicode-bidi: plaintext/);
  assert.match(
    css,
    /\[data-citation-comment-editor="true"\]:has\(textarea:dir\(rtl\)\) > div[\s\S]*flex-direction: row-reverse/,
  );
  assert.match(css, /\[data-assistant-citation-chip="true"\] button[\s\S]*margin-inline-start:/);
  assert.match(source, /\[data-citation-comment-editor=\\"true\\"\] textarea/);
  assert.match(source, /\[data-assistant-citation-chip=\\"true\\"\] a > span/);
});

test("queued messages follow the direction of their prompt", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(source, /\[data-queued-message-id\] > div/);
  assert.match(css, /\[data-queued-message-id\][\s\S]*> div\[dir="rtl"\][\s\S]*text-align: right/);
  assert.match(css, /\[data-scroll-anchor-ignore\] > div:last-child[\s\S]*margin-inline-start: auto/);
  assert.doesNotMatch(css, /match-parent/);
});

test("composer paragraphs get a computed direction without editor attributes", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  // The caret follows each paragraph's generated direction, so no static rule
  // may resolve composer paragraphs on its own.
  assert.doesNotMatch(css, /\.composer-tiptap p\b/);
  assert.doesNotMatch(css, /\.composer-tiptap[^{]*\{[^}]*plaintext/);
  assert.match(source, /composerParagraphDirection/);
  assert.match(source, /t3-rtl-fix-composer/);
  assert.match(source, /data-t3-rtl-composer/);
  assert.match(source, /":nth-child\(" \+ \(index \+ 1\)/);
  assert.doesNotMatch(source, /data-lexical/);
});

test("composer lists, task lists and quotes follow the direction of their text", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(source, /\^\(blockquote\|ul\|ol\|li\)\$/);
  assert.match(css, /\.composer-tiptap :is\(ul, ol\):not\(\[data-type="taskList"\]\)\s*\{[^}]*padding-inline-start/);
  assert.match(css, /\.composer-tiptap blockquote\s*\{[^}]*border-inline-start/);
});

test("the composer placeholder and its predicted prompt follow their text", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");
  const placeholder = "div\\.pointer-events-none\\.leading-relaxed\\.text-placeholder";

  assert.match(source, new RegExp(placeholder));
  assert.match(source, new RegExp(`${placeholder} kbd`));
  assert.match(css, new RegExp(`${placeholder}\\s*\\{[^}]*text-align: start`));
  assert.match(css, new RegExp(`${placeholder}\\s*> \\.ml-2\\s*\\{[^}]*margin-inline-start`));
});

test("composer notice descriptions such as the quoted text of a reply follow their text", () => {
  const source = buildInjectionSource("body { color: red; }");

  assert.match(
    source,
    /\[data-slot=\\"composer-banner-content\\"\] > span\.contents > span\.grow\.truncate\.text-muted-foreground/,
  );
  assert.match(source, /\[data-slot=\\"popover-popup\\"\]\[aria-label=\\"Notice details\\"\]/);
});

test("queued prompts and plan titles follow the current T3 Code markup", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(source, /\[data-queued-message-id\] \.chat-markdown p/);
  assert.match(source, /\[data-queued-message-id\] \.chat-markdown code/);
  // The queue that replaced the queued message cards in T3 Code 0.1.0.
  assert.match(source, /queued message\\"\] \[data-slot=\\"composer-banner-content\\"\] > span\.min-w-0\.flex-1\.truncate/);
  // The queue in the thread that replaced it in T3 Code 0.1.3, and the extra
  // wrapper around its prompt in T3 Code 0.1.4.
  assert.match(source, /\[data-thread-queue=\\"true\\"\] :is\(li > div, li > div > div\.flex-col\) > p/);
  assert.match(source, /> div:first-child :is\(p, h3\)/);
  assert.match(css, /\[data-queued-message-id\][^)]*\) \.chat-markdown/);
  // The queued prompt is no longer a pre-wrap div, so no rule may still tell
  // it apart from the attachment summary that way.
  assert.doesNotMatch(css, /:not\(\.whitespace-pre-wrap\)/);
  assert.doesNotMatch(source, /:not\(\.whitespace-pre-wrap\)/);
  assert.doesNotMatch(css, /\[data-pending-user-input-toggle\]\s*> svg:last-child/);
});

test("the launcher fixes the annotation comment in browser previews", () => {
  const launcher = fs.readFileSync(path.join(root, "src", "launcher-core.js"), "utf8");
  const annotation = fs.readFileSync(path.join(root, "src", "annotation-direction.js"), "utf8");
  const windowsInstaller = fs.readFileSync(path.join(root, "windows", "install.ps1"), "utf8");
  const macInstaller = fs.readFileSync(path.join(root, "macos", "install.sh"), "utf8");
  assert.match(launcher, /targetInfo\?\.type === "webview"/);
  assert.match(launcher, /Runtime\.bindingCalled/);
  assert.match(annotation, /\[data-t3code-annotation-ui\]/);
  assert.match(annotation, /pierce: true/);
  assert.doesNotMatch(annotation, /Runtime\.enable/);
  assert.match(windowsInstaller, /annotation-direction\.js/);
  assert.match(macInstaller, /annotation-direction\.js/);
});

test("the launcher ends after T3 Code exits and hands a possible update to the Windows helper", () => {
  const launcher = fs.readFileSync(path.join(root, "src", "t3-rtl-launcher.js"), "utf8");
  const vbscript = fs.readFileSync(path.join(root, "windows", "launch-t3-rtl.vbs"), "utf8");
  const windowsInstaller = fs.readFileSync(path.join(root, "windows", "install.ps1"), "utf8");
  const uninstaller = fs.readFileSync(path.join(root, "windows", "uninstall.ps1"), "utf8");
  const macInstaller = fs.readFileSync(path.join(root, "macos", "install.sh"), "utf8");
  assert.match(launcher, /process\.platform === "win32"\) startUpdateHelper\(\);\s+(\/\/.*\s+)*process\.exit\(0\);/);
  assert.match(launcher, /\[windowsLauncherPath, "\/updated"\]/);
  assert.match(vbscript, /Named\.Exists\("updated"\)/);
  assert.match(vbscript, / --updated/);
  assert.match(vbscript, /vbInformation \+ vbSystemModal/);
  assert.match(windowsInstaller, /repair-shortcuts\.txt/);
  assert.match(uninstaller, /repair-shortcuts\.txt/);
  assert.match(uninstaller, /Stop-Process/);
});

test("work log summaries follow their first letter and answers follow the message rule", () => {
  const source = buildInjectionSource("body { color: red; }");
  assert.match(source, /\[class~=\\"group\/timeline-row\\"\] p\.items-baseline > span/);
  assert.match(source, /\[class~=\\"group\/timeline-row\\"\] \.space-y-1 > p/);
  assert.match(source, /setDirection\(root, workLogSummarySelector, "auto"\)/);
  assert.match(source, /\[class~=\\"group\/live-work\\"\] \.line-clamp-4/);
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  assert.match(css, /p\.items-baseline > span:first-child:dir\(rtl\)\s*\) \{\s*direction: rtl;/);
  assert.match(css, /> span:last-child\s*> svg:not\(\.rotate-90\) \{\s*transform: scaleX\(-1\);/);
  assert.match(css, /\[class~="group\/timeline-row"\] \.space-y-1 > p \{\s*text-align: start !important;/);
});

test("secret request cards and their answered rows follow their text", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(source, /form\[data-v2-item-type=\\"secret_request\\"\] > div:first-child > :is\(label, p\)/);
  assert.match(
    source,
    /\[data-v2-item-type=\\"secret_request\\"\]\[class~=\\"group\/timeline-row\\"\] div\.min-w-0\.flex-1\.text-secondary-label/,
  );
  assert.match(css, /form\[data-v2-item-type="secret_request"\] > div:first-child > :is\(label, p\)\s*\{[^}]*text-align: start/);
  assert.match(css, /\[data-v2-item-type="secret_request"\]\[class~="group\/timeline-row"\]:has\([^{]*:dir\(rtl\)\s*\)\s*\{[^}]*direction: rtl/);
  assert.match(css, /\[class~="group\/timeline-row"\] div\.text-secondary-label\s*\{[^}]*text-align: start/);
});

test("expanded thoughts and subagent cards follow the message rule", () => {
  const source = buildInjectionSource("body { color: red; }");
  const css = fs.readFileSync(path.join(__dirname, "..", "src", "rtl.css"), "utf8");
  assert.match(source, /\[data-v2-item-type=\\"reasoning\\"\] \.chat-markdown p/);
  assert.match(source, /\[data-v2-item-type=\\"reasoning\\"\] \.chat-markdown code/);
  assert.match(source, /\[data-v2-item-type=\\"subagent\\"\] \.text-2xs > span\.truncate/);
  assert.match(source, /div:has\(> svg\.lucide-terminal\) > span\.whitespace-nowrap/);
  assert.match(css, /\[data-v2-item-type="reasoning"\]\) \.chat-markdown pre/);
});

test("preview annotation cards follow the direction of their comment", () => {
  const source = buildInjectionSource("body { color: red; }");
  assert.match(source, /div\.mt-1\.whitespace-pre-wrap\.wrap-break-word\.text-sm/);
  // The injected source holds the selector JSON-encoded, so its escaped dot
  // appears there as two backslashes.
  assert.ok(source.includes(".min-w-0.px-3.py-2\\\\.5 > .text-message-foreground.text-xs.font-medium"));
});

test("quoted text cards follow the direction of their quote and comment", () => {
  const source = buildInjectionSource("body { color: red; }");
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const textBox = ".max-h-64.min-h-0.space-y-3.self-stretch.overflow-y-auto.whitespace-pre-wrap.wrap-break-word";
  assert.ok(source.includes(`div:has(> ${textBox}) > ${textBox} > :is(blockquote, p)`));
  assert.ok(source.includes(`div:has(> ${textBox}) > :not(${textBox})`));
  assert.match(css, /wrap-break-word\s*> blockquote \{[\s\S]*border-inline-start-width: 2px !important;/);
});

test("related thread and @ suggestion titles follow the direction of their text", () => {
  const source = buildInjectionSource("body { color: red; }");
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  assert.match(source, /ul\[aria-label=\\"Related threads\\"\] span\.block\.truncate/);
  assert.match(source, /\[data-composer-item-id\^=\\"thread:\\"\] span\.truncate/);
  assert.match(source, /nav\[aria-label=\\"Thread breadcrumb\\"\] \[data-slot=\\"workspace-breadcrumb-text\\"\]/);
  assert.match(source, /setDirection\(root, tooltipSelector, "auto"\)/);
  assert.match(source, /\[data-slot=\\"toast-description\\"\]/);
  assert.match(css, /ul\[aria-label="Related threads"\] span\.block\.truncate \{\s*text-align: start !important;/);
});

test("thread titles follow the direction of their text", () => {
  const source = buildInjectionSource("body { color: red; }");
  assert.match(source, /li\[data-thread-item\] span\[aria-hidden=\\"true\\"\]\.text-sm\.flex-1/);
  assert.match(source, /\[data-testid\^=\\"thread-title-\\"\]/);
  assert.match(source, /:has\(> \[data-thread-title-chevron\]\) > h2/);
  assert.match(source, /input\[aria-label=\\"Thread title\\"\]/);
});

test("the injected script auto-directs messages and observes new content", () => {
  const source = buildInjectionSource("body { color: red; }");
  assert.match(source, /\[data-message-role\] \.chat-markdown/);
  assert.match(source, /\[data-message-role\] \.chat-markdown p/);
  assert.match(source, /\[data-message-role\] \.chat-markdown h1/);
  assert.match(source, /\[data-message-role\] \.chat-markdown blockquote/);
  assert.match(source, /\[data-message-role\] \.chat-markdown li/);
  assert.match(source, /\[data-message-role\] \.chat-markdown strong/);
  assert.match(source, /\[data-message-role\] \.chat-markdown em/);
  assert.match(source, /\.chat-markdown a:not\(\.chat-markdown-file-link\)/);
  assert.match(source, /\.chat-markdown \.chat-markdown-table-container/);
  assert.match(source, /data-pending-user-input-toggle/);
  assert.match(source, /data-slot=\\"collapsible-panel\\"/);
  assert.match(source, /data-t3-rtl-plan-card/);
  assert.match(source, /data-t3-rtl-turn-plan/);
  assert.match(source, /data-composer-tasks-badge/);
  assert.match(source, /data-chat-composer-tasks-drawer/);
  assert.match(source, /Plan actions/);
  assert.match(source, /markPlanCards/);
  assert.match(source, /markTurnPlans/);
  assert.match(source, /proseDirection/);
  assert.match(source, /matches\("textarea, input"\) \? "auto" : proseDirection\(element\)/);
  assert.match(source, /removeAttribute\("dir"\)/);
  assert.match(source, /setDirection\(root, ltrDirectionSelector, "ltr"\)/);
  assert.match(source, /characterData: true/);
  assert.match(source, /new MutationObserver/);
  assert.match(source, /body \{ color: red; \}/);
});

test("pull request markdown receives content-aware direction", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(css, /data-pull-request-summary-scroll[\s\S]*\.chat-markdown/);
  assert.match(source, /\[data-pull-request-summary-scroll\] \.chat-markdown p/);
  assert.match(source, /\[data-pull-request-summary-scroll\] \.chat-markdown code/);
});

test("rendered markdown files receive content-aware direction", () => {
  const css = fs.readFileSync(path.join(root, "src", "rtl.css"), "utf8");
  const source = buildInjectionSource("body { color: red; }");

  assert.match(css, /data-preview-panel-mode[\s\S]*Show markdown source[\s\S]*\.chat-markdown/);
  assert.match(
    source,
    /\[data-preview-panel-mode\]:has\(\[aria-label=\\"Show markdown source\\"\]\) \.chat-markdown p/,
  );
  assert.match(
    source,
    /\[data-preview-panel-mode\]:has\(\[aria-label=\\"Show markdown source\\"\]\) \.chat-markdown code/,
  );
});

test("every shipped source file contains only English UI text", () => {
  const files = [
    "README.md",
    path.join("windows", "install.ps1"),
    path.join("windows", "uninstall.ps1"),
    path.join("windows", "launch-t3-rtl.vbs"),
    path.join("macos", "install.sh"),
    path.join("macos", "uninstall.sh"),
    path.join("tests", "windows-powershell-compatibility.ps1"),
    path.join("src", "injection.js"),
    path.join("src", "t3-rtl-launcher.js"),
    path.join("src", "launcher-core.js"),
    path.join("src", "annotation-direction.js"),
    path.join("src", "repo-status.js"),
    path.join("src", "reply-start.js"),
    path.join("src", "working-shelf.js"),
    path.join("src", "sidebar-popups.js"),
    path.join("src", "pull-request-rows.js"),
    path.join("src", "home-github.js"),
    path.join("src", "home-workflows.js"),
    path.join("src", "hidden-projects.js"),
    path.join("src", "agent-groups.js"),
    path.join("src", "home-route.js"),
    path.join("src", "home-view.js"),
    path.join("src", "updates.js"),
    path.join("src", "extras-page.js"),
    path.join("src", "rtl.css"),
  ];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(text, /[\u0590-\u05FF]/, `${file} contains Hebrew text`);
  }
});
