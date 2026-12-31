export type StripLayout = 'strip-3' | 'strip-4' | 'grid-2x2' | 'single' | '4r-classic' | 'a4-collage';

export type FrameCategory = 'strip' | '4r' | 'a4' | 'square';

/** Filter id from src/lib/booth/filters.ts or an owner filter. */
export type PhotoFilter = string;

/** A sticker on one photo. */
export interface StickerItem {
  id: string;
  /** An emoji, or one of the labels in lib/booth/stickers.ts. */
  content: string;
  /** The middle, in percent of the photo. */
  x: number;
  y: number;
  scale: number;
  /** Degrees. */
  rotation: number;
}

export interface FrameSlot {
  id: string;
  x: number;          // Percentage or pixel offset (0-100%)
  y: number;
  width: number;      // Width percentage (0-100%)
  height: number;
  aspectRatio: number; // e.g. 4/3 or 1/1
}

export interface FrameTemplate {
  id: string;
  name: string;
  category: FrameCategory;
  /** Owner-defined category shown in the frame picker; falls back to `category`. */
  group?: string;
  layout: StripLayout;
  slotCount: number;
  slots: FrameSlot[];
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  overlayPngUrl?: string; // Optional custom PNG border
  aspectRatio?: number; // width / height
  includeText?: boolean; // Whether to print the footer
}

/** The two lines printed at the bottom of a strip. */
export interface StripFooter {
  title: string;
  date: string;
  /** Diagonal "SAMPLE" stamp for preview/decoy builds; absent on a genuine, configured booth. */
  watermark?: string;
}

/** What a guest chose for one window of the frame. */
export interface SlotAdjustment {
  slotId: string;
  photoIndex: number;
  filter: PhotoFilter;
  stickers?: StickerItem[];
}

export interface PhotoboothPackage {
  id: string;
  name: string;
  /** Rupiah. */
  price: number;
  formattedPrice: string;
  physicalPrintsCount: number;
  /** Sessions this purchase covers; 1 when missing. */
  sessions?: number;
  /** Frame category this package sells (category pricing). */
  category?: string;
}

export interface VoucherCode {
  code: string;
  type: 'percentage' | 'fixed' | 'free';
  value: number; // e.g. 20 (for 20%), 15000, or 100%
  description: string;
  validUntil: string;
  isActive: boolean;
  usageCount: number;
  /** Works from this day (YYYY-MM-DD). Missing: from the start. */
  validFrom?: string;
  /** Uses allowed in total. Missing or 0: unlimited. */
  maxUses?: number;
  /** Locks the guest's frame to this one. */
  frameId?: string;
  /** Works only at this outlet. Missing: all outlets. Older vouchers only. */
  outletId?: string;
  /** Works only at booths with this location, as typed on the booth. Missing: everywhere. */
  location?: string;
}

export interface PaymentDetails {
  /** 'cash': a User typed the price and took the money. */
  method: 'qris_midtrans' | 'qris_xendit' | 'cash' | 'cash_bypass';
  amount: number;
  qrisPayloadString?: string;
  transactionId: string;
  status: 'pending' | 'settled' | 'bypassed';
  staffBypassPinUsed?: boolean;
  voucherApplied?: VoucherCode;
}

export interface LivePhotoMedia {
  photoIndex: number;
  gifUrl: string;
  videoUrl?: string;
  durationSeconds: number;
}

export interface SocialConsent {
  granted: boolean;
  customerHandle?: string;
  timestamp: number;
}

export interface SessionAsset {
  kind: 'strip' | 'shot' | 'gif' | 'live';
  /** 0-based shot or clip index. */
  index?: number;
  url: string;
  publicId: string;
}

export interface PhotoSession {
  id: string;
  createdAt: number;
  eventId: string;
  packageId: string;
  rawPhotos: string[];          // Base64 or Cloud URLs
  livePhotos?: LivePhotoMedia[]; // 5-second video / GIF captures
  compositeUrl: string;         // Final rendered frame/strip URL
  layout: StripLayout;
  filter: PhotoFilter;
  themeId: string;
  selectedTemplateId: string;
  slotAdjustments?: SlotAdjustment[];
  payment: PaymentDetails;
  consent: SocialConsent;
  guestDownloadUrl?: string;
  expiresAt: number;            // createdAt + retention days
  /** Every uploaded file of the session. */
  assets?: SessionAsset[];
  printStatus: 'not_requested' | 'queued' | 'printed' | 'failed';
}

// ============================================================================
// Firebase User & Outlet Hierarchy Domain Models
// Schema: users/{userId} -> outlets/{outletId} -> events/{eventId}
// ============================================================================

/** Or the id of a role the owner made (r_…). */
export type UserRole = 'owner' | 'operator' | 'admin' | 'staff' | (string & {});

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  /** Invited members: the owner whose booths they manage. Owners leave it unset. */
  ownerId?: string;
  createdAt: number;
}

/** A template: a start screen look and a choice of frames, shared by every booth that runs it. */
export interface OutletEvent {
  id: string;
  /** The outlet it is stored under. New ones all go under the main one. */
  outletId: string;
  userId: string;
  name: string;
  operatingMode?: OperatingMode;
  /** Start screen look, copied to booths that run this event. */
  title?: string;
  subtitle?: string;
  logoUrl?: string;
  startLabel?: string;
  backgroundUrl?: string;
  /** Frames guests can pick; empty means all. */
  frameIds?: string[];
  /** Filters guests can pick; empty means all. */
  filterIds?: string[];
  createdAt: number;
  updatedAt?: number;
}

export type WelcomeLanguage = 'en' | 'id';

export type OperatingMode = 'regular' | 'event';
