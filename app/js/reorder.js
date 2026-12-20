// Reordering patches and banks: a plan made in the list first, written to the pedal only on Apply.
// at[place] = the place the patch now planned for `place` comes from. Nothing here talks to the pedal.

export class ReorderPlan {
  constructor(count, perBank) {
    this.per = perBank; this.at = Array.from({ length: count }, (_v, i) => i); this.history = [];
  }
  #keep() { this.history.push([...this.at]); }
  /** The two patches change places. */
  swap(a, b) {
    if (a === b || !this.#ok(a) || !this.#ok(b)) return false;
    this.#keep(); [this.at[a], this.at[b]] = [this.at[b], this.at[a]]; return true;
  }
  /** The patch at `from` goes to `to`; the ones in between shift by one place. */
  move(from, to) {
    if (from === to || !this.#ok(from) || !this.#ok(to)) return false;
    this.#keep(); const [x] = this.at.splice(from, 1); this.at.splice(to, 0, x); return true;
  }
  /** Bank x and bank y change places, all their patches with them. */
  swapBanks(x, y) {
    const n = this.at.length / this.per;
    if (x === y || x < 0 || y < 0 || x >= n || y >= n) return false;
    this.#keep();
    for (let k = 0; k < this.per; k++) { const a = x * this.per + k, b = y * this.per + k; [this.at[a], this.at[b]] = [this.at[b], this.at[a]]; }
    return true;
  }
  undo() { const last = this.history.pop(); if (last) this.at = last; return Boolean(last); }
  /** Places that get another patch: [{ to, from }], in place order. */
  changes() { return this.at.flatMap((from, to) => (from === to ? [] : [{ to, from }])); }
  moved(place) { return this.at[place] !== place; }
  #ok(i) { return Number.isInteger(i) && i >= 0 && i < this.at.length; }
}

/**
 * Writes a plan. read(i) and write(i, raw) talk to the pedal; every patch involved is read first, then each place is written
 * (write checks it back). Returns { written: [places], before: Map(place → raw it held), error }. Stops at the first error
 * or when signal is aborted; putBack() of the result writes the old patches into the places already written.
 */
export async function applyPlan(changes, { read, write, signal, progress = () => {}, beforeWrite = async () => {} }) {
  const before = new Map(), written = [];
  try {
    for (const { to, from } of changes) for (const i of [to, from]) if (!before.has(i)) { if (signal?.aborted) throw new Error('stopped'); before.set(i, await read(i)); progress('read', before.size, i); }
    await beforeWrite(before); // e.g. save the patches read to a file
    for (const { to, from } of changes) {
      if (signal?.aborted) throw new Error('stopped');
      await write(to, before.get(from)); written.push(to); progress('write', written.length, to, from);
    }
    return { written, before, error: null };
  } catch (e) { return { written, before, error: e }; }
}
export async function putBack(result, { write, progress = () => {} }) {
  let n = 0;
  for (const to of [...result.written].reverse()) { await write(to, result.before.get(to)); progress(++n, to); }
  return n;
}
