import type { FrameTemplate } from '@/types/photobooth';

/** They stand in for a guest's photo and strip in the dashboard's previews. */
export const SAMPLE_PHOTO = '/sample-photo.svg';
export const SAMPLE_STRIP = '/sample-strip.svg';

export const FRAME_TEMPLATES: FrameTemplate[] = [
  // 1. Strip Category (2x6 inches)
  {
    id: 'tpl-strip-3-classic',
    name: 'Classic 3-Shot Strip',
    category: 'strip',
    layout: 'strip-3',
    slotCount: 3,
    backgroundColor: '#FAF5EF',
    textColor: '#18181b',
    accentColor: '#E4D5C7',
    slots: [
      { id: 's1', x: 8, y: 5, width: 84, height: 26, aspectRatio: 4 / 3 },
      { id: 's2', x: 8, y: 34, width: 84, height: 26, aspectRatio: 4 / 3 },
      { id: 's3', x: 8, y: 63, width: 84, height: 26, aspectRatio: 4 / 3 },
    ],
  },
  {
    id: 'tpl-strip-4-neon',
    name: 'Cyberpunk 4-Shot Strip',
    category: 'strip',
    layout: 'strip-4',
    slotCount: 4,
    backgroundColor: '#09090b',
    textColor: '#ec4899',
    accentColor: '#8b5cf6',
    slots: [
      { id: 's1', x: 8, y: 4, width: 84, height: 20, aspectRatio: 4 / 3 },
      { id: 's2', x: 8, y: 26, width: 84, height: 20, aspectRatio: 4 / 3 },
      { id: 's3', x: 8, y: 48, width: 84, height: 20, aspectRatio: 4 / 3 },
      { id: 's4', x: 8, y: 70, width: 84, height: 20, aspectRatio: 4 / 3 },
    ],
  },

  // 2. 4R Category (4x6 inches)
  {
    id: 'tpl-4r-grid-2x2',
    name: '4R Quad Grid (2x2)',
    category: '4r',
    layout: 'grid-2x2',
    slotCount: 4,
    backgroundColor: '#FFFFFF',
    textColor: '#0f172a',
    accentColor: '#cbd5e1',
    slots: [
      { id: 's1', x: 6, y: 6, width: 42, height: 38, aspectRatio: 4 / 3 },
      { id: 's2', x: 52, y: 6, width: 42, height: 38, aspectRatio: 4 / 3 },
      { id: 's3', x: 6, y: 48, width: 42, height: 38, aspectRatio: 4 / 3 },
      { id: 's4', x: 52, y: 48, width: 42, height: 38, aspectRatio: 4 / 3 },
    ],
  },
  {
    id: 'tpl-4r-polaroid-single',
    name: '4R Polaroid Solo',
    category: '4r',
    layout: 'single',
    slotCount: 1,
    backgroundColor: '#FFFFFF',
    textColor: '#18181b',
    accentColor: '#e2e8f0',
    slots: [
      { id: 's1', x: 8, y: 8, width: 84, height: 68, aspectRatio: 4 / 3 },
    ],
  },

  // 3. A4 Category (8x12 inches Collage)
  {
    id: 'tpl-a4-event-poster',
    name: 'A4 Event Showcase Poster',
    category: 'a4',
    layout: 'a4-collage',
    slotCount: 4,
    backgroundColor: '#0F172A',
    textColor: '#F8FAFC',
    accentColor: '#38BDF8',
    slots: [
      { id: 's1', x: 6, y: 6, width: 42, height: 40, aspectRatio: 4 / 3 },
      { id: 's2', x: 52, y: 6, width: 42, height: 40, aspectRatio: 4 / 3 },
      { id: 's3', x: 6, y: 49, width: 42, height: 40, aspectRatio: 4 / 3 },
      { id: 's4', x: 52, y: 49, width: 42, height: 40, aspectRatio: 4 / 3 },
    ],
  },
];
