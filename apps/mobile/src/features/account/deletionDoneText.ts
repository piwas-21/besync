import { formatDate, t } from '../../i18n';

/**
 * Body of the "Account deactivated" alert: the server's message, plus (when the completion date
 * parses) when the data is permanently deleted. The date comes from the server, not from the app.
 */
export function deletionDoneText(message: string, completionDate: string): string {
  const date = new Date(completionDate);
  const when = Number.isNaN(date.getTime())
    ? ''
    : `\n\n${t('account.delete.doneWhen', { date: formatDate(date) })}`;
  return `${message}${when}`;
}
