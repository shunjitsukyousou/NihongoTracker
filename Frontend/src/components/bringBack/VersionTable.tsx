import type { FieldChange } from '../../utils/fieldChanges';

/** Shows the values of the app beside the values of the backup. */
export default function VersionTable({ changes, language }: { changes: FieldChange[]; language?: string }) {
  if (!changes.length) return <p className="text-sm text-base-content/70">Only small details differ.</p>;
  return (
    <table className="table table-sm table-fixed">
      <thead>
        <tr>
          <th scope="col" className="w-28 sm:w-1/4">
            <span className="sr-only">Field</span>
          </th>
          <th scope="col">Now</th>
          <th scope="col">Backup</th>
        </tr>
      </thead>
      <tbody>
        {changes.map(({ label, now, backup }) => (
          <tr key={label} className="align-top">
            <th scope="row" className="font-normal break-words text-base-content/70">
              {label}
            </th>
            {[now, backup].map((text, index) => (
              <td key={index} lang={language} className="break-words whitespace-pre-line">
                {text}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
