import React from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { CompletenessData } from '../../api/profile';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { percentOf } from './model';

const RING_STROKE = 4;
const RING_GAP = 4;

interface Props {
  /** Diameter of what the ring surrounds. */
  size: number;
  completeness?: CompletenessData | null;
  children: React.ReactNode;
}

/** A progress ring around the avatar with the percentage. Without data it is just the children. */
export function CompletenessRing({ size, completeness, children }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  if (!completeness) return <>{children}</>;

  const percent = percentOf(completeness);
  const full = percent >= 100;
  const outer = size + 2 * (RING_GAP + RING_STROKE);
  const r = (outer - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const label = full ? t('completeness.ring.a11yFull') : t('completeness.ring.a11y', { percent });
  const accent = full ? colors.trust : colors.primary;

  return (
    <View
      testID="completeness-ring"
      accessible
      accessibilityLabel={label}
      style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={outer} height={outer} style={{ position: 'absolute' }}>
        <Circle cx={outer / 2} cy={outer / 2} r={r} stroke={colors.border} strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={outer / 2}
          cy={outer / 2}
          r={r}
          stroke={accent}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - percent / 100)}
          rotation={-90}
          origin={`${outer / 2}, ${outer / 2}`}
        />
      </Svg>
      {children}
      <View
        style={{
          position: 'absolute',
          bottom: -space.xxs,
          paddingHorizontal: space.xs,
          borderRadius: radius.full,
          backgroundColor: accent,
        }}
      >
        <Text variant="caption" color="onPrimary">
          {`${percent}%`}
        </Text>
      </View>
    </View>
  );
}
