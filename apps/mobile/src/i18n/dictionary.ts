/**
 * Aggregator: the only file that knows every namespace. Parts that add strings edit their own
 * en/<ns>.ts and nl/<ns>.ts, never this file.
 */
import type { Translations } from './types';
import { common as en_common } from './en/common';
import { tabs as en_tabs } from './en/tabs';
import { safety as en_safety } from './en/safety';
import { toast as en_toast } from './en/toast';
import { onboarding as en_onboarding } from './en/onboarding';
import { prompts as en_prompts } from './en/prompts';
import { premium as en_premium } from './en/premium';
import { likes as en_likes } from './en/likes';
import { profile as en_profile } from './en/profile';
import { settings as en_settings } from './en/settings';
import { pause as en_pause } from './en/pause';
import { discover as en_discover } from './en/discover';
import { auth as en_auth } from './en/auth';
import { common as nl_common } from './nl/common';
import { tabs as nl_tabs } from './nl/tabs';
import { safety as nl_safety } from './nl/safety';
import { toast as nl_toast } from './nl/toast';
import { onboarding as nl_onboarding } from './nl/onboarding';
import { prompts as nl_prompts } from './nl/prompts';
import { premium as nl_premium } from './nl/premium';
import { likes as nl_likes } from './nl/likes';
import { profile as nl_profile } from './nl/profile';
import { settings as nl_settings } from './nl/settings';
import { pause as nl_pause } from './nl/pause';
import { discover as nl_discover } from './nl/discover';
import { auth as nl_auth } from './nl/auth';

export const en = {
  ...en_common,
  ...en_tabs,
  ...en_safety,
  ...en_toast,
  ...en_onboarding,
  ...en_prompts,
  ...en_premium,
  ...en_likes,
  ...en_profile,
  ...en_settings,
  ...en_pause,
  ...en_discover,
  ...en_auth,
} as const;

export type Dictionary = typeof en;

export const nl: Translations<Dictionary> = {
  ...nl_common,
  ...nl_tabs,
  ...nl_safety,
  ...nl_toast,
  ...nl_onboarding,
  ...nl_prompts,
  ...nl_premium,
  ...nl_likes,
  ...nl_profile,
  ...nl_settings,
  ...nl_pause,
  ...nl_discover,
  ...nl_auth,
};
