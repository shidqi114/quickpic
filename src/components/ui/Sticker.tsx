import { EMOJI_SIZE, LABEL_SHAPE, LABEL_SIZE, labelOf } from '@/lib/booth/stickers';
import type { StickerItem } from '@/types/photobooth';

/** Where a sticker lies on its photo. */
export const stickerPlace = ({ x, y, rotation }: StickerItem) => ({ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${rotation}deg)` });

/** A sticker as it prints. Sizes follow the width of the photo, so that has to be a size container. */
export function Sticker({ content, scale }: Pick<StickerItem, 'content' | 'scale'>) {
  const label = labelOf(content);
  const fontSize = `${(label ? LABEL_SIZE : EMOJI_SIZE) * scale * 100}cqw`;
  if (!label) return <span className="block leading-none whitespace-nowrap" style={{ fontSize }}>{content}</span>;
  return (
    <span
      className="poster block whitespace-nowrap"
      style={{
        fontSize,
        lineHeight: 1,
        letterSpacing: 0,
        padding: `${LABEL_SHAPE.y}em ${LABEL_SHAPE.x}em`,
        borderRadius: `${LABEL_SHAPE.corner}em`,
        backgroundColor: label.fill,
        color: label.ink,
      }}
    >
      {content}
    </span>
  );
}
