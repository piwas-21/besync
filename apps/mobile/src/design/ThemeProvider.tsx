import React, { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { ThemeContext } from './ThemeContext';
import { createTheme, resolveScheme, type SchemePreference } from './theme';

interface Props {
  scheme?: SchemePreference;
  /** Set by the app root once useFonts has loaded the brand fonts. */
  fontsReady?: boolean;
  children: React.ReactNode;
}

type A11yEvent = 'reduceMotionChanged' | 'reduceTransparencyChanged';

/** Reads an accessibility setting once and follows its change event; cleans up on unmount. */
function useA11yFlag(read: () => Promise<boolean>, event: A11yEvent): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    let active = true;
    read()
      .then((v) => {
        if (active) setValue(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(event, setValue);
    return () => {
      active = false;
      sub.remove();
    };
  }, [read, event]);
  return value;
}

const readReduceMotion = () => AccessibilityInfo.isReduceMotionEnabled();
const readReduceTransparency = () => AccessibilityInfo.isReduceTransparencyEnabled();

export function ThemeProvider({ scheme = 'system', fontsReady = false, children }: Props) {
  const system = useColorScheme();
  const reduceMotion = useA11yFlag(readReduceMotion, 'reduceMotionChanged');
  const reduceTransparency = useA11yFlag(readReduceTransparency, 'reduceTransparencyChanged');

  const resolved = resolveScheme(scheme, system === 'dark' ? 'dark' : 'light');
  const theme = useMemo(
    () => createTheme(resolved, reduceMotion, { reduceTransparency, fontsReady }),
    [resolved, reduceMotion, reduceTransparency, fontsReady],
  );
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
