const sass = require('sass');
const fs = require('fs');
const path = require('path');

const BASE = `base.scss`;
const MAPPINGS = `mappings.scss`;
const GOOGLE_THEME_BASES = [`googledark-base`, `googlelight-base`];
const HIDE_DIALER_SIDEBAR_CSS = `gv-call-sidebar { display: none }`;

module.exports = class Injector {
    constructor(app, win) {
        this.win = win;
        this.app = app;
    }

    showHideDialerSidebar(hide) {
        if (!this.win) return;

        if (hide) {
            this.win.webContents.insertCSS(HIDE_DIALER_SIDEBAR_CSS).then(key => {
                this.sidebarStyleKey = key;
            });
        } else {
            if (this.sidebarStyleKey) {
                this.win.webContents.removeInsertedCSS(this.sidebarStyleKey);
            }
        }
    }

    injectTheme(theme) {
        if (this.styleKey) {
            this.win.webContents.removeInsertedCSS(this.styleKey);
            this.styleKey = null;
        }

        if (theme !== 'default') {
            try {
                const file = fs.readFileSync(path.join(this.app.getAppPath(), 'src', 'themes', `${theme}.scss`), 'utf-8');
                const data = joinImports(this.app, file);
                const result = sass.compileString(data);
                const styles = result.css.toString().replace(/;/g, ' !important;');
                if (this.win) {
                    this.win.webContents.insertCSS(styles).then(key => {
                        this.styleKey = key;
                    });
                }
            } catch (e) {
                console.log(e);
                console.error(`Could not find theme ${theme}`);
            }
        }
    }
}

/**
 * The way sass processes use functions just isn't good enough, we need variables that can scope across files and we also
 * need to be able to split our selectors and placeholder selectors into different files for neatness. Anyway this is just a
 * simple function to recombine multiple files and then let sass process that
 */
function joinImports(app, file) {
    const base = fs.readFileSync(path.join(app.getAppPath(), 'src', 'themes', BASE), 'utf-8');
    const mappings = fs.readFileSync(path.join(app.getAppPath(), 'src', 'themes', MAPPINGS), 'utf-8');
    let contents = file.replace("@use 'base';", base);
    contents = contents.replace("@use 'mappings';", mappings);
    // Themes built on Google's own Material 3 dark or light theme.
    for (const name of GOOGLE_THEME_BASES) {
        if (contents.includes(`@use '${name}';`)) {
            const partial = fs.readFileSync(path.join(app.getAppPath(), 'src', 'themes', `${name}.scss`), 'utf-8');
            contents = contents.replace(`@use '${name}';`, partial);
        }
    }

    return contents;
}