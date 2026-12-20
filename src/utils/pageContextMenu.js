/**********************************************************************************************************************
 * Right-click menu drawn inside the page instead of as a native Windows menu.
 *
 * A native menu runs in its own modal loop and Windows closes it as soon as another window or the
 * screenshot overlay takes focus, so it can't be captured with a screenshot hotkey.  This menu is
 * ordinary page content: it stays open until the user picks an item, clicks elsewhere, scrolls,
 * resizes the window or presses Escape.
 *
 * The main process builds the item list from Electron's "context-menu" event (which carries the
 * selection, edit flags, link, image and spelling details) and runs the chosen action.  The page
 * only draws the menu and reports which item was clicked.
 **********************************************************************************************************************/

const { app, ipcMain, clipboard, shell } = require('electron');

const ACTION_CHANNEL = 'page-context-menu-action';

// The menu currently open in each webContents: its id -> list of actions, indexed by item id.
const openMenus = new Map();

// Runs in the page.  Installs the drawing code once per page load and remembers what was right-clicked.
function pageInstall(actionChannel) {
    if (window.__pageContextMenu) {
        return;
    }
    const { ipcRenderer } = require('electron');
    let lastEvent = null;
    let host = null;

    window.addEventListener('contextmenu', (e) => {
        lastEvent = { target: e.composedPath()[0], x: e.clientX, y: e.clientY };
    }, true);

    const close = () => {
        if (host) {
            host.remove();
            host = null;
        }
    };
    // Close on a click outside the menu, Escape, scrolling or resizing.  Not on losing focus, so
    // the menu survives a screenshot hotkey.
    window.addEventListener('mousedown', (e) => {
        if (host && !e.composedPath().includes(host)) close();
    }, true);
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    }, true);
    window.addEventListener('wheel', close, true);
    window.addEventListener('resize', close);

    // Text of the element that was right-clicked, if the click landed directly on text that isn't
    // in a text box.  Used for the "Copy text" item when nothing is selected.
    const targetText = () => {
        let el = lastEvent && lastEvent.target;
        if (el && el.nodeType === Node.TEXT_NODE) el = el.parentElement;
        if (!el || el === document.body || el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName)) return '';
        const hasOwnText = Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim());
        return hasOwnText ? el.innerText.trim() : '';
    };

    // Dark menu unless the page itself is light.
    const pageIsLight = () => {
        const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);
        if (!m || (m.length > 3 && Number(m[3]) === 0)) return false;
        return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 160;
    };

    const show = (items, fallbackX, fallbackY) => {
        close();
        const light = pageIsLight();
        host = document.createElement('div');
        host.style.cssText = 'all: initial; position: fixed; left: 0; top: 0; z-index: 2147483647;';
        const root = host.attachShadow({ mode: 'closed' });
        root.innerHTML = `<style>
            .menu { position: fixed; min-width: 180px; padding: 4px 0; box-sizing: border-box;
                    font: 13px "Segoe UI", system-ui, sans-serif; user-select: none; cursor: default;
                    background: ${light ? '#ffffff' : '#2b2b2b'}; color: ${light ? '#1f1f1f' : '#e8e8e8'};
                    border: 1px solid ${light ? '#d0d0d0' : '#454545'}; border-radius: 6px;
                    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35); }
            .item { padding: 6px 24px; white-space: nowrap; }
            .item:hover:not(.disabled) { background: ${light ? '#ebebeb' : '#3d3d3d'}; }
            .disabled { color: ${light ? '#a0a0a0' : '#777777'}; }
            .sep { height: 1px; margin: 4px 0; background: ${light ? '#e0e0e0' : '#454545'}; }
        </style>`;
        const menu = document.createElement('div');
        menu.className = 'menu';
        for (const item of items) {
            const row = document.createElement('div');
            if (item === 'separator') {
                row.className = 'sep';
            } else {
                row.className = 'item' + (item.enabled ? '' : ' disabled');
                row.textContent = item.label;
                if (item.enabled) {
                    row.addEventListener('click', () => {
                        close();
                        ipcRenderer.send(actionChannel, item.id);
                    });
                }
            }
            menu.appendChild(row);
        }
        // Keep the page's selection and text box focus while the menu is clicked, so Cut, Copy
        // and Paste act on them.
        menu.addEventListener('mousedown', (e) => e.preventDefault());
        menu.addEventListener('contextmenu', (e) => e.preventDefault());
        root.appendChild(menu);
        document.documentElement.appendChild(host);

        // Open at the pointer, kept inside the window.
        const x = lastEvent ? lastEvent.x : fallbackX;
        const y = lastEvent ? lastEvent.y : fallbackY;
        const r = menu.getBoundingClientRect();
        menu.style.left = Math.max(0, Math.min(x, window.innerWidth - r.width - 2)) + 'px';
        menu.style.top = Math.max(0, (y + r.height > window.innerHeight) ? y - r.height : y) + 'px';
    };

    window.__pageContextMenu = { show, targetText };
}

// Builds the menu for one right-click.  Same items as the electron-context-menu setup this
// replaces, plus "Copy text" for a right-click on text when nothing is selected.
function buildMenu(wc, p, targetText) {
    const items = [];
    const actions = [];
    const add = (label, action, enabled = true) => {
        items.push({ id: actions.length, label, enabled });
        actions.push(action);
    };
    const separator = () => {
        if (items.length && items[items.length - 1] !== 'separator') items.push('separator');
    };
    const hasText = p.selectionText.trim().length > 0;

    if (p.isEditable && p.misspelledWord) {
        const suggestions = p.dictionarySuggestions.slice(0, 5);
        for (const word of suggestions) {
            add(word, () => wc.replaceMisspelling(word));
        }
        if (!suggestions.length) add('No spelling suggestions', null, false);
        add('Add to dictionary', () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord));
        separator();
    }
    if (hasText) {
        add('Search with Google', () => shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent(p.selectionText)));
        separator();
    }
    if (p.isEditable) {
        add('Cut', () => wc.cut(), p.editFlags.canCut && hasText);
        add('Copy', () => wc.copy(), p.editFlags.canCopy && hasText);
        add('Paste', () => wc.paste(), p.editFlags.canPaste);
    } else if (hasText) {
        add('Copy', () => clipboard.writeText(p.selectionText));
    } else if (targetText && !p.linkURL) {
        add('Copy text', () => clipboard.writeText(targetText));
    }
    separator();
    if (p.mediaType === 'image' && p.srcURL) {
        add('Save Image', () => wc.downloadURL(p.srcURL));
        add('Copy Image', () => wc.copyImageAt(p.x, p.y));
        separator();
    }
    if (p.linkURL) {
        add('Copy Link', () => clipboard.write({ bookmark: p.linkText, text: p.linkURL }));
        separator();
    }
    add('Inspect Element', () => wc.inspectElement(p.x, p.y));
    return { items, actions };
}

function attach(wc) {
    const install = () => wc.executeJavaScript(`(${pageInstall.toString()})(${JSON.stringify(ACTION_CHANNEL)})`).catch(() => {});
    wc.on('dom-ready', install);

    wc.on('context-menu', async (event, params) => {
        try {
            await install();
            const targetText = await wc.executeJavaScript('window.__pageContextMenu ? window.__pageContextMenu.targetText() : ""');
            const { items, actions } = buildMenu(wc, params, targetText);
            openMenus.set(wc.id, actions);
            await wc.executeJavaScript(`window.__pageContextMenu.show(${JSON.stringify(items)}, ${params.x}, ${params.y})`);
        } catch (e) {
            console.error('Context menu failed:', e);
        }
    });
    wc.once('destroyed', () => openMenus.delete(wc.id));
}

// Gives every window of the application the in-page right-click menu.
function setupPageContextMenu() {
    ipcMain.on(ACTION_CHANNEL, (event, id) => {
        const actions = openMenus.get(event.sender.id);
        const action = actions && actions[id];
        if (action) action();
    });
    app.on('web-contents-created', (event, wc) => {
        if (wc.getType() === 'window') attach(wc);
    });
}

module.exports = { setupPageContextMenu };
