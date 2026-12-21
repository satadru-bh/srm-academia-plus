export const LUXURY_EASE = [0.22, 1, 0.36, 1] as const;
export const EXIT_EASE = [0.32, 0, 0.67, 0] as const;

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.7,
};

export const SMOOTH_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.85,
};

export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 26,
};

/** Max number of sibling cards to stagger so long directories stay snappy */
export const MAX_STAGGER_ITEMS = 10;
