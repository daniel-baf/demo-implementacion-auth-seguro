import { createContext, useContext, useMemo, useState } from 'react';

const STORAGE_KEY = 'ui-color-mode';

const ColorModeContext = createContext(null);

function getInitialMode() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function ColorModeProvider({ children }) {
  const [mode, setMode] = useState(getInitialMode);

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
