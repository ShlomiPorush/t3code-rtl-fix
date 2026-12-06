"use strict";

const FIX_ID = "t3-rtl-fix";
const STATE_KEY = "__t3RtlFixState";
const PLAN_CARD_MARKER = "data-t3-rtl-plan-card";
const TURN_PLAN_MARKER = "data-t3-rtl-turn-plan";
const PLAN_ACTION_SELECTOR = '[aria-label="Plan actions"]';
const PLAN_CARD_SELECTOR = `[${PLAN_CARD_MARKER}]`;
const TURN_PLAN_SELECTOR = `[${TURN_PLAN_MARKER}]`;
const PULL_REQUEST_MARKDOWN_ROOT_SELECTOR =
  '[data-pull-request-summary-scroll] .chat-markdown';
const FILE_MARKDOWN_ROOT_SELECTOR =
  '[data-preview-panel-mode]:has([aria-label="Show markdown source"]) .chat-markdown';
const COMPOSER_TASK_ROOT_SELECTOR =
  ':is([data-composer-tasks-badge="true"], [data-chat-composer-tasks-drawer="true"])';
const CITATION_COMMENT_EDITOR_SELECTOR = '[data-citation-comment-editor="true"]';
const CITATION_CHIP_SELECTOR = '[data-assistant-citation-chip="true"]';
const QUEUED_MESSAGE_SELECTOR = "[data-queued-message-id]";
const QUEUED_MESSAGE_DETAILS_SELECTOR =
  `${QUEUED_MESSAGE_SELECTOR} > div > div:not(.chat-markdown):not([data-scroll-anchor-ignore])`;
const QUEUED_MARKDOWN_ROOT_SELECTOR = `${QUEUED_MESSAGE_SELECTOR} .chat-markdown`;
// The queue above the composer shows each queued prompt on one truncated
// line. The row with its reorder handle and actions keeps T3 Code's layout.
const QUEUED_PROMPT_SELECTOR =
  '[role="region"][aria-label*=" queued message"] [data-slot="composer-banner-content"] > span.min-w-0.flex-1.truncate';
// Since T3 Code 0.1.3, queued prompts wait in the thread above the composer,
// each in a card whose prompt is plain text. The prompt follows the message
// rule. The row of reorder, edit, Steer, and remove buttons below the card
// keeps T3 Code's layout. T3 Code 0.1.4 wraps the prompt in one more div.
const THREAD_QUEUE_PROMPT_SELECTOR = '[data-thread-queue="true"] :is(li > div, li > div > div.flex-col) > p';
// Thread titles in the sidebar rows, the open thread header, and the rename
// field shared by both, in the related threads list of the thread details
// panel, in the threads suggested after typing @ in the composer, and in the
// breadcrumb above a subagent's thread, which names its parent thread and
// project.
const THREAD_TITLE_SELECTOR = [
  'li[data-thread-item] span[aria-hidden="true"].text-sm.flex-1',
  '[data-thread-item] [data-testid^="thread-title-"]',
  ":has(> [data-thread-title-chevron]) > h2",
  'input[aria-label="Thread title"]',
  'ul[aria-label="Related threads"] span.block.truncate',
  '[data-composer-item-id^="thread:"] span.truncate',
  'nav[aria-label="Thread breadcrumb"] [data-slot="workspace-breadcrumb-text"]',
].join(", ");
// Notifications such as "Thread completed" name the thread in their
// description, so the title and description follow the same rule.
const TOAST_TEXT_SELECTOR = '[data-slot="toast-title"], [data-slot="toast-description"]';
// The agent's work log. Row summaries also describe shell commands, so they
// take dir="auto" and follow their first letter: a command that starts in
// English stays left to right even with a Hebrew argument. The questions and
// answers shown when an asked question is expanded are prose and follow the
// message rule. While the agent works, its latest thought is shown in a
// separate live row. It follows its first letter too, so it keeps its
// direction when the turn ends and it becomes an ordinary row.
const WORK_LOG_SUMMARY_SELECTOR = [
  '[class~="group/timeline-row"] p.items-baseline > span',
  '[class~="group/live-work"] .line-clamp-4',
].join(", ");
// Every tooltip shares one component, whether it shows a thread title, a
// queued prompt, tool output, or a shortcut, so each follows its first letter
// and an English tooltip with a Hebrew word stays left to right.
const TOOLTIP_SELECTOR = '[data-slot="tooltip-popup"]';
const WORK_LOG_ANSWER_SELECTOR = '[class~="group/timeline-row"] .space-y-1 > p';
// When the agent asks for a secret, the thread shows a card with the name and
// the reason the agent wrote, which follow the message rule. The field, its
// buttons, and the note below them keep T3 Code's layout. Once the secret is
// saved or declined, the card becomes a row with the name and the outcome,
// which follows the message rule and is mirrored like a work log row.
const SECRET_REQUEST_TEXT_SELECTOR = [
  'form[data-v2-item-type="secret_request"] > div:first-child > :is(label, p)',
  '[data-v2-item-type="secret_request"][class~="group/timeline-row"] div.min-w-0.flex-1.text-secondary-label',
].join(", ");
// An expanded thought in the work log is Markdown, like a message.
const REASONING_MARKDOWN_ROOT_SELECTOR = '[data-v2-item-type="reasoning"] .chat-markdown';
// The card of a subagent or delegated task: its title and the one-line
// summary of its result, both written by the agent.
const SUBAGENT_TEXT_SELECTOR = [
  '[data-v2-item-type="subagent"] span.truncate.font-medium',
  '[data-v2-item-type="subagent"] .text-2xs > span.truncate',
].join(", ");
// The hover card that opens over a subagent card has a title and, in a row
// with a terminal icon, the result. T3 Code shows the result with its path
// component, a flex row of a truncated head and the last few characters, so
// a right-to-left direction also puts the two parts in reading order.
const HOVER_CARD_SELECTOR = ".flex-col.max-w-80.px-1.py-2";
const HOVER_CARD_TEXT_SELECTOR = [
  `${HOVER_CARD_SELECTOR} > .truncate.leading-tight.font-medium:first-child`,
  `${HOVER_CARD_SELECTOR} .grid > div:has(> svg.lucide-terminal) > span.whitespace-nowrap`,
].join(", ");
// The card that opens from a preview annotation chip in a message or the
// composer: the page title and the comment written on the element. Both class
// combinations are unique to this card in T3 Code's markup.
const PREVIEW_ANNOTATION_CARD_TEXT_SELECTOR = [
  "div.mt-1.whitespace-pre-wrap.wrap-break-word.text-sm",
  ".min-w-0.px-3.py-2\\.5 > .text-message-foreground.text-xs.font-medium",
].join(", ");
// The card that opens from a quoted text chip in a message: the quoted text,
// the comment written on it, and a Go to source button. The class combination
// of its scrolling text box is unique to this card in T3 Code's markup. The
// card follows its text, so the button sits on the side where the text
// starts, while the button's own English label keeps its direction.
const CITATION_CARD_TEXT_BOX_SELECTOR =
  ".max-h-64.min-h-0.space-y-3.self-stretch.overflow-y-auto.whitespace-pre-wrap.wrap-break-word";
const CITATION_CARD_SELECTOR = `div:has(> ${CITATION_CARD_TEXT_BOX_SELECTOR})`;
const CITATION_CARD_TEXT_SELECTOR = [
  CITATION_CARD_SELECTOR,
  `${CITATION_CARD_SELECTOR} > ${CITATION_CARD_TEXT_BOX_SELECTOR} > :is(blockquote, p)`,
  `${CITATION_CARD_SELECTOR} > :not(${CITATION_CARD_TEXT_BOX_SELECTOR})`,
].join(", ");
const COMPOSER_PLACEHOLDER_SELECTOR = "div.pointer-events-none.leading-relaxed.text-placeholder";
// The notices above the composer show a title and a one-line description.
// While a reply to quoted text is drafted, the notice titled Replying to
// shows the quoted text as its description, so each description follows the
// message rule. The row with its icon and dismiss button keeps T3 Code's
// layout. A truncated title or description opens a Notice details popup with
// the full text, which follows the same rule.
const COMPOSER_BANNER_TEXT_SELECTOR = [
  '[data-slot="composer-banner-content"] > span.contents > span.grow.truncate.text-muted-foreground',
  '[data-slot="popover-popup"][aria-label="Notice details"]',
].join(", ");
const TABLE_CONTAINER_SELECTOR = ".chat-markdown-table-container";
const TABLE_VIEWPORT_SELECTOR = `${TABLE_CONTAINER_SELECTOR} [data-slot="scroll-area-viewport"]`;
const SIDEBAR_ROW_SELECTOR = "[data-sidebar-row]";
const SIDEBAR_TITLE_SELECTOR = '[dir][class~="truncate"]';
const TITLE_SCROLL_MARKER = "data-t3-rtl-title-scroll";
const TITLE_SCROLL_PIXELS_PER_SECOND = 50;
const TITLE_SCROLL_DELAY_MS = 400;
const COMPOSER_ROOT_SELECTOR = ".composer-tiptap";
const COMPOSER_CHIP_SELECTOR = ".react-renderer";
const COMPOSER_MARKER = "data-t3-rtl-composer";
const COMPOSER_STYLE_ID = "t3-rtl-fix-composer";
const MARKDOWN_ROOT_SELECTOR =
  `:is([data-message-role], ${PLAN_CARD_SELECTOR}) .chat-markdown`;
const PENDING_USER_INPUT_ROOT_SELECTOR =
  '[data-slot="collapsible"]:has([data-pending-user-input-toggle])';
const DIRECTION_ROOT_SELECTOR = [
  MARKDOWN_ROOT_SELECTOR,
  PULL_REQUEST_MARKDOWN_ROOT_SELECTOR,
  FILE_MARKDOWN_ROOT_SELECTOR,
  PENDING_USER_INPUT_ROOT_SELECTOR,
  PLAN_CARD_SELECTOR,
  TURN_PLAN_SELECTOR,
  COMPOSER_TASK_ROOT_SELECTOR,
  CITATION_COMMENT_EDITOR_SELECTOR,
  CITATION_CHIP_SELECTOR,
  QUEUED_MESSAGE_SELECTOR,
  QUEUED_MARKDOWN_ROOT_SELECTOR,
  QUEUED_PROMPT_SELECTOR,
  THREAD_QUEUE_PROMPT_SELECTOR,
  THREAD_TITLE_SELECTOR,
  SECRET_REQUEST_TEXT_SELECTOR,
  REASONING_MARKDOWN_ROOT_SELECTOR,
  SUBAGENT_TEXT_SELECTOR,
  HOVER_CARD_TEXT_SELECTOR,
  TOAST_TEXT_SELECTOR,
  CITATION_CARD_SELECTOR,
  COMPOSER_PLACEHOLDER_SELECTOR,
  COMPOSER_BANNER_TEXT_SELECTOR,
].join(", ");
// T3 Code 0.1.2 gives every top-level Markdown block its own dir from a
// majority vote of its words, so these blocks need the fix's rule too, or an
// English sentence with one Hebrew word puts a list gutter, alert border, or
// table columns on the left.
const MARKDOWN_BLOCK_SELECTORS = [
  "ul",
  "ol",
  "table",
  'div[role="note"]',
  "details",
  "section[data-footnotes]",
];
const markdownBlocks = (root) => MARKDOWN_BLOCK_SELECTORS.map((block) => `${root} ${block}`);
const RTL_TEXT_PATTERN = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u;
const LETTER_PATTERN = /\p{L}/u;
const AUTO_DIRECTION_SELECTOR = [
  MARKDOWN_ROOT_SELECTOR,
  '[data-message-role] .chat-markdown p',
  '[data-message-role] .chat-markdown h1',
  '[data-message-role] .chat-markdown h2',
  '[data-message-role] .chat-markdown h3',
  '[data-message-role] .chat-markdown h4',
  '[data-message-role] .chat-markdown h5',
  '[data-message-role] .chat-markdown h6',
  '[data-message-role] .chat-markdown blockquote',
  '[data-message-role] .chat-markdown li',
  '[data-message-role] .chat-markdown strong',
  '[data-message-role] .chat-markdown em',
  '[data-message-role] .chat-markdown a:not(.chat-markdown-file-link)',
  '[data-message-role] .chat-markdown .chat-markdown-table-container',
  '[data-message-role] .chat-markdown th',
  '[data-message-role] .chat-markdown td',
  ...markdownBlocks('[data-message-role] .chat-markdown'),
  PLAN_CARD_SELECTOR,
  `${PLAN_CARD_SELECTOR} > div:first-child :is(p, h3)`,
  `${PLAN_CARD_SELECTOR} .chat-markdown`,
  `${PLAN_CARD_SELECTOR} .chat-markdown p`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h1`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h2`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h3`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h4`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h5`,
  `${PLAN_CARD_SELECTOR} .chat-markdown h6`,
  `${PLAN_CARD_SELECTOR} .chat-markdown blockquote`,
  `${PLAN_CARD_SELECTOR} .chat-markdown li`,
  `${PLAN_CARD_SELECTOR} .chat-markdown strong`,
  `${PLAN_CARD_SELECTOR} .chat-markdown em`,
  `${PLAN_CARD_SELECTOR} .chat-markdown a:not(.chat-markdown-file-link)`,
  `${PLAN_CARD_SELECTOR} .chat-markdown .chat-markdown-table-container`,
  `${PLAN_CARD_SELECTOR} .chat-markdown th`,
  `${PLAN_CARD_SELECTOR} .chat-markdown td`,
  ...markdownBlocks(`${PLAN_CARD_SELECTOR} .chat-markdown`),
  PULL_REQUEST_MARKDOWN_ROOT_SELECTOR,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} p`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h1`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h2`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h3`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h4`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h5`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} h6`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} blockquote`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} li`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} strong`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} em`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} a:not(.chat-markdown-file-link)`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} .chat-markdown-table-container`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} th`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} td`,
  ...markdownBlocks(PULL_REQUEST_MARKDOWN_ROOT_SELECTOR),
  FILE_MARKDOWN_ROOT_SELECTOR,
  `${FILE_MARKDOWN_ROOT_SELECTOR} p`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h1`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h2`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h3`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h4`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h5`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} h6`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} blockquote`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} li`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} strong`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} em`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} a:not(.chat-markdown-file-link)`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} .chat-markdown-table-container`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} th`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} td`,
  ...markdownBlocks(FILE_MARKDOWN_ROOT_SELECTOR),
  PENDING_USER_INPUT_ROOT_SELECTOR,
  `${PENDING_USER_INPUT_ROOT_SELECTOR} [data-pending-user-input-toggle]`,
  `${PENDING_USER_INPUT_ROOT_SELECTOR} [data-pending-user-input-toggle] [data-slot="composer-banner-content"] > span:not([data-slot])`,
  `${PENDING_USER_INPUT_ROOT_SELECTOR} [data-slot="collapsible-panel"] p`,
  `${PENDING_USER_INPUT_ROOT_SELECTOR} [data-slot="collapsible-panel"] button`,
  TURN_PLAN_SELECTOR,
  `${TURN_PLAN_SELECTOR} > button[aria-expanded]`,
  `${TURN_PLAN_SELECTOR} > div`,
  `${TURN_PLAN_SELECTOR} > div > div`,
  COMPOSER_TASK_ROOT_SELECTOR,
  `${COMPOSER_TASK_ROOT_SELECTOR} button[aria-expanded]`,
  `${COMPOSER_TASK_ROOT_SELECTOR} [data-composer-task-current]`,
  `${COMPOSER_TASK_ROOT_SELECTOR} [role="listitem"]`,
  `${CITATION_COMMENT_EDITOR_SELECTOR} textarea`,
  CITATION_CHIP_SELECTOR,
  `${CITATION_CHIP_SELECTOR} a > span`,
  `${QUEUED_MESSAGE_SELECTOR} > div`,
  QUEUED_MESSAGE_DETAILS_SELECTOR,
  QUEUED_MARKDOWN_ROOT_SELECTOR,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} p`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h1`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h2`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h3`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h4`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h5`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} h6`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} blockquote`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} li`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} strong`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} em`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} a:not(.chat-markdown-file-link)`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} .chat-markdown-table-container`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} th`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} td`,
  ...markdownBlocks(QUEUED_MARKDOWN_ROOT_SELECTOR),
  QUEUED_PROMPT_SELECTOR,
  THREAD_QUEUE_PROMPT_SELECTOR,
  THREAD_TITLE_SELECTOR,
  WORK_LOG_ANSWER_SELECTOR,
  SECRET_REQUEST_TEXT_SELECTOR,
  PREVIEW_ANNOTATION_CARD_TEXT_SELECTOR,
  REASONING_MARKDOWN_ROOT_SELECTOR,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} p`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h1`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h2`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h3`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h4`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h5`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} h6`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} blockquote`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} li`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} strong`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} em`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} a:not(.chat-markdown-file-link)`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} .chat-markdown-table-container`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} th`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} td`,
  ...markdownBlocks(REASONING_MARKDOWN_ROOT_SELECTOR),
  SUBAGENT_TEXT_SELECTOR,
  HOVER_CARD_TEXT_SELECTOR,
  TOAST_TEXT_SELECTOR,
  CITATION_CARD_TEXT_SELECTOR,
  COMPOSER_PLACEHOLDER_SELECTOR,
  COMPOSER_BANNER_TEXT_SELECTOR,
].join(", ");
// Every element that LTR_DIRECTION_SELECTOR can match.
const LTR_CANDIDATE_SELECTOR = "pre, code, a.chat-markdown-file-link, .chat-markdown-codeblock, kbd";
const LTR_DIRECTION_SELECTOR = [
  '[data-message-role] .chat-markdown pre',
  '[data-message-role] .chat-markdown code',
  '[data-message-role] .chat-markdown a.chat-markdown-file-link',
  '[data-message-role] .chat-markdown .chat-markdown-codeblock',
  `${PLAN_CARD_SELECTOR} .chat-markdown pre`,
  `${PLAN_CARD_SELECTOR} .chat-markdown code`,
  `${PLAN_CARD_SELECTOR} .chat-markdown a.chat-markdown-file-link`,
  `${PLAN_CARD_SELECTOR} .chat-markdown .chat-markdown-codeblock`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} pre`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} code`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} a.chat-markdown-file-link`,
  `${PULL_REQUEST_MARKDOWN_ROOT_SELECTOR} .chat-markdown-codeblock`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} pre`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} code`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} a.chat-markdown-file-link`,
  `${FILE_MARKDOWN_ROOT_SELECTOR} .chat-markdown-codeblock`,
  `${PENDING_USER_INPUT_ROOT_SELECTOR} kbd`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} pre`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} code`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} a.chat-markdown-file-link`,
  `${QUEUED_MARKDOWN_ROOT_SELECTOR} .chat-markdown-codeblock`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} pre`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} code`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} a.chat-markdown-file-link`,
  `${REASONING_MARKDOWN_ROOT_SELECTOR} .chat-markdown-codeblock`,
  `${COMPOSER_PLACEHOLDER_SELECTOR} kbd`,
].join(", ");

function buildInjectionSource(css) {
  return `(() => {
  const id = ${JSON.stringify(FIX_ID)};
  const stateKey = ${JSON.stringify(STATE_KEY)};
  const css = ${JSON.stringify(css)};
  const planCardMarker = ${JSON.stringify(PLAN_CARD_MARKER)};
  const turnPlanMarker = ${JSON.stringify(TURN_PLAN_MARKER)};
  const planActionSelector = ${JSON.stringify(PLAN_ACTION_SELECTOR)};
  const composerTaskRootSelector = ${JSON.stringify(COMPOSER_TASK_ROOT_SELECTOR)};
  const directionRootSelector = ${JSON.stringify(DIRECTION_ROOT_SELECTOR)};
  const rtlTextPattern = new RegExp(${JSON.stringify(RTL_TEXT_PATTERN.source)}, "u");
  const letterPattern = new RegExp(${JSON.stringify(LETTER_PATTERN.source)}, "u");
  const autoDirectionSelector = ${JSON.stringify(AUTO_DIRECTION_SELECTOR)};
  const ltrDirectionSelector = ${JSON.stringify(LTR_DIRECTION_SELECTOR)};
  const ltrCandidateSelector = ${JSON.stringify(LTR_CANDIDATE_SELECTOR)};
  const composerRootSelector = ${JSON.stringify(COMPOSER_ROOT_SELECTOR)};
  const workLogSummarySelector = ${JSON.stringify(WORK_LOG_SUMMARY_SELECTOR)};
  const tooltipSelector = ${JSON.stringify(TOOLTIP_SELECTOR)};
  const composerChipSelector = ${JSON.stringify(COMPOSER_CHIP_SELECTOR)};
  const composerMarker = ${JSON.stringify(COMPOSER_MARKER)};
  const composerStyleId = ${JSON.stringify(COMPOSER_STYLE_ID)};
  const tableContainerSelector = ${JSON.stringify(TABLE_CONTAINER_SELECTOR)};
  const tableViewportSelector = ${JSON.stringify(TABLE_VIEWPORT_SELECTOR)};
  const sidebarRowSelector = ${JSON.stringify(SIDEBAR_ROW_SELECTOR)};
  const sidebarTitleSelector = ${JSON.stringify(SIDEBAR_TITLE_SELECTOR)};
  const titleScrollMarker = ${JSON.stringify(TITLE_SCROLL_MARKER)};
  const titleScrollPixelsPerSecond = ${TITLE_SCROLL_PIXELS_PER_SECOND};
  const titleScrollDelayMs = ${TITLE_SCROLL_DELAY_MS};
  const titleScrollFrames = new WeakMap();

  const previousState = globalThis[stateKey];
  if (previousState?.observer) previousState.observer.disconnect();
  if (previousState?.onReady) {
    document.removeEventListener("DOMContentLoaded", previousState.onReady);
  }
  if (previousState?.tableResizeObserver) previousState.tableResizeObserver.disconnect();
  if (previousState?.onTableScroll) {
    document.removeEventListener("scroll", previousState.onTableScroll, true);
  }
  if (previousState?.onLayout) window.removeEventListener("t3-rtl-layout", previousState.onLayout);
  if (previousState?.onRowOver) document.removeEventListener("pointerover", previousState.onRowOver);
  if (previousState?.onRowOut) document.removeEventListener("pointerout", previousState.onRowOut);

  const state = {
    observer: null,
    onReady: null,
    composerRules: new Map(),
    tableResizeObserver: null,
    onTableScroll: null,
    onLayout: null,
    onRowOver: null,
    onRowOut: null,
  };
  globalThis[stateKey] = state;

  const applyStyle = () => {
    if (!document.head) return false;
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    if (style.textContent !== css) style.textContent = css;
    return true;
  };

  // T3 Code renders its own dir on some of the elements the fix directs, so
  // the observer also watches dir changes. Each element remembers the value
  // the fix wrote last, which tells the fix's own writes apart from T3
  // Code's, and a write happens only when the value changes.
  const writtenDirections = new WeakMap();
  const writeDirection = (element, direction) => {
    writtenDirections.set(element, direction);
    if (direction === null) {
      if (element.hasAttribute("dir")) element.removeAttribute("dir");
    } else if (element.getAttribute("dir") !== direction) {
      element.setAttribute("dir", direction);
    }
  };

  const setDirection = (root, selector, direction) => {
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(selector)) {
      writeDirection(root, direction);
    }
    if (typeof root.querySelectorAll !== "function") return;
    for (const element of root.querySelectorAll(selector)) {
      writeDirection(element, direction);
    }
  };

  const markPlanCards = (root) => {
    const actions = [];
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(planActionSelector)) {
      actions.push(root);
    }
    if (typeof root.querySelectorAll === "function") {
      actions.push(...root.querySelectorAll(planActionSelector));
    }
    for (const action of actions) {
      let candidate = action.parentElement;
      while (candidate && candidate !== document.body) {
        if (candidate.querySelector(":scope > div .chat-markdown")) {
          candidate.setAttribute(planCardMarker, "");
          break;
        }
        candidate = candidate.parentElement;
      }
    }
  };

  const markTurnPlans = (root) => {
    const toggles = [];
    const selector = 'button[aria-expanded]';
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(selector)) toggles.push(root);
    if (typeof root.querySelectorAll === "function") {
      toggles.push(...root.querySelectorAll(selector));
    }
    for (const toggle of toggles) {
      if (toggle.closest(composerTaskRootSelector)) continue;
      const count = Array.from(toggle.children).find(
        (child) =>
          child.matches?.("span.tabular-nums") &&
          /^\\s*\\d+\\s*\\/\\s*\\d+\\s*$/.test(child.textContent ?? ""),
      );
      if (!count) continue;
      toggle.parentElement?.setAttribute(turnPlanMarker, "");
    }
  };

  // The full selector is slow to look for in every ancestor of every text of a
  // long thread, and almost no text has even a possible match.
  const closestLtr = (element) =>
    element?.closest(ltrCandidateSelector) ? element.closest(ltrDirectionSelector) : null;

  // Hebrew or Arabic prose makes a block right to left, and other letters let
  // the browser resolve it. A block with no letters at all, such as a lone
  // image or a number, has nothing to resolve from, so it keeps the direction
  // of the content around it.
  const proseDirection = (element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let hasLetters = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const rightToLeft = rtlTextPattern.test(node.data);
      if (!rightToLeft && (hasLetters || !letterPattern.test(node.data))) continue;
      const ltrAncestor = closestLtr(node.parentElement);
      if (ltrAncestor && ltrAncestor !== element && element.contains(ltrAncestor)) continue;
      if (rightToLeft) return "rtl";
      hasLetters = true;
    }
    return hasLetters ? "auto" : null;
  };

  const setContentDirection = (root) => {
    const apply = (element) => {
      const ltrAncestor = closestLtr(element);
      if (ltrAncestor && ltrAncestor !== element && !element.matches("th, td")) return;
      // A text field holds its text in a value property rather than in child
      // nodes, so the browser has to resolve its direction while the user types.
      const direction = element.matches("textarea, input") ? "auto" : proseDirection(element);
      writeDirection(element, direction);
    };
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(autoDirectionSelector)) apply(root);
    if (typeof root.querySelectorAll !== "function") return;
    for (const element of root.querySelectorAll(autoDirectionSelector)) apply(element);
  };

  // The stylesheet keeps the scroll area of a right-to-left table left to
  // right, so a wide table would open on its last columns. Each such scroll
  // area is scrolled to its right end, where the table starts, and stays
  // there while the table grows or the window resizes, until the user scrolls
  // it. Scrolling back to the right end pins it again.
  const tableScrolls = new WeakMap();
  const resizeObserved = new WeakSet();
  const tableScrollEnd = (viewport) => Math.max(0, viewport.scrollWidth - viewport.clientWidth);

  // Each scroll area remembers the position and right end it last saw. Any
  // other position was scrolled by the user, even before its scroll event
  // arrives, and decides whether the scroll area stays pinned. The table may
  // have grown or shrunk since, so reaching either right end pins it.
  const syncTableScroll = (viewport, scroll) => {
    const end = tableScrollEnd(viewport);
    if (viewport.scrollLeft !== scroll.position) {
      scroll.pinned = Math.min(scroll.end, end) - viewport.scrollLeft <= 1;
      scroll.position = viewport.scrollLeft;
    }
    scroll.end = end;
  };

  const pinTableScroll = (viewport) => {
    const scroll = tableScrolls.get(viewport);
    if (!scroll) return;
    syncTableScroll(viewport, scroll);
    if (!scroll.pinned) return;
    const end = tableScrollEnd(viewport);
    if (viewport.scrollLeft !== end) viewport.scrollLeft = end;
    scroll.position = viewport.scrollLeft;
  };

  const observeTableResize = (element) => {
    if (resizeObserved.has(element)) return;
    resizeObserved.add(element);
    state.tableResizeObserver.observe(element);
  };

  const alignTableScrolls = (root) => {
    const viewports = [];
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(tableViewportSelector)) viewports.push(root);
    if (typeof root.querySelectorAll === "function") {
      viewports.push(...root.querySelectorAll(tableViewportSelector));
    }
    for (const viewport of viewports) {
      const rightToLeft =
        viewport.closest(tableContainerSelector)?.matches(":dir(rtl)") &&
        getComputedStyle(viewport).direction === "ltr";
      if (!rightToLeft) {
        // A table that stops being right to left opens on its first column again.
        if (tableScrolls.delete(viewport)) viewport.scrollLeft = 0;
        continue;
      }
      if (!tableScrolls.has(viewport)) {
        tableScrolls.set(viewport, {
          pinned: true,
          position: viewport.scrollLeft,
          end: tableScrollEnd(viewport),
        });
      }
      observeTableResize(viewport);
      const table = viewport.querySelector("table");
      if (table) observeTableResize(table);
      pinTableScroll(viewport);
    }
  };

  const markRoots = (root) => {
    markPlanCards(root);
    markTurnPlans(root);
  };

  const applyDirections = (root) => {
    setContentDirection(root);
    setDirection(root, ltrDirectionSelector, "ltr");
    setDirection(root, workLogSummarySelector, "auto");
    setDirection(root, tooltipSelector, "auto");
    alignTableScrolls(root);
  };

  // The composer editor replaces any paragraph whose attributes it did not
  // write, so a dir attribute there would loop forever. Each block's
  // direction goes into a generated stylesheet instead. The caret and
  // Ctrl+Shift+Arrow follow the computed direction, so they match the text.
  // Same rule as a sent message: any Hebrew or Arabic prose makes the
  // paragraph right to left, even when it starts with an English word.
  // Typed text decides first. A paragraph that holds only chips follows a
  // Hebrew or Arabic chip, such as a quoted comment. A chip without such text,
  // such as a file name, decides nothing and the previous paragraph's
  // direction applies.
  const composerParagraphDirection = (paragraph) => {
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let hasLetters = false;
    let chipHasRtlText = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest(composerChipSelector)) {
        if (rtlTextPattern.test(node.data)) chipHasRtlText = true;
        continue;
      }
      if (rtlTextPattern.test(node.data)) return "rtl";
      if (!hasLetters && letterPattern.test(node.data)) hasLetters = true;
    }
    if (hasLetters) return "ltr";
    return chipHasRtlText ? "rtl" : null;
  };

  const writeComposerStyle = () => {
    for (const id of state.composerRules.keys()) {
      if (!document.querySelector(composerRootSelector + "[" + composerMarker + '="' + id + '"]')) {
        state.composerRules.delete(id);
      }
    }
    const text = [...state.composerRules.values()].filter(Boolean).join(" ");
    let style = document.getElementById(composerStyleId);
    if (!style) {
      if (!text || !document.head) return;
      style = document.createElement("style");
      style.id = composerStyleId;
      document.head.appendChild(style);
    }
    if (style.textContent !== text) style.textContent = text;
  };

  const updateComposer = (editor) => {
    let id = editor.getAttribute(composerMarker);
    if (!id) {
      let next = 0;
      while (document.querySelector("[" + composerMarker + '="' + next + '"]')) next++;
      id = String(next);
      editor.setAttribute(composerMarker, id);
    }
    const selectors = { rtl: [], ltr: [] };
    // An empty composer starts on the side of the app's layout.
    let previous = document.documentElement.getAttribute("data-t3-rtl-app") === "on" ? "rtl" : "ltr";
    // Walks the blocks in document order. A list, list item or quote takes the
    // direction of its first paragraph, which puts its marker, gutter or
    // border on the side where that paragraph starts. Every block gets a rule,
    // because T3 Code puts its own dir attribute on the top-level blocks and a
    // block without a rule would follow that attribute instead.
    const visit = (container, path) => {
      let first = null;
      Array.from(container.children).forEach((child, index) => {
        // Chips and code blocks are React node views with their own layout.
        if (child.matches(composerChipSelector)) return;
        const name = child.localName;
        const selector = path + " > " + name + ":nth-child(" + (index + 1) + ")";
        let direction;
        if (/^(p|h[1-6])$/.test(name)) {
          // A paragraph without letters yet, such as a new empty line, keeps
          // the direction of the paragraph before it.
          direction = composerParagraphDirection(child) ?? previous;
          previous = direction;
        } else if (/^(blockquote|ul|ol|li)$/.test(name) || (name === "div" && container.localName === "li")) {
          // The div holds the text of a task list item next to its checkbox.
          direction = visit(child, selector);
        }
        if (!direction) return;
        first ??= direction;
        selectors[direction].push(selector);
      });
      return first;
    };
    visit(editor, composerRootSelector + "[" + composerMarker + '="' + id + '"]');
    state.composerRules.set(
      id,
      ["rtl", "ltr"]
        .filter((direction) => selectors[direction].length)
        .map((direction) => selectors[direction].join(", ") + " { direction: " + direction + "; }")
        .join(" "),
    );
  };

  const collectComposers = (node, composers) => {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!element) return;
    const editor = element.closest(composerRootSelector);
    if (editor) composers.add(editor);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    for (const nested of node.querySelectorAll(composerRootSelector)) composers.add(nested);
  };

  const updateComposers = (composers) => {
    if (composers.size === 0) return;
    for (const editor of composers) updateComposer(editor);
    writeComposerStyle();
  };

  const outermost = (elements) =>
    [...elements].filter((element) => {
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (elements.has(parent)) return false;
      }
      return true;
    });

  // Opening a thread reports hundreds of changes at once, many of them inside
  // one message, so each part of the page is directed once for all of them.
  const applyDirectionsAround = (nodes) => {
    const changed = new Set();
    for (const node of nodes) {
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      if (element?.isConnected) changed.add(element);
    }
    const elements = outermost(changed);
    const rootsOf = () => elements.map((element) => element.closest(directionRootSelector) ?? element);
    const roots = outermost(new Set(rootsOf()));
    // A mark makes its element a direction root, so every mark comes first.
    for (const root of roots) markRoots(root);
    for (const root of outermost(new Set([...roots, ...rootsOf()]))) applyDirections(root);
  };

  const rowEntered = (event) => {
    const row = event.target.closest?.(sidebarRowSelector);
    return row && !row.contains(event.relatedTarget) ? row : null;
  };
  const scrollTitle = (row) => {
    const title = row.querySelector(sidebarTitleSelector);
    if (!title || title.hasAttribute(titleScrollMarker)) return;
    const hidden = title.scrollWidth - title.clientWidth;
    if (hidden <= 0) return;
    const towardEnd = getComputedStyle(title).direction === "rtl" ? -1 : 1;
    const startsAt = performance.now() + titleScrollDelayMs;
    const step = (now) => {
      const shift = Math.min(hidden, Math.max(0, ((now - startsAt) * titleScrollPixelsPerSecond) / 1000));
      title.scrollLeft = towardEnd * shift;
      if (shift < hidden) titleScrollFrames.set(title, requestAnimationFrame(step));
    };
    title.setAttribute(titleScrollMarker, "");
    titleScrollFrames.set(title, requestAnimationFrame(step));
  };
  const resetTitle = (row) => {
    for (const title of row.querySelectorAll(\`[\${titleScrollMarker}]\`)) {
      cancelAnimationFrame(titleScrollFrames.get(title));
      title.removeAttribute(titleScrollMarker);
      title.scrollLeft = 0;
    }
  };

  const start = () => {
    if (!applyStyle() || !document.documentElement) return false;
    state.onRowOver = (event) => {
      const row = rowEntered(event);
      if (row) scrollTitle(row);
    };
    state.onRowOut = (event) => {
      const row = rowEntered(event);
      if (row) resetTitle(row);
    };
    document.addEventListener("pointerover", state.onRowOver);
    document.addEventListener("pointerout", state.onRowOut);
    state.tableResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const viewport = entry.target.closest(tableViewportSelector);
        if (viewport) pinTableScroll(viewport);
      }
    });
    state.onTableScroll = (event) => {
      const scroll = tableScrolls.get(event.target);
      if (scroll) syncTableScroll(event.target, scroll);
    };
    document.addEventListener("scroll", state.onTableScroll, true);
    // The layout of the whole app changes where an empty composer starts and
    // which tables read right to left.
    state.onLayout = () => {
      updateComposers(new Set(document.querySelectorAll(composerRootSelector)));
      alignTableScrolls(document);
    };
    window.addEventListener("t3-rtl-layout", state.onLayout);
    markRoots(document);
    applyDirections(document);
    updateComposers(new Set(document.querySelectorAll(composerRootSelector)));
    state.observer = new MutationObserver((records) => {
      const composers = new Set();
      const changed = new Set();
      for (const record of records) {
        if (record.type === "attributes") {
          // The composer directs its blocks through a stylesheet, so T3 Code's
          // dir attributes there change nothing.
          const target = record.target;
          if (target.closest(composerRootSelector)) continue;
          if (writtenDirections.get(target) === target.getAttribute("dir")) continue;
          changed.add(target);
          continue;
        }
        for (const node of record.addedNodes) {
          changed.add(node);
          collectComposers(node, composers);
        }
        // Removed text, such as the last Hebrew word of a block, can change
        // the direction of what remains.
        if (record.type === "characterData" || record.removedNodes.length > 0) {
          changed.add(record.target);
        }
        collectComposers(record.target, composers);
      }
      applyDirectionsAround(changed);
      updateComposers(composers);
    });
    state.observer.observe(document.documentElement, {
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["dir"],
      subtree: true,
    });
    return true;
  };

  if (!start()) {
    state.onReady = () => {
      state.onReady = null;
      start();
    };
    document.addEventListener("DOMContentLoaded", state.onReady, { once: true });
  }
})();`;
}

module.exports = { buildInjectionSource };
