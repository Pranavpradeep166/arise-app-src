// The treasure chest animation (assets/treasure.json) on iPhone and Android, via lottie-react-native.
// Shows the first frame until `open`, then plays once. The web version is ChestAnimation.web.tsx.
import LottieView from 'lottie-react-native';
import { useEffect, useRef } from 'react';

export const CHEST_SOURCE = require('../../assets/treasure.json');

export function ChestAnimation({ open, size = 140 }: { open: boolean; size?: number }) {
  const ref = useRef<LottieView>(null);
  useEffect(() => {
    if (open) ref.current?.play();
    else ref.current?.reset();
  }, [open]);
  return <LottieView ref={ref} source={CHEST_SOURCE} loop={false} autoPlay={false} style={{ width: size, height: size }} />;
}
