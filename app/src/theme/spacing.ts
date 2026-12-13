/** 4-pt spacing scale. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 36,
  pill: 999,
} as const;

export const sizes = {
  /** The smallest height of something to tap, e.g. a text field. */
  touchTarget: 44,
} as const;

/** Angle of the slanted edge on position badges and team stripes. */
export const SLANT = "-12deg";
