"use client";

export function AnimatedBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0D111A]" aria-hidden="true">
      {/* Multi-layered petrol-navy, warm amber, and subtle coral atmospheric theater wash */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 85% 55% at 15% -10%, rgba(36, 62, 92, 0.55), transparent 65%), radial-gradient(ellipse 65% 45% at 88% 5%, rgba(242, 193, 78, 0.10), transparent 60%), radial-gradient(ellipse 60% 50% at 50% 105%, rgba(242, 125, 98, 0.08), transparent 65%)",
        }}
      />
      {/* Subtle top-to-bottom vignette for crisp foreground contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(13, 17, 26, 0.15) 0%, rgba(11, 13, 18, 0.65) 55%, rgba(11, 13, 18, 0.92) 100%)",
        }}
      />
    </div>
  );
}
