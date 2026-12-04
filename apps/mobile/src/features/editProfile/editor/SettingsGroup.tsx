import React, { useRef } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Card, useTheme } from '../../../design';
import { useAnchors, type EditorAnchor } from './anchors';
import { ROW_LABEL_INSET } from './FieldRow';
import { GroupLabel } from './GroupLabel';
import { HighlightFlash } from './HighlightFlash';
import { SectionHeader } from './SectionHeader';

interface Props {
  title: string;
  /** The rows (FieldRow); a hairline is drawn between neighbours. */
  children: React.ReactNode;
  /** Deep-link anchor of the whole group (Prompts). Rows carry their own `anchor`. */
  anchor?: EditorAnchor;
}

const rowAnchor = (row: React.ReactNode): EditorAnchor | undefined =>
  React.isValidElement<{ anchor?: EditorAnchor }>(row) ? row.props.anchor : undefined;
const rowSlotId = (row: React.ReactNode): string | undefined =>
  React.isValidElement<{ testID?: string }>(row) && row.props.testID ? `${row.props.testID}-slot` : undefined;

/** `Children.toArray` gives every element a key that follows the child, not its position. */
const rowKey = (row: React.ReactNode): string => (React.isValidElement(row) ? String(row.key) : String(row));

const isGroupLabel = (row: React.ReactNode): boolean => React.isValidElement(row) && row.type === GroupLabel;

/**
 * A section title on the card edge above a card whose rows are divided by hairlines that start at the labels. It tells the editor
 * where it and its anchored rows sit, so a deep link can scroll to them (T-160).
 */
export function SettingsGroup({ title, children, anchor }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const { highlight, report } = useAnchors();
  const rows = React.Children.toArray(children);
  // y of the group in the scroll content, and of the card inside the group: summed when a link asks.
  const origin = useRef({ group: 0, card: 0 });

  const onGroupLayout = (event: LayoutChangeEvent) => {
    origin.current.group = event.nativeEvent.layout.y;
    if (anchor) report(anchor, () => origin.current.group);
  };
  const onRowLayout = (row: React.ReactNode, event: LayoutChangeEvent) => {
    const key = rowAnchor(row);
    const y = event.nativeEvent.layout.y;
    if (key) report(key, () => origin.current.group + origin.current.card + y);
  };

  return (
    <View
      testID={anchor ? `section-${anchor}` : undefined}
      style={{ marginTop: space.xl }}
      onLayout={onGroupLayout}
    >
      <SectionHeader title={title} />
      <Card
        style={{ padding: 0, overflow: 'hidden' }}
        onLayout={(event) => {
          origin.current.card = event.nativeEvent.layout.y;
        }}
      >
        <HighlightFlash active={anchor !== undefined && highlight === anchor} borderRadius={radius.lg} />
        {rows.map((row, index) => (
          <View key={rowKey(row)} testID={rowSlotId(row)} onLayout={(event) => onRowLayout(row, event)}>
            {index > 0 && !isGroupLabel(rows[index - 1]) ? (
              <View style={{ height: 1, backgroundColor: colors.border, marginLeft: ROW_LABEL_INSET }} />
            ) : null}
            {row}
          </View>
        ))}
      </Card>
    </View>
  );
}
