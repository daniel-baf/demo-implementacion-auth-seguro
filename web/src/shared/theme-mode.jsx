import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'ui-color-mode';

// Must match `background.default` in theme.js and the two <meta name="theme-color">
// tags in index.html, which cover the window before React mounts.
const SYSTEM_UI_COLOR = { light: '#F6F4EF', dark: '#171A1F' };

const ColorModeContext = createContext(null);

function getInitialMode() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

/**
 * Repoints the browser/OS chrome at the active mode.
 *
 * index.html ships two media-scoped tags so the first paint is already right;
 * those keep answering the *system* preference, which stops matching as soon
 * as the user overrides it with the in-app toggle. Dropping them and writing a
 * single unscoped tag hands that decision back to the app. It matters most in
 * standalone mode, where this colour is the status bar itself.
 */
function applySystemUiColor(mode) {
  document
    .querySelectorAll('meta[name="theme-color"][media]')
    .forEach((tag) => tag.remove());

  let tag = document.querySelector('meta[name="theme-color"]:not([media])');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'theme-color';
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', SYSTEM_UI_COLOR[mode]);
  // Drives the UA-rendered scrollbars and form controls, so a dark app does
  // not get a bright white scrollbar down its edge.
  document.documentElement.style.colorScheme = mode;
}

export function ColorModeProvider({ children }) {
  const [mode, setMode] = useState(getInitialMode);

  useEffect(() => {
    applySystemUiColor(mode);
  }, [mode]);

  const value = useMemo(
    () => ({
      mode,
      setMode: (nextMode) => {
        setMode(nextMode);
        localStorage.setItem(STORAGE_KEY, nextMode);
      },
      toggleMode: () => {
        setMode((prev) => {
          const next = prev === 'light' ? 'dark' : 'light';
          localStorage.setItem(STORAGE_KEY, next);
          return next;
        });
      },
    }),
    [mode]
  );

  return <ColorModeContext.Provider value={value}>{children}</ColorModeContext.Provider>;
}

export function useColorMode() {
  const context = useContext(ColorModeContext);
  if (!context) throw new Error('useColorMode must be used inside ColorModeProvider');
  return context;
}
