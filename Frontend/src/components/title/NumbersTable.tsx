import type { ReactNode } from 'react';
import { numberRows, type TitleNumbers } from '../../utils/titleNumbers';

interface NumbersTableProps {
  label: string;
  columns: { id: string; head: ReactNode; numbers: TitleNumbers }[];
  /** Rows above the ones of the numbers. */
  children?: ReactNode;
}

/** A column for each title or pass. The names of the rows stay in view when the columns scroll. */
export default function NumbersTable({ label, columns, children }: NumbersTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="table table-sm w-auto min-w-full" aria-label={label}>
        <thead>
          <tr>
            <td className="sticky left-0 z-1 bg-base-100" />
            {columns.map(({ id, head }) => (
              <th key={id} scope="col" className="min-w-28 align-bottom whitespace-normal text-base-content">{head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
          {numberRows(columns.map(({ numbers }) => numbers)).map(({ label: name, values }) => (
            <NumbersRow key={name} name={name} values={values.map((value, index) => ({ id: columns[index].id, value }))} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NumbersRow({ name, values }: { name: string; values: { id: string; value: ReactNode }[] }) {
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-1 max-w-28 bg-base-100 font-normal text-base-content/70 sm:max-w-none">{name}</th>
      {values.map(({ id, value }) => (
        <td key={id} className="font-medium tabular-nums">{value}</td>
      ))}
    </tr>
  );
}
