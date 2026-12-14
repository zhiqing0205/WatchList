export function AppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 -1 35 34"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path fill="currentColor" d="M5 3.2C2.9 2 1 3.4 1.5 5.8l2.1 9.9-2.1 10.5C1 28.6 2.9 30 5 28.8l20-11a2 2 0 0 0 0-3.6L5 3.2Z"/>
      <path d="m17 4 12.1 7a5.8 5.8 0 0 1 0 10L17 28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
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
