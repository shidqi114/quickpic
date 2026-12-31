'use client';

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Ready, ui } from '@/components/dashboard/ui';
import { boothStatus } from '@/lib/booth/pairing';
import { answerRequest, readRequest } from '@/lib/booth/pairingRequest';
import { timeNow } from '@/lib/clock';
import { createBooth, listBooths, newPairingCode, onPaired, type BoothRow } from '@/lib/dashboard/boothRepo';
import { appAddress, askerIn, nextName, photoboxFor, readPairMemory, rememberPairing, type Asker } from '@/lib/dashboard/pairHere';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';

/**
 * Where a computer that isn't a photobox yet sends its Owner. The app opens it in the computer's own browser and takes
 * the code from there, so nobody types anything. On a phone it's behind the QR code of the pairing screen.
 */
export default function PairPage() {
  const { t } = useDashT();
  const [asker] = useState(() => askerIn(window.location.hash));
  return (
    <>
      <PageHeader title={t('pairHere.title')} />
      {asker ? (
        <Pairing asker={asker} />
      ) : (
        <p className="text-[18px] max-w-xl">{t('pairHere.lost')}</p>
      )}
    </>
  );
}

const SLOW_MS = 20_000;

function Pairing({ asker }: { asker: Asker }) {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { act } = useFeedback();
  const byPhone = 'request' in asker;
  const found = useLoad(
    useCallback(async () => {
      const [booths, request] = await Promise.all([listBooths(ownerId), 'request' in asker ? readRequest(asker.request) : null]);
      // A photobox kept in this browser is of no use to another program.
      return { booths: booths.filter((b) => b.kind === 'firestore'), request };
    }, [ownerId, asker])
  );
  /** A photobox that was added here. Trying again must not add another. */
  const added = useRef<BoothRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<BoothRow | null>(null);

  const pair = async (which: BoothRow | 'new') => {
    setBusy(true);
    const ok = await act(async () => {
      const booth = which === 'new' ? (added.current ??= await createBooth(ownerId, nextName(found.data?.booths ?? []))) : which;
      const { code } = await newPairingCode(booth);
      if ('request' in asker) await answerRequest(asker.request, code);
      else {
        rememberPairing('here', { boothId: booth.id, at: timeNow() });
        // The app takes the code from the address, and sends this page on to the photoboxes.
        window.location.replace(appAddress(asker.port, `/code?code=${code}&state=${asker.state}`));
      }
      setChosen(booth);
    });
    if (!ok) setBusy(false);
  };

  const { here, wanted } = readPairMemory();
  const guess = found.data ? photoboxFor(found.data.booths, byPhone ? { wanted } : { here, wanted }, timeNow()) : null;

  // The app itself opened this page, so nobody has to press anything. From anywhere else somebody has to.
  const start = useEffectEvent(() => {
    if (guess && 'port' in asker && document.referrer.startsWith(appAddress(asker.port))) void pair(guess);
  });
  const ready = found.data !== undefined;
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    start();
  }, [ready]);

  if (chosen) return byPhone ? <Answered booth={chosen} /> : <Working />;
  return (
    <Ready of={found}>
      {({ booths, request }) => {
        if (busy) return <Working />;
        if (byPhone && !request) return <p className="text-[18px] max-w-xl">{t('pairHere.old')}</p>;
        const button = (key: string, name: string, onClick: () => void, first: boolean, note?: string) => (
          <button key={key} type="button" onClick={onClick} className={`${first ? ui.primary : ui.second} w-full h-auto min-h-14 py-2.5 gap-4 text-left whitespace-normal`}>
            <span className="flex-1 min-w-0 break-words">{name}</span>
            {note && <span className="text-[14px] font-normal">{note}</span>}
          </button>
        );
        // The likeliest one comes first.
        const rows = [...booths].sort((a, b) => Number(b === guess) - Number(a === guess));
        const status = (b: BoothRow) => t(boothStatus(b) === 'paired' ? 'pairHere.replace' : boothStatus(b) === 'waiting' ? 'photobox.waiting' : 'photobox.unpaired');
        const fresh = button('new', t('pairHere.new'), () => void pair('new'), guess === 'new' || !rows.length);
        return (
          <div className="grid gap-6 max-w-md">
            {request && (
              <div className="grid gap-2">
                <p className="text-[18px]">{t('pairHere.number')}</p>
                <p className="py-4 rounded-2xl bg-paper-surface poster text-[64px] text-center tabular-nums">{request.number}</p>
                <p className="text-[16px] text-muted">{t('pairHere.other')}</p>
              </div>
            )}
            <div className="grid gap-3">
              <h2 className={ui.heading}>{t('pairHere.which')}</h2>
              {guess === 'new' && fresh}
              {rows.map((b) => button(b.id, b.name, () => void pair(b), b === guess, status(b)))}
              {guess !== 'new' && fresh}
            </div>
          </div>
        );
      }}
    </Ready>
  );
}

function Working() {
  const { t } = useDashT();
  return (
    <p role="status" className="flex items-center gap-3 text-[18px]">
      <Loader2 className="w-5 h-5 shrink-0 animate-spin text-muted" /> {t('pairHere.busy')}
    </p>
  );
}

/** The phone has answered. The photobox takes the code within seconds. */
function Answered({ booth }: { booth: BoothRow }) {
  const { t } = useDashT();
  const [paired, setPaired] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => onPaired(booth, () => setPaired(true)), [booth]);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!paired) return slow ? <p role="alert" className="text-[18px] max-w-xl">{t('pairHere.silent')}</p> : <Working />;
  return (
    <div className="grid gap-5 justify-items-start">
      <p role="status" className="text-[18px]">
        {t('pair.done', { name: booth.name })}
      </p>
      <DashLink href={dashboardHref(`/photobox/${booth.id}`)} className={ui.primary}>
        {t('pairHere.settings')}
      </DashLink>
    </div>
  );
}
