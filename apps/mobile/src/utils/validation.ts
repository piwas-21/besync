/**
 * BeSync Zod Validation Schemas
 * Form validation schemas for auth.
 *
 * Messages are functions (zod v4 `error`): they are read when a form is validated, so they follow the
 * language that is active at that moment, not the one at import time.
 */

import { z } from 'zod';
import { t, type TranslationKey } from '../i18n';

/** A zod message that is translated when it is produced. */
const msg = (key: TranslationKey) => ({ error: () => t(key) });

const emailField = z
  .string()
  .min(1, msg('validation.email.required'))
  .email(msg('validation.email.invalid'));

// Login Schema
export const loginSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, msg('validation.password.required'))
    .min(8, msg('validation.password.min')),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// Register Schema
export const registerSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, msg('validation.password.required'))
    .min(8, msg('validation.password.min'))
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, msg('validation.password.complexity')),
  confirmPassword: z.string().min(1, msg('validation.confirm.required')),
}).refine((data) => data.password === data.confirmPassword, {
  error: () => t('validation.confirm.mismatch'),
  path: ['confirmPassword'],
});

export type RegisterFormData = z.infer<typeof registerSchema>;

// Forgot Password Schema
export const forgotPasswordSchema = z.object({
  email: emailField,
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
