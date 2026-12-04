// design: tokens-only
/**
 * BeSync Login Screen
 */

import React from 'react';
import { View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../contexts/AuthContext';
import { loginSchema, LoginFormData } from '../../utils/validation';
import { AuthStackParamList } from '../../navigation/types';
import { SocialSignInSection } from '../../components/SocialSignInSection';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { AuthScaffold } from '../../features/auth/AuthScaffold';
import { AuthLink, AuthSwitchPrompt } from '../../features/auth/AuthLink';
import { FormError } from '../../features/auth/FormError';
import { mapAuthError } from '../../features/auth/authErrors';
import { TextField } from '../../features/auth/TextField';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const { login } = useAuth();
  const { space } = useTheme();
  const [error, setError] = React.useState<string | null>(null);
  const [socialBusy, setSocialBusy] = React.useState(false);

  const {
    control,
    handleSubmit,
    // isSubmitting: this screen's own busy state (auth no longer swaps the whole navigator)
    formState: { errors, isSubmitting: isLoading },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setError(null);
    try {
      await login(data);
    } catch (err: unknown) {
      setError(mapAuthError(err, 'login'));
    }
  };

  return (
    <AuthScaffold
      onBack={() => navigation.goBack()}
      footer={
        <Button
          testID="login-submit"
          label={t('auth.login.submit')}
          loading={isLoading}
          disabled={socialBusy}
          onPress={handleSubmit(onSubmit)}
        />
      }
    >
      <View style={{ gap: space.xs, marginBottom: space.xl }}>
        <Text variant="title1" accessibilityRole="header">
          {t('auth.login.title')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('auth.login.subtitle')}
        </Text>
      </View>

      <View style={{ gap: space.md }}>
        {error ? <FormError message={error} /> : null}

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('auth.field.email')}
              error={errors.email?.message}
              placeholder={t('auth.field.emailPlaceholder')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('auth.field.credential')}
              error={errors.password?.message}
              placeholder={t('auth.login.passwordPlaceholder')}
              secureTextEntry
              autoComplete="password"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          )}
        />

        <AuthLink label={t('auth.login.forgot')} align="end" onPress={() => navigation.navigate('ForgotPassword')} />

      </View>

      {/* Social login (Apple on iOS, Google when configured); renders nothing otherwise */}
      <View style={{ marginTop: space.md }}>
        <SocialSignInSection withDivider disabled={isLoading} onBusyChange={setSocialBusy} />
      </View>

      <View style={{ marginTop: space.lg }}>
        <AuthSwitchPrompt
          prompt={t('auth.login.registerPrompt')}
          action={t('auth.login.registerLink')}
          onPress={() => navigation.navigate('Register')}
        />
      </View>
    </AuthScaffold>
  );
};
