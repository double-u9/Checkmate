/** One year of reviewed games, added up. */
import { sum, type Mine, type Sum } from './me.ts';
import type { Rating } from './types.ts';

/** The day a game was played, or the day it was reviewed when the game does not say. */
export function whenOf(m: Mine): Date {
  const d = /^(\d{4})\.(\d\d)\.(\d\d)/.exec(m.g.date ?? '');
  return d ? new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), 12) : new Date(m.g.at);
}
export const yearsOf = (mine: Mine[]) => [...new Set(mine.map((m) => whenOf(m).getFullYear()))].sort((a, b) => b - a);
export interface Year { sum: Sum; months: number[]; day: number; moves: number; streak: number; opening?: [string, number]; rival?: [string, number]; counts: Partial<Record<Rating, number>>; better: number | null; puzzles: number }
const most = (list: string[]): [string, number] | undefined => { const n = new Map<string, number>(); list.forEach((x) => n.set(x, (n.get(x) ?? 0) + 1)); const top = [...n].sort((a, b) => b[1] - a[1])[0]; return top?.[1] > 1 ? top : undefined; };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export function yearOf(all: Mine[], year: number, solved: number[] = []): Year {
  const mine = all.map((m) => ({ m, when: whenOf(m) })).filter((x) => x.when.getFullYear() === year).sort((a, b) => a.when.getTime() - b.when.getTime() || a.m.g.at - b.m.g.at);
  const months = Array<number>(12).fill(0), days = Array<number>(7).fill(0), counts: Year['counts'] = {}; let run = 0, streak = 0, moves = 0;
  for (const { m, when } of mine) {
    months[when.getMonth()]++; days[when.getDay()]++; moves += Object.values(m.half.counts).reduce((a, b) => a + b, 0);
    for (const [r, n] of Object.entries(m.half.counts)) counts[r as Rating] = (counts[r as Rating] ?? 0) + n;
    if (m.score !== undefined) { run = m.score === 1 ? run + 1 : 0; streak = Math.max(streak, run); }
  }
  const acc = mine.map((x) => x.m.half.acc), mid = Math.floor(acc.length / 2);
  return {
    sum: sum(mine.map((x) => x.m)), months, day: mine.length ? days.indexOf(Math.max(...days)) : -1, moves, streak, counts,
    opening: most(mine.map((x) => x.m.g.opening?.split(':')[0]).filter((x): x is string => !!x)), rival: most(mine.map((x) => x.m.against).filter((n) => !/^(Engine|\?)/.test(n))),
    better: acc.length >= 6 ? mean(acc.slice(mid)) - mean(acc.slice(0, mid)) : null,
    puzzles: solved.filter((d) => new Date(d * 864e5).getUTCFullYear() === year).length,
  };
}
