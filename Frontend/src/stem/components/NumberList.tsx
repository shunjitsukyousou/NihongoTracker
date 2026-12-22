/** The main numbers of a resource or a topic. */
export default function NumberList({ numbers }: { numbers: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 border-t border-base-300 pt-4 sm:grid-cols-4">
      {numbers.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-xs text-base-content/70">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
