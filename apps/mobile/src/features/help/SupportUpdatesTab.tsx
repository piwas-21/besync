// design: tokens-only
import React from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { Card, EmptyState, Text, screenGutter, useTheme } from '../../design';
import { formatDate, t, type TranslationKey } from '../../i18n';
import { safetyApi, type MyReport } from '../../api/safety';

const PAGE_SIZE = 20;

/** Status chip: text and a tone, never colour alone. */
function StatusChip({ status }: Readonly<{ status: MyReport['status'] }>) {
  const { colors, radius, space } = useTheme();
  const done = status === 'reviewed' || status === 'action_taken';
  const label = t(`help.updates.status.${status}` as TranslationKey);
  return (
    <View
      accessible
      accessibilityLabel={t('help.updates.statusLabel', { status: label })}
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: space.sm,
        paddingVertical: space.xxs,
        borderRadius: radius.full,
        backgroundColor: done ? colors.trustSoft : colors.primarySoft,
      }}
    >
      <Text variant="caption" color={done ? 'onTrustSoft' : 'onPrimarySoft'}>
        {label}
      </Text>
    </View>
  );
}

function ReportRow({ report }: Readonly<{ report: MyReport }>) {
  const { space } = useTheme();
  const reason = t(`report.reason.${report.reason}` as TranslationKey);
  const name = report.reportedName?.trim() || t('help.updates.fallbackName');
  return (
    <Card padding="md" style={{ marginBottom: space.sm }} testID={`report-${report.id}`}>
      <Text variant="headline">{t('help.updates.about', { reason, name })}</Text>
      <View style={{ marginVertical: space.xs }}>
        <StatusChip status={report.status} />
      </View>
      <Text variant="callout" color="textSecondary">
        {t('help.updates.reportedOn', { date: formatDate(report.createdAt) })}
      </Text>
      {report.reviewedAt ? (
        <Text variant="callout" color="textSecondary">
          {t('help.updates.reviewedOn', { date: formatDate(report.reviewedAt) })}
        </Text>
      ) : null}
    </Card>
  );
}

/** The user's own reports with a status chip and dates; pull to refresh, more on scroll. */
export function SupportUpdatesTab() {
  const { colors, space } = useTheme();
  const [reports, setReports] = React.useState<MyReport[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const mounted = React.useRef(true);
  const pageRef = React.useRef(1);
  const loadingMoreRef = React.useRef(false);
  const reportsRef = React.useRef<MyReport[]>([]);
  reportsRef.current = reports;
  React.useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  const load = React.useCallback(async () => {
    try {
      const first = await safetyApi.listMyReports(1, PAGE_SIZE);
      if (!mounted.current) return;
      pageRef.current = 1;
      setReports(first.data);
      setTotal(first.meta.total);
      setFailed(false);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    // The ref is set before the await, so two quick onEndReached calls cannot both fetch.
    if (loadingMoreRef.current || loading || refreshing || reports.length >= total) return;
    loadingMoreRef.current = true;
    const requested = pageRef.current + 1;
    try {
      const next = await safetyApi.listMyReports(requested, PAGE_SIZE);
      if (!mounted.current) return;
      pageRef.current = requested;
      // An empty page means the list ended (or shrank): stop asking for more.
      setReports((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...next.data.filter((r) => !seen.has(r.id))];
      });
      // Read the list as it is now, not as it was when the request started.
      setTotal(next.data.length === 0 ? reportsRef.current.length : next.meta.total);
    } catch {
      // Keep what is shown; the page number is unchanged, so the next scroll retries it.
    } finally {
      loadingMoreRef.current = false;
    }
  };

  if (loading) {
    return (
      <View style={{ paddingVertical: space.xxl, alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('help.updates.loading')} />
      </View>
    );
  }

  return (
    <FlatList
      data={reports}
      keyExtractor={(item) => item.id}
      testID="support-updates-list"
      contentContainerStyle={{
        padding: screenGutter,
        paddingBottom: space.xxl,
        ...(reports.length === 0 ? { flexGrow: 1, justifyContent: 'center' } : {}),
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => void loadMore()}
      ListHeaderComponent={
        reports.length > 0 ? (
          <View style={{ marginBottom: space.md, gap: space.xs }}>
            {failed ? (
              <Text variant="callout" color="danger" accessibilityRole="alert" testID="refresh-failed">
                {t('help.updates.refreshFailed')}
              </Text>
            ) : null}
            <Text variant="callout" color="textSecondary">
              {t('help.updates.intro')}
            </Text>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        failed ? (
          <EmptyState
            title={t('help.updates.errorTitle')}
            body={t('help.updates.errorBody')}
            primaryAction={{
              label: t('help.updates.retry'),
              onPress: () => {
                setLoading(true);
                void load();
              },
            }}
          />
        ) : (
          <EmptyState title={t('help.updates.emptyTitle')} body={t('help.updates.emptyBody')} />
        )
      }
      ListFooterComponent={
        reports.length > 0 ? (
          <Text variant="caption" color="textMuted" style={{ marginTop: space.sm }}>
            {t('help.updates.privacyNote')}
          </Text>
        ) : undefined
      }
      renderItem={({ item }) => <ReportRow report={item} />}
    />
  );
}
