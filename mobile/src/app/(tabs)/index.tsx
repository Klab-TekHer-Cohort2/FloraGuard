import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { getAlerts, getHealth, getMonitoringAreas, getReportsForCurrentUser, type Alert, type Health, type MonitoringArea, type Report } from '../../api';
import { AppText, Button, Card, Empty, Notice, Page, uiStyles } from '../../components/ui';
import { useLanguage, type TranslationKey } from '../../i18n';
import { colors, spacing } from '../../theme';

export default function HomeScreen() {
  const { t } = useLanguage();
  const [health, setHealth] = useState<Health | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [areas, setAreas] = useState<MonitoringArea[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const results = await Promise.allSettled([
      getHealth(),
      getReportsForCurrentUser(),
      getAlerts(),
      getMonitoringAreas(),
    ]);
    setErrors(results.filter((result) => result.status === 'rejected').map((result) =>
      result.status === 'rejected' && result.reason instanceof Error ? result.reason.message : t('error')));
    if (results[0].status === 'fulfilled') setHealth(results[0].value);
    if (results[1].status === 'fulfilled') setReports(results[1].value);
    if (results[2].status === 'fulfilled') setAlerts(results[2].value);
    if (results[3].status === 'fulfilled') setAreas(results[3].value.areas);
    setRefreshing(false);
  }, [t]);

  useEffect(() => { void load(); }, [load]);
  const topArea = [...areas].sort((a, b) => b.risk_score - a.risk_score)[0];
  const recent = reports.slice(0, 3);

  return (
    <Page
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={colors.leaf} />}
    >
      <View style={styles.header}>
        <AppText style={styles.eyebrow}>🌿 {t('appName')}</AppText>
        <AppText accessibilityRole="header" style={styles.title}>{t('hello')}</AppText>
        <AppText style={styles.subtitle}>{t('homeBody')}</AppText>
      </View>

      {errors.length > 0 && <Notice tone="error">{errors[0]}</Notice>}
      <Card style={styles.statusCard}>
        <View style={styles.statusTop}>
          <View style={styles.statusCopy}>
            <AppText style={uiStyles.label}>{t('healthStatus')}</AppText>
            <AppText style={styles.statusValue}>{health?.status ?? t('unknown')}</AppText>
          </View>
          <View style={[styles.statusDot, health?.status === 'healthy' && styles.statusOnline]} />
        </View>
        <View style={styles.divider} />
        <AppText style={styles.statusLine}>
          {t('aiStatus')}: {health?.ai_model === 'configured' ? t('aiAvailable') : t('unavailable')}
        </AppText>
      </Card>

      {health?.ai_model === 'unavailable' && <Notice tone="warning">{t('aiUnavailable')}</Notice>}

      <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/diagnose')}>
        <View style={styles.primaryAction}>
          <AppText style={styles.primaryIcon}>📷</AppText>
          <View style={styles.primaryCopy}>
            <AppText style={styles.primaryTitle}>{t('checkRose')}</AppText>
            <AppText style={styles.primarySubtitle}>{t('checkBody')}</AppText>
          </View>
          <AppText style={styles.chevron}>›</AppText>
        </View>
      </Pressable>

      <View style={styles.quickGrid}>
        <QuickCard icon="⚠️" title={t('alerts')} value={String(alerts.length)} onPress={() => router.push('/alerts')} />
        <QuickCard icon="📍" title={t('monitoring')} value={String(areas.length)} onPress={() => router.push('/monitoring')} />
      </View>

      {topArea ? (
        <Card>
          <AppText style={uiStyles.label}>{t('risk')}</AppText>
          <AppText style={styles.areaTitle}>{topArea.area}</AppText>
          <View style={styles.riskRow}>
            <RiskPill level={topArea.risk_level} />
            <AppText style={styles.riskScore}>{topArea.risk_score}/100</AppText>
          </View>
          <AppText style={styles.small}>{t('reportCount')}: {topArea.report_count} · {topArea.risk_window_days} days</AppText>
          <AppText style={styles.small}>{t('prototypeRisk')}</AppText>
        </Card>
      ) : (
        <Empty title={t('monitoring')} body={t('noMonitoring')} />
      )}

      <View style={styles.sectionHeader}>
        <AppText style={uiStyles.sectionTitle}>{t('recentReports')}</AppText>
        <Button label={t('reports')} variant="quiet" onPress={() => router.push('/(tabs)/reports')} />
      </View>
      {recent.length ? recent.map((report) => <ReportPreview key={report.id} report={report} t={t} />) : (
        <Empty title={t('recentReports')} body={reports.length ? t('error') : t('noReports')} />
      )}
      <Button label={t('refresh')} variant="secondary" onPress={() => void load()} busy={refreshing} />
    </Page>
  );
}

function QuickCard({ icon, title, value, onPress }: { icon: string; title: string; value: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.quickCard} onPress={onPress}>
      <AppText style={styles.quickIcon}>{icon}</AppText>
      <AppText style={styles.quickValue}>{value}</AppText>
      <AppText style={styles.quickLabel}>{title}</AppText>
    </Pressable>
  );
}

function RiskPill({ level }: { level: string }) {
  const normalized = level.toLowerCase();
  const tone = normalized === 'high' ? styles.riskHigh : normalized === 'medium' ? styles.riskMedium : styles.riskLow;
  return <AppText style={[styles.riskPill, tone]}>{level}</AppText>;
}

function ReportPreview({ report, t }: { report: Report; t: (key: TranslationKey) => string }) {
  const label = report.predicted_problem || report.reported_problem || report.problem || t('unknown');
  return (
    <Card>
      <View style={styles.reportRow}>
        <View style={styles.statusCopy}>
          <AppText style={styles.areaTitle}>{label.replaceAll('_', ' ')}</AppText>
          <AppText style={styles.small}>{t('area')}: {report.area} · #{report.id}</AppText>
        </View>
        <RiskPill level={report.risk_level} />
      </View>
      <AppText style={styles.small}>
        {report.ai_status === 'available' && report.confidence !== null
          ? `${t('confidence')}: ${(report.confidence * 100).toFixed(0)}%`
          : `${t('aiStatus')}: ${report.ai_status}`}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: 5, paddingTop: 8 },
  eyebrow: { color: colors.leaf, fontSize: 14, fontWeight: '800', letterSpacing: 0.6 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  statusCard: { gap: 13 },
  statusTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  statusCopy: { flex: 1, gap: 4 },
  statusValue: { color: colors.ink, fontSize: 18, fontWeight: '800', textTransform: 'capitalize' },
  statusDot: { backgroundColor: colors.warning, borderRadius: 8, height: 13, width: 13 },
  statusOnline: { backgroundColor: colors.leaf },
  divider: { backgroundColor: colors.border, height: 1 },
  statusLine: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  primaryAction: {
    alignItems: 'center',
    backgroundColor: colors.forest,
    borderRadius: 20,
    flexDirection: 'row',
    gap: 14,
    padding: 18,
  },
  primaryIcon: { fontSize: 30 },
  primaryCopy: { flex: 1, gap: 5 },
  primaryTitle: { color: colors.paper, fontSize: 17, fontWeight: '800' },
  primarySubtitle: { color: '#DDEEE3', fontSize: 12, lineHeight: 17 },
  chevron: { color: colors.paper, fontSize: 30, fontWeight: '300' },
  quickGrid: { flexDirection: 'row', gap: 12 },
  quickCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    minHeight: 126,
    padding: 14,
  },
  quickIcon: { fontSize: 21 },
  quickValue: { color: colors.ink, fontSize: 22, fontWeight: '800' },
  quickLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  areaTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', textTransform: 'capitalize' },
  riskRow: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  riskScore: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  riskPill: { borderRadius: 99, fontSize: 12, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, textTransform: 'capitalize' },
  riskHigh: { backgroundColor: colors.dangerBg, color: colors.danger },
  riskMedium: { backgroundColor: colors.warningBg, color: colors.warning },
  riskLow: { backgroundColor: colors.mint, color: colors.forest },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  reportRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
});
