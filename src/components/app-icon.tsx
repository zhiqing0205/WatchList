export function AppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect width="32" height="32" rx="9" fill="#1B2230" stroke="#2B3444" strokeWidth="1.5" />
      <path d="M12.5 9.5 L23 16 L12.5 22.5Z" fill="#F2C14E" />
      <rect x="7" y="25.5" width="18" height="2" rx="1" fill="#2B3444" />
      <rect x="7" y="25.5" width="11" height="2" rx="1" fill="#F27D62" />
    </svg>
  );
}

export function AdminPulseIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect width="28" height="28" rx="8" fill="#C6FF3D" />
      <polyline
        points="5,15 10,15 12,9 16,19 18,13 23,13"
        fill="none"
        stroke="#0B0F14"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
