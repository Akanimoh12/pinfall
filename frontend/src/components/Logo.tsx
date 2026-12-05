export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="7" fill="none" stroke="#E39A5B" strokeWidth="2" />
      <path d="M7 17h14" stroke="#E39A5B" strokeWidth="2" strokeDasharray="3 2" />
      <path d="M14 6v16" stroke="#F3E6D8" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
