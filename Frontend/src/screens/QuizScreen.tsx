import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Hash, RotateCw } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getQuizSkillsFn, quizKeys, type QuizDeck } from '../api/quizApi';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import Button from '../components/ui/Button';
import { BTN } from '../components/ui/buttons';
import { useQuizChannels, useQuizDecks, type QuizChannel } from '../quiz/channels';
import { buildDeckIndex, namesFor } from '../quiz/deckTree';
import MockExam from '../quiz/components/MockExam';
import QuizChat from '../quiz/components/QuizChat';
import QuizDeckModal from '../quiz/components/QuizDeckModal';
import QuizDecks from '../quiz/components/QuizDecks';
import QuizStats from '../quiz/components/QuizStats';
import { QuizMistakes, QuizReports } from '../quiz/components/QuizResults';
import { MISTAKES, type QuizOrigin, type StartCommand } from '../quiz/commands';
import LessonModal from '../quiz/components/LessonModal';
import ProblemModal from '../quiz/components/ProblemModal';
import { ProblemContext, type AskProblem } from '../quiz/problemContext';
import { LessonContext } from '../quiz/lessonContext';
import { lessonsOf } from '../quiz/lessons';
import { generatedDecks } from '../quiz/generators';
import { examOf } from '../quiz/mockPaper';
import { useQuizChat } from '../quiz/useQuizChat';
import { useQuizReviews } from '../quiz/useQuizReviews';
import { plural } from '../utils/plural';
import { KEEP_SCROLL } from '../utils/keepScroll';

const TABS = [
  ['chat', 'Chat'],
  ['quizzes', 'Quizzes'],
  ['reports', 'Reports'],
  ['mistakes', 'Mistakes'],
  ['mock', 'Mock exam'],
  ['stats', 'Stats'],
] as const;
type Tab = (typeof TABS)[number][0];

/** Only some subjects have an exam. */
const tabsOf = (channel: string) => TABS.filter(([id]) => id !== 'mock' || examOf(channel));

const NO_DECKS: QuizDeck[] = [];

/** The questions of a quiz that starts from the page of a skill. */
const SKILL_QUESTIONS = 10;

/** The place between the header and the bar of a narrow screen. Its parts scroll, and the page does not. */
const PLACE = 'flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] min-h-96 flex-col pt-20 md:h-dvh md:flex-row';

export default function QuizScreen() {
  const [params, setParams] = useSearchParams();
  const decksQuery = useQuizDecks();
  const { languages, stem, isPending } = useQuizChannels(decksQuery.data ?? NO_DECKS);

  if (decksQuery.isPending || isPending) return <PageLoader />;
  if (decksQuery.isError) {
    return (
      <div className="pt-28">
        <QueryError error={decksQuery.error} onRetry={() => void decksQuery.refetch()} />
      </div>
    );
  }

  const channel = [...languages, ...stem].find(({ id }) => id === params.get('channel')) ?? languages[0];
  const tab = tabsOf(channel.id).find(([id]) => id === params.get('tab'))?.[0] ?? 'chat';
  const open = (id: string, next: Tab) => setParams({ channel: id, ...(next === 'chat' ? {} : { tab: next }) }, KEEP_SCROLL);

  return (
    <div className={PLACE}>
      <h1 className="sr-only">Quiz</h1>
      <nav
        aria-label="Channels"
        className="flex shrink-0 gap-1 overflow-x-auto bg-base-300 p-2 md:w-52 md:flex-col md:overflow-x-hidden md:overflow-y-auto"
      >
        <ChannelGroup title="Languages" channels={languages} selected={channel.id} onSelect={(id) => open(id, tab)} />
        <ChannelGroup title="STEM" channels={stem} selected={channel.id} onSelect={(id) => open(id, tab)} />
      </nav>
      <ChannelView
        key={channel.id}
        channel={channel}
        allDecks={decksQuery.data}
        tab={tab}
        skill={params.get('skill')}
        isHardcore={params.has('hardcore')}
        wantsNew={params.has('new')}
        onOpen={(next) => open(channel.id, next)}
      />
    </div>
  );
}

interface ChannelGroupProps {
  title: string;
  channels: QuizChannel[];
  selected: string;
  onSelect: (id: string) => void;
}

function ChannelGroup({ title, channels, selected, onSelect }: ChannelGroupProps) {
  const { due } = useQuizReviews();
  if (!channels.length) return null;
  const waiting = (id: string) => due.filter(({ channel }) => channel === id).length;
  return (
    <>
      <h2 className="hidden px-2 pt-3 pb-1 text-xs text-base-content/70 md:block">{title}</h2>
      {channels.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-current={id === selected || undefined}
          className={
            id === selected
              ? 'flex shrink-0 cursor-pointer items-center gap-1 rounded-field bg-base-content/10 px-2 py-1.5 text-left whitespace-nowrap'
              : 'flex shrink-0 cursor-pointer items-center gap-1 rounded-field px-2 py-1.5 text-left whitespace-nowrap text-base-content/70 hover:bg-base-content/5'
          }
          onClick={() => onSelect(id)}
        >
          <Hash className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{name}</span>
          {waiting(id) > 0 && (
            <span className="badge badge-primary badge-xs ml-auto tabular-nums" title={`${waiting(id)} to review`}>
              {waiting(id)}
            </span>
          )}
        </button>
      ))}
    </>
  );
}

/** The lessons on the screen. With a command, its quiz starts after them. */
interface OpenLesson {
  ids: string[];
  deckIds: string[];
  command?: StartCommand;
}

interface ChannelViewProps {
  channel: QuizChannel;
  /** The quizzes of all channels. */
  allDecks: QuizDeck[];
  tab: Tab;
  /** The STEM skill whose quizzes must start. */
  skill: string | null;
  /** The quizzes of the skill start in hardcore. */
  isHardcore: boolean;
  /** The next new quizzes for the exam must start. */
  wantsNew: boolean;
  onOpen: (tab: Tab) => void;
}

function ChannelView({ channel, allDecks, tab, skill, isHardcore, wantsNew, onOpen }: ChannelViewProps) {
  const decks = useMemo(() => allDecks.filter((deck) => deck.channel === channel.id), [allDecks, channel.id]);
  const index = useMemo(() => buildDeckIndex([...decks, ...generatedDecks(channel.id, decks)]), [channel.id, decks]);
  /** A quiz of the owner cannot go inside one of the app. */
  const ownIndex = useMemo(() => buildDeckIndex(decks), [decks]);
  /** The ID of the quiz in the form, "new", or null without a form. */
  const [editing, setEditing] = useState<string | null>(null);
  /** The quiz that holds the new one. */
  const [parentId, setParentId] = useState<string>();
  const edit = (id: string, parent?: string) => {
    setEditing(id);
    setParentId(parent);
  };
  const [lesson, setLesson] = useState<OpenLesson | null>(null);
  /** What saves the text of the open form for a wrong question. */
  const [saveProblem, setSaveProblem] = useState<((text: string) => void) | null>(null);
  // A function in a state needs a function around it.
  const askProblem: AskProblem = useCallback((save) => setSaveProblem(() => save), []);
  const chat = useQuizChat({
    channel,
    index,
    isOpen: tab === 'chat' && editing === null && lesson === null && saveProblem === null,
    onOpen,
    onLesson: (ids, deckIds, command) => setLesson({ ids, deckIds, command }),
  });
  const lessons = useMemo(
    () => ({
      has: (deckIds: string[]) => lessonsOf(index, deckIds).length > 0,
      open: (deckIds: string[]) => setLesson({ ids: lessonsOf(index, deckIds), deckIds }),
      openOne: (id: string, deckId: string) => setLesson({ ids: [id], deckIds: [deckId] }),
    }),
    [index],
  );
  const startAfterLesson = (command: StartCommand) => {
    setLesson(null);
    chat.start(command);
  };
  const send = (message: string, origin?: QuizOrigin) => {
    onOpen('chat');
    chat.send(message, origin);
  };
  const start = (name: string) => send(`!quiz ${name}`);
  const waiting = useQuizReviews().due.filter((review) => review.channel === channel.id).length;

  const { data: skills } = useQuery({ queryKey: quizKeys.skills, queryFn: getQuizSkillsFn, enabled: skill !== null });
  const origin = (useLocation().state as { origin?: QuizOrigin } | null)?.origin;
  const startSkill = (wanted: string, skillOf: Record<string, string>) => {
    const names = namesFor(index, new Set(Object.keys(skillOf).filter((id) => skillOf[id] === wanted)));
    // This also takes the skill out of the address, so a reload does not start the quiz again.
    if (names.length) send(`!quiz ${names.join('+')} ${SKILL_QUESTIONS}${isHardcore ? ' hardcore' : ''}`, origin);
    else onOpen('chat');
  };
  const latest = useRef({ startSkill, startNew: () => send('!new') });
  useEffect(() => {
    latest.current = { startSkill, startNew: () => send('!new') };
  });
  useEffect(() => {
    if (wantsNew) latest.current.startNew();
  }, [wantsNew]);
  useEffect(() => {
    if (skill && skills) latest.current.startSkill(skill, skills);
  }, [skill, skills]);

  return (
    <LessonContext value={lessons}>
      <ProblemContext value={askProblem}>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-base-100">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-base-content/10 px-4 py-2">
            <p className="hidden items-center gap-1 font-semibold md:flex">
              <Hash className="h-4 w-4" aria-hidden="true" />
              {channel.name}
            </p>
            <div className="join max-w-full overflow-x-auto" role="group" aria-label="Part of the channel">
              {tabsOf(channel.id).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === tab}
                  className={id === tab ? BTN.segmentActive : BTN.segment}
                  onClick={() => onOpen(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {waiting > 0 && !chat.run && (
              <Button size="sm" variant="primary" className="ml-auto" onClick={() => send('!review')}>
                <RotateCw className="h-4 w-4" />
                Review {waiting} {plural(waiting, 'quiz', 'quizzes')}
              </Button>
            )}
          </div>
          {tab === 'chat' && (
            <QuizChat
              channel={channel}
              index={index}
              chat={chat}
              onAddDeck={() => edit('new')}
              onOpenReports={() => onOpen('reports')}
              onOpenStats={() => onOpen('stats')}
            />
          )}
          {tab === 'quizzes' && (
            <QuizDecks
              index={index}
              onStart={start}
              onEdit={(deck) => edit(deck?._id ?? 'new')}
              onAddInside={(deck) => edit('new', deck._id)}
            />
          )}
          {tab === 'reports' && <QuizReports channel={channel} index={index} />}
          {tab === 'mistakes' && <QuizMistakes channel={channel} onStart={() => start(MISTAKES)} />}
          {tab === 'mock' && <MockExam channel={channel} index={index} onPractice={start} />}
          {tab === 'stats' && <QuizStats channel={channel} index={index} onStart={start} />}
          {editing && (
            <QuizDeckModal
              channel={channel}
              deckId={editing === 'new' ? undefined : editing}
              parentId={parentId}
              index={ownIndex}
              onClose={() => setEditing(null)}
            />
          )}
          {saveProblem && (
            <ProblemModal
              onClose={() => setSaveProblem(null)}
              onSave={(text) => {
                setSaveProblem(null);
                saveProblem(text);
              }}
            />
          )}
          {lesson && (
            <LessonModal
              channel={channel}
              ids={lesson.ids}
              quizId={index.byId.get(lesson.deckIds[0])?.generators[0]}
              onClose={() => setLesson(null)}
              onStart={lesson.command && (() => startAfterLesson(lesson.command!))}
            />
          )}
        </div>
      </ProblemContext>
    </LessonContext>
  );
}
