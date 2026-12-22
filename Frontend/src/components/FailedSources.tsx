import { useFailedSources } from '../store/failedSources';

/** Says which sources did not answer `search`, because titles can be missing in its results. */
export default function FailedSources({ search }: { search: string }) {
  const failed = useFailedSources();
  if (!failed.names.length || failed.search !== search.trim()) return null;
  return (
    <p className="px-4 py-2 text-xs text-warning" role="status">
      {`${failed.names.join(', ')} did not answer, so titles can be missing.`}
    </p>
  );
}
