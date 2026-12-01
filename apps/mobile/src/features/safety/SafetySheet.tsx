// design: tokens-only
import React, { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Button, Sheet, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { emitUserBlocked } from '../../services/safetyEvents';
import { BackRow } from './steps/BackRow';
import { BlockConfirmStep } from './steps/BlockConfirmStep';
import { ReportDetailsStep } from './steps/ReportDetailsStep';
import { ReportDoneStep } from './steps/ReportDoneStep';
import { ReportReasonStep } from './steps/ReportReasonStep';
import { SafetyMenuStep } from './steps/SafetyMenuStep';
import { useBlockUser } from './useBlockUser';
import { useReportSubmit } from './useReportSubmit';
import { useSafetyFlow, type SafetyEntry, type SafetyStep } from './useSafetyFlow';

export interface SafetySheetProps {
  visible: boolean;
  /** The step the sheet opens at: the menu, the reason step (chat "Report") or the block confirm (chat "Block"). */
  initialStep?: SafetyEntry;
  onClose: () => void;
  userId: string;
  userName: string;
  /** Set only when the chat is the context: sent with the report, and the copy says the chat ends. */
  conversationId?: string;
  /** Present only in Discover: shows the Hide row and runs the deck's own pass (with its Undo). */
  onHide?: () => void;
  /**
   * Runs once after the person was reported (when the done step is dismissed) or blocked. The safety
   * event (emitUserBlocked) is emitted at the same moment for a report, so a card behind the sheet is
   * never swapped while the done step is still showing; for a block useBlockUser emits it.
   */
  onDone?: () => void;
  onOpenSafetyTips?: () => void;
}

function titleFor(step: SafetyStep, name: string): string {
  switch (step) {
    case 'reason':
    case 'details':
      return t('safety.reason.title', { name });
    case 'done':
      return t('safety.done.title');
    case 'blockConfirm':
      return t('safety.blockConfirm.title', { name });
    default:
      return name;
  }
}

/**
 * Hide, report and block in one sheet (T-227): menu, reason, details, done and the block confirm are
 * steps of the same Sheet, so only one modal is ever open. The reported or blocked user is always
 * `userId`; `conversationId` is only sent from a chat.
 */
export function SafetySheet({
  visible,
  initialStep = 'menu',
  onClose,
  userId,
  userName,
  conversationId,
  onHide,
  onDone,
  onOpenSafetyTips,
}: SafetySheetProps) {
  const { space } = useTheme();
  const toast = useToast();
  const name = userName || t('report.thisUser');
  const inChat = !!conversationId;
  // The person is fixed when the sheet opens: a prop that changes behind an open sheet (a new
  // Discover card) never redirects a report or block to someone else.
  const wasVisible = useRef(false);
  const target = useRef(userId);
  if (visible && !wasVisible.current) target.current = userId;
  wasVisible.current = visible;
  const targetId = target.current;
  const flow = useSafetyFlow(visible, initialStep);
  const report = useReportSubmit(targetId, conversationId);
  const { blockUser, blocking } = useBlockUser();
  const finished = useRef(false);
  /** A report went through but the rest of the app was not told yet (the done step still shows). */
  const pendingEmit = useRef<string | null>(null);
  const busy = report.submitting || blocking;
  const { step } = flow;

  useEffect(() => {
    if (!visible) return;
    finished.current = false;
    report.reset();
    // Only when the sheet opens: `report.reset` is stable.
  }, [visible, report.reset]);

  const opened = useRef(step);
  useEffect(() => {
    if (!visible || opened.current === step) return;
    opened.current = step;
    AccessibilityInfo.announceForAccessibility?.(titleFor(step, name));
  }, [step, visible, name]);

  /** The report is final: tell the rest of the app once, then close. */
  const finishReport = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    pendingEmit.current = null;
    emitUserBlocked(targetId);
    onClose();
    onDone?.();
  }, [targetId, onClose, onDone]);

  // Unmounted (navigation, tab teardown) or closed from outside while the done step showed: the
  // report stands, so the reported person is still hidden everywhere.
  useEffect(() => {
    if (visible || !pendingEmit.current) return;
    emitUserBlocked(pendingEmit.current);
    pendingEmit.current = null;
  }, [visible]);
  useEffect(
    () => () => {
      if (pendingEmit.current) emitUserBlocked(pendingEmit.current);
    },
    [],
  );

  const requestClose = useCallback(() => {
    if (busy) return;
    if (step === 'done') finishReport();
    else onClose();
  }, [busy, step, finishReport, onClose]);

  const goBack = () => {
    if (busy) return;
    if (flow.canGoBack) flow.back();
    else requestClose();
  };
  const hideNow = onHide
    ? () => {
        onHide();
        onClose();
      }
    : undefined;
  const openTips = onOpenSafetyTips
    ? () => {
        onClose();
        onOpenSafetyTips();
      }
    : undefined;

  const sendReport = async () => {
    if (!flow.reason) return;
    if (await report.submit(flow.reason, flow.note)) {
      pendingEmit.current = targetId;
      flow.go('done');
    }
  };
  const blockNow = () =>
    void blockUser(targetId, () => {
      toast.show({ message: t('safety.block.done', { name }), tone: 'success' });
      onClose();
      onDone?.();
    });

  return (
    <Sheet
      visible={visible}
      onClose={requestClose}
      title={titleFor(step, name)}
      closeLabel={t('common.close')}
      testID="safety-sheet"
      footer={footerFor()}
    >
      {step !== 'menu' && step !== 'done' ? <BackRow onPress={goBack} /> : null}
      {step === 'menu' ? (
        <SafetyMenuStep
          name={name}
          onHide={hideNow}
          onReport={() => flow.go('reason')}
          onBlock={() => flow.go('blockConfirm')}
          onOpenSafetyTips={openTips}
        />
      ) : null}
      {step === 'reason' ? (
        <ReportReasonStep
          name={name}
          inChat={inChat}
          selected={flow.reason}
          onChoose={(reason) => {
            report.reset();
            flow.chooseReason(reason);
          }}
        />
      ) : null}
      {step === 'details' && flow.reason ? (
        <ReportDetailsStep
          reason={flow.reason}
          note={flow.note}
          onNoteChange={flow.setNote}
          onChangeReason={flow.back}
          error={report.error}
        />
      ) : null}
      {step === 'done' ? <ReportDoneStep name={name} inChat={inChat} /> : null}
      {step === 'blockConfirm' ? <BlockConfirmStep name={name} /> : null}
    </Sheet>
  );

  function footerFor(): React.ReactNode {
    if (step === 'details') {
      return (
        <Button
          label={report.submitting ? t('safety.details.submitting') : t('safety.details.submit')}
          onPress={() => void sendReport()}
          loading={report.submitting}
          testID="safety-send"
        />
      );
    }
    if (step === 'done') {
      return <Button label={t('safety.done.close')} onPress={finishReport} testID="safety-done" />;
    }
    if (step === 'blockConfirm') {
      return (
        <View style={{ gap: space.xs }}>
          <Button
            variant="danger"
            label={t('safety.blockConfirm.confirm', { name })}
            onPress={blockNow}
            loading={blocking}
            testID="safety-block"
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs }}>
            <Button
              variant="quiet"
              size="sm"
              label={t('safety.blockConfirm.reportInstead')}
              onPress={() => flow.go('reason')}
              disabled={blocking}
            />
            <Button
              variant="quiet"
              size="sm"
              label={t('safety.blockConfirm.cancel')}
              onPress={goBack}
              disabled={blocking}
            />
          </View>
        </View>
      );
    }
    return undefined;
  }
}
