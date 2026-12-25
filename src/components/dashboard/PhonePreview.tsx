/** A guest's page in small, as a phone shows it. It stays in view beside a long form. */
export function PhonePreview({ children }: { children: React.ReactNode }) {
  return (
    <div inert className="mx-auto lg:sticky lg:top-7 shrink-0 w-[292px] h-[613px] rounded-[44px] border-8 border-ink bg-ink overflow-hidden">
      {/* 390 by 844 pixels, drawn at 276 wide. */}
      <div style={{ '--phone': '844px' } as React.CSSProperties} className="w-[390px] h-[844px] origin-top-left scale-[0.7077] overflow-hidden">
        {children}
      </div>
    </div>
  );
}
