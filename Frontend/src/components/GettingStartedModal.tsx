import { useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  FileUp,
  Scale,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from './ui/Button';
import Modal from './ui/Modal';

interface GettingStartedModalProps {
  open: boolean;
  onClose: () => void;
}

export default function GettingStartedModal({
  open,
  onClose,
}: GettingStartedModalProps) {
  const [step, setStep] = useState(0);
  const stepCount = 3;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          <BookOpenCheck className="size-5 text-primary" />
          Welcome to NihongoTracker
        </span>
      }
      actions={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {step > 0 && (
              <Button appearance="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            )}
            {step < stepCount - 1 ? (
              <Button variant="primary" onClick={() => setStep(step + 1)}>
                Next
              </Button>
            ) : (
              <Link className="btn btn-primary" to="/log" onClick={onClose}>
                Start logging
              </Link>
            )}
          </div>
        </div>
      }
    >
      <p className="mb-4 text-sm leading-relaxed text-base-content/70 sm:text-base">
        A few quick tips to help you get started and keep the rankings fair.
      </p>

      <div className="mb-4 flex items-center justify-between gap-4">
        <span className="text-sm text-base-content/70">
          {`Step ${step + 1} of ${stepCount}`}
        </span>
        <progress
          className="progress progress-primary w-32"
          value={step + 1}
          max={stepCount}
          aria-label={`Step ${step + 1} of ${stepCount}`}
        />
      </div>

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <section className="card surface-muted">
            <div className="card-body gap-3 p-4">
              <BookOpenCheck className="size-6 text-primary" />
              <h3 className="card-title text-base">
                How to log
              </h3>
              <p className="text-sm leading-relaxed text-base-content/70">
                Open Create Log, choose what you read, watched, played, or listened to, fill in the details, then save.
              </p>
            </div>
          </section>
          <section className="card surface-muted">
            <div className="card-body gap-3 p-4">
              <CalendarClock className="size-6 text-secondary" />
              <h3 className="card-title text-base">
                Log close to the session
              </h3>
              <p className="text-sm leading-relaxed text-base-content/70">
                Log while you immerse or as soon as you can afterward. The date defaults to today, so timely logs are the most accurate.
              </p>
            </div>
          </section>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-3">
          <section className="card surface-muted">
            <div className="card-body gap-3 p-4">
              <FileUp className="size-6 text-info" />
              <h3 className="card-title text-base">
                Bring your old logs, if you want
              </h3>
              <p className="text-sm leading-relaxed text-base-content/70">
                Already have logs in another tracker? You can import them from Settings. Or skip this and start fresh today.
              </p>
              <Link
                className="link link-primary text-sm font-medium"
                to="/settings?tab=advanced"
                onClick={onClose}
              >
                Go to import settings
              </Link>
            </div>
          </section>
        </div>
      )}

      {step === 2 && (
        <>
          <section className="card surface-muted">
            <div className="card-body gap-3 p-4">
              <Scale className="size-6 text-secondary" />
              <h3 className="card-title text-base">
                Keep dates honest
              </h3>
              <p className="text-sm leading-relaxed text-base-content/70">
                When adding very old logs, if you do not know the date, open Advanced Options and choose Unknown date instead of guessing. This keeps date-based rankings fair.
              </p>
            </div>
          </section>
        </>
      )}
    </Modal>
  );
}
