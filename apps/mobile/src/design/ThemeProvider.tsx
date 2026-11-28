import React, { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { ThemeContext } from './ThemeContext';
import { createTheme, resolveScheme, type SchemePreference } from './theme';

interface Props {
  scheme?: SchemePreference;
  children: React.ReactNode;
}

export function ThemeProvider({ scheme = 'system', children }: Props) {
  const system = useColorScheme();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (active) setReduceMotion(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const resolved = resolveScheme(scheme, system === 'dark' ? 'dark' : 'light');
  const theme = useMemo(() => createTheme(resolved, reduceMotion), [resolved, reduceMotion]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
