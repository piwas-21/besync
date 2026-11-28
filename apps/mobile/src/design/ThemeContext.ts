import { createContext, useContext } from 'react';
import { createTheme, type Theme } from './theme';

export const ThemeContext = createContext<Theme>(createTheme('light', false));

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
