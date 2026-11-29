import React from 'react';
import { View } from 'react-native';
import type { User } from '../../api/auth';
import { Badge, useTheme } from '../../design';
import { t, type TranslationKey } from '../../i18n';

interface Props {
  user: Pick<User, 'emailVerified' | 'phoneVerified' | 'photoVerified' | 'soulIdVerified'> | null;
}

/** What is verified, in words: a check and the label for each of email, phone and selfie. */
export function VerificationBadges({ user }: Props) {
  const { space } = useTheme();
  const selfie = Boolean(user?.photoVerified || user?.soulIdVerified);
  const items: ReadonlyArray<{ done: boolean; yes: TranslationKey; no: TranslationKey }> = [
    { done: Boolean(user?.emailVerified), yes: 'profile.verify.email.yes', no: 'profile.verify.email.no' },
    { done: Boolean(user?.phoneVerified), yes: 'profile.verify.phone.yes', no: 'profile.verify.phone.no' },
    { done: selfie, yes: 'profile.verify.selfie.yes', no: 'profile.verify.selfie.no' },
  ];

  return (
    <View testID="verification-badges" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
      {items.map((item) => (
        <Badge
          key={item.yes}
          label={t(item.done ? item.yes : item.no)}
          variant={item.done ? 'verified' : 'neutral'}
        />
      ))}
    </View>
  );
}
