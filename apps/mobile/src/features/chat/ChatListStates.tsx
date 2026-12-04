// design: tokens-only
/** The Chats list when it cannot show conversations: failed to load, or nothing (yet) to show. */

import React from 'react';
import { EmptyState } from '../../design';
import { GenericIllustration, NoChatsIllustration, OfflineIllustration } from '../../design/illustrations';
import { t } from '../../i18n';

/** Loading the chats failed: offline gets its own illustration and copy, anything else the server's message. */
export function ChatListError({
  offline,
  error,
  onRetry,
}: Readonly<{ offline: boolean; error: string; onRetry: () => void }>) {
  if (offline) {
    return (
      <EmptyState
        illustration={<OfflineIllustration />}
        title={t('common.offline.title')}
        body={t('common.offline.body')}
        primaryAction={{ label: t('common.retry'), onPress: onRetry }}
      />
    );
  }
  return (
    <EmptyState
      illustration={<GenericIllustration />}
      title={t('common.somethingWrong')}
      body={error}
      primaryAction={{ label: t('common.retry'), onPress: onRetry }}
    />
  );
}

/** No chat matches the search, or there are no chats at all (then: go to Discover). */
export function ChatListEmpty({
  query,
  searching,
  onGoToDiscover,
}: Readonly<{ query: string; searching: boolean; onGoToDiscover: () => void }>) {
  if (searching) {
    return <EmptyState title={t('chat.list.searchEmptyTitle')} body={t('chat.list.searchEmptyBody', { query: query.trim() })} />;
  }
  return (
    <EmptyState
      illustration={<NoChatsIllustration />}
      title={t('chat.list.emptyTitle')}
      body={t('chat.list.emptyBody')}
      primaryAction={{ label: t('common.goToDiscover'), onPress: onGoToDiscover }}
    />
  );
}
