import React from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import { OpeningItemView } from '../chat/OpeningContextCard';
import type { MatchInfo } from './useDiscoverDeck';

interface Props {
  match: MatchInfo | null;
  /** The signed-in person's id, to tell whose like and comment these are. */
  meId: string | undefined;
  /** The signed-in person's first photo. */
  myPhotoUrl: string | null;
  /** Opens the chat with this person. */
  onSayHi: () => void;
  onKeepLooking: () => void;
  /** True while the chat is being opened. */
  busy?: boolean;
}

const PHOTO_WIDTH = 132;
const PHOTO_HEIGHT = 168;

function Portrait({ url, label }: { url: string | null; label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        width: PHOTO_WIDTH,
        height: PHOTO_HEIGHT,
        borderRadius: radius.lg,
        overflow: 'hidden',
        backgroundColor: colors.surfaceMuted,
      }}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          accessible
          accessibilityLabel={label}
          contentFit="cover"
          style={{ width: PHOTO_WIDTH, height: PHOTO_HEIGHT }}
        />
      ) : null}
    </View>
  );
}

/**
 * The match, as a calm full-screen card: both first photos, what was liked and the comment that
 * came with it, then "Say hi" or "Keep looking". No confetti. Under Reduce Motion it cross-fades
 * in; otherwise it slides up like any sheet. The success haptic plays when the like returns a
 * match (useDiscoverDeck), not here, so it fires once.
 */
export function MatchMoment({ match, meId, myPhotoUrl, onSayHi, onKeepLooking, busy = false }: Props) {
  const { colors, radius, space, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const context = match?.openingContext;
  const fromMe = !!context && !!meId && context.fromUserId === meId;
  const hasStory = !!context && (!!context.item || context.note.length > 0);
  const name = match?.name ?? '';
  const fromSignal = context?.source === 'signal';
  const itemLabel = fromSignal
    ? t(fromMe ? 'discover.match.signalItemMine' : 'discover.match.signalItemTheirs', { name })
    : fromMe
      ? t('discover.match.itemMine')
      : t('discover.match.itemTheirs', { name });
  const noteLabel = fromSignal
    ? t(fromMe ? 'chat.opening.signalNoteMine' : 'chat.opening.signalNoteTheirs', { name })
    : fromMe
      ? t('chat.opening.noteMine')
      : t('chat.opening.noteTheirs', { name });

  return (
    <Modal
      visible={match !== null}
      animationType={reduceMotion ? 'fade' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onKeepLooking}
    >
      {match ? (
        <View
          testID="match-moment"
          accessibilityViewIsModal
          style={{
            flex: 1,
            backgroundColor: colors.bg,
            paddingTop: insets.top + space.xl,
            paddingBottom: insets.bottom + space.lg,
            paddingHorizontal: screenGutter,
          }}
        >
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
              <Portrait url={myPhotoUrl} label={t('discover.match.photoYou')} />
              <View style={{ marginHorizontal: -space.md, zIndex: 1 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radius.full,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 3,
                    borderColor: colors.bg,
                  }}
                >
                  <Icon name="heart" size={20} color="onPrimary" weight="fill" />
                </View>
              </View>
              <Portrait url={match.photoUrl} label={t('discover.story.photoLabel', { name: match.name, position: 1 })} />
            </View>

            <Text
              variant="title1"
              accessibilityRole="header"
              accessibilityLabel={t('discover.match.a11y', { name: match.name })}
              style={{ textAlign: 'center', marginTop: space.xl }}
            >
              {t('discover.match.title', { name: match.name })}
            </Text>

            {hasStory && context ? (
              <View
                testID="match-story"
                style={{
                  marginTop: space.xl,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: radius.lg,
                  padding: space.md,
                }}
              >
                {context.item ? (
                  <>
                    <Text variant="label" color="textSecondary">
                      {itemLabel}
                    </Text>
                    <OpeningItemView item={context.item} />
                  </>
                ) : null}
                {context.note ? (
                  <View style={{ marginTop: context.item ? space.md : 0 }}>
                    <Text variant="caption" color="textMuted">
                      {noteLabel}
                    </Text>
                    <Text variant="prompt" style={{ marginTop: space.xxs }}>
                      {`“${context.note}”`}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={{ marginTop: space.lg }}>
            <Button label={t('discover.match.sayHi')} onPress={onSayHi} loading={busy} />
            <View style={{ marginTop: space.xs }}>
              <Button label={t('discover.match.keepLooking')} variant="quiet" onPress={onKeepLooking} disabled={busy} />
            </View>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}
