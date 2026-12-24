/**
 * Creatures differ by numbers, not by shaders: colours, pattern, stroke, the ground under the feet, all in one place
 * for whoever is on the stage. Building a creature writes them. So one that is built while another is on the screen
 * is given its dress for the length of a slice, and the other has its own back before it is drawn again.
 *
 * What a build writes has to hang here, or the animal on the screen changes colour when the next one is
 * begun: `node tools/understudy.mjs` finds what is missing.
 */
interface Shelf<T = unknown> { keep(): T; wear(kept: T): void }
type Worn = { numbers: Float64Array; rest: unknown[] };
interface Values { toArray(to: ArrayLike<number>, at: number): unknown; fromArray(from: ArrayLike<number>, at: number): unknown }
type Uniform = { value: number | Values };

const uniforms: Uniform[] = [], rows: Values[] = [], shelves: Shelf[] = [];

const isUniform = (v: unknown): v is Uniform => !!(v as { isUniformNode?: boolean } | undefined)?.isUniformNode;

/** Hangs up uniforms (one, or a record of them), rows of a uniform array, or a plain record of settings. */
export function shared<T extends object>(state: T): T {
  if (isUniform(state)) uniforms.push(state);
  else if (Array.isArray(state)) for (const v of state) isUniform(v) ? uniforms.push(v) : rows.push(v);
  else {
    const all = Object.values(state);
    if (all.some(isUniform)) uniforms.push(...all.filter((v) => isUniform(v) && !(v as { isBufferNode?: boolean }).isBufferNode) as Uniform[]);
    else sharedBy({
      keep: () => ({ ...state }),
      wear(kept) {
        for (const key of Object.keys(state)) if (!(key in kept)) delete (state as Record<string, unknown>)[key];
        Object.assign(state, kept);
      },
    });
  }
  return state;
}

/** The same for what a module holds in variables of its own. */
export function sharedBy<T>(shelf: Shelf<T>) { shelves.push(shelf as Shelf); }

/** What is worn now. `into`: an old one that nobody needs any more. */
export function undress(into?: Worn): Worn {
  const most = 4 * (uniforms.length + rows.length), numbers = into?.numbers.length === most ? into.numbers : new Float64Array(most);
  let at = 0;
  for (const { value } of uniforms) {
    if (typeof value === 'number') numbers[at] = value;
    else value.toArray(numbers, at);
    at += 4;
  }
  for (const row of rows) { row.toArray(numbers, at); at += 4; }
  return { numbers, rest: shelves.map((s) => s.keep()) };
}

export function dress({ numbers, rest }: Worn) {
  let at = 0;
  for (const u of uniforms) {
    // Hung up after this was taken off.
    if (at >= numbers.length) return;
    if (typeof u.value === 'number') u.value = numbers[at];
    else u.value.fromArray(numbers, at);
    at += 4;
  }
  for (const row of rows) { row.fromArray(numbers, at); at += 4; }
  rest.forEach((kept, i) => shelves[i].wear(kept));
}

export type { Worn };
