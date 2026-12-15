import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter, Image, StyleSheet, TextInput, View } from 'react-native';
import {
  getCurrentUser,
  getMyReports,
  getReports,
  login,
  logout,
  registerFarmer,
  reviewReport,
  type Report,
  type User,
} from '../../api';
import { AppText, Button, Card, Empty, Heading, Notice, Page, uiStyles } from '../../components/ui';
import { useLanguage, type TranslationKey } from '../../i18n';
import {
  deleteOfflineDraft,
  getOfflineDrafts,
  syncOfflineDrafts,
  type OfflineDraft,
} from '../../offline';
import { colors } from '../../theme';

export default function ReportsScreen() {
  const { t } = useLanguage();
  const [reports, setReports] = useState<Report[]>([]);
  const [drafts, setDrafts] = useState<OfflineDraft[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');
  const [busyDraft, setBusyDraft] = useState('');
  const [busyReportId, setBusyReportId] = useState<number | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [signInBusy, setSignInBusy] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const refresh = useCallback(async () => {
    setError('');
    setReportsLoading(true);
    const [userResult, draftResult] = await Promise.allSettled([
      getCurrentUser(),
      getOfflineDrafts(),
    ]);
    if (userResult.status === 'fulfilled') {
      setUser(userResult.value);
      if (userResult.value) {
        try {
          setReports(
            userResult.value.role === 'farmer'
              ? await getMyReports()
              : ['admin', 'reviewer'].includes(userResult.value.role)
                ? await getReports()
                : [],
          );
        } catch (loadError) {
          setReports([]);
          setError(loadError instanceof Error ? loadError.message : t('error'));
        }
      } else {
        setReports([]);
      }
    } else {
      setUser(null);
      setReports([]);
      setError(userResult.reason instanceof Error ? userResult.reason.message : t('error'));
    }
    if (draftResult.status === 'fulfilled') setDrafts(draftResult.value);
    else setError(draftResult.reason instanceof Error ? draftResult.reason.message : t('error'));
    setAuthLoading(false);
    setReportsLoading(false);
  }, [t]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      'floraguard:drafts-changed',
      () => { void refresh(); },
    );
    return () => subscription.remove();
  }, [refresh]);

  const signIn = async () => {
    setSignInBusy(true);
    setError('');
    try {
      await login(username.trim(), password);
      setPassword('');
      await refresh();
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : t('signInError'));
    } finally {
      setSignInBusy(false);
    }
  };

  const createAccount = async () => {
    if (password !== confirmPassword) {
      setError(t('passwordMismatch'));
      return;
    }
    setSignInBusy(true);
    setError('');
    try {
      await registerFarmer(username.trim(), password);
      setPassword('');
      setConfirmPassword('');
      await refresh();
    } catch (registerError) {
      setError(registerError instanceof Error ? registerError.message : t('registerError'));
    } finally {
      setSignInBusy(false);
    }
  };

  const signOut = async () => {
    setError('');
    try {
      await logout();
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : t('error'));
    } finally {
      setUser(null);
      setReports([]);
    }
  };

  const saveReview = async (report: Report, reviewStatus: 'confirmed' | 'dismissed') => {
    setBusyReportId(report.id);
    setError('');
    setReviewSuccess(false);
    try {
      const updated = await reviewReport(report.id, reviewStatus);
      setReports((current) => current.map((item) => item.id === updated.id ? updated : item));
      setReviewSuccess(true);
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : t('error'));
    } finally {
      setBusyReportId(null);
    }
  };

  const submitDraft = async (draft: OfflineDraft) => {
    setBusyDraft(draft.id);
    setError('');
    try {
      const result = await syncOfflineDrafts({ force: true, onlyId: draft.id });
      if (result.failed > 0) throw new Error(t('syncFailed'));
      await refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('uploadError'));
    } finally {
      setBusyDraft('');
    }
  };

  const removeDraft = async (draft: OfflineDraft) => {
    try {
      await deleteOfflineDraft(draft.id);
      await refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t('error'));
    }
  };
  const visibleDrafts = drafts.filter((draft) => (
    draft.ownerUserId === null || draft.ownerUserId === user?.id
  ));

  return (
    <Page>
      <Heading title={t('reports')} subtitle={t('reportsBody')} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {reviewSuccess ? <Notice tone="success">{t('reviewSuccess')}</Notice> : null}
      <Notice tone="warning">{t('privacyNote')}</Notice>

      {authLoading ? <AppText>{t('loading')}</AppText> : user ? (
        <Card>
          <AppText style={styles.account}>{user.username} · {user.role}</AppText>
          <Button label={t('signOut')} variant="secondary" onPress={() => void signOut()} />
        </Card>
      ) : (
        <Card>
          <AppText style={uiStyles.sectionTitle}>
            {registerMode ? t('farmerRegisterTitle') : t('signInTitle')}
          </AppText>
          <AppText style={uiStyles.body}>
            {registerMode ? t('farmerRegisterHelp') : t('signInHelp')}
          </AppText>
          <TextInput
            accessibilityLabel={t('username')}
            autoCapitalize="none"
            autoComplete="username"
            onChangeText={setUsername}
            placeholder={t('username')}
            style={styles.input}
            value={username}
          />
          <TextInput
            accessibilityLabel={t('password')}
            autoCapitalize="none"
            autoComplete="current-password"
            onChangeText={setPassword}
            placeholder={t('password')}
            secureTextEntry
            style={styles.input}
            value={password}
          />
          {registerMode ? (
            <TextInput
              accessibilityLabel={t('confirmPassword')}
              autoCapitalize="none"
              autoComplete="new-password"
              onChangeText={setConfirmPassword}
              placeholder={t('confirmPassword')}
              secureTextEntry
              style={styles.input}
              value={confirmPassword}
            />
          ) : null}
          <Button
            label={registerMode ? t('createFarmerAccount') : t('signIn')}
            busy={signInBusy}
            disabled={
              !username.trim()
              || !password
              || (registerMode && (password.length < 12 || password !== confirmPassword))
            }
            onPress={() => void (registerMode ? createAccount() : signIn())}
          />
          <Button
            label={registerMode ? t('existingAccount') : t('newFarmerAccount')}
            variant="secondary"
            disabled={signInBusy}
            onPress={() => {
              setRegisterMode((current) => !current);
              setError('');
            }}
          />
        </Card>
      )}

      <AppText style={uiStyles.sectionTitle}>{t('localDrafts')} ({visibleDrafts.length})</AppText>
      {visibleDrafts.length ? visibleDrafts.map((draft) => (
        <Card key={draft.id}>
          <Image source={{ uri: draft.uri }} style={styles.thumbnail} accessibilityLabel={t('draft')} />
          <AppText style={styles.draftTitle}>{t('draft')}</AppText>
          <AppText style={styles.small}>{new Date(draft.createdAt).toLocaleString()}</AppText>
          {draft.lastError ? <Notice tone="error">{draft.lastError}</Notice> : null}
          <AppText style={styles.small}>
            {draft.attempts ? `${t('retryCount')}: ${draft.attempts}` : t('syncPending')}
          </AppText>
          <Button
            label={t('retryUpload')}
            busy={busyDraft === draft.id}
            disabled={Boolean(busyDraft)}
            onPress={() => void submitDraft(draft)}
          />
          <Button label={t('deleteDraft')} variant="danger" onPress={() => void removeDraft(draft)} disabled={Boolean(busyDraft)} />
        </Card>
      )) : <Empty title={t('localDrafts')} body={t('noDrafts')} />}

      <AppText style={uiStyles.sectionTitle}>{t('serverReports')} ({reports.length})</AppText>
      {reportsLoading ? <AppText>{t('loading')}</AppText> : reports.length ? reports.map((report) => (
        <ReportCard
          key={report.id}
          report={report}
          t={t}
          canReview={user?.role === 'admin' || user?.role === 'reviewer'}
          busy={busyReportId === report.id}
          actionsDisabled={busyReportId !== null}
          onReview={(status) => void saveReview(report, status)}
        />
      )) : (
        <Empty title={t('serverReports')} body={user ? t('noReports') : t('reviewerSignInHelp')} />
      )}
      <Button label={t('refresh')} variant="secondary" onPress={() => void refresh()} />
    </Page>
  );
}

function ReportCard({
  report,
  t,
  canReview,
  busy,
  actionsDisabled,
  onReview,
}: {
  report: Report;
  t: (key: TranslationKey) => string;
  canReview: boolean;
  busy: boolean;
  actionsDisabled: boolean;
  onReview: (status: 'confirmed' | 'dismissed') => void;
}) {
  const isConfirmed = report.review_status === 'confirmed';
  const condition = isConfirmed
    ? report.predicted_problem || report.reported_problem || report.problem || t('unknown')
    : report.review_status === 'dismissed'
      ? t('reviewDismissed')
      : t('reviewPending');
  const aiWasUsed = report.ai_status === 'available' && report.confidence !== null;
  return (
    <Card>
      <View style={styles.reportHeader}>
        <View style={styles.reportCopy}>
          <AppText style={styles.reportTitle}>{condition.replaceAll('_', ' ')}</AppText>
          <AppText style={styles.small}>{t('reportId')} #{report.id} · {report.area}</AppText>
        </View>
        <AppText style={styles.channel}>{report.input_channel}</AppText>
      </View>
      <AppText style={styles.small}>
        {aiWasUsed
          ? `${t('confidence')}: ${(report.confidence! * 100).toFixed(0)}%`
          : `${t('aiStatus')}: ${report.ai_status}`}
      </AppText>
      <AppText style={styles.small}>{t('severity')}: {report.severity} · {t('risk')}: {report.risk_level}</AppText>
      <AppText style={styles.small}>{new Date(report.timestamp).toLocaleString()}</AppText>
      <Notice tone={isConfirmed ? 'success' : 'warning'}>
        {report.review_status === 'confirmed'
          ? `${t('reviewConfirmed')}${report.reviewed_at ? ` · ${new Date(report.reviewed_at).toLocaleString()}` : ''}`
          : condition}
      </Notice>
      {canReview ? (
        <View style={styles.actions}>
          {report.review_status !== 'confirmed' ? (
            <Button
              label={busy ? t('savingReview') : t('confirmReport')}
              busy={busy}
              disabled={actionsDisabled}
              onPress={() => onReview('confirmed')}
            />
          ) : null}
          {report.review_status !== 'dismissed' ? (
            <Button
              label={busy ? t('savingReview') : t('dismissReport')}
              busy={busy}
              disabled={actionsDisabled}
              variant="danger"
              onPress={() => onReview('dismissed')}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  thumbnail: { aspectRatio: 1.7, borderRadius: 12, width: '100%' },
  draftTitle: { color: colors.warning, fontSize: 16, fontWeight: '800' },
  reportHeader: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  reportCopy: { flex: 1, gap: 5 },
  reportTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', textTransform: 'capitalize' },
  channel: { backgroundColor: colors.mint, borderRadius: 8, color: colors.forest, fontSize: 10, fontWeight: '800', overflow: 'hidden', padding: 7 },
  account: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  input: {
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  actions: { gap: 8 },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
