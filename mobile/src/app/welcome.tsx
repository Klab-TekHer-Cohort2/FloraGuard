import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Notice, Page } from '../components/ui';
import { useLanguage, type Language } from '../i18n';
import { colors } from '../theme';

export default function WelcomeScreen() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <Page>
      <View style={styles.brand}>
        <View style={styles.logo}><AppText style={styles.logoText}>🌿</AppText></View>
        <AppText style={styles.brandName}>{t('appName')}</AppText>
        <AppText style={styles.tagline}>{t('tagline')}</AppText>
      </View>

      <Card style={styles.hero}>
        <AppText style={styles.heroTitle}>{t('welcomeTitle')}</AppText>
        <AppText style={styles.body}>{t('welcomeBody')}</AppText>
      </Card>

      <View style={styles.languageRow} accessibilityRole="radiogroup" accessibilityLabel={t('language')}>
        {(['en', 'rw'] as Language[]).map((value) => {
          const label = value === 'en' ? t('english') : t('kinyarwanda');
          const selected = language === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setLanguage(value)}
              style={[styles.languageOption, selected && styles.languageSelected]}
            >
              <AppText style={[styles.languageText, selected && styles.languageTextSelected]}>{label}</AppText>
            </Pressable>
          );
        })}
      </View>

      <Button label={t('continue')} onPress={() => router.replace('/(tabs)')} />

      <Notice tone="warning">{t('noAccounts')}</Notice>
      <Notice>{t('loginUnavailable')}</Notice>
      <AppText style={styles.footer}>{t('privacyNote')}</AppText>
    </Page>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: 5, paddingTop: 18 },
  logo: {
    alignItems: 'center',
    backgroundColor: colors.mint,
    borderRadius: 28,
    height: 72,
    justifyContent: 'center',
    marginBottom: 8,
    width: 72,
  },
  logoText: { fontSize: 36 },
  brandName: { color: colors.forest, fontSize: 30, fontWeight: '900' },
  tagline: { color: colors.muted, fontSize: 15 },
  hero: { backgroundColor: colors.forest, borderColor: colors.forest, paddingVertical: 24 },
  heroTitle: { color: colors.paper, fontSize: 25, fontWeight: '800', lineHeight: 32 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  languageRow: { flexDirection: 'row', gap: 12 },
  languageOption: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    minHeight: 50,
    justifyContent: 'center',
    padding: 10,
  },
  languageSelected: { backgroundColor: colors.mint, borderColor: colors.leaf },
  languageText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  languageTextSelected: { color: colors.forest },
  footer: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
