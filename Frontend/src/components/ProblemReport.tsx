import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bug, Copy } from 'lucide-react';
import { toast } from 'react-toastify';
import { getProblemReportFn } from '../api/problemsApi';
import Button from './ui/Button';
import Modal from './ui/Modal';
import QueryError from './ui/QueryError';
import { PageLoader } from './ui/Spinner';

/** The text of a report. The page of a phone has no clipboard, so the text there is only to select. */
export function ReportText({ text }: { text: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const canCopy = Boolean(navigator.clipboard);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setIsCopied(true),
      () => toast.error('Could not copy. Select the text instead.')
    );
  return (
    <div className="space-y-3 text-left">
      <textarea
        readOnly
        rows={12}
        value={text}
        aria-label="Problem report"
        className="textarea w-full font-mono text-xs focus:textarea-primary"
        onFocus={(event) => event.target.select()}
      />
      {canCopy ? (
        <Button variant="primary" onClick={() => void copy()}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          {isCopied ? 'Copied' : 'Copy the report'}
        </Button>
      ) : (
        <p className="text-sm text-base-content/70">Select the text to copy it.</p>
      )}
    </div>
  );
}

/** A button that shows the last problems of the app before the owner copies them. */
export default function ProblemReport() {
  const [isOpen, setIsOpen] = useState(false);
  const report = useQuery({
    queryKey: ['problemReport'],
    queryFn: getProblemReportFn,
    enabled: isOpen,
    refetchOnMount: 'always',
    gcTime: 0,
    meta: { silentError: true },
  });
  return (
    <>
      <Button size="sm" appearance="outline" onClick={() => setIsOpen(true)}>
        <Bug className="h-4 w-4" aria-hidden="true" />
        Problem report
      </Button>
      <Modal open={isOpen} onClose={() => setIsOpen(false)} title="Problem report" size="lg">
        {report.isError ? (
          <QueryError error={report.error} onRetry={() => void report.refetch()} retrying={report.isFetching} />
        ) : report.data !== undefined && !report.isFetching ? (
          <ReportText text={report.data} />
        ) : (
          isOpen && <PageLoader />
        )}
      </Modal>
    </>
  );
}
