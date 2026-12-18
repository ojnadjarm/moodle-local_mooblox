import { describe, expect, it } from 'vitest';
import { BEAT_GAP, BEATS, VoyageBeats, type Beat } from '../../src/travel/voyage-beats';

/** Steps `beats` until nothing more is told, the boat clear of the arch; returns what was told. */
function drain(beats: VoyageBeats, clear = true, frames = 40): Beat[] {
  const out: Beat[] = [];
  for (let i = 0; i < frames; i++) {
    const b = beats.step(BEAT_GAP / 2, clear);
    if (b) out.push(b);
  }
  return out;
}

/** A whole crossing: every beat asked for twice on its leg, and the runs counted. */
function crossing(beats: VoyageBeats, to: string, runs: Map<Beat, number>): void {
  const ask = (b: Beat): void => void beats.request(b, () => runs.set(b, (runs.get(b) ?? 0) + 1));
  beats.begin(to);
  for (const b of ['reveal', 'beam', 'skip', 'reveal', 'beam', 'skip'] as const) ask(b);
  drain(beats);
  beats.cross();
  for (const b of ['tint', 'card', 'port', 'tint', 'card', 'port'] as const) ask(b);
  drain(beats);
}

describe('VoyageBeats', () => {
  it('tells each beat once per crossing, on a hub → course and a course → course crossing alike', () => {
    const beats = new VoyageBeats();
    for (const to of ['course:2', 'course:3']) {
      const runs = new Map<Beat, number>();
      crossing(beats, to, runs);
      expect(Object.fromEntries(runs)).toEqual(Object.fromEntries(BEATS.map((b) => [b, 1])));
    }
    expect(beats.log.map((l) => l.beat)).toEqual([...BEATS, ...BEATS]);
  });

  it('tells beats in crossing order, a gap apart; one asked for behind a beat already told is dropped', () => {
    const beats = new VoyageBeats();
    beats.begin('course:2');
    const told: Beat[] = [];
    beats.request('beam', () => told.push('beam'));
    beats.request('reveal', () => told.push('reveal'));
    expect(beats.step(0.01, true)).toBe('reveal');
    expect(beats.step(BEAT_GAP / 2, true)).toBeNull();
    expect(drain(beats)).toEqual(['beam']);
    expect(beats.request('reveal', () => told.push('reveal'))).toBe(false);
    expect(told).toEqual(['reveal', 'beam']);
  });

  it('tells nothing while the boat is at the arch, and drops what was left of the way out at the crossing', () => {
    const beats = new VoyageBeats();
    beats.begin('course:2');
    beats.request('reveal', () => undefined);
    beats.request('skip', () => undefined);
    expect(drain(beats, false)).toEqual([]);
    beats.cross();
    expect(drain(beats)).toEqual([]);
    expect(beats.request('beam', () => undefined)).toBe(false);
    expect(beats.request('tint', () => undefined)).toBe(true);
    expect(drain(beats, false)).toEqual([]);
    expect(drain(beats)).toEqual(['tint']);
  });

  it('keeps arrival beats off the way out, a new pick restarts, a cleared pick ends only a voyage still sailing out', () => {
    const beats = new VoyageBeats();
    expect(beats.request('reveal', () => undefined)).toBe(false);
    beats.begin('course:2');
    expect(beats.request('card', () => undefined)).toBe(false);
    beats.request('reveal', () => undefined);
    drain(beats);
    beats.begin('course:2');
    expect(beats.has('reveal')).toBe(true);
    beats.begin('course:3');
    expect(beats.has('reveal')).toBe(false);
    beats.end();
    expect(beats.leg).toBe('idle');
    beats.begin('hub', true);
    expect(beats.has('reveal')).toBe(true);
    beats.cross();
    beats.end();
    expect(beats.arriving('hub')).toBe(true);
  });
});
