import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import NetInfo from '@react-native-community/netinfo';
import { AppState, DeviceEventEmitter, View } from 'react-native';
import { useEffect } from 'react';
import { LanguageProvider } from '../i18n';
import { NetworkBanner } from '../components/ui';
import { syncOfflineDrafts } from '../offline';
import { colors } from '../theme';

export default function RootLayout() {
  return (
    <LanguageProvider>
      <OfflineDraftSynchronizer />
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        <NetworkBanner />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.pale },
            headerTintColor: colors.forest,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.pale },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="library" options={{ title: 'Disease library' }} />
          <Stack.Screen name="monitoring" options={{ title: 'Monitoring' }} />
          <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
          <Stack.Screen name="voice" options={{ title: 'Voice & IVR' }} />
          <Stack.Screen name="settings" options={{ title: 'Profile & settings' }} />
        </Stack>
      </View>
    </LanguageProvider>
  );
}

function OfflineDraftSynchronizer() {
  useEffect(() => {
    let active = true;
    let syncing = false;
    const synchronize = async () => {
      if (syncing) return;
      syncing = true;
      try {
        const result = await syncOfflineDrafts();
        if (active && (result.synced > 0 || result.failed > 0)) {
          DeviceEventEmitter.emit('floraguard:drafts-changed', result);
        }
      } catch (error) {
        console.error('[OfflineSync] Could not synchronize saved reports', error);
        if (active) DeviceEventEmitter.emit('floraguard:drafts-changed', { failed: 1, synced: 0 });
      } finally {
        syncing = false;
      }
    };
    const synchronizeWhenOnline = (state: { isConnected: boolean | null; isInternetReachable: boolean | null }) => {
      if (state.isConnected && state.isInternetReachable !== false) void synchronize();
    };
    const unsubscribeNetInfo = NetInfo.addEventListener(synchronizeWhenOnline);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void NetInfo.fetch().then(synchronizeWhenOnline);
    });
    const retryTimer = setInterval(() => {
      void NetInfo.fetch().then(synchronizeWhenOnline);
    }, 30_000);
    void NetInfo.fetch().then(synchronizeWhenOnline);
    return () => {
      active = false;
      clearInterval(retryTimer);
      unsubscribeNetInfo();
      appStateSubscription.remove();
    };
  }, []);
  return null;
}
