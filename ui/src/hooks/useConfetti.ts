import confetti from "canvas-confetti";

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function useConfetti() {
  const fireConfetti = () => {
    if (reducedMotion()) return;
    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

    function randomInRange(min: number, max: number) {
      return Math.random() * (max - min) + min;
    }

    const interval: ReturnType<typeof setInterval> = setInterval(function () {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        return clearInterval(interval);
      }

      const particleCount = 50 * (timeLeft / duration);

      // Gold and lime confetti to match the theme
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
        colors: ["#FFE97F", "#1aff5c", "#FFD700", "#32CD32"],
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
        colors: ["#FFE97F", "#1aff5c", "#FFD700", "#32CD32"],
      });
    }, 250);
  };

  const fireSuccessConfetti = () => {
    if (reducedMotion()) return;
    // Single burst from center for success
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#FFE97F", "#1aff5c", "#FFD700", "#32CD32"],
    });
  };

  return { fireConfetti, fireSuccessConfetti };
}
