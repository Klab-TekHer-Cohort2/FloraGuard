import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AppText, Card, Heading, Notice, Page } from '../components/ui';
import { DISEASE_CLASSES } from '../disease-library';
import { useLanguage } from '../i18n';
import { colors } from '../theme';

export default function DiseaseLibraryScreen() {
  const { t } = useLanguage();
  return (
    <Page>
      <Stack.Screen options={{ title: t('library') }} />
      <Heading title={t('library')} subtitle={t('libraryBody')} />
      {DISEASE_CLASSES.map((item) => {
        const labelKey = {
          healthy: 'classHealthy',
          spider_mite: 'classSpiderMite',
          thrips: 'classThrips',
          powdery_mildew: 'classPowderyMildew',
          downy_mildew: 'classDownyMildew',
          grey_mould: 'classGreyMould',
          black_spot: 'classBlackSpot',
        } as const;
        const label = t(labelKey[item.id]);
        return (
          <Card key={item.id}>
            <AppText style={styles.title}>{label}</AppText>
            <AppText style={styles.meta}>{t('classLabel')}: {item.id}</AppText>
            <AppText style={styles.body}>{t('referencePending')}</AppText>
            <Notice>{item.id === 'healthy' ? t('symptomClass') : t('generalAdvice')}</Notice>
          </Card>
        );
      })}
      <Notice tone="warning">{t('libraryBody')}</Notice>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.forest, fontSize: 19, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 14, lineHeight: 21 },
});
