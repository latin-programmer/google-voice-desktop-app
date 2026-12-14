/**********************************************************************************************************************
 * This module contains constants that are meant to be used throughout the entire application.
 **********************************************************************************************************************/

// Strings
const APPLICATION_NAME = 'Voice Desktop';
const APPLICATION_ID   = 'com.jerrkawz.voiceDesktop'; // Must match "build.appId" in package.json
// Windows notification ID. Deliberately not APPLICATION_ID: the app registers this ID's name and icon
// in the registry, so notifications don't depend on Explorer's Start Menu shortcut list, which can
// keep an old shortcut's name and icon ("Electron") for APPLICATION_ID until the next sign-in.
// Electron re-stamps the installed shortcut with this ID, so taskbar pinning still groups correctly.
const WINDOWS_APP_USER_MODEL_ID  = 'com.jerrkawz.voiceDesktop.app';
const NOTIFICATION_DISPLAY_NAME  = 'Google Voice';

// Images
const APPLICATION_ICON_LARGE                = '1024px-Google_Voice_icon_(2020).png';
const APPLICATION_ICON_MEDIUM               = '64px-Google_Voice_icon_(2020).png';
const APPLICATION_ICON_SMALL                = 'tray-Google_Voice_icon_(2020).png';
const APPLICATION_ICON_SMALL_WITH_INDICATOR = 'tray-dirty-Google_Voice_icon_(2020).png';

// URLs
const URL_GOOGLE_VOICE           = 'https://voice.google.com'
const URL_GOOGLE_VOICE_SIGN_IN   = 'https://accounts.google.com/AccountChooser?continue=https://voice.google.com/landing&service=grandcentral'
const URL_GITHUB_README          = 'https://github.com/latin-programmer/google-voice-desktop-app/blob/master/README.md'
const URL_GITHUB_SECURITY_POLICY = 'https://github.com/latin-programmer/google-voice-desktop-app/blob/master/SECURITY.md'
const URL_GITHUB_VIEW_ISSUES     = 'https://github.com/latin-programmer/google-voice-desktop-app/issues';
const URL_GITHUB_REPORT_BUG      = 'https://github.com/latin-programmer/google-voice-desktop-app/issues/new?labels=bug';
const URL_GITHUB_FEATURE_REQUEST = 'https://github.com/latin-programmer/google-voice-desktop-app/issues/new?labels=enhancement';
const URL_GITHUB_ASK_QUESTION    = 'https://github.com/latin-programmer/google-voice-desktop-app/issues/new?labels=question';
const URL_GITHUB_RELEASES        = 'https://github.com/latin-programmer/google-voice-desktop-app/releases';

// Default Settings
const DEFAULT_SETTING_SHOW_MENU_BAR   = true;
const DEFAULT_SETTING_THEME           = 'default';
const DEFAULT_SETTING_START_MINIMIZED = false;
const DEFAULT_SETTING_EXIT_ON_CLOSE   = false;
const DEFAULT_HIDE_DIALER_SIDEBAR     = false;

module.exports = {
    // Strings
    APPLICATION_NAME, // Application name (displayed in various places)
    APPLICATION_ID,   // Application ID (electron-builder appId)
    WINDOWS_APP_USER_MODEL_ID, // Windows Application User Model ID used for notifications
    NOTIFICATION_DISPLAY_NAME, // Name Windows shows on this app's notifications

    // Images
    APPLICATION_ICON_LARGE,                // Main application icon (large)  --sufficient size for MacOS Doc
    APPLICATION_ICON_MEDIUM,               // Main application icon (medium) --sufficient size for Windows Taskbar
    APPLICATION_ICON_SMALL,                // Main application icon (small)  --sufficient size for system notification area
    APPLICATION_ICON_SMALL_WITH_INDICATOR, // Main application icon (small, with "notifications" indicator)
 
    // URLs
    URL_GOOGLE_VOICE,           // Google Voice homepage
    URL_GOOGLE_VOICE_SIGN_IN,   // Google Voice (personal account) sign-in page
    URL_GITHUB_README,          // The "README.md" file on GitHub
    URL_GITHUB_SECURITY_POLICY, // The "SECURITY.md" file on GitHub
    URL_GITHUB_VIEW_ISSUES,     // List of currently logged issues on GitHub
    URL_GITHUB_REPORT_BUG,      // Link to open a new bug on GitHub
    URL_GITHUB_FEATURE_REQUEST, // Link to request a feature on GitHub
    URL_GITHUB_ASK_QUESTION,    // Link to ask a question on GitHub
    URL_GITHUB_RELEASES,        // Link to published releases on GitHub

    // Default Settings
    DEFAULT_SETTING_SHOW_MENU_BAR,   // Whether the MenuBar of the main application window should be visible
    DEFAULT_SETTING_THEME,           // Default theme to apply
    DEFAULT_SETTING_START_MINIMIZED, // Whether the application should start minimized to the system notification area
    DEFAULT_SETTING_EXIT_ON_CLOSE,   // Whether the application should terminate when the user closes the main application window
    DEFAULT_HIDE_DIALER_SIDEBAR      // Whether the dialer sidebar should be hidden or not
};