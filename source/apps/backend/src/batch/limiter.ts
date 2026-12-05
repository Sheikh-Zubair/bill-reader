/** Runs at most `n` tasks at a time. */
export function createLimiter(n: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => {
    if (active >= n || !queue.length) return;
    active++;
    queue.shift()!();
  };
  return <T>(task: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolvePromise, reject) => {
      queue.push(() =>
        task()
          .then(resolvePromise, reject)
          .finally(() => {
            active--;
            next();
          }),
      );
      next();
    });
}
