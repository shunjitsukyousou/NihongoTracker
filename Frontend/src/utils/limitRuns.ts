/** Runs at most `limit` calls of a function at the same time. The others wait in order. */
export function limitRuns<A extends unknown[], R>(
  limit: number,
  run: (...args: A) => Promise<R>
): (...args: A) => Promise<R> {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async (...args) => {
    // A call that ends gives its place to the next one, so `running` does not change.
    if (running >= limit) await new Promise<void>((start) => waiting.push(start));
    else running += 1;
    try {
      return await run(...args);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}
