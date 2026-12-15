import NetInfo from '@react-native-community/netinfo';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  createSubmissionKey,
  getCachedFarmerId,
  getHealth,
  isNetworkFailure,
  submitPhotoReport,
  type Health,
  type Report,
} from '../../api';
import { AppText, Button, Card, Heading, Notice, Page, uiStyles } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { saveOfflineDraft } from '../../offline';
import { colors } from '../../theme';

export default function DiagnoseScreen() {
  const { t } = useLanguage();
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [result, setResult] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [submissionKey, setSubmissionKey] = useState<string | null>(null);
  const [submissionTimestamp, setSubmissionTimestamp] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    try {
      setHealth(await getHealth());
    } catch (loadError) {
      setHealth(null);
      setError(loadError instanceof Error ? loadError.message : t('error'));
    }
  }, [t]);

  useEffect(() => { void checkHealth(); }, [checkHealth]);

  const selectImage = async (source: 'camera' | 'gallery') => {
    setError('');
    setNotice('');
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(t('photoPermission'));
        return;
      }
      const selection = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (!selection.canceled) {
        setAsset(selection.assets[0]);
        setSubmissionKey(await createSubmissionKey());
        setSubmissionTimestamp(new Date().toISOString());
        setResult(null);
        setNotice('');
      }
    } catch (pickerError) {
      setError(pickerError instanceof Error ? pickerError.message : t('photoPermission'));
    }
  };

  const submit = async () => {
    if (!asset || busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    const submittedAt = submissionTimestamp ?? new Date().toISOString();
    let currentSubmissionKey = submissionKey;
    let uploadAssetForOffline: {
      uri: string;
      fileName: string | null;
      mimeType: string | null;
    } = {
      uri: asset.uri,
      fileName: asset.fileName ?? null,
      mimeType: asset.mimeType ?? null,
    };
    try {
      if (!currentSubmissionKey) currentSubmissionKey = await createSubmissionKey();
      if (!submissionTimestamp) setSubmissionTimestamp(submittedAt);
      setSubmissionKey(currentSubmissionKey);
      const manipulator = ImageManipulator.ImageManipulator.manipulate(asset.uri);
      manipulator.resize({ width: 1600, height: null });
      const rendered = await manipulator.renderAsync();
      const compressed = await rendered.saveAsync({
        compress: 0.82,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      const uploadAsset = {
        uri: compressed.uri,
        fileName: `rose-${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      };
      uploadAssetForOffline = uploadAsset;
      const connection = await NetInfo.fetch();
      if (connection.isConnected === false || connection.isInternetReachable === false) {
        await saveOfflineDraft(
          uploadAsset,
          currentSubmissionKey,
          await getCachedFarmerId(),
          submittedAt,
        );
        setNotice(t('draft'));
        setAsset(null);
        setSubmissionKey(null);
        setSubmissionTimestamp(null);
        return;
      }
      const report = await submitPhotoReport(uploadAsset, currentSubmissionKey, { timestamp: submittedAt });
      setResult(report);
      setNotice(t('uploadSuccess'));
    } catch (submitError) {
      if (isNetworkFailure(submitError)) {
        try {
          if (!currentSubmissionKey) currentSubmissionKey = await createSubmissionKey();
          await saveOfflineDraft(
            uploadAssetForOffline,
            currentSubmissionKey,
            await getCachedFarmerId(),
            submittedAt,
          );
          setNotice(t('draft'));
          setAsset(null);
          setSubmissionKey(null);
          setSubmissionTimestamp(null);
          return;
        } catch (draftError) {
          setError(draftError instanceof Error ? draftError.message : t('uploadError'));
        }
      } else {
        setError(submitError instanceof Error ? `${t('uploadError')} ${submitError.message}` : t('uploadError'));
      }
    } finally {
      setBusy(false);
    }
  };

  const diagnosis = result?.predicted_problem || result?.reported_problem || result?.problem || t('unknown');
  const confidence = result?.confidence == null ? null : `${(result.confidence * 100).toFixed(1)}%`;

  return (
    <Page>
      <Heading title={t('checkRose')} subtitle={t('checkBody')} />
      {health?.ai_model === 'unavailable' && <Notice tone="warning">{t('aiUnavailable')}</Notice>}
      {health?.ai_model === 'configured' && <Notice tone="success">{t('aiAvailable')}</Notice>}

      {asset ? (
        <Card>
          <Image source={{ uri: asset.uri }} resizeMode="cover" style={styles.preview} accessibilityLabel={t('checkRose')} />
          <AppText style={styles.fileName}>{asset.fileName || t('checkRose')}</AppText>
          <Button label={t('submitReport')} onPress={() => void submit()} busy={busy} />
          <Button label={t('changePhoto')} variant="secondary" onPress={() => void selectImage('gallery')} disabled={busy} />
        </Card>
      ) : (
        <Card>
          <AppText style={styles.cameraGlyph}>🌹</AppText>
          <AppText style={uiStyles.body}>{t('noPhoto')}</AppText>
          <Button label={t('takePhoto')} onPress={() => void selectImage('camera')} />
          <Button label={t('choosePhoto')} variant="secondary" onPress={() => void selectImage('gallery')} />
        </Card>
      )}

      {notice ? <Notice tone={notice === t('draft') ? 'warning' : 'success'}>{notice}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {result ? (
        <Card>
          <AppText accessibilityRole="header" style={uiStyles.sectionTitle}>{t('prediction')}</AppText>
          <AppText style={styles.prediction}>{diagnosis.replaceAll('_', ' ')}</AppText>
          <View style={styles.resultRow}>
            <Value label={t('confidence')} value={confidence ?? t('unknown')} />
            <Value label={t('severity')} value={result.severity || t('unknown')} />
          </View>
          <Value label={t('area')} value={result.area} />
          <Value label={t('risk')} value={`${result.risk_level} (${result.risk_score}/100)`} />
          {result.ai_status !== 'available' || result.predicted_problem === 'uncertain'
            ? <Notice tone="warning">{t('review')}</Notice>
            : null}
          <Notice>{t('symptomClass')}</Notice>
          <AppText style={styles.small}>{t('reportId')}: #{result.id} · {t('recorded')}</AppText>
        </Card>
      ) : null}
    </Page>
  );
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.valueBlock}>
      <AppText style={uiStyles.label}>{label}</AppText>
      <AppText style={styles.value}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { aspectRatio: 1, borderRadius: 14, width: '100%' },
  fileName: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  cameraGlyph: { fontSize: 48, textAlign: 'center' },
  prediction: { color: colors.forest, fontSize: 23, fontWeight: '900', textTransform: 'capitalize' },
  resultRow: { flexDirection: 'row', gap: 10 },
  valueBlock: { flex: 1, gap: 4 },
  value: { color: colors.ink, fontSize: 16, fontWeight: '700', textTransform: 'capitalize' },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
