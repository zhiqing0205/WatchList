export function AppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect x="32" y="32" width="448" height="448" rx="96" fill="#203943" />
      <rect
        x="52"
        y="52"
        width="408"
        height="408"
        rx="76"
        fill="none"
        stroke="#D49A3A"
        strokeOpacity="0.45"
        strokeWidth="10"
      />
      <path d="M198 152 L370 256 L198 360Z" fill="#FFFDF7" />
      <rect x="128" y="396" width="256" height="14" rx="7" fill="#FFFDF7" opacity="0.22" />
      <rect x="128" y="396" width="164" height="14" rx="7" fill="#C85F49" />
    </svg>
  );
}
