/**
 * Long work cut into slices: whoever has an animal on the screen lets a frame pass at every `yield`.
 * What it returns does not depend on the pauses.
 */
export type Slices<T> = Generator<void, T, void>;

/** Vertices of a mesh worked out between two pauses: a few milliseconds. */
export const SLICE = 3000;

/** The same work in one go, for whoever has nothing to show meanwhile. */
export function whole<T>(work: Slices<T>): T {
  let slice = work.next();
  while (!slice.done) slice = work.next();
  return slice.value;
}

/** Time spent at work, without the pauses. */
export function stopwatch() {
  let from = performance.now(), spent = 0;
  function* pause(): Slices<void> {
    spent += performance.now() - from;
    yield;
    from = performance.now();
  }
  return {
    pause,
    /** Work that makes its own pauses. */
    *over<T>(work: Slices<T>): Slices<T> {
      let slice = work.next();
      while (!slice.done) { yield* pause(); slice = work.next(); }
      return slice.value;
    },
    read: () => spent + performance.now() - from,
  };
}
