import type { Lang } from '@/lib/site/pages';

const COPY = {
  en: {
    alt: 'A booth from above. The camera and its light stand 2 metres from the guests. A backdrop 3 metres wide hangs half a metre behind them. The printer stands beside the camera.',
    backdrop: 'Backdrop, 3 m',
    guests: 'Guests',
    camera: 'Camera and screen',
    light: 'Light',
    printer: 'Printer',
    far: '2 m',
    behind: '0.5 m',
  },
  id: {
    alt: 'Booth dilihat dari atas. Kamera dan lampunya berjarak 2 meter dari tamu. Latar selebar 3 meter tergantung setengah meter di belakang mereka. Printer ada di samping kamera.',
    backdrop: 'Latar, 3 m',
    guests: 'Tamu',
    camera: 'Kamera dan layar',
    light: 'Lampu',
    printer: 'Printer',
    far: '2 m',
    behind: '0,5 m',
  },
};

/** A distance, with a short bar at each end. */
const Distance = ({ x, from, to, children }: { x: number; from: number; to: number; children: string }) => (
  <g>
    <path d={`M${x} ${from}V${to}M${x - 5} ${from}h10M${x - 5} ${to}h10`} stroke="currentColor" strokeWidth="1.5" />
    <text x={x + 9} y={(from + to) / 2 + 5}>
      {children}
    </text>
  </g>
);

/** The booth seen from above, to scale: 100 is a metre. The blue is what an 18 mm lens on a small Canon puts in a strip's window. */
export function BoothPlan({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <svg viewBox="0 0 380 372" role="img" aria-label={copy.alt} className="block w-full h-auto text-ink" fontSize="14" fontWeight="600" fill="currentColor">
      <path d="M170 302L32.5 52h275Z" className="fill-accent/15" />
      <text x="170" y="26" textAnchor="middle">
        {copy.backdrop}
      </text>
      <path d="M20 45h300" className="stroke-accent" strokeWidth="9" />
      {[92, 144, 196, 248].map((x) => (
        <g key={x}>
          <rect x={x - 23} y="92" width="46" height="17" rx="8.5" />
          <circle cx={x} cy="106" r="11" className="stroke-paper" strokeWidth="2.5" />
        </g>
      ))}
      <text x="170" y="142" textAnchor="middle">
        {copy.guests}
      </text>
      <Distance x={328} from={50} to={102}>
        {copy.behind}
      </Distance>
      <Distance x={328} from={102} to={302}>
        {copy.far}
      </Distance>
      <path d="M161 296h18v10h-18z" />
      <rect x="140" y="308" width="60" height="9" rx="2" />
      <text x="170" y="340" textAnchor="middle">
        {copy.camera}
      </text>
      <circle cx="222" cy="306" r="11" className="fill-paper" stroke="currentColor" strokeWidth="5" />
      <text x="240" y="311">{copy.light}</text>
      <rect x="26" y="284" width="36" height="36" rx="3" />
      <text x="44" y="340" textAnchor="middle">
        {copy.printer}
      </text>
    </svg>
  );
}
