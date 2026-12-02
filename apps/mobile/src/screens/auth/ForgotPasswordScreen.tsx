// design: tokens-only
/**
 * BeSync Forgot Password Screen
 */

import React from 'react';
import { View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import authApi from '../../api/auth';
import { forgotPasswordSchema, ForgotPasswordFormData } from '../../utils/validation';
import { AuthStackParamList } from '../../navigation/types';
import { Button, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { AuthScaffold } from '../../features/auth/AuthScaffold';
import { FormError } from '../../features/auth/FormError';
import { TextField } from '../../features/auth/TextField';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export const ForgotPasswordScreen: React.FC<Props> = ({ navigation }) => {
  const { space } = useTheme();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSuccess, setIsSuccess] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setError(null);
    setIsLoading(true);
    try {
      await authApi.forgotPassword(data.email);
      setIsSuccess(true);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : t('auth.forgot.failed');
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <AuthScaffold centered>
        <View style={{ alignItems: 'center', gap: space.md }}>
          <Icon name="mail" size={48} color="primary" />
          <Text variant="title1" accessibilityRole="header" style={{ textAlign: 'center' }}>
            {t('auth.forgot.sent.title')}
          </Text>
          <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.md }}>
            {t('auth.forgot.sent.body')}
          </Text>
          <Button
            label={t('auth.forgot.back')}
            onPress={() => navigation.navigate('Login')}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold onBack={() => navigation.goBack()}>
      <View style={{ gap: space.xs, marginBottom: space.xl }}>
        <Text variant="title1" accessibilityRole="header">
          {t('auth.forgot.title')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('auth.forgot.subtitle')}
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

        <Button label={t('auth.forgot.submit')} loading={isLoading} onPress={handleSubmit(onSubmit)} />

        <Button label={t('auth.forgot.back')} variant="quiet" size="sm" onPress={() => navigation.goBack()} />
      </View>
    </AuthScaffold>
  );
};
