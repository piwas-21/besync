// design: tokens-only
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, useTheme } from '../design';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** The bar's own height (without the safe-area inset): the scroll content pads by it. */
  onHeight: (height: number) => void;
}

/** Lifts the bar above the iOS keyboard (Android resizes the window on its own). */
function useIosKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const show = Keyboard.addListener('keyboardWillShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardWillHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** A save button pinned to the bottom of a long form, so it is always in reach. Draws over the scroll content. */
export function StickySaveBar({ label, onPress, disabled = false, loading = false, onHeight }: Props) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useIosKeyboardHeight();
  const measure = (event: LayoutChangeEvent) => onHeight(event.nativeEvent.layout.height);

  return (
    <View
      testID="sticky-save-bar"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: keyboard,
        backgroundColor: colors.bg,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingBottom: keyboard > 0 ? 0 : insets.bottom,
      }}
    >
      <View onLayout={measure} style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <Button label={label} disabled={disabled} loading={loading} onPress={onPress} />
      </View>
    </View>
  );
}
