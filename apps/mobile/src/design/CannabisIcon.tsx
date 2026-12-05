import React from 'react';
import Svg, { G, Path } from 'react-native-svg';
import type { IconProps } from 'phosphor-react-native';

/**
 * An original seven-leaflet cannabis leaf, drawn on Phosphor's 256 grid (the set has no cannabis
 * glyph). Regular is a 16-unit round-capped outline, the same stroke Phosphor's regular weight
 * uses; fill is the solid silhouette; duotone is the silhouette at 20 % under the outline. Props
 * match the Phosphor glyphs so it drops into the same map.
 */

const BASE_X = 128;
const BASE_Y = 188;
/** Each leaflet starts this far out from the base point, so the seven do not pile up into a blob there. */
const OFFSET = 28;
const STROKE = 16;

/** Pointed leaflet from the base point straight up: a lens of the given length and half width. */
const leaflet = (length: number, halfWidth: number): string => {
  const c = halfWidth * 1.1;
  const y1 = -length * 0.3;
  const y2 = -length * 0.72;
  return `M0 0C${c} ${y1} ${c} ${y2} 0 ${-length}C${-c} ${y2} ${-c} ${y1} 0 0Z`;
};

/** [rotation in degrees, length, half width]: one centre leaflet and three pairs that shorten outward. */
const LEAFLETS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 104, 30],
  [-38, 90, 26],
  [38, 90, 26],
  [-72, 68, 22],
  [72, 68, 22],
  [-102, 42, 16],
  [102, 42, 16],
];

const LEAF_PATH = LEAFLETS.map(([, length, halfWidth]) => leaflet(length, halfWidth));

const STEM = `M${BASE_X} ${BASE_Y - 4}V${BASE_Y + 46}`;

function leaflets(paint: { fill: string; fillOpacity?: number; stroke?: string }) {
  return LEAFLETS.map(([angle], i) => (
    <G key={angle} transform={`translate(${BASE_X} ${BASE_Y}) rotate(${angle}) translate(0 ${-OFFSET})`}>
      <Path
        d={LEAF_PATH[i]}
        fill={paint.fill}
        fillOpacity={paint.fillOpacity}
        stroke={paint.stroke ?? 'none'}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </G>
  ));
}

export function CannabisIcon({ color = '#000', size = 24, weight = 'regular', mirrored, style, testID }: IconProps) {
  const outline = weight !== 'fill';
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      color={color}
      style={[style, mirrored ? { transform: [{ scaleX: -1 }] } : null]}
      testID={testID ?? `phosphor-react-native-cannabis-${weight}`}
    >
      {weight === 'duotone' ? leaflets({ fill: color, fillOpacity: 0.2 }) : null}
      {weight === 'fill' ? leaflets({ fill: color, stroke: color }) : null}
      {outline ? leaflets({ fill: 'none', stroke: color }) : null}
      <Path d={STEM} stroke={color} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
