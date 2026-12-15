import { Stack } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { API_BASE_URL } from '../api';
import { AppText, Card, Heading, Notice, Page } from '../components/ui';
import { useLanguage, type Language } from '../i18n';
import { colors } from '../theme';

export default function SettingsScreen() {
  const { language, setLanguage, largeText, setLargeText, t } = useLanguage();
  return (
    <Page>
      <Stack.Screen options={{ title: t('settings') }} />
      <Heading title={t('settings')} subtitle={t('appName')} />
      <Card>
        <AppText style={styles.section}>{t('language')}</AppText>
        <View style={styles.languageRow}>
          {(['en', 'rw'] as Language[]).map((value) => {
            const label = value === 'en' ? t('english') : t('kinyarwanda');
            const active = language === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => setLanguage(value)}
                style={[styles.languageOption, active && styles.languageActive]}
              >
                <AppText style={[styles.languageLabel, active && styles.languageLabelActive]}>{label}</AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <AppText style={styles.section}>{t('accessibility')}</AppText>
            <AppText style={styles.body}>{t('largeTextHelp')}</AppText>
          </View>
          <Switch
            accessibilityLabel={t('largeText')}
            value={largeText}
            onValueChange={setLargeText}
            trackColor={{ true: colors.leaf }}
          />
        </View>
        <AppText style={styles.body}>{t('largeText')}: {largeText ? t('selected') : t('none')}</AppText>
      </Card>

      <Card>
        <AppText style={styles.section}>{t('healthStatus')}</AppText>
        <AppText selectable style={styles.body}>{API_BASE_URL}</AppText>
        <AppText style={styles.body}>{t('loginUnavailable')}</AppText>
      </Card>
      <Card>
        <AppText style={styles.section}>{t('support')}</AppText>
        <AppText style={styles.body}>{t('supportUnavailable')}</AppText>
      </Card>
      <Notice tone="warning">{t('privacyNote')}</Notice>
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  languageRow: { flexDirection: 'row', gap: 10 },
  languageOption: {
    alignItems: 'center',
    backgroundColor: colors.pale,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    minHeight: 50,
    justifyContent: 'center',
    padding: 8,
  },
  languageActive: { backgroundColor: colors.mint, borderColor: colors.leaf },
  languageLabel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  languageLabelActive: { color: colors.forest },
  settingRow: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  settingCopy: { flex: 1, gap: 5 },
});
