import React, { useRef } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Card, Text, useTheme } from '../../../design';
import { useAnchors, type EditorAnchor } from './anchors';
import { HighlightFlash } from './HighlightFlash';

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

/**
 * A section title above an inset card whose rows are divided by hairlines. It tells the editor
 * where it and its anchored rows sit, so a deep link can scroll to them (T-160).
 */
export function SettingsGroup({ title, children, anchor }: Props) {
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
      <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginBottom: space.xs, marginLeft: space.xs }}>
        {title}
      </Text>
      <Card
        style={{ padding: 0, overflow: 'hidden' }}
        onLayout={(event) => {
          origin.current.card = event.nativeEvent.layout.y;
        }}
      >
        <HighlightFlash active={anchor !== undefined && highlight === anchor} borderRadius={radius.lg} />
        {rows.map((row, index) => (
          <View key={index} testID={rowSlotId(row)} onLayout={(event) => onRowLayout(row, event)}>
            {index > 0 ? <View style={{ height: 1, backgroundColor: colors.border, marginLeft: space.md }} /> : null}
            {row}
          </View>
        ))}
      </Card>
    </View>
  );
}
