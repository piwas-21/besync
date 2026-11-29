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
  const mounted = React.useRef(true);
  React.useEffect(() => () => {
    mounted.current = false;
  }, []);

  // No canOpenURL gate: on Android 11+ it returns false for mailto without a <queries> entry.
  // openURL rejects when nothing can handle the link, which shows the address instead.
  const open = async () => {
    const url = buildMailtoUrl(SUPPORT_EMAIL, t('help.contact.subject'));
    try {
      await Linking.openURL(url);
      if (mounted.current) setFailed(false);
    } catch {
      if (mounted.current) setFailed(true);
    }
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
