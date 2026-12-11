"use client";

export function AnimatedBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {/* Subtle petrol-blue & amber atmospheric wash matching Danmaku Video Platform */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 75% 45% at 20% -5%, rgba(242, 193, 78, 0.07), transparent 65%), radial-gradient(ellipse 65% 50% at 85% 0%, rgba(27, 46, 68, 0.38), transparent 70%), radial-gradient(ellipse 50% 40% at 50% 100%, rgba(242, 125, 98, 0.04), transparent 60%)",
        }}
      />
    </div>
  );
}
