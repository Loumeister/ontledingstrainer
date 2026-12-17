import { SentenceResult } from '../types';

/**
 * Noteert dat een latere controle van een zin volledig goed was. Score en
 * chunkStatus blijven de eerste poging; alleen `repaired` komt erbij.
 * Niet bij een al foutloze eerste poging of nadat het antwoord is getoond.
 */
export function markRepaired(results: SentenceResult[], sentenceId: number): SentenceResult[] {
  return results.map(r =>
    r.sentence.id === sentenceId && !r.isPerfect && !r.showAnswerUsed ? { ...r, repaired: true } : r,
  );
}
