import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import { IllustrationFrame, STROKE, type IllustrationProps } from './IllustrationFrame';
import { wavePath } from './wave';

const line = { strokeWidth: STROKE, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Chats, nothing yet: two speech bubbles, each with its own wave, not yet in step. */
export function NoChatsIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Rect x={18} y={30} width={74} height={46} rx={16} fill={c.softA} />
          <Path d="M30 76 L28 92 L46 76" fill={c.softA} />
          <Path d={wavePath(30, 80, 53, 8, 1.5)} stroke={c.a} {...line} />
          <Rect x={68} y={66} width={74} height={46} rx={16} fill={c.softB} />
          <Path d="M130 112 L132 128 L114 112" fill={c.softB} />
          <Path d={wavePath(80, 130, 89, 8, 1.5, Math.PI)} stroke={c.b} {...line} />
        </>
      )}
    </IllustrationFrame>
  );
}

/** Likes, none yet: two waves in step with a small heart between them. */
export function NoLikesIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Path d={wavePath(14, 146, 58, 11, 2)} stroke={c.a} {...line} />
          <Path d={wavePath(14, 146, 104, 11, 2, Math.PI)} stroke={c.b} {...line} />
          <Path d="M80 98 C58 84 62 62 80 70 C98 62 102 84 80 98 Z" fill={c.softA} stroke={c.a} {...line} />
        </>
      )}
    </IllustrationFrame>
  );
}

/** Today's set is done: a moon over one calm, settled line. */
export function TodayDoneIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Path d="M96 28 A32 32 0 1 0 122 78 A26 26 0 0 1 96 28 Z" fill={c.softB} stroke={c.b} {...line} />
          <Circle cx={36} cy={44} r={3} fill={c.a} />
          <Circle cx={134} cy={40} r={2.5} fill={c.a} />
          <Circle cx={118} cy={96} r={2} fill={c.a} />
          <Path d={wavePath(14, 70, 124, 10, 1.5)} stroke={c.quiet} {...line} />
          <Path d={wavePath(70, 146, 124, 4, 1)} stroke={c.a} {...line} />
        </>
      )}
    </IllustrationFrame>
  );
}

/** Support updates, none yet: a letter with a settled wave inside. */
export function SupportEmptyIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Rect x={22} y={40} width={116} height={80} rx={16} fill={c.softA} stroke={c.a} {...line} />
          <Path d="M26 48 L80 88 L134 48" stroke={c.a} {...line} />
          <Path d={wavePath(48, 112, 108, 5, 2)} stroke={c.b} {...line} />
          <Circle cx={128} cy={34} r={4} fill={c.b} />
        </>
      )}
    </IllustrationFrame>
  );
}

/** Offline: one wave broken in two with a dotted gap, waiting to reconnect. */
export function OfflineIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Path d={wavePath(12, 62, 100, 14, 1.25)} stroke={c.a} {...line} />
          <Path d={wavePath(98, 148, 100, 14, 1.25, Math.PI)} stroke={c.b} {...line} />
          <Circle cx={72} cy={100} r={2.5} fill={c.quiet} />
          <Circle cx={80} cy={100} r={2.5} fill={c.quiet} />
          <Circle cx={88} cy={100} r={2.5} fill={c.quiet} />
          <Path d="M56 56 A34 34 0 0 1 104 56" stroke={c.quiet} {...line} />
          <Path d="M66 68 A20 20 0 0 1 94 68" stroke={c.quiet} {...line} />
          <Circle cx={80} cy={80} r={3} fill={c.quiet} />
        </>
      )}
    </IllustrationFrame>
  );
}

/** Generic: two lines meeting in one point. Used when nothing more specific fits. */
export function GenericIllustration(props: Readonly<IllustrationProps>) {
  return (
    <IllustrationFrame {...props}>
      {(c) => (
        <>
          <Path d={wavePath(14, 66, 62, 14, 1.25)} stroke={c.a} {...line} />
          <Path d={wavePath(14, 66, 98, 14, 1.25, Math.PI)} stroke={c.b} {...line} />
          <Circle cx={80} cy={80} r={14} fill={c.softA} stroke={c.a} {...line} />
          <Path d="M94 80 L146 80" stroke={c.b} {...line} />
        </>
      )}
    </IllustrationFrame>
  );
}
