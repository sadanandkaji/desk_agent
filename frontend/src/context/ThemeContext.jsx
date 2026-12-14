import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import userService from '../services/userService';

const ThemeContext = createContext({
  theme: 'dark',
  isDark: true,
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

const getInitialTheme = () => {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
};

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const user = useSelector((state) => state.auth.user);

  // Apply theme class & data attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Sync with user's stored backend preference on login (only if no explicit local override yet)
  useEffect(() => {
    const backendTheme = user?.preferences?.theme;
    if (!backendTheme) return;
    const saved = localStorage.getItem('theme');
    if (!saved && (backendTheme === 'light' || backendTheme === 'dark')) {
      setThemeState(backendTheme);
    }
  }, [user?.preferences?.theme]);

  const setTheme = useCallback(
    (nextTheme, persistToBackend = true) => {
      const normalized = nextTheme === 'light' ? 'light' : 'dark';
      setThemeState(normalized);
      if (persistToBackend && user?.id) {
        userService
          .updateUserSettings(user.id, { preferences: { theme: normalized } })
          .catch(() => {});
      }
    },
    [user?.id]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark', true);
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        isLight: theme === 'light',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
export default ThemeContext;
