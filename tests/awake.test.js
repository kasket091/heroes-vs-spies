import { describe, it, expect } from 'vitest';
import { keepAwake } from '../src/awake.js';

const flush = () => new Promise((r) => setTimeout(r));
// A stand-in for the browser: counts requests, and drops the lock when the page is hidden, as browsers do.
const phone = ({ refuse = false } = {}) => {
  const page = { hidden: false, on: null, addEventListener: (_, fn) => { page.on = fn; } };
  const p = { page, asked: 0, held: [], refuse };
  p.wakeLock = {
    request: async () => {
      p.asked += 1;
      await flush();
      if (p.refuse) throw new Error('low battery');
      let onRelease;
      const lock = { addEventListener: (_, fn) => { onRelease = fn; }, release: async () => { p.held = p.held.filter((l) => l !== lock); onRelease?.(); } };
      p.held.push(lock);
      return lock;
    },
  };
  p.show = (on) => { page.hidden = !on; if (!on) p.held.forEach((l) => l.release()); page.on(); };
  return p;
};
const settled = async () => { for (let i = 0; i < 4; i += 1) await flush(); };

describe('keepAwake', () => {
  it('asks once however often the state is repeated, and lets go when no longer wanted', async () => {
    const p = phone();
    const set = keepAwake(p.wakeLock, p.page);
    set(false); await settled();
    expect(p.asked).toBe(0);
    set(true); set(true); await settled(); set(true); await settled();
    expect(p.asked).toBe(1);
    expect(p.held).toHaveLength(1);
    set(false); await settled();
    expect(p.held).toHaveLength(0);
  });
  it('takes the lock back when the host returns to the game, not while it is hidden', async () => {
    const p = phone();
    const set = keepAwake(p.wakeLock, p.page);
    set(true); await settled();
    p.show(false); set(true); await settled();
    expect(p.asked).toBe(1);
    expect(p.held).toHaveLength(0);
    p.show(true); await settled();
    expect(p.held).toHaveLength(1);
  });
  it('a game that ends while the request is on its way leaves nothing held', async () => {
    const p = phone();
    const set = keepAwake(p.wakeLock, p.page);
    set(true); set(false); await settled();
    expect(p.held).toHaveLength(0);
  });
  it('a refusal is quiet, not repeated at once, and tried again at the next change', async () => {
    const p = phone({ refuse: true });
    const set = keepAwake(p.wakeLock, p.page);
    set(true); await settled();
    expect(p.asked).toBe(1);
    p.refuse = false;
    set(true); await settled();
    expect(p.held).toHaveLength(1);
  });
  it('a browser without the feature: does nothing and does not throw', () => {
    expect(() => keepAwake(undefined, phone().page)(true)).not.toThrow();
  });
});
