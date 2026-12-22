import { lazy, Suspense } from 'react';

/** The paths are about 160 KB, so they load only when an icon shows. */
const GlyphPath = lazy(async () => {
  const { default: icons } = await import('../../assets/achievement-icons.json');
  const paths: Record<string, string> = icons;
  return {
    default: ({ slug }: { slug: string }) => (
      <path fill="currentColor" d={paths[slug] ?? paths.trophy} />
    ),
  };
});

/**
 * An icon of an achievement. A slug without an icon shows a trophy.
 * The icons come from https://game-icons.net (CC BY 3.0).
 */
export default function AchievementGlyph({
  slug,
  pixels,
  color = 'currentColor',
}: {
  slug: string;
  pixels: number;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={pixels}
      height={pixels}
      style={{ color, display: 'block' }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <GlyphPath slug={slug} />
      </Suspense>
    </svg>
  );
}
