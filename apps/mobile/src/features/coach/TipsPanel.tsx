import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Icon, Text, useTheme } from '../../design';
import { t, type TranslationKey } from '../../i18n';
import { getWritingTips, type WritingTextKind, type WritingTipKind } from './writingTips';
import { sanitizeText } from './normalize';

const MESSAGE: Record<WritingTipKind, TranslationKey> = {
  allCaps: 'editorV3.tips.allCaps',
  generic: 'editorV3.tips.generic',
  tooShort: 'editorV3.tips.tooShort',
  noDetail: 'editorV3.tips.noDetail',
};

interface Props {
  /** The text as it is now. The tips never change it. */
  text: string;
  kind: WritingTextKind;
}

interface Asked {
  /** The text the tips were worked out for. */
  text: string;
  tips: WritingTipKind[];
}

/**
 * An opt-in "Get tips" button and, once pressed, up to two tips for the text as it was then.
 * They are worked out on the device and are not stored or sent. Editing the text closes them, so
 * a tip never describes words that are gone.
 */
export function WritingTips({ text, kind }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const [asked, setAsked] = useState<Asked | null>(null);
  const showing = asked !== null && asked.text === text;

  if (!showing) {
    return (
      <View style={{ alignItems: 'flex-start' }}>
        <Button
          testID="get-tips"
          label={t('editorV3.tips.button')}
          accessibilityLabel={t('editorV3.tips.button.a11y')}
          variant="quiet"
          size="sm"
          icon="info"
          onPress={() => setAsked({ text, tips: getWritingTips(text, kind) })}
        />
      </View>
    );
  }

  const empty = sanitizeText(text).length === 0;
  return (
    <View
      testID="writing-tips"
      accessibilityLiveRegion="polite"
      style={{ gap: space.xs, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
    >
      <Text variant="label" color="textSecondary" accessibilityRole="header">
        {t('editorV3.tips.title')}
      </Text>
      {empty ? (
        <Text variant="callout">{t('editorV3.tips.empty')}</Text>
      ) : asked.tips.length === 0 ? (
        <Text variant="callout">{t('editorV3.tips.good')}</Text>
      ) : (
        asked.tips.map((tip) => (
          <View key={tip} testID={`tip-${tip}`} style={{ flexDirection: 'row', gap: space.xs }}>
            <Icon name="info" size={20} color="textSecondary" />
            <Text variant="callout" style={{ flex: 1 }}>
              {t(MESSAGE[tip])}
            </Text>
          </View>
        ))
      )}
      <Text variant="caption" color="textSecondary">
        {t('editorV3.tips.private')}
      </Text>
      <View style={{ alignItems: 'flex-start' }}>
        <Button testID="hide-tips" label={t('editorV3.tips.hide')} variant="quiet" size="sm" onPress={() => setAsked(null)} />
      </View>
    </View>
  );
}
