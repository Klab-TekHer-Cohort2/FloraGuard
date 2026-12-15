import React from 'react';
import { useNetInfo } from '@react-native-community/netinfo';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  View,
  type PressableProps,
  type ScrollViewProps,
  type TextProps,
  type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage } from '../i18n';
import { colors, spacing } from '../theme';

export function AppText({ style, ...props }: TextProps) {
  const { largeText } = useLanguage();
  const flatStyle = StyleSheet.flatten(style);
  const adjustedStyle = largeText && typeof flatStyle?.fontSize === 'number'
    ? { ...flatStyle, fontSize: flatStyle.fontSize * 1.18 }
    : flatStyle;
  return <NativeText {...props} style={adjustedStyle} />;
}

export function Page({ children, contentContainerStyle, ...props }: ScrollViewProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.page, contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        {...props}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function NetworkBanner() {
  const { t } = useLanguage();
  const state = useNetInfo();
  if (state.isConnected !== false) return null;
  return (
    <View accessibilityRole="alert" style={styles.networkBanner}>
      <AppText style={styles.networkText}>{t('offlineBanner')}</AppText>
    </View>
  );
}

export function Card({ children, style, ...props }: ViewProps) {
  return <View style={[styles.card, style]} {...props}>{children}</View>;
}

type ButtonProps = PressableProps & {
  label: string;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  busy?: boolean;
};

export function Button({ label, variant = 'primary', busy = false, disabled, style, ...props }: ButtonProps) {
  const unavailable = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(unavailable), busy }}
      disabled={unavailable}
      style={(state) => {
        const { pressed } = state;
        const customStyle = typeof style === 'function' ? style(state) : style;
        return [
          styles.button,
          variant === 'primary' && styles.buttonPrimary,
          variant === 'secondary' && styles.buttonSecondary,
          variant === 'quiet' && styles.buttonQuiet,
          variant === 'danger' && styles.buttonDanger,
          unavailable && styles.buttonDisabled,
          pressed && !unavailable && styles.buttonPressed,
          customStyle,
        ];
      }}
      {...props}
    >
      {busy ? <ActivityIndicator color={variant === 'primary' ? colors.paper : colors.forest} /> : null}
      <AppText style={[
        styles.buttonLabel,
        variant === 'primary' && styles.buttonLabelPrimary,
        variant === 'danger' && styles.buttonLabelDanger,
      ]}>{label}</AppText>
    </Pressable>
  );
}

export function Notice({
  children,
  tone = 'info',
}: React.PropsWithChildren<{ tone?: 'info' | 'warning' | 'error' | 'success' }>) {
  return (
    <View style={[
      styles.notice,
      tone === 'info' && styles.noticeInfo,
      tone === 'warning' && styles.noticeWarning,
      tone === 'error' && styles.noticeError,
      tone === 'success' && styles.noticeSuccess,
    ]}>
      <AppText style={styles.noticeText}>{children}</AppText>
    </View>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.heading}>
      <AppText accessibilityRole="header" style={styles.headingTitle}>{title}</AppText>
      {subtitle ? <AppText style={styles.headingSubtitle}>{subtitle}</AppText> : null}
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.leaf} />
      <AppText style={styles.loadingText}>{label}</AppText>
    </View>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <Card>
      <AppText style={styles.emptyTitle}>{title}</AppText>
      <AppText style={styles.body}>{body}</AppText>
    </Card>
  );
}

export const uiStyles = StyleSheet.create({
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', marginBottom: 10 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  value: { color: colors.ink, fontSize: 20, fontWeight: '800', marginTop: 4 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  pill: { alignSelf: 'flex-start', backgroundColor: colors.mint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
});

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.pale, flex: 1 },
  page: { gap: spacing.section, padding: spacing.page, paddingBottom: 34 },
  card: {
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    gap: 10,
    padding: spacing.card,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  button: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  buttonPrimary: { backgroundColor: colors.forest, borderColor: colors.forest },
  buttonSecondary: { backgroundColor: colors.paper },
  buttonQuiet: { backgroundColor: colors.mint, borderColor: colors.mint },
  buttonDanger: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBg },
  buttonDisabled: { opacity: 0.55 },
  buttonPressed: { opacity: 0.78 },
  buttonLabel: { color: colors.forest, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  buttonLabelPrimary: { color: colors.paper },
  buttonLabelDanger: { color: colors.danger },
  notice: { borderRadius: 14, borderWidth: 1, padding: 14 },
  noticeInfo: { backgroundColor: '#EFF5F8', borderColor: '#CDDEE8' },
  noticeWarning: { backgroundColor: colors.warningBg, borderColor: '#E6D39E' },
  noticeError: { backgroundColor: colors.dangerBg, borderColor: '#E8C5C1' },
  noticeSuccess: { backgroundColor: colors.successBg, borderColor: '#C9E0D0' },
  noticeText: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  heading: { gap: 7 },
  headingTitle: { color: colors.ink, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 },
  headingSubtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  loading: { alignItems: 'center', gap: 12, padding: 26 },
  loadingText: { color: colors.muted, fontSize: 14 },
  networkBanner: { backgroundColor: colors.warningBg, paddingHorizontal: 16, paddingVertical: 8 },
  networkText: { color: colors.warning, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});
