import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { DatePlan, DatePlanState } from '../../api/datePlan';
import { Sheet, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { isActivePlan } from '../chat/threadLogic';
import { dateErrorMessage, type DatePlanner } from './dateCopy';
import { DatePlanCard } from './DatePlanCard';
import { DateSafety } from './DateSafety';
import { EveningPicker } from './EveningPicker';
import { compareDays, plannerDays, sameDays, toggleDay } from './dateUtils';
import { ProposeForm } from './ProposeForm';

interface Props {
  visible: boolean;
  onClose: () => void;
  planner: DatePlanner;
  myUserId: string | undefined;
  otherName: string;
  /** Clock (injected in tests); read each time the sheet opens. */
  getNow?: () => Date;
}

/**
 * Plan a date: your free evenings (today to +14, Amsterdam days), the evenings you share,
 * then day + time + place. Once proposed: the waiting or confirmed card, and safety.
 */
const systemNow = (): Date => new Date();

export function PlanDateSheet({ visible, onClose, planner, myUserId, otherName, getNow = systemNow }: Readonly<Props>) {
  const { space, colors, radius } = useTheme();
  const { availability, plan, loading, busy, error } = planner;
  const myDates = useMemo(() => availability?.myDates ?? [], [availability]);
  const [selected, setSelected] = useState<string[]>(myDates);

  // The server answer is the truth: a save, a reload or a socket update resets the picker.
  useEffect(() => {
    setSelected(myDates);
  }, [myDates]);

  // The 15 evenings start at the Amsterdam day the sheet opens: a thread left open past
  // midnight must not offer yesterday.
  const [openedAt, setOpenedAt] = useState(() => getNow().getTime());
  useEffect(() => {
    if (visible) setOpenedAt(getNow().getTime());
  }, [visible, getNow]);
  const days = useMemo(() => {
    const window = plannerDays(new Date(openedAt));
    const extra = myDates.filter((d) => d >= window[0] && !window.includes(d));
    return [...window, ...extra].sort(compareDays);
  }, [openedAt, myDates]);
  const overlap = (availability?.overlap ?? []).filter((d) => d >= days[0]);
  const active = isActivePlan(plan) ? plan : null;
  const ended = plan && !active ? plan.state : null;

  const body = () => {
    if (loading) return <ActivityIndicator color={colors.primary} accessibilityLabel={t('dates.sheet.loading')} />;
    if (active) return <ActivePlan plan={active} planner={planner} myUserId={myUserId} otherName={otherName} />;
    return (
      <View>
        {ended ? <EndedNotice state={ended} /> : null}
        <EveningPicker
          days={days}
          selected={selected}
          overlap={overlap}
          dirty={!sameDays(selected, myDates)}
          busy={busy}
          onToggle={(day) => setSelected((current) => toggleDay(current, day))}
          onSave={() => void planner.setDates(selected)}
        />
        <View style={{ marginTop: space.xl }}>
          <ProposeForm
            overlap={overlap}
            otherName={otherName}
            busy={busy}
            onPropose={(input) => void planner.propose(input)}
          />
        </View>
      </View>
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('dates.sheet.title')} testID="plan-date-sheet">
      {error ? (
        <View
          accessibilityRole="alert"
          style={{ backgroundColor: colors.warnSoft, borderRadius: radius.md, padding: space.sm, marginBottom: space.md }}
        >
          <Text variant="callout" color="onWarnSoft">
            {dateErrorMessage(error)}
          </Text>
        </View>
      ) : null}

      {body()}
    </Sheet>
  );
}

/** The open or confirmed plan: its card, and the safety tools once it is confirmed. */
function ActivePlan({
  plan,
  planner,
  myUserId,
  otherName,
}: Readonly<{ plan: DatePlan; planner: DatePlanner; myUserId: string | undefined; otherName: string }>) {
  const { busy } = planner;
  return (
    <View>
      <DatePlanCard
        plan={plan}
        canAnswer={planner.canAnswer}
        mine={!!myUserId && plan.proposedBy === myUserId}
        otherName={otherName}
        busy={busy}
        onAccept={() => void planner.accept()}
        onDecline={() => void planner.decline()}
        onCancel={(reason) => void planner.cancel(reason)}
      />
      {plan.state === 'CONFIRMED' ? (
        <DateSafety
          plan={plan}
          busy={busy}
          onSetCheckIn={(at) => void planner.setCheckIn(at)}
          onRemoveCheckIn={() => void planner.removeCheckIn()}
        />
      ) : null}
    </View>
  );
}

/** How the last plan ended (declined or cancelled), above the planner. */
function EndedNotice({ state }: Readonly<{ state: DatePlanState }>) {
  const { space } = useTheme();
  return (
    <Text variant="callout" color="textSecondary" style={{ marginBottom: space.md }}>
      {state === 'DECLINED' ? t('dates.sheet.endedDeclined') : t('dates.sheet.endedCancelled')}
    </Text>
  );
}
