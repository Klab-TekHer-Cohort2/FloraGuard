import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getAlerts, type Alert } from '../api';
import { AppText, Button, Card, Empty, Heading, Notice, Page, uiStyles } from '../components/ui';
import { useLanguage } from '../i18n';
import { colors } from '../theme';
import { Stack } from 'expo-router';

export default function AlertsScreen() {
  const { t, language } = useLanguage();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      setAlerts(await getAlerts());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('error'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <Page>
      <Stack.Screen options={{ title: t('alerts') }} />
      <Heading title={t('alerts')} subtitle={t('alertsBody')} />
      <Notice tone="warning">{t('alertsBody')}</Notice>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {alerts.length ? alerts.map((alert) => (
        <Card key={alert.id}>
          <View style={styles.top}>
            <AppText style={[styles.risk, alert.risk_level === 'HIGH' ? styles.riskHigh : styles.riskOther]}>
              {alert.risk_level}
            </AppText>
            <AppText style={styles.date}>{new Date(alert.created_at).toLocaleDateString(language === 'rw' ? 'rw-RW' : 'en')}</AppText>
          </View>
          <AppText style={styles.area}>{alert.area}</AppText>
          <AppText style={styles.problem}>{alert.problem.replaceAll('_', ' ')}</AppText>
          <AppText style={uiStyles.body}>{alert.reason}</AppText>
          <View style={styles.guidance}>
            <AppText style={styles.guidanceTitle}>{t('recommendations')}</AppText>
            <AppText style={uiStyles.body}>{alert.guidance}</AppText>
          </View>
          <AppText style={styles.small}>{t('deliveryStatus')}: {alert.delivery_status}</AppText>
          <AppText style={styles.small}>{t('channel')}: {alert.delivery_channels.join(', ') || t('unknown')}</AppText>
        </Card>
      )) : !busy ? <Empty title={t('alerts')} body={error ? t('error') : t('noAlerts')} /> : null}
      <Button label={t('refresh')} variant="secondary" onPress={() => void refresh()} busy={busy} />
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  risk: { borderRadius: 999, fontSize: 12, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 6 },
  riskHigh: { backgroundColor: colors.dangerBg, color: colors.danger },
  riskOther: { backgroundColor: colors.warningBg, color: colors.warning },
  date: { color: colors.muted, fontSize: 12 },
  area: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  problem: { color: colors.forest, fontSize: 15, fontWeight: '700', textTransform: 'capitalize' },
  guidance: { backgroundColor: colors.pale, borderRadius: 12, gap: 5, padding: 12 },
  guidanceTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
