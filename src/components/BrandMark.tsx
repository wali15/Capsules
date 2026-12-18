export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="6"
        width="24"
        height="16"
        rx="8"
        stroke="#0f766e"
        strokeWidth="2.2"
      />
      <line x1="14" y1="6" x2="14" y2="22" stroke="#0f766e" strokeWidth="1.8" />
      <circle cx="9" cy="14" r="2.2" fill="#0f766e" />
      <circle cx="19" cy="14" r="2.2" fill="#0f172a" />
    </svg>
  );
}
