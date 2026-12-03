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
import { discoverFilters as en_discoverFilters } from './en/discoverFilters';
import { auth as en_auth } from './en/auth';
import { verification as en_verification } from './en/verification';
import { legal as en_legal } from './en/legal';
import { appUpdate as en_appUpdate } from './en/appUpdate';
import { consent as en_consent } from './en/consent';
import { account as en_account } from './en/account';
import { report as en_report } from './en/report';
import { photos as en_photos } from './en/photos';
import { editProfile as en_editProfile } from './en/editProfile';
import { syncSignals as en_syncSignals } from './en/syncSignals';
import { validation as en_validation } from './en/validation';
import { errors as en_errors } from './en/errors';
import { dates as en_dates } from './en/dates';
import { chat as en_chat } from './en/chat';
import { help as en_help } from './en/help';
import { profileOptions as en_profileOptions } from './en/profileOptions';
import { profileOptionLists as en_profileOptionLists } from './en/profileOptionLists';
import { detailsEdit as en_detailsEdit } from './en/detailsEdit';
import { detailsView as en_detailsView } from './en/detailsView';
import { completeness as en_completeness } from './en/completeness';
import { editorV3 as en_editorV3 } from './en/editorV3';
import { pushAsk as en_pushAsk } from './en/pushAsk';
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
import { discoverFilters as nl_discoverFilters } from './nl/discoverFilters';
import { auth as nl_auth } from './nl/auth';
import { verification as nl_verification } from './nl/verification';
import { legal as nl_legal } from './nl/legal';
import { appUpdate as nl_appUpdate } from './nl/appUpdate';
import { consent as nl_consent } from './nl/consent';
import { account as nl_account } from './nl/account';
import { report as nl_report } from './nl/report';
import { photos as nl_photos } from './nl/photos';
import { editProfile as nl_editProfile } from './nl/editProfile';
import { syncSignals as nl_syncSignals } from './nl/syncSignals';
import { validation as nl_validation } from './nl/validation';
import { errors as nl_errors } from './nl/errors';
import { dates as nl_dates } from './nl/dates';
import { chat as nl_chat } from './nl/chat';
import { help as nl_help } from './nl/help';
import { profileOptions as nl_profileOptions } from './nl/profileOptions';
import { profileOptionLists as nl_profileOptionLists } from './nl/profileOptionLists';
import { detailsEdit as nl_detailsEdit } from './nl/detailsEdit';
import { detailsView as nl_detailsView } from './nl/detailsView';
import { completeness as nl_completeness } from './nl/completeness';
import { editorV3 as nl_editorV3 } from './nl/editorV3';
import { pushAsk as nl_pushAsk } from './nl/pushAsk';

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
  ...en_discoverFilters,
  ...en_auth,
  ...en_verification,
  ...en_legal,
  ...en_appUpdate,
  ...en_consent,
  ...en_account,
  ...en_report,
  ...en_photos,
  ...en_editProfile,
  ...en_syncSignals,
  ...en_validation,
  ...en_errors,
  ...en_dates,
  ...en_chat,
  ...en_help,
  ...en_profileOptions,
  ...en_profileOptionLists,
  ...en_detailsEdit,
  ...en_detailsView,
  ...en_completeness,
  ...en_editorV3,
  ...en_pushAsk,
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
  ...nl_discoverFilters,
  ...nl_auth,
  ...nl_verification,
  ...nl_legal,
  ...nl_appUpdate,
  ...nl_consent,
  ...nl_account,
  ...nl_report,
  ...nl_photos,
  ...nl_editProfile,
  ...nl_syncSignals,
  ...nl_validation,
  ...nl_errors,
  ...nl_dates,
  ...nl_chat,
  ...nl_help,
  ...nl_profileOptions,
  ...nl_profileOptionLists,
  ...nl_detailsEdit,
  ...nl_detailsView,
  ...nl_completeness,
  ...nl_editorV3,
  ...nl_pushAsk,
};
