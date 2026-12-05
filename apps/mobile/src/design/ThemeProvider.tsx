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
    let sub: { remove: () => void } | undefined;
    try {
      sub = AccessibilityInfo.addEventListener(event, setValue);
    } catch {
      sub = undefined; // event not supported on this platform (e.g. web)
    }
    return () => {
      active = false;
      sub?.remove();
    };
  }, [read, event]);
  return value;
}

/**
 * Not every platform implements every setting (react-native-web has no Reduce Transparency):
 * a missing, throwing or rejecting reader means "off", never a crash of the whole tree.
 */
async function safeRead(reader: (() => Promise<boolean>) | undefined): Promise<boolean> {
  if (typeof reader !== 'function') return false;
  try {
    return await reader.call(AccessibilityInfo);
  } catch {
    return false;
  }
}

const readReduceMotion = () => safeRead(AccessibilityInfo.isReduceMotionEnabled);
const readReduceTransparency = () => safeRead(AccessibilityInfo.isReduceTransparencyEnabled);

export function ThemeProvider({ scheme = 'system', fontsReady = false, children }: Readonly<Props>) {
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
