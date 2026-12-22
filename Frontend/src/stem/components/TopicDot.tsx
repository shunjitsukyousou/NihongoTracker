/** The color of a topic. The name beside it says the same, so screen readers skip the dot. */
export default function TopicDot({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden="true"
      className={color ? 'h-2.5 w-2.5 shrink-0 rounded-full' : 'h-2.5 w-2.5 shrink-0 rounded-full bg-base-300'}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}
