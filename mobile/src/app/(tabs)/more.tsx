import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Card, Heading, Notice, Page } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { colors } from '../../theme';

const links = [
  { route: '/monitoring', icon: '📍', label: 'monitoring' },
  { route: '/alerts', icon: '⚠️', label: 'alerts' },
  { route: '/library', icon: '🌹', label: 'library' },
  { route: '/voice', icon: '🎙️', label: 'voice' },
  { route: '/settings', icon: '⚙️', label: 'settings' },
] as const;

export default function MoreScreen() {
  const { t } = useLanguage();
  return (
    <Page>
      <Heading title={t('more')} subtitle={t('appName')} />
      {links.map(({ route, icon, label }) => (
        <Pressable
          key={route}
          accessibilityRole="button"
          onPress={() => router.push(route)}
        >
          <Card style={styles.menuCard}>
            <AppText style={styles.icon}>{icon}</AppText>
            <View style={styles.copy}>
              <AppText style={styles.title}>{t(label)}</AppText>
            </View>
            <AppText style={styles.chevron}>›</AppText>
          </Card>
        </Pressable>
      ))}
      <Notice tone="warning">{t('privacyNote')}</Notice>
    </Page>
  );
}

const styles = StyleSheet.create({
  menuCard: { alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 72 },
  icon: { fontSize: 25 },
  copy: { flex: 1 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  chevron: { color: colors.muted, fontSize: 26 },
});
