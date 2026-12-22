import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Gamepad2,
  Headphones,
  Plus,
  Trophy,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import {
  ONBOARDING_STEP_COUNT,
  useNativeOnboardingStore,
} from "./onboardingStore";

const ONBOARDING_TITLE_LABELS = {
  logs: 'Every session counts',
  welcome: 'Welcome to NihongoTracker',
  progress: 'Find your rhythm',
};

const ONBOARDING_DESCRIPTION_LABELS = {
  logs: 'Save what you read, listen to, or play. Your logs earn XP and help you stay consistent.',
  welcome: 'Turn the stories you enjoy into a language learning habit.',
  progress: 'Choose a small goal and make immersion part of your day.',
};

const PROGRESS_TITLE_LABELS = {
  goals: 'Goals that fit you',
};

const PROGRESS_DESCRIPTION_LABELS = {
  goals: 'Set daily, weekly, or deadline-based goals.',
};

const SCREENS = ["welcome", "logs", "progress"] as const;

export default function NativeOnboarding({ account }: { account: string }) {
  const navigate = useNavigate();
  const step = useNativeOnboardingStore((store) => store.steps[account] ?? 0);
  const setStep = useNativeOnboardingStore((store) => store.setStep);
  const finish = useNativeOnboardingStore((store) => store.finish);
  const content = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const screen = SCREENS[step] ?? "welcome";
  const last = step === ONBOARDING_STEP_COUNT - 1;
  const complete = useCallback(() => {
    finish(account);
    navigate("/", { replace: true });
  }, [account, finish, navigate]);

  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault();
      if (step > 0) setStep(account, step - 1);
      else complete();
    };
    window.addEventListener("nihongo:native-back", back);
    return () => window.removeEventListener("nihongo:native-back", back);
  }, [account, step, setStep, complete]);

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  return (
    <div className="native-shell native-onboarding bg-base-200 text-base-content">
      <header className="native-header shrink-0 bg-base-100">
        <div className="flex min-h-14 items-center gap-2 px-3">
          {step > 0 && (
            <Button
              appearance="ghost"
              size="sm"
              shape="square"
              aria-label="Back"
              onClick={() => setStep(account, step - 1)}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
          <span className="min-w-0 flex-1 truncate font-semibold">
            NihongoTracker
          </span>
          <Button appearance="ghost" size="sm" onClick={complete}>
            Skip
          </Button>
        </div>
      </header>

      <main
        ref={content}
        className="native-content min-h-0 flex-1 overflow-y-auto"
        aria-labelledby="native-onboarding-title"
      >
        <section
          className={
            last
              ? "mx-auto flex w-full max-w-md flex-col gap-4 px-5 py-4"
              : "mx-auto flex w-full max-w-md flex-col gap-5 px-5 py-6"
          }
        >
          <div className="space-y-2">
            <p className="text-xs font-medium text-base-content/70">
              {`${step + 1} of ${ONBOARDING_STEP_COUNT}`}
            </p>
            <progress
              className="progress progress-primary h-1 w-full"
              value={step + 1}
              max={ONBOARDING_STEP_COUNT}
              aria-label={`${step + 1} of ${ONBOARDING_STEP_COUNT}`}
            />
          </div>

          <div
            className="space-y-3 text-center"
          >
            {screen === "welcome" ? (
              <img
                src="/favicon.png"
                alt=""
                className="mx-auto h-20 w-20 rounded-box"
              />
            ) : (
              <div
                className="mx-auto grid h-20 w-20 place-items-center rounded-box bg-primary/10 text-primary"
                aria-hidden="true"
              >
                {screen === "logs" && <Plus className="h-10 w-10" />}
                {screen === "progress" && <Trophy className="h-10 w-10" />}
              </div>
            )}
            <h1
              id="native-onboarding-title"
              ref={heading}
              tabIndex={-1}
              className="text-2xl font-bold outline-none"
            >
              {ONBOARDING_TITLE_LABELS[screen]}
            </h1>
            <p className="text-base-content/70">
              {ONBOARDING_DESCRIPTION_LABELS[screen]}
            </p>
          </div>

          {screen === "welcome" && (
            <div className="surface space-y-4 p-5">
              <div
                className="flex justify-center gap-4 text-primary"
                aria-hidden="true"
              >
                <BookOpen className="h-8 w-8" />
                <Headphones className="h-8 w-8" />
                <Gamepad2 className="h-8 w-8" />
              </div>
              <p className="text-center font-medium">
                Anime, novels, manga, games, and more
              </p>
              <p className="text-center text-sm text-base-content/70">
                Log your immersion, see your progress, and grow at your own pace.
              </p>
            </div>
          )}

          {screen === "logs" && (
            <>
              <div className="surface space-y-4 p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-base-content/70">
                  An example log
                </p>
                <div className="flex items-center gap-3">
                  <Headphones
                    className="h-8 w-8 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      An episode of anime
                    </p>
                    <p className="text-sm text-base-content/70">
                      25 minutes of immersion
                    </p>
                  </div>
                  <span className="badge badge-primary shrink-0">+ XP</span>
                </div>
              </div>
              <p className="text-center text-sm text-base-content/70">
                Use Create log on Home. Add time, episodes, pages, or characters depending on the media.
              </p>
            </>
          )}

          {screen === "progress" && (
            <div className="space-y-3">
              {(
                [
                  { id: "goals", icon: CalendarCheck },
                ] as const
              ).map(({ id, icon: Icon }) => (
                <div key={id} className="surface flex items-start gap-3 p-4">
                  <Icon
                    className="h-6 w-6 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {PROGRESS_TITLE_LABELS[id]}
                    </p>
                    <p className="text-sm text-base-content/70">
                      {PROGRESS_DESCRIPTION_LABELS[id]}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

        </section>
      </main>

      <footer className="native-onboarding-actions shrink-0 bg-base-100">
        <div className="mx-auto max-w-md space-y-2">
          {last ? (
            <Button variant="primary" block onClick={complete}>
              Get started
            </Button>
          ) : (
            <Button
              variant="primary"
              block
              onClick={() => setStep(account, step + 1)}
            >
              Next
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
