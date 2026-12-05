// design: tokens-only
/**
 * BeSync Register Screen
 */

import React from 'react';
import { View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../contexts/AuthContext';
import { registerSchema, RegisterFormData } from '../../utils/validation';
import { AuthStackParamList } from '../../navigation/types';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { AuthScaffold } from '../../features/auth/AuthScaffold';
import { AuthSwitchPrompt } from '../../features/auth/AuthLink';
import { FormError } from '../../features/auth/FormError';
import { mapAuthError } from '../../features/auth/authErrors';
import { PasswordChecklist } from '../../features/auth/PasswordChecklist';
import { TextField } from '../../features/auth/TextField';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const { register } = useAuth();
  const { space } = useTheme();
  const [error, setError] = React.useState<string | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting: isLoading },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setError(null);
    try {
      await register({
        email: data.email,
        password: data.password,
      });
    } catch (err: unknown) {
      setError(mapAuthError(err, 'register'));
    }
  };

  return (
    <AuthScaffold
      onBack={() => navigation.goBack()}
      footer={
        <Button
          testID="register-submit"
          label={t('auth.register.submit')}
          loading={isLoading}
          onPress={handleSubmit(onSubmit)}
        />
      }
    >
      <View style={{ gap: space.xs, marginBottom: space.xl }}>
        <Text variant="title1" accessibilityRole="header">
          {t('auth.register.title')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('auth.register.subtitle')}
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
              placeholder={t('auth.register.passwordPlaceholder')}
              secureTextEntry
              autoComplete="password-new"
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          )}
        />

        <PasswordChecklist password={watch('password')} />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('auth.field.confirmPassword')}
              error={errors.confirmPassword?.message}
              placeholder={t('auth.register.confirmPlaceholder')}
              secureTextEntry
              onBlur={onBlur}
              onChangeText={onChange}
              value={value}
            />
          )}
        />
      </View>

      <View style={{ marginTop: space.lg }}>
        <AuthSwitchPrompt
          prompt={t('auth.register.loginPrompt')}
          action={t('auth.register.loginLink')}
          onPress={() => navigation.navigate('Login')}
        />
      </View>
    </AuthScaffold>
  );
};
