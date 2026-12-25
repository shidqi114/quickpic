import { StartScreen, startLook } from '@/components/ux/StartScreen';
import { kioskColors } from '@/lib/booth/kioskColors';
import { boothPackages } from '@/lib/booth/pricing';
import type { BoothConfig } from '@/lib/booth/settings';
import { welcomeStyleOf } from '@/lib/booth/welcomeStyles';
import { SAMPLE_PHOTO } from '@/lib/constants';

/** A full HD screen in rem, at this page's 16 px. The booth's own rem follows its screen (globals.css). */
const LONG = 1293;
const SHORT = 727;

/** A photobox's start screen in small, `size` pixels along its long side. It stands upright on an upright window, like the booth's own layout. */
export function StartPreview({ config, size }: { config: BoothConfig; size: number }) {
  const look = startLook(config, boothPackages(config));
  // A picture of guests stands in for the camera.
  const picture = welcomeStyleOf(config.welcomeStyle).strip ? undefined : SAMPLE_PHOTO;
  const sides = { '--long': `${size}px`, '--short': `${(size * SHORT) / LONG}px` } as React.CSSProperties;
  return (
    <div inert style={sides} className="relative overflow-hidden rounded-xl landscape:w-(--long) landscape:h-(--short) portrait:w-(--short) portrait:h-(--long)">
      <div
        style={{ '--long': `${LONG}px`, '--short': `${SHORT}px`, scale: String(size / LONG), ...kioskColors(config) } as React.CSSProperties}
        className="kiosk absolute top-0 left-0 origin-top-left bg-stage text-stage-ink font-display landscape:w-(--long) landscape:h-(--short) portrait:w-(--short) portrait:h-(--long)"
      >
        <StartScreen {...look} backgroundUrl={look.backgroundUrl ?? picture} liveCamera={false} daemonUrl="" preferDslr={false} mirror={false} language={config.language} onLanguageChange={() => {}} onStart={() => {}} />
      </div>
    </div>
  );
}
