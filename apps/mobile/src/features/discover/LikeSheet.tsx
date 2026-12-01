import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { LikeContent } from '../../api/discover';
import { syncSignalApi, type RemainingSyncSignals, type SyncSignalItem } from '../../api/syncSignal';
import { Button, Card, Sheet, Switch, Text, useTheme } from '../../design';
import { checkKindness } from '../coach/kindness';
import { getCoachMessage } from '../coach/messages';
import { getLocale, t } from '../../i18n';
import { MIN_SIGNAL_MESSAGE_LENGTH } from '../../utils/syncSignal';
import { NoteInput } from './NoteInput';
import {
  NOTE_MAX,
  buildOpener,
  countCodePoints,
  likeSheetTitle,
  limitCodePoints,
  signalItem,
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
  /** Sends the comment, with the liked item, as a Sync Signal instead. Resolves with an error message, or null when it went through. */
  onSubmitSignal: (message: string, item?: SyncSignalItem) => Promise<string | null>;
  /** Notes to start with (a like that was refused while paused); empty fields when absent. */
  prefill?: LikeNotes | null;
}

const PHOTO_ASPECT = 0.8;

/** The liked item, enlarged: the photo, or the question with its answer in the display face. */
function ItemPreview({ target, name }: { target: LikeTarget; name: string }) {
  const { colors, radius, space } = useTheme();
  if (target.kind === 'profile') {
    return (
      <Text variant="callout" color="textSecondary">
        {t('discover.like.hello', { name })}
      </Text>
    );
  }
  if (target.kind === 'photo') {
    return (
      <Image
        testID="like-item-photo"
        source={{ uri: target.url }}
        accessibilityLabel={target.label}
        contentFit="cover"
        style={{
          width: '100%',
          aspectRatio: PHOTO_ASPECT,
          maxHeight: 360,
          borderRadius: radius.md,
          backgroundColor: colors.surfaceMuted,
        }}
      />
    );
  }
  return (
    <Card padding="md" testID="like-item-prompt">
      <Text variant="label" color="textSecondary">
        {target.question}
      </Text>
      {target.kind === 'prompt' ? (
        <Text variant="prompt" style={{ marginTop: space.xs }}>
          {target.answer}
        </Text>
      ) : (
        <Text variant="body" color="textSecondary" style={{ marginTop: space.xs }}>
          {t('discover.like.voiceAnswer')}
        </Text>
      )}
    </Card>
  );
}

/**
 * The like of one item: the item enlarged, an optional comment, one suggested opener built on this
 * device from the item, and "Send like". Inside the sheet a switch sends the comment as a Sync
 * Signal instead (it respects the daily limit). A hurtful-sounding comment gets one "Are you sure?"
 * and can still be sent. The like button gives a light impact.
 */
export function LikeSheet({ visible, target, name, onClose, onSubmit, onSubmitSignal, prefill }: Props) {
  const { colors, radius, space } = useTheme();
  const [note, setNote] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [warnedNote, setWarnedNote] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asSignal, setAsSignal] = useState(false);
  const [signals, setSignals] = useState<RemainingSyncSignals | null>(null);
  const inFlight = useRef(false);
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
    setAsSignal(false);
  }, [visible, target]);

  // The daily Sync Signal allowance, read when the sheet opens; unknown means the switch stays available.
  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    syncSignalApi
      .getRemaining()
      .then((r) => active && setSignals(r))
      .catch(() => active && setSignals(null));
    return () => {
      active = false;
    };
  }, [visible, target]);

  if (!target) return null;

  const confirmed = warnedNote !== null && warnedNote === note;
  const count = countCodePoints(note);
  const replying = target.kind === 'prompt' || target.kind === 'voice';
  const opener = buildOpener(target, name);
  const signalsUsedUp = signals !== null && signals.remaining <= 0;
  const signalOn = asSignal && !signalsUsedUp;
  const noteLength = note.trim().length;
  const signalNeedsNote = signalOn && noteLength < MIN_SIGNAL_MESSAGE_LENGTH;

  const changeNote = (text: string) => {
    setNote(limitCodePoints(text));
    setWarning(null);
    setError(null);
  };

  const send = async () => {
    // A ref, not state: two quick presses land before the re-render that would disable the button.
    if (submitting || inFlight.current) return;
    if (!confirmed) {
      const verdict = checkKindness(note, getLocale());
      if (verdict.nudge && verdict.reason) {
        setWarnedNote(note);
        setWarning(getCoachMessage(`coach.kindness.${verdict.reason}`, getLocale()));
        return;
      }
    }
    if (signalNeedsNote) {
      setError(t('discover.like.signalNeedsNote', { min: MIN_SIGNAL_MESSAGE_LENGTH }));
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const failure = signalOn
        ? await onSubmitSignal(note.trim(), target ? signalItem(target) : undefined)
        : await onSubmit({
            ...targetContent(target),
            ...(note.trim() ? { note: note.trim() } : {}),
            ...(privateNote.trim() ? { privateNote: privateNote.trim() } : {}),
          });
      if (failure) setError(failure);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const sendLabel = confirmed
    ? t('discover.like.sendAnyway')
    : signalOn
      ? t('discover.like.sendSignal')
      : t('discover.like.send');
  const signalHint = signalsUsedUp
    ? t('discover.signalError.limitRefresh')
    : signals
      ? t('discover.like.signalHint', {
          min: MIN_SIGNAL_MESSAGE_LENGTH,
          remaining: signals.remaining,
          limit: signals.dailyLimit,
        })
      : t('discover.like.signalHintPlain', { min: MIN_SIGNAL_MESSAGE_LENGTH });

  return (
    <Sheet visible={visible} onClose={() => onClose({ note, privateNote })} title={likeSheetTitle(target, name)} testID="like-sheet">
      <ItemPreview target={target} name={name} />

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
          editable={!submitting}
        />
        <Text variant="caption" color="textSecondary" style={{ alignSelf: 'flex-end', marginTop: space.xxs }}>
          {t('discover.like.counter', { count, max: NOTE_MAX })}
        </Text>
      </View>

      {note.trim() !== opener ? (
        <View
          testID="like-opener"
          style={{
            marginTop: space.sm,
            padding: space.md,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            borderWidth: 1,
          }}
        >
          <Text variant="caption" color="textSecondary">
            {t('discover.like.opener.label')}
          </Text>
          <Text variant="body" style={{ marginTop: space.xxs }}>
            {opener}
          </Text>
          <View style={{ alignItems: 'flex-end', marginTop: space.xxs }}>
            <Button
              label={t('discover.like.opener.use')}
              variant="quiet"
              size="sm"
              haptic="selection"
              onPress={() => changeNote(opener)}
            />
          </View>
        </View>
      ) : null}

      {!signalOn ? (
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
      ) : null}

      <View style={{ marginTop: space.lg, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, marginRight: space.md }}>
          <Text variant="body">{t('discover.like.signalToggle')}</Text>
          <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
            {signalHint}
          </Text>
        </View>
        <Switch
          value={signalOn}
          disabled={signalsUsedUp || submitting}
          accessibilityRole="switch"
          accessibilityLabel={t('discover.like.signalToggle')}
          onValueChange={(next) => {
            setAsSignal(next);
            setError(null);
          }}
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
        <Button label={sendLabel} onPress={() => void send()} loading={submitting} haptic="commit" />
      </View>
    </Sheet>
  );
}
