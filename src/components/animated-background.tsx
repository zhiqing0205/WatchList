"use client";

export function AnimatedBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {/* Subtle warm editorial paper wash in light mode */}
      <div
        className="absolute inset-0 opacity-70 dark:opacity-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(212, 154, 58, 0.08), transparent), radial-gradient(ellipse 60% 45% at 100% 100%, rgba(200, 95, 73, 0.05), transparent)",
        }}
      />
      {/* Deep Night Blue subtle vignette in dark mode */}
      <div
        className="absolute inset-0 opacity-0 dark:opacity-100"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 85% 55% at 50% -15%, rgba(35, 107, 112, 0.16), transparent), radial-gradient(ellipse 60% 45% at 0% 100%, rgba(200, 95, 73, 0.08), transparent)",
        }}
      />
    </div>
  );
}
