type GoalPaceInput = {
  totalTarget: number;
  totalProgress: number;
  remainingTarget: number;
  remainingDays: number;
  requiredPerTimeframe: number;
  timeframeProgress: number;
};

type GoalPace = {
  completed: boolean;
  requirement: number;
  remaining: number;
  percentage: number;
};

// The backend sends requiredPerTimeframe = 0 once the goal is reached, so 0 must
// mean "nothing left", never "fall back to the full target".
export function goalTimeframePace(input: GoalPaceInput): GoalPace {
  const completed =
    input.totalProgress >= input.totalTarget || input.remainingTarget <= 0;
  if (completed) {
    return { completed, requirement: 0, remaining: 0, percentage: 100 };
  }

  const requirement =
    input.requiredPerTimeframe > 0
      ? input.requiredPerTimeframe
      : input.remainingDays > 0
        ? input.remainingTarget / input.remainingDays
        : 0;
  const percentage =
    requirement > 0
      ? Math.min((input.timeframeProgress / requirement) * 100, 100)
      : 0;

  return {
    completed,
    requirement,
    remaining: Math.max(0, requirement - input.timeframeProgress),
    percentage
  };
}

/**
 * The days that the owner has for each title, when a goal needs less than one title in its period.
 * Null for all other goals, because the server rounds their amounts up.
 */
export function daysPerTitle({
  requiredPerTimeframe,
  remainingTarget,
  remainingDays
}: Pick<
  GoalPaceInput,
  'requiredPerTimeframe' | 'remainingTarget' | 'remainingDays'
>): number | null {
  if (requiredPerTimeframe <= 0 || requiredPerTimeframe >= 1) return null;
  return Math.floor((remainingDays + 1) / remainingTarget);
}
