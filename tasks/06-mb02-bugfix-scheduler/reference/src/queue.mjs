// Binary heap of entries { priority, at, ... }.
// Order: higher priority first, then earlier `at`, then the order entries were pushed.

function before(a, b) {
  if (a.item.priority !== b.item.priority) return a.item.priority > b.item.priority;
  if (a.item.at !== b.item.at) return a.item.at < b.item.at;
  return a.seq < b.seq;
}

export class TaskQueue {
  #heap = [];
  #seq = 0;

  get size() {
    return this.#heap.length;
  }

  push(item) {
    const heap = this.#heap;
    heap.push({ item, seq: this.#seq++ });
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!before(heap[i], heap[parent])) break;
      [heap[i], heap[parent]] = [heap[parent], heap[i]];
      i = parent;
    }
  }

  peek() {
    return this.#heap[0]?.item;
  }

  pop() {
    const heap = this.#heap;
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < heap.length && before(heap[l], heap[best])) best = l;
        if (r < heap.length && before(heap[r], heap[best])) best = r;
        if (best === i) break;
        [heap[i], heap[best]] = [heap[best], heap[i]];
        i = best;
      }
    }
    return top.item;
  }

  drain() {
    const out = [];
    while (this.size > 0) out.push(this.pop());
    return out;
  }
}
