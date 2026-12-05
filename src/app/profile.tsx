import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { Onboarding } from '../screens/Onboarding';

export default function ProfileRoute() {
  const insets = useSafeAreaInsets();
  const { ready } = useStore();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {/* Wait for saved data so the form starts with the current profile. */}
      {ready ? (
        <Onboarding onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      ) : (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} />
      )}
    </View>
  );
}
