import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { useToast } from '../../design';
import { t } from '../../i18n';
import { SyncSignalModal } from '../../components/SyncSignalModal';
import type { Limit } from './useDeckLikeActions';

interface DeckSignalModalProps {
  visible: boolean;
  profile: { id: string; displayName: string };
  onClose: () => void;
  removeProfile: (id: string) => void;
  setNotice: (notice: string | null) => void;
  setPausedNotice: (paused: boolean) => void;
  setLimit: (limit: Limit) => void;
}

/** The Sync Signal composer opened from the deck, wired to the deck's notices, limit sheet and removal. */
export function DeckSignalModal({
  visible,
  profile,
  onClose,
  removeProfile,
  setNotice,
  setPausedNotice,
  setLimit,
}: Readonly<DeckSignalModalProps>) {
  const navigation = useNavigation<any>();
  const toast = useToast();
  return (
    <SyncSignalModal
      visible={visible}
      onClose={onClose}
      onSent={() => {
        onClose();
        // Drop the profile so a second send (409) is not possible from the deck.
        removeProfile(profile.id);
        toast.show({ message: t('discover.signal.sent', { name: profile.displayName }), tone: 'success' });
      }}
      onProfileUnavailable={() => {
        onClose();
        setNotice(t('discover.deck.gone'));
        removeProfile(profile.id);
      }}
      onYourTurnLimit={(found) => {
        onClose();
        setLimit(found);
      }}
      onProfilePaused={() => {
        // The card stays: nothing was sent, so nothing is removed.
        onClose();
        setPausedNotice(true);
      }}
      onOpenPremium={() => {
        onClose();
        navigation.navigate('Premium');
      }}
      onOpenVerification={() => {
        onClose();
        navigation.navigate('Verification');
      }}
      targetUserId={profile.id}
      targetUserName={profile.displayName}
    />
  );
}
