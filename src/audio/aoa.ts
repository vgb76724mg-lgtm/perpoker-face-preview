// Arcades on Acid token / coin / subtle fairground & pub kit, blended with Perpoker Face audio settings.
import { sfx } from "./sfx";
import { createAoaAudio } from "./aoaFairground.js";

export const aoa = createAoaAudio({
  storageKey: "pf_fairground_v1",
  fairDefault: false,
  glassCollector: true,
  getContext: () => sfx.getContext(),
  isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001,
  getVolume: () => sfx.s.volume,
});
