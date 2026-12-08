#!/usr/bin/env node
/*
 * Theme screenshot tool for theme authors.
 *
 * Drives a running copy of the app (started with `npm run start:inspect`) through
 * the Node inspector on its main process. Themes are applied exactly as the Settings
 * window applies them (its pref-change-theme message, so the choice is also saved as
 * your theme), pages are changed through Google Voice's own nav from inside the page, and screenshots come from webContents.capturePage(),
 * so nothing touches your mouse or keyboard and the window can sit in the background.
 *
 * The injector reads the theme files from disk on every call, so you can edit a
 * .scss file and re-run a command without restarting the app.
 *
 * Usage:
 *   npm run theme-screenshots -- [options] <command> [args]
 *
 * Commands:
 *   matrix [themes] [views]   For each view, then each theme: switch and screenshot.
 *                             themes: comma list, default every theme in the Settings picker.
 *                             views:  comma list, default calls,messages,voicemail,settings.
 *   theme <name>              Apply one theme ("default" removes it).
 *   nav <view>                Go to a page: calls, messages, voicemail, archive, spam, settings.
 *   open                      Open the first thread in the current list.
 *   shot <name>               Save one screenshot as <name>.png.
 *   eval <expression>         Evaluate JavaScript in the Google Voice page and print the result.
 *   eval --file <path>        Same, with the JavaScript read from a file (avoids shell quoting).
 *
 * Options:
 *   --port <n>     Inspector port (default 9229, or THEME_SCREENSHOTS_PORT).
 *   --out <dir>    Screenshot folder (default ./theme-screenshots, or THEME_SCREENSHOTS_OUT).
 *   --width <px>   Resize screenshots to this width (default 1100, 0 keeps full size).
 *   --wait <ms>    Wait after each page change (default 2000).
 *
 * Screenshots show your real Google Voice account. They are written to a folder
 * that .gitignore excludes; don't commit or share them without checking.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---- options --------------------------------------------------------------
const argv = process.argv.slice(2);
const opts = {
  port: Number(process.env.THEME_SCREENSHOTS_PORT) || 9229,
  out: process.env.THEME_SCREENSHOTS_OUT || path.join(repoRoot, 'theme-screenshots'),
  width: 1100,
  wait: 2000,
};
const rest = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--port') opts.port = Number(argv[++i]);
  else if (a === '--out') opts.out = path.resolve(argv[++i]);
  else if (a === '--width') opts.width = Number(argv[++i]);
  else if (a === '--wait') opts.wait = Number(argv[++i]);
  else if (a === '-h' || a === '--help') { printHelp(); process.exit(0); }
  else rest.push(a);
}
const [cmd, ...args] = rest;
if (!cmd) { printHelp(); process.exit(1); }

function printHelp() {
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  console.log(src.slice(src.indexOf('/*') + 2, src.indexOf('*/')).replace(/^ \* ?/gm, '').trim());
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Theme names from the Settings picker, in picker order. */
function pickerThemes() {
  const html = fs.readFileSync(path.join(repoRoot, 'src', 'pages', 'customize.html'), 'utf8');
  const select = html.match(/<select[^>]*id="theme"[^>]*>([\s\S]*?)<\/select>/);
  if (!select) throw new Error('Could not find the theme picker in src/pages/customize.html');
  return [...select[1].matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);
}

// ---- inspector connection -------------------------------------------------
let targets;
try {
  targets = await (await fetch(`http://127.0.0.1:${opts.port}/json/list`)).json();
} catch {
  console.error(`No inspector on port ${opts.port}. Start the app with: npm run start:inspect`);
  process.exit(1);
}
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
ws.onmessage = e => {
  const msg = JSON.parse(e.data);
  if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params) => new Promise(resolve => {
  const id = ++nextId;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});

/** Evaluate an expression in the app's main process. */
async function main(expression) {
  const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}

await main(`(() => {
  const req = process.mainModule.require;
  const { app, BrowserWindow } = req('electron');
  const path = req('path');
  const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('voice.google.com'));
  if (!win) throw new Error('No Google Voice window is open');
  globalThis.__themeShots = { win, fs: req('fs'), path, ipcMain: req('electron').ipcMain };
  return true;
})()`);

/** Evaluate an expression in the Google Voice page. */
const page = expression =>
  main(`__themeShots.win.webContents.executeJavaScript(${JSON.stringify(expression)}, true)`);

// ---- commands -------------------------------------------------------------
async function theme(name) {
  // Same path as picking a theme in Settings: one injector, and the choice is saved.
  await main(`__themeShots.ipcMain.emit('pref-change-theme', {}, ${JSON.stringify(name)})`);
  await sleep(700); // insertCSS is asynchronous
  return name;
}

async function nav(view) {
  // Google Voice's side nav links carry gv-test-id="sidenav-<view>" and no href; the
  // header has "<name>-ogb-button" buttons (settings, help). Fall back to an href or
  // aria-label match, and finally to the in-app router via the URL.
  const r = await page(`(() => {
    const v = ${JSON.stringify(view)};
    const el = document.querySelector('[gv-test-id="sidenav-' + v + '"], [gv-test-id="' + v + '-ogb-button"]')
      || [...document.querySelectorAll('a[href]')].find(a => a.getAttribute('href').includes(v))
      || [...document.querySelectorAll('a[aria-label], button[aria-label]')].find(e => e.getAttribute('aria-label').toLowerCase().startsWith(v.toLowerCase()));
    if (el) { el.click(); return 'clicked ' + (el.getAttribute('gv-test-id') || el.getAttribute('aria-label') || el.getAttribute('href')); }
    const base = location.pathname.match(/^\\/u\\/\\d+\\//)?.[0] ?? '/u/0/';
    history.pushState({}, '', base + v);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
    return 'routed to ' + base + v;
  })()`);
  await sleep(opts.wait);
  return r;
}
async function open() {
  // A bare click() is ignored: Google's list items react to the full pointer sequence.
  const r = await page(`(() => {
    const el = document.querySelector('gv-thread-list-item .container');
    if (!el) return 'no thread in this list';
    const b = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    el.dispatchEvent(new MouseEvent('mousedown', o));
    el.dispatchEvent(new PointerEvent('pointerup', o));
    el.dispatchEvent(new MouseEvent('mouseup', o));
    el.dispatchEvent(new MouseEvent('click', o));
    return 'opened first thread';
  })()`);
  await sleep(opts.wait);
  return r;
}
async function shot(name) {
  return main(`(async () => {
    const { win, fs, path } = __themeShots;
    fs.mkdirSync(${JSON.stringify(opts.out)}, { recursive: true });
    let img = await win.webContents.capturePage();
    if (${opts.width} > 0) img = img.resize({ width: ${opts.width} });
    const file = path.join(${JSON.stringify(opts.out)}, ${JSON.stringify(name)} + '.png');
    fs.writeFileSync(file, img.toPNG());
    return file;
  })()`);
}

try {
  switch (cmd) {
    case 'theme': console.log(await theme(args[0] ?? 'default')); break;
    case 'nav': console.log(await nav(args[0])); break;
    case 'open': console.log(await open()); break;
    case 'shot': console.log(await shot(args[0] ?? 'screenshot')); break;
    case 'eval': {
      const code = args[0] === '--file' ? fs.readFileSync(args[1], 'utf8') : args.join(' ');
      console.log(JSON.stringify(await page(code), null, 2));
      break;
    }
    case 'matrix': {
      const themes = args[0] ? args[0].split(',') : pickerThemes();
      const views = args[1] ? args[1].split(',') : ['calls', 'messages', 'voicemail', 'settings'];
      for (const view of views) {
        console.log(`${view}: ${await nav(view)}`);
        if (['messages', 'calls', 'voicemail'].includes(view)) console.log(`  ${await open()}`);
        for (const t of themes) {
          await theme(t);
          console.log(`  ${await shot(`${t}-${view}`)}`);
        }
      }
      await theme('default');
      break;
    }
    default:
      console.error(`Unknown command "${cmd}". Run with --help.`);
      process.exitCode = 1;
  }
} finally {
  ws.close();
}
