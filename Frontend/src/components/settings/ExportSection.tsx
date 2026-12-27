import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'react-toastify';
import { exportStemFn } from '../../api/stemApi';
import { exportLogsCSVFn, exportTitlesCSVFn } from '../../api/trackerApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { downloadFile } from '../../utils/downloadFile';
import Spinner from '../ui/Spinner';

/** The CSV files of the languages and of STEM. */
export default function ExportSection({ username = 'data' }: { username?: string }) {
  const files = [
    { label: 'Language logs', name: `nihongotracker-export-${username}`, load: exportLogsCSVFn },
    { label: 'Titles', name: `titles-${username}`, load: exportTitlesCSVFn },
    { label: 'STEM logs', name: `stem-logs-${username}`, load: () => exportStemFn('logs') },
    { label: 'STEM exercises', name: `stem-exercises-${username}`, load: () => exportStemFn('tries') },
    { label: 'STEM resources', name: `stem-resources-${username}`, load: () => exportStemFn('resources') },
  ];
  const save = useMutation({
    mutationFn: async ({ name, load }: (typeof files)[number]) => {
      downloadFile(await load(), `${name}-${new Date().toISOString().split('T')[0]}.csv`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <section aria-label="Export as CSV">
      <h3 className="font-semibold mb-3 text-base-content flex items-center gap-2">
        <Download className="h-4 w-4 text-success" />
        Export as CSV
      </h3>
      <div className="grid gap-2 sm:grid-cols-3">
        {files.map((file) => (
          <button
            key={file.label}
            type="button"
            className="btn btn-success btn-outline w-full"
            disabled={save.isPending}
            onClick={() => save.mutate(file)}
          >
            {save.isPending && save.variables.label === file.label && <Spinner size="sm" />}
            {file.label}
          </button>
        ))}
      </div>
    </section>
  );
}
