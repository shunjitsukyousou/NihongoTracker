import type { CSSProperties } from 'react';
import {
  getConstellationBackground,
  getConstellationColor,
} from './constellationColors';
import type {
  AvatarFrame,
  ProfileAccent,
  IUserCustomization,
  SignatureStat,
} from '../types';

/**
 * Presentation layer for profile cosmetics.
 *
 * The server has the list of values. This module only knows how each value looks.
 * The classes and their SVG assets are in `customization.css`.
 */

const AVATAR_FRAME_CLASSES: Record<Exclude<AvatarFrame, 'none'>, string> = {
  petals: 'avatar-frame avatar-frame--petals',
  starlight: 'avatar-frame avatar-frame--starlight',
  fireflies: 'avatar-frame avatar-frame--fireflies',
  constellations: 'avatar-frame avatar-frame--constellations',
};

export function getAvatarFrameClass(frame?: AvatarFrame | null): string {
  return frame && frame !== 'none' ? (AVATAR_FRAME_CLASSES[frame] ?? '') : '';
}

export function hasAvatarFrame(frame?: AvatarFrame | null): boolean {
  return getAvatarFrameClass(frame) !== '';
}

export function getAvatarFrameStyle(
  frame: AvatarFrame | null | undefined,
  customization?: IUserCustomization | null
): CSSProperties {
  const color = getConstellationColor(customization?.frameColor1);
  if (frame !== 'constellations' || !color) return {};
  return {
    '--frame-constellations-background': getConstellationBackground(color),
  } as CSSProperties;
}

/**
 * Base color of each accent preset. `default` stays on the DaisyUI theme
 * variable.
 */
export const ACCENT_PRESET_COLORS: Record<
  Exclude<ProfileAccent, 'custom'>,
  string
> = {
  default: 'var(--color-primary)',
  sakura: '#e0518e',
  ocean: '#2b83c4',
  forest: '#3f9647',
  retro: '#e08b34',
  mono: '#7c7c7c',
};

/** The accent a profile actually paints with, presets and custom alike. */
export function resolveAccentColor(
  customization?: Pick<
    IUserCustomization,
    'profileAccent' | 'accentColor'
  > | null
): string {
  const accent = customization?.profileAccent ?? 'default';
  if (accent === 'custom') {
    return customization?.accentColor?.trim() || ACCENT_PRESET_COLORS.default;
  }
  return ACCENT_PRESET_COLORS[accent] ?? ACCENT_PRESET_COLORS.default;
}

/**
 * CSS variables that re-tint a profile page.
 *
 * DaisyUI reads `--color-primary` (and friends) from the nearest ancestor that
 * defines them, so overriding the variables on the profile wrapper re-colors
 * every component inside: progress bars, badges, and the heatmap.
 */
export function getProfileAccentStyle(
  customization?: Pick<
    IUserCustomization,
    'profileAccent' | 'accentColor'
  > | null
): CSSProperties {
  const accent = customization?.profileAccent ?? 'default';
  if (accent === 'default') return {};

  const color = resolveAccentColor(customization);

  return {
    '--color-primary': color,
    '--color-primary-content': readableTextColor(color),
    // Focus rings and hover states derive from the same hue so the page reads
    // as one palette instead of an accent pasted onto the theme.
    '--color-accent': color,
    '--color-accent-content': readableTextColor(color),
  } as CSSProperties;
}

/**
 * Black or white, whichever stays legible on `color`. Falls back to white for
 * non-hex values (the theme variable), which sit on their own content color.
 */
function readableTextColor(color: string): string {
  const hex = color.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return '#ffffff';

  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const channel = (value: number) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  const luminance =
    0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

  return luminance > 0.45 ? '#111111' : '#ffffff';
}

/**
 * Heatmap cell colors, darkest last. Index 0 is the "no activity" cell. The
 * rest are the accent at rising strengths, so presets and custom colors share
 * one code path.
 */
export function getHeatmapCellColor(
  customization: Pick<
    IUserCustomization,
    'profileAccent' | 'accentColor'
  > | null | undefined,
  level: number
): string {
  if (level <= 0) return 'var(--color-base-300)';

  const color = resolveAccentColor(customization);
  const strength = [30, 50, 70, 100][Math.min(level, 4) - 1];

  return strength === 100
    ? color
    : `color-mix(in oklab, ${color} ${strength}%, transparent)`;
}

const SIGNATURE_TEXTS: Record<
  Exclude<SignatureStat, 'none'>,
  (value: string) => string
> = {
  hours: (value) => `${value} hours immersed`,
  chars: (value) => `${value} characters read`,
  streak: (value) => `${value}-day streak`,
  level: (value) => `Level ${value}`,
  xp: (value) => `${value} XP`,
  logs: (value) => `${value} logs`,
};

/**
 * Hours, characters and log counts are not on the user document, so the API
 * resolves the equipped stat and hands back a plain number. This only makes the
 * text for it.
 */
export function getSignatureStatText(
  stat: SignatureStat | undefined,
  value: number | undefined | null
): string | null {
  if (!stat || stat === 'none' || value === undefined || value === null) {
    return null;
  }

  return SIGNATURE_TEXTS[stat](
    stat === 'hours' ? value.toFixed(1) : value.toLocaleString()
  );
}
