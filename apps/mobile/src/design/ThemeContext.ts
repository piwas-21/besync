import { createContext, useContext } from 'react';
import { createTheme, type Theme } from './theme';

export const ThemeContext = createContext<Theme>(createTheme('light', false));

/** The app root must mount ThemeProvider (wired in T-069); without it the light theme is used. */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}
