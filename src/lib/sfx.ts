// Short UI sounds (synthesised for ARISE, so no licensing strings attached). Respect the mute toggle
// and the iPhone's silent switch (expo-audio's default is to stay quiet in silent mode).
import { AudioPlayer, createAudioPlayer } from 'expo-audio';

const SOURCES = {
  click: require('../../assets/sounds/click.wav'),
  complete: require('../../assets/sounds/complete.wav'),
  levelup: require('../../assets/sounds/levelup.wav'),
} as const;
type Name = keyof typeof SOURCES;

const VOLUME: Record<Name, number> = { click: 0.25, complete: 0.6, levelup: 0.8 };
const players: Partial<Record<Name, AudioPlayer>> = {};
let muted = false;

export const sfx = {
  setMuted(m: boolean) {
    muted = m;
  },
  play(name: Name) {
    if (muted) return;
    try {
      let p = players[name];
      if (!p) {
        p = createAudioPlayer(SOURCES[name]);
        p.volume = VOLUME[name];
        players[name] = p;
      }
      p.seekTo(0);
      p.play();
    } catch {
      // Sound is decoration; never let it break a tap.
    }
  },
};
