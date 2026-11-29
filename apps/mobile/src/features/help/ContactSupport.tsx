import React from 'react';
import { Linking } from 'react-native';
import { Button, Text, useTheme } from '../../design';
import { SUPPORT_EMAIL } from '../../constants';
import { buildMailtoUrl } from '../../constants/supportEmail';
import { t } from '../../i18n';

/** Opens the mail app; when that is not possible the address is shown so it can be copied. */
export function ContactSupport() {
  const { space } = useTheme();
  const [failed, setFailed] = React.useState(false);

  const open = async () => {
    const url = buildMailtoUrl(SUPPORT_EMAIL, t('help.contact.subject'));
    try {
      if (await Linking.canOpenURL(url)) {
        await Linking.openURL(url);
        setFailed(false);
        return;
      }
    } catch {
      // Fall through to the visible address.
    }
    setFailed(true);
  };

  return (
    <>
      <Button label={t('help.contact.cta')} icon="mail" variant="secondary" onPress={() => void open()} />
      {failed ? (
        <Text variant="callout" selectable style={{ marginTop: space.xs }} accessibilityLiveRegion="polite">
          {t('help.contact.fallback', { email: SUPPORT_EMAIL })}
        </Text>
      ) : null}
    </>
  );
}
