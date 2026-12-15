import { Tabs } from 'expo-router';
import { AppText } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { colors } from '../../theme';

const icons = {
  home: '⌂',
  diagnose: '⌕',
  reports: '▤',
  more: '☰',
};

export default function TabLayout() {
  const { t } = useLanguage();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.forest,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.paper,
          borderTopColor: colors.border,
          height: 64,
          paddingBottom: 7,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
          tabBarIcon: ({ color, size }) => <AppText style={{ color, fontSize: size + 2 }}>{icons.home}</AppText>,
        }}
      />
      <Tabs.Screen
        name="diagnose"
        options={{
          title: t('diagnose'),
          tabBarIcon: ({ color, size }) => <AppText style={{ color, fontSize: size + 2 }}>{icons.diagnose}</AppText>,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: t('reports'),
          tabBarIcon: ({ color, size }) => <AppText style={{ color, fontSize: size + 2 }}>{icons.reports}</AppText>,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t('more'),
          tabBarIcon: ({ color, size }) => <AppText style={{ color, fontSize: size + 2 }}>{icons.more}</AppText>,
        }}
      />
    </Tabs>
  );
}
