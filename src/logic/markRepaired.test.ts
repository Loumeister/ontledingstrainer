import { describe, it, expect } from 'vitest';
import { markRepaired } from './markRepaired';
import { SentenceResult, Sentence } from '../types';

const result = (id: number, over: Partial<SentenceResult> = {}): SentenceResult => ({
  sentence: { id } as Sentence,
  score: 4, total: 5, chunkStatus: { 0: 'incorrect-role' }, chunkFeedback: {},
  isPerfect: false, mistakes: {}, showAnswerUsed: false,
  userLabels: {}, predicateTypeLabels: {}, splitIndices: [],
  ...over,
});

describe('markRepaired', () => {
  it('markeert alleen de herstelde zin en laat de eerste poging staan', () => {
    const [a, b] = markRepaired([result(1), result(2)], 1);
    expect(a.repaired).toBe(true);
    expect(a.score).toBe(4);
    expect(a.isPerfect).toBe(false);
    expect(a.chunkStatus).toEqual({ 0: 'incorrect-role' });
    expect(b.repaired).toBeUndefined();
  });

  it('markeert niets bij een foutloze eerste poging of getoond antwoord', () => {
    const out = markRepaired([result(1, { isPerfect: true }), result(2, { showAnswerUsed: true })], 1)
      .concat(markRepaired([result(2, { showAnswerUsed: true })], 2));
    expect(out.every(r => r.repaired === undefined)).toBe(true);
  });
});
