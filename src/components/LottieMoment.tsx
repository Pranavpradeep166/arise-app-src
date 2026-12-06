// A full animation for a big moment (level up, rank up…), loaded from the site's /lottie folder so large
// files stay out of the app bundle. Plays once. The web version is LottieMoment.web.tsx.
import LottieView from 'lottie-react-native';
import { StyleProp, ViewStyle } from 'react-native';

const BASE = 'https://arise-app.arise-push.workers.dev/lottie/';

export type MomentName = 'levelup' | 'badge' | 'record';

export function LottieMoment({ name, style, fit = 'cover' }: { name: MomentName; style?: StyleProp<ViewStyle>; fit?: 'cover' | 'contain' }) {
  return <LottieView source={{ uri: `${BASE}${name}.json` }} autoPlay loop={false} resizeMode={fit} style={style} />;
}

export const preloadMoments = () => {};
