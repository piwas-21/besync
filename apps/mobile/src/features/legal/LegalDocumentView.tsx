import React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale, Text, Icon, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import type { LegalBlock, LegalDocumentContent } from './documents';

interface Props {
  document: LegalDocumentContent;
  /** Called by the back control; the screen passes `navigation?.goBack()`. */
  onBack: () => void;
}

/** A legal document: header with a back control and the title, then the sections as scrolling text. */
export function LegalDocumentView({ document, onBack }: Readonly<Props>) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        testID="legal-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space.lg,
          paddingTop: insets.top + space.sm,
          paddingBottom: space.sm,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('legal.backA11y')}
          hitSlop={space.xs}
          onPress={onBack}
          style={{ minHeight: minTouchTarget, minWidth: 72, flexDirection: 'row', alignItems: 'center', gap: space.xxs }}
        >
          <Icon name="back" size={20} color="primary" />
          <Text variant="callout" color="primary">
            {t('legal.back')}
          </Text>
        </PressableScale>
        <Text variant="headline" accessibilityRole="header">
          {t(document.title)}
        </Text>
        <View style={{ width: 72 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.x5 }}
      >
        <Text variant="caption" color="textMuted" style={{ fontStyle: 'italic', marginBottom: space.md }}>
          {t('legal.lastUpdated')}
        </Text>
        {document.sections.map((section) => (
          <View key={section.title} style={{ marginTop: space.md }}>
            <Text variant="title2" accessibilityRole="header" style={{ marginBottom: space.xs }}>
              {t(section.title)}
            </Text>
            {section.blocks.map((block) => (
              <Block key={block.key} block={block} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Block({ block }: Readonly<{ block: LegalBlock }>) {
  const { space } = useTheme();
  if (block.kind === 'subtitle') {
    return (
      <Text variant="headline" color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.xxs }}>
        {t(block.key)}
      </Text>
    );
  }
  return (
    <Text
      variant="callout"
      color="textSecondary"
      style={{ marginBottom: block.kind === 'bullet' ? space.xxs : space.xs, paddingLeft: block.kind === 'bullet' ? space.xs : 0 }}
    >
      {t(block.key)}
    </Text>
  );
}
