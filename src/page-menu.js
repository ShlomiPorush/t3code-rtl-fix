"use strict";

const ID = "[\\w$]+";
const MENU_URL_PATTERNS = ["t3code://app/assets/diffRendering-*.js", "t3code://app/assets/ownerWindow-*.js"];
const MENU_URL = /^t3code:\/\/app\/assets\/(?:diffRendering|ownerWindow)-[^/]*\.js$/;
const MENU_MARKER = "contextMenu:{show:async(";
const MIRRORED = 'document.documentElement.getAttribute("data-t3-rtl-app")==="on"';

const SITES = {
  switch: new RegExp(
    `contextMenu:\\{show:async\\((${ID}),(${ID}),(${ID})(?:,(${ID}))?\\)=>(?:\\{let (${ID})=await ${ID}\\(\\);return )?` +
      `(window\\.desktopBridge(?:&&window\\.desktopBridge\\.getClientPlatform\\(\\)!==\`darwin\`)?\\?window\\.desktopBridge\\.showContextMenu\\(\\1,\\2,\\3\\):)` +
      `(${ID})\\(\\1,\\2,\\3(?:,\\5,\\4\\?\\.minWidth)?\\)\\}?,` +
      `close:async\\(\\)=>\\{(window\\.desktopBridge\\|\\|)?${ID}\\(\\)\\}\\}`,
    "g",
  ),
  keys: new RegExp(`switch\\((${ID})\\.key\\)\\{case\`ArrowDown\`:`, "g"),
  submenu: new RegExp(`let (${ID})=${ID}\\.getBoundingClientRect\\(\\),${ID}=\\1\\.right\\+4,${ID}=\\1\\.top;`, "g"),
  menu: new RegExp(`requestAnimationFrame\\(\\(\\)=>\\{if\\(!(${ID})\\)\\{(${ID})\\((${ID}),(${ID}),(${ID})((?:,${ID})?)\\);return\\}`, "g"),
  "submenu side": new RegExp(
    `;let\\{width:(${ID})\\}=${ID}\\.getBoundingClientRect\\(\\),(${ID})=(${ID})\\.getBoundingClientRect\\(\\)\\.left-4,(${ID})=${ID}\\.innerWidth-(${ID});` +
      `${ID}\\(${ID},(\\1>\\4&&\\2>\\4\\?\\2-\\1:\\5),${ID}(?:,${ID})?\\)\\}\\)`,
    "g",
  ),
};

function find(source) {
  const found = {};
  for (const [name, site] of Object.entries(SITES)) {
    const matches = [...source.matchAll(site)];
    if (matches.length !== 1) return { problem: `context menu ${name}: ${matches.length} matches` };
    found[name] = matches[0];
  }
  const start = source.indexOf(`function ${found.switch[7]}(`);
  const inMenu = [found.keys, found.submenu, found.menu, found["submenu side"]].map((match) => match.index);
  const end = Math.max(...inMenu);
  if (start < 0 || Math.min(...inMenu) < start || /\bfunction[\s*(]/.test(source.slice(start + 1, end))) {
    return { problem: "context menu: not in T3 Code's page menu" };
  }
  return { found };
}

function edits({ switch: choice, keys, submenu, menu, "submenu side": side }) {
  const [, , , , , , native, , nativeClose] = choice;
  const [, key] = keys;
  const [, button] = submenu;
  const [, trigger, place, element, left, top, owner] = menu;
  const [, width, , opener, , start, flip] = side;
  const at = (match, text) => match.index + match[0].indexOf(text);
  const nativeCloseAt = choice.index + choice[0].lastIndexOf(nativeClose);
  const right = `${opener}.getBoundingClientRect().right`;
  return [
    { at: at(choice, native), length: 0, text: "!document.hasFocus()&&" },
    ...(nativeClose ? [{ at: nativeCloseAt, length: nativeClose.length, text: "" }] : []),
    {
      at: at(keys, `${key}.key`),
      length: `${key}.key`.length,
      text: `(${MIRRORED}&&{ArrowLeft:\`ArrowRight\`,ArrowRight:\`ArrowLeft\`}[${key}.key]||${key}.key)`,
    },
    {
      at: at(submenu, `${button}.right+4`),
      length: `${button}.right+4`.length,
      text: `(${MIRRORED}?${button}.left-4:${button}.right+4)`,
    },
    {
      at: menu.index,
      length: menu[0].length,
      text:
        `requestAnimationFrame(()=>{if(!${trigger}){${MIRRORED}&&(${element}.style.width=\`max-content\`,${element}.style.maxWidth=\`min(24rem, calc(100vw - 0.5rem))\`);` +
        `${place}(${element},${MIRRORED}?${left}-${element}.getBoundingClientRect().width:${left},${top}${owner});return}`,
    },
    {
      at: at(side, flip),
      length: flip.length,
      text: `${MIRRORED}?${width}>${start}&&window.innerWidth-${right}-4>${start}?${right}+4:${start}-${width}:${flip}`,
    },
  ];
}

function patchPageMenu(source) {
  const { found, problem } = find(source);
  if (problem) return { applied: false, source, problem };
  let patched = source;
  for (const edit of edits(found).sort((a, b) => b.at - a.at)) {
    patched = patched.slice(0, edit.at) + edit.text + patched.slice(edit.at + edit.length);
  }
  return { applied: true, source: patched };
}

module.exports = { MENU_MARKER, MENU_URL, MENU_URL_PATTERNS, patchPageMenu };
