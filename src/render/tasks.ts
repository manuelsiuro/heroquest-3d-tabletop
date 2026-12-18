// A queue of time-driven animations, each resolved as a promise, advanced by the owner's frame
// loop. Shared by the set pieces; the scene's other animation queues should use it too.

interface Task {
  t: number;
  d: number;
  step: (k: number, dt: number, t: number) => boolean | void;
  done: () => void;
}

/** Time-driven animations resolved as promises (advanced by `tick`). */
export class Tasks {
  private list: Task[] = [];
  /** Runs `step(k, dt, seconds)` until k = 1 (after `d` seconds) or until step returns true. */
  play(d: number, step: (k: number, dt: number, t: number) => boolean | void): Promise<void> {
    return new Promise((done) => {
      this.list.push({ t: 0, d: Math.max(1e-3, d), step, done });
    });
  }
  get busy() {
    return this.list.length > 0;
  }
  tick(dt: number) {
    for (let i = 0; i < this.list.length;) {
      const a = this.list[i];
      a.t += dt;
      const k = Math.min(1, a.t / a.d);
      const stop = a.step(k, dt, a.t) === true;
      if (k >= 1 || stop) {
        this.list.splice(i, 1);
        a.done();
      } else i++;
    }
  }
  /** Drop every running animation (their promises resolve). */
  cancel() {
    const l = this.list;
    this.list = [];
    l.forEach((a) => a.done());
  }
}
