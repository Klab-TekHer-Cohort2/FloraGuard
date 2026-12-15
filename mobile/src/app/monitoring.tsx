import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getMonitoringAreas, getReportsForCurrentUser, type MonitoringArea, type Report } from '../api';
import { AppText, Button, Card, Empty, Heading, Notice, Page, uiStyles } from '../components/ui';
import { useLanguage } from '../i18n';
import { colors } from '../theme';

export default function MonitoringScreen() {
  const { t } = useLanguage();
  const [areas, setAreas] = useState<MonitoringArea[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [sampleData, setSampleData] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [data, reportData] = await Promise.all([
        getMonitoringAreas(),
        getReportsForCurrentUser(),
      ]);
      setAreas(data.areas);
      setReports(reportData);
      setSampleData(data.contains_sample_data || reportData.some((report) => report.is_sample));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('error'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => { void refresh(); }, [refresh]);
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const recentCount = reports.filter((report) => {
    const time = new Date(report.timestamp).getTime();
    return Number.isFinite(time) && time >= now - week;
  }).length;
  const previousCount = reports.filter((report) => {
    const time = new Date(report.timestamp).getTime();
    return Number.isFinite(time) && time >= now - 2 * week && time < now - week;
  }).length;

  return (
    <Page>
      <Stack.Screen options={{ title: t('monitoring') }} />
      <Heading title={t('monitoring')} subtitle={t('monitoringBody')} />
      <Notice tone="warning">{t('prototypeRisk')}</Notice>
      {sampleData ? <Notice tone="warning">{t('appName')}: demo/sample records are included in these aggregates.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Card>
        <AppText style={uiStyles.sectionTitle}>{t('recentTrend')}</AppText>
        <View style={styles.trendRow}>
          <TrendValue label={t('lastSevenDays')} value={recentCount} />
          <TrendValue label={t('previousSevenDays')} value={previousCount} />
        </View>
        <AppText style={styles.small}>{t('trendSample')} ({reports.length})</AppText>
      </Card>
      {areas.length ? areas.map((area) => (
        <Card key={area.area}>
          <View style={styles.head}>
            <View style={styles.areaCopy}>
              <AppText style={styles.areaName}>{area.area}</AppText>
              <AppText style={styles.small}>
                {t('reportCount')}: {area.report_count} / {area.risk_window_days} days
              </AppText>
            </View>
            <RiskPill level={area.risk_level} />
          </View>
          <View style={styles.scoreRow}>
            <AppText style={uiStyles.label}>{t('risk')}</AppText>
            <AppText style={styles.score}>{area.risk_score}/100</AppText>
          </View>
          <AppText style={styles.small}>
            {t('problem')}: {area.problem ? area.problem.replaceAll('_', ' ') : t('unknown')}
          </AppText>
          {area.weather_status === 'available' && area.temperature !== null && area.humidity !== null ? (
            <View style={styles.weather}>
              <AppText style={styles.weatherTitle}>{t('weather')}</AppText>
              <AppText style={styles.small}>{area.temperature}°C · {area.humidity}% humidity</AppText>
              {area.weather_timestamp ? <AppText style={styles.small}>{new Date(area.weather_timestamp).toLocaleString()}</AppText> : null}
            </View>
          ) : <AppText style={styles.small}>{t('weatherUnavailable')}</AppText>}
          <AppText style={styles.small}>
            {area.last_update ? `${t('timestamp')}: ${new Date(area.last_update).toLocaleString()}` : t('unknown')}
          </AppText>
        </Card>
      )) : !busy ? <Empty title={t('monitoring')} body={error ? t('error') : t('noMonitoring')} /> : null}
      <Button label={t('refresh')} variant="secondary" onPress={() => void refresh()} busy={busy} />
    </Page>
  );
}

function TrendValue({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.trendValue}>
      <AppText style={styles.score}>{value}</AppText>
      <AppText style={styles.small}>{label}</AppText>
    </View>
  );
}

function RiskPill({ level }: { level: string }) {
  const style = level === 'HIGH' ? styles.high : level === 'MEDIUM' ? styles.medium : styles.low;
  return <AppText style={[styles.pill, style]}>{level}</AppText>;
}

const styles = StyleSheet.create({
  head: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  areaCopy: { flex: 1, gap: 5 },
  areaName: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  pill: { borderRadius: 999, fontSize: 11, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 6 },
  high: { backgroundColor: colors.dangerBg, color: colors.danger },
  medium: { backgroundColor: colors.warningBg, color: colors.warning },
  low: { backgroundColor: colors.mint, color: colors.forest },
  scoreRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  score: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  trendRow: { flexDirection: 'row', gap: 12 },
  trendValue: { backgroundColor: colors.pale, borderRadius: 12, flex: 1, gap: 3, padding: 12 },
  weather: { backgroundColor: colors.pale, borderRadius: 12, gap: 4, padding: 12 },
  weatherTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
});
