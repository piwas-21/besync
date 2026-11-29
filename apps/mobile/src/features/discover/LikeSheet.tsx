import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { LikeContent } from '../../api/discover';
import { Button, Card, Sheet, Text, useTheme } from '../../design';
import { checkKindness } from '../coach/kindness';
import { getCoachMessage } from '../coach/messages';
import { getLocale, t } from '../../i18n';
import { NoteInput } from './NoteInput';
import {
  NOTE_MAX,
  countCodePoints,
  likeSheetTitle,
  limitCodePoints,
  targetContent,
  type LikeTarget,
} from './likeTarget';

export interface LikeNotes {
  note: string;
  privateNote: string;
}

interface Props {
  visible: boolean;
  target: LikeTarget | null;
  name: string;
  /** The sheet was closed without sending; gets the notes as they stand now. */
  onClose: (notes: LikeNotes) => void;
  /** Sends the like. Resolves with an error message to show, or null when it went through. */
  onSubmit: (content: LikeContent) => Promise<string | null>;
  /** Notes to start with (a like that was refused while paused); empty fields when absent. */
  prefill?: LikeNotes | null;
}

const PREVIEW_SIZE = 72;

function TargetPreview({ target, name }: { target: LikeTarget; name: string }) {
  const { radius, space } = useTheme();
  if (target.kind === 'profile') {
    return (
      <Text variant="callout" color="textSecondary">
        {t('discover.like.hello', { name })}
      </Text>
    );
  }
  if (target.kind === 'photo') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Image
          source={{ uri: target.url }}
          accessibilityLabel={target.label}
          contentFit="cover"
          style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE, borderRadius: radius.md }}
        />
        <Text variant="callout" color="textSecondary" style={{ flex: 1, marginLeft: space.md }}>
          {t('discover.like.photoHint')}
        </Text>
      </View>
    );
  }
  return (
    <Card padding="md">
      <Text variant="label" color="textSecondary">
        {target.question}
      </Text>
      {target.kind === 'prompt' ? (
        <Text variant="body" style={{ marginTop: space.xxs }}>
          {target.answer}
        </Text>
      ) : (
        <Text variant="body" color="textSecondary" style={{ marginTop: space.xxs }}>
          {t('discover.like.voiceAnswer')}
        </Text>
      )}
    </Card>
  );
}

/**
 * The like, with an optional note the other person sees and a private note only you see.
 * A hurtful-sounding note gets one "Are you sure?" and can still be sent.
 */
export function LikeSheet({ visible, target, name, onClose, onSubmit, prefill }: Props) {
  const { colors, radius, space } = useTheme();
  const [note, setNote] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [warnedNote, setWarnedNote] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefillRef = useRef(prefill);
  prefillRef.current = prefill;

  useEffect(() => {
    if (!visible) return;
    setNote(prefillRef.current?.note ?? '');
    setPrivateNote(prefillRef.current?.privateNote ?? '');
    setWarnedNote(null);
    setWarning(null);
    setError(null);
    setSubmitting(false);
  }, [visible, target]);

  if (!target) return null;

  const confirmed = warnedNote !== null && warnedNote === note;
  const count = countCodePoints(note);
  const replying = target.kind === 'prompt' || target.kind === 'voice';

  const changeNote = (text: string) => {
    setNote(limitCodePoints(text));
    setWarning(null);
    setError(null);
  };

  const send = async () => {
    if (submitting) return;
    if (!confirmed) {
      const verdict = checkKindness(note, getLocale());
      if (verdict.nudge && verdict.reason) {
        setWarnedNote(note);
        setWarning(getCoachMessage(`coach.kindness.${verdict.reason}`, getLocale()));
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    const failure = await onSubmit({
      ...targetContent(target),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(privateNote.trim() ? { privateNote: privateNote.trim() } : {}),
    });
    setSubmitting(false);
    if (failure) setError(failure);
  };

  return (
    <Sheet visible={visible} onClose={() => onClose({ note, privateNote })} title={likeSheetTitle(target, name)} testID="like-sheet">
      <TargetPreview target={target} name={name} />

      <View style={{ marginTop: space.lg }}>
        <Text variant="label" color="textSecondary" style={{ marginBottom: space.xs }}>
          {t('discover.like.noteLabel')}
        </Text>
        <NoteInput
          value={note}
          onChangeText={changeNote}
          accessibilityLabel={t('discover.like.noteA11y', { name })}
          placeholder={
            replying ? t('discover.like.notePlaceholderReply') : t('discover.like.notePlaceholder', { name })
          }
          autoFocus={replying}
          editable={!submitting}
        />
        <Text variant="caption" color="textSecondary" style={{ alignSelf: 'flex-end', marginTop: space.xxs }}>
          {t('discover.like.counter', { count, max: NOTE_MAX })}
        </Text>
      </View>

      <View style={{ marginTop: space.md }}>
        <Text variant="label" color="textSecondary" style={{ marginBottom: space.xs }}>
          {t('discover.like.privateLabel')}
        </Text>
        <NoteInput
          value={privateNote}
          onChangeText={(text) => setPrivateNote(limitCodePoints(text))}
          accessibilityLabel={t('discover.like.privateLabel')}
          placeholder={t('discover.like.privatePlaceholder')}
          lines={2}
          editable={!submitting}
        />
      </View>

      {warning ? (
        <View
          style={{
            marginTop: space.md,
            padding: space.sm,
            borderRadius: radius.md,
            backgroundColor: colors.warnSoft,
          }}
        >
          <Text variant="callout" color="onWarnSoft" accessibilityLiveRegion="polite">
            {warning}
          </Text>
        </View>
      ) : null}
      {error ? (
        <Text variant="callout" color="danger" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
          {error}
        </Text>
      ) : null}

      <View style={{ marginTop: space.lg }}>
        <Button
          label={confirmed ? t('discover.like.sendAnyway') : t('discover.like.send')}
          onPress={() => void send()}
          loading={submitting}
          haptic="commit"
        />
      </View>
    </Sheet>
  );
}
