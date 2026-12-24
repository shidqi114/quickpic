import { Delete, X } from 'lucide-react';

/** Number keys for a touch screen. `left` is the key beside the 0, if there is one. */
export function KeyPad({ left = '', onPress }: { left?: string; onPress: (key: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', left, '0', 'del'].map((k, i) =>
        k === '' ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            onClick={() => onPress(k)}
            aria-label={k === 'del' ? 'Delete' : k}
            className="w-24 h-[64px] rounded bg-stage-2 hover:bg-stage-3 border border-stage-line text-[24px] font-medium flex items-center justify-center cursor-pointer"
          >
            {k === 'del' ? <Delete className="w-6 h-6" /> : k}
          </button>
        )
      )}
    </div>
  );
}

/** One thing to type, above whatever is on the screen. */
export function PadScreen({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] bg-stage/95 text-stage-ink font-display flex flex-col items-center justify-center gap-8 select-none">
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-6 right-6 w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
        <X className="w-6 h-6" />
      </button>
      <h2 className="text-[28px] font-semibold">{title}</h2>
      {children}
    </div>
  );
}
