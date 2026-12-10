export type Confetti = ((options: Record<string, unknown>) => unknown) & { reset: () => void };

export interface CelebrationBurst {
  delay: number;
  fire: (confetti: Confetti) => void;
}

interface CelebrationOptions {
  load: () => Promise<Confetti>;
  /** Claims the celebration a real sign-in is owed. True once per sign-in, false otherwise. */
  take: () => boolean;
  bursts: readonly CelebrationBurst[];
}

/**
 * Runs the champion confetti and returns its cancel. The confetti canvas hangs off
 * document.body, outside React, so an unmount has to stop it by hand: a saved session the
 * idle guard signs out mounts the podium for a moment, and the bursts used to land on the
 * sign-in page.
 */
export const celebrate = ({ load, take, bursts }: CelebrationOptions): (() => void) => {
  let cancelled = false;
  let started: Confetti | undefined;
  const timers: ReturnType<typeof setTimeout>[] = [];
  load().then((confetti) => {
    // Claimed only here, after the load: a mount that is cancelled first leaves the
    // celebration owed to the next one.
    if (cancelled || !take()) return;
    started = confetti;
    for (const burst of bursts) {
      timers.push(setTimeout(() => burst.fire(confetti), burst.delay));
    }
  }).catch(() => { /* confetti is a nicety, not a requirement */ });
  return () => {
    cancelled = true;
    timers.forEach((t) => clearTimeout(t));
    started?.reset();
  };
};

/**
 * A `take` for a celebration owed once per browser tab: true the first time it is asked for
 * `key`. With storage unavailable it celebrates anyway.
 */
export const takeOncePerTab = (key: string): boolean => {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, '1');
  } catch { /* storage unavailable: celebrate anyway */ }
  return true;
};
