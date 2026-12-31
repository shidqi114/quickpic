import { filterName, type FilterDef } from '@/lib/booth/filters';
import { grainStyle } from '@/lib/booth/grain';
import { EMOJI, labelOf, LABELS } from '@/lib/booth/stickers';
import type { WelcomeLanguage } from '@/types/photobooth';

interface FilterChoicesProps {
  filters: FilterDef[];
  picked: string;
  /** The photo at hand, shown through every filter. */
  photo?: string | null;
  language: WelcomeLanguage;
  onPick: (id: string) => void;
  className: string;
}

export function FilterChoices({ filters, picked, photo, language, onPick, className }: FilterChoicesProps) {
  return (
    <div className={`grid gap-3 content-start ${className}`}>
      {filters.map((f) => (
        <button
          key={f.id}
          type="button"
          aria-pressed={f.id === picked}
          onClick={() => onPick(f.id)}
          className={`p-1.5 pb-2 rounded-2xl grid gap-1.5 cursor-pointer ${f.id === picked ? 'bg-stage-ink text-stage' : 'bg-stage-2'}`}
        >
          <span className="relative block aspect-square rounded-xl overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt="" className="w-full h-full object-cover" style={{ filter: f.css }} />}
            {f.grain ? <span className="absolute inset-0" style={grainStyle(f.grain) ?? undefined} /> : null}
          </span>
          <span className="text-[1.05rem] leading-tight font-medium line-clamp-2">{filterName(f, language)}</span>
        </button>
      ))}
    </div>
  );
}

interface StickerChoicesProps {
  onPick: (content: string) => void;
  /** Labels for this guest alone, before the others. */
  own?: string[];
  className: string;
  /** Columns and text size of the emoji. */
  emojiClassName: string;
}

export function StickerChoices({ onPick, own = [], className, emojiClassName }: StickerChoicesProps) {
  return (
    <div className={`grid gap-3 content-start ${className}`}>
      <div className="flex flex-wrap gap-2.5">
        {[...own, ...Object.keys(LABELS)].map((content) => (
          <button key={content} type="button" onClick={() => onPick(content)} className="cursor-pointer active:scale-90 transition-transform text-[1.25rem]">
            <span className="poster block px-3 py-2 rounded-md border border-stage-line whitespace-nowrap" style={{ backgroundColor: labelOf(content)?.fill, color: labelOf(content)?.ink }}>
              {content}
            </span>
          </button>
        ))}
      </div>
      <div className={`grid gap-2 leading-none ${emojiClassName}`}>
        {EMOJI.map((content) => (
          <button key={content} type="button" onClick={() => onPick(content)} className="aspect-square rounded-2xl bg-stage-ink/20 cursor-pointer active:scale-90 transition-transform">
            {content}
          </button>
        ))}
      </div>
    </div>
  );
}
