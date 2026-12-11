import { describe, it, expect } from 'vitest';
import type { Sentence } from '../types';
import { getBijzinAnalyseProblems, getBijzinTokenGroups } from '../logic/bijzinAnalysis';
import { BETREKKELIJKE_BIJZIN_LEVEL, roleMatchesToken, validateAnswer, getExpectedPredicateType } from '../logic/validation';
import { ROLES_PER_LEVEL } from '../constants';
import level0 from './sentences-level-0.json';
import level1 from './sentences-level-1.json';
import level2 from './sentences-level-2.json';
import level3 from './sentences-level-3.json';
import level4 from './sentences-level-4.json';

const all = [level0, level1, level2, level3, level4].flat() as Sentence[];
const byId = (id: number) => all.find(s => s.id === id)!;

describe('zinnendata — identiteit', () => {
  it('geeft elke zin een uniek id en het niveau van zijn bestand', () => {
    const files = [level0, level1, level2, level3, level4] as Sentence[][];
    expect(files.flatMap((f, level) => f.filter(s => s.level !== level).map(s => s.id))).toEqual([]);
    const ids = all.map(s => s.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('nummert tokens als s<zin-id>t<n>, met n de positie in de zin vanaf 1', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter((t, i) => t.id !== `s${s.id}t${i + 1}`)
      .map(t => `${s.id}:${t.id}`));
    expect(offenders).toEqual([]);
  });

  it('heeft in elke zin een persoonsvorm', () => {
    expect(all.filter(s => !s.tokens.some(t => t.role === 'pv')).map(s => s.id)).toEqual([]);
  });
});

describe('zinnendata — eigen annotatie is na te maken', () => {
  it('rekent het antwoord volgens de annotatie in elke zin volledig goed', () => {
    // Vangt o.a. een alternativeRole die de verplichte knip met het vorige zinsdeel opheft.
    const fout = all.flatMap(s => {
      const splits = new Set<number>();
      s.tokens.forEach((t, i) => { const n = s.tokens[i + 1]; if (n && (n.role !== t.role || n.newChunk)) splits.add(i); });
      const labels: Record<string, string> = {};
      const gezegde: Record<string, string> = {};
      const functie: Record<string, string> = {};
      let begin = true;
      s.tokens.forEach((t, i) => {
        if (begin) {
          labels[t.id] = t.role;
          if (t.role === 'pv') gezegde[t.id] = getExpectedPredicateType(s, t.id);
          if (t.bijzinFunctie) functie[t.id] = t.bijzinFunctie;
        }
        begin = splits.has(i);
      });
      const { result } = validateAnswer(s, splits, labels as never, {}, false, functie as never, {}, {}, gezegde as never);
      return Object.entries(result.chunkStatus).filter(([, v]) => v !== 'correct').map(([i, v]) => `${s.id}:${i} ${v}`);
    });
    expect(fout).toEqual([]);
  });
});

describe('zinnendata — gezegde-annotatie', () => {
  it('"De kat is op het dak": zijn = zich bevinden, dus BWB en geen NG (zin 324)', () => {
    const s = byId(324);
    expect(s.tokens.filter(t => ['op', 'het', 'dak,'].includes(t.text)).map(t => t.role)).toEqual(['bwb', 'bwb', 'bwb']);
    expect(s.tokens.find(t => t.text === 'is')?.subRole).toBeUndefined();
  });

  it('markeert in elke zin met een NG een PV als werkwoordelijk deel, en alleen dan', () => {
    const offenders = all.filter(s => {
      const hasNg = s.tokens.some(t => t.role === 'ng');
      const hasWwdPv = s.tokens.some(t => t.role === 'pv' && t.subRole === 'wwd');
      return hasNg !== hasWwdPv;
    }).map(s => s.id);
    expect(offenders).toEqual([]);
  });

  it('knipt het naamwoordelijk deel los van de werkwoorden van het NG (zin 425: ernstig ziek | geworden)', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter((t, i) => {
        const prev = s.tokens[i - 1];
        return prev && prev.role === 'ng' && t.role === 'ng' && !t.newChunk
          && (prev.subRole === 'wwd') !== (t.subRole === 'wwd');
      })
      .map(t => `${s.id}:${t.text}`));
    expect(offenders).toEqual([]);
  });

  it('labelt werkwoorden van een werkwoordelijk gezegde niet als NG', () => {
    expect(byId(403).tokens.find(t => t.text === 'afgerond.')?.role).toBe('wg');
    expect(byId(406).tokens.filter(t => ['willen', 'komen,'].includes(t.text)).map(t => t.role)).toEqual(['wg', 'wg']);
  });
});

describe('zinnendata — docentcorrecties', () => {
  it('"lijken op" is een voorzetselvoorwerp (zin 149)', () => {
    const s = byId(149);
    expect(s.predicateType).toBe('WG');
    expect(s.tokens.filter(t => ['op', 'je', 'vader.'].includes(t.text)).map(t => t.role)).toEqual(['vv', 'vv', 'vv']);
  });

  it('zin 68 gebruikt een koppelwerkwoord en is daarmee eenduidig', () => {
    expect(byId(68).tokens.map(t => t.text).join(' ')).toBe('Door de regen is de straat spekglad.');
  });

  it('"opvallend stil" is samen het naamwoordelijk deel (zin 341)', () => {
    const s = byId(341);
    expect(s.predicateType).toBe('NG');
    expect(s.tokens.filter(t => ['opvallend', 'stil.'].includes(t.text)).map(t => t.role)).toEqual(['ng', 'ng']);
  });

  it('een bepaling bij een bijvoeglijk naamwoord is een BWB, geen BB (zin 425: ernstig ziek)', () => {
    const ernstig = byId(425).tokens.find(t => t.text === 'ernstig')!;
    expect(ernstig.role).toBe('ng');
    expect(ernstig.subRole).toBe('bijw_bep');
    expect(ernstig.bijvBepTarget).toBeUndefined();
  });

  it('koppelt alleen een bijvoeglijke bepaling aan een doelwoord', () => {
    const offenders = all.flatMap(s => s.tokens.flatMap(t => [t, t.bijzinAnalyse].filter(Boolean)
      .filter(x => x!.bijvBepTarget && x!.subRole !== 'bijv_bep' && (x as typeof t).bijzinFunctie !== 'bijv_bep')
      .map(() => `${s.id}:${t.text}`)));
    expect(offenders).toEqual([]);
  });

  it('"Dat jullie de opdracht al snapten" is LV-bijzin bij vertellen (zin 440)', () => {
    expect(byId(440).tokens[0].bijzinFunctie).toBe('lv');
  });

  it('"van de namiddag" is een bijvoeglijke bepaling bij licht, binnen het voorzetselvoorwerp (zin 100)', () => {
    const s = byId(100);
    expect(s.tokens.map(t => t.text).join(' ')).toBe('De natuurfotograaf rekent op het betere licht van de namiddag.');
    const licht = s.tokens.find(t => t.text === 'licht')!;
    const vdn = s.tokens.filter(t => ['van', 'de', 'namiddag.'].includes(t.text));
    expect(vdn.map(t => [t.role, t.subRole, t.bijvBepTarget, !!t.newChunk])).toEqual(Array(3).fill(['vv', 'bijv_bep', licht.id, false]));
  });

  it('zin 24 zet het MV met "aan" voorop, zodat alleen Sara het onderwerp kan zijn', () => {
    const s = byId(24);
    expect(s.tokens.map(t => t.text).join(' ')).toBe('Aan haar oma stuurt Sara een kaart.');
    expect(s.tokens.filter(t => t.role === 'ow').map(t => t.text)).toEqual(['Sara']);
    expect(s.tokens.filter(t => t.role === 'mv').map(t => t.text)).toEqual(['Aan', 'haar', 'oma']);
  });
});

describe('zinnendata — gold-set 2026-09 (blinde docentbeoordeling)', () => {
  it('geeft zinnen met een gewijzigde antwoordsleutel een nieuw id, zodat oude pogingen niet tegen de nieuwe sleutel worden gelezen', () => {
    // Gebruiksgegevens, docentnotities en rapporten zijn alleen op zin-id opgeslagen.
    // 81 → 518 (NG → WG met BWB), 304 → 519 (VV → MV), 5008 → 520 (BWB → VV), 442 → 517 (andere zin).
    expect(all.filter(s => [81, 304, 442, 5008].includes(s.id))).toEqual([]);
    // #186: zinnen met twee verdedigbare lezingen zijn herschreven: 91 → 521, 438 → 522, 448 → 523, 505 → 524.
    expect(all.filter(s => [91, 438, 448, 505].includes(s.id))).toEqual([]);
    expect(byId(518).tokens.map(t => t.text).join(' ')).toBe('De journalist noemde de politicus tijdens het debat een gevaarlijke populist.');
    expect(byId(519).tokens.map(t => t.text).join(' ')).toBe('Door die ex-voetballer wordt aan de kijker een geweldige analyse gegeven.');
    expect(byId(520).tokens.map(t => t.text).join(' ')).toBe('Wij luisteren naar muziek.');
  });

  it('"luisteren naar" is een voorzetselvoorwerp en staat daarom pas op niveau 2 (zin 520)', () => {
    const s = byId(520);
    expect(s.level).toBe(2);
    expect(s.tokens.filter(t => ['naar', 'muziek.'].includes(t.text)).map(t => t.role)).toEqual(['vv', 'vv']);
  });

  it('"aan de kijker" is het meewerkend voorwerp bij geven (zin 519)', () => {
    expect(byId(519).tokens.filter(t => ['aan', 'de', 'kijker'].includes(t.text)).map(t => t.role)).toEqual(['mv', 'mv', 'mv']);
  });

  it.each([
    [521, ['met', 'een', 'meesterwerk.'], 'vv', 'bwb'],
    [522, ['op', 'het', 'schoolplein.'], 'bwb', 'vv'],
    [523, ['na', 'drie', 'lessen'], 'bwb', 'mv'],
    [524, ['de', 'klas'], 'mv', 'vv'],
  ] as const)('zin %i keurt alleen de ene lezing goed (opvolger van een zin met twee lezingen, #186)', (id, words, role, oud) => {
    const s = byId(id);
    expect(s.tokens.some(t => t.alternativeRole)).toBe(false);
    const chunk = s.tokens.filter(t => (words as readonly string[]).includes(t.text) && t.role === role);
    expect(chunk.map(t => t.text)).toEqual(words);
    // Zelfde regel als de leerlingbeoordeling: élk woord van het zinsdeel moet het label toestaan.
    expect(chunk.every(t => roleMatchesToken(role, t))).toBe(true);
    expect(chunk.some(t => roleMatchesToken(oud, t))).toBe(false);
  });

  it('VV/BWB-paar 2 heeft weer contrast: wachten op de bus (VV, 437) tegenover wachten op het schoolplein (BWB, 522)', () => {
    const pp = (id: number) => byId(id).tokens.slice(3).map(t => [t.text, t.role, t.alternativeRole]);
    expect(byId(522).tokens.map(t => t.text).join(' ')).toBe('De ouders wachten op het schoolplein.');
    expect(pp(437)).toEqual([['op', 'vv', undefined], ['de', 'vv', undefined], ['bus.', 'vv', undefined]]);
    expect(pp(522)).toEqual([['op', 'bwb', undefined], ['het', 'bwb', undefined], ['schoolplein.', 'bwb', undefined]]);
  });

  it('VV/BWB-paar 3 houdt zijn contrast zonder tweede lezing: denken aan (VV, 441) tegenover zitten aan (BWB, 517)', () => {
    const pp = (id: number) => byId(id).tokens.slice(3);
    expect(byId(517).tokens.map(t => t.text).join(' ')).toBe('De leerlingen zitten aan de tafel.');
    expect(pp(441).map(t => [t.text, t.role, t.alternativeRole])).toEqual([['aan', 'vv', undefined], ['de', 'vv', undefined], ['toets.', 'vv', undefined]]);
    expect(pp(517).map(t => [t.text, t.role, t.alternativeRole])).toEqual([['aan', 'bwb', undefined], ['de', 'bwb', undefined], ['tafel.', 'bwb', undefined]]);
  });

  it('annoteert noemen + naamwoordgroep overal als WG met BWB (zinnen 518, 312)', () => {
    for (const id of [518, 312]) {
      const s = byId(id);
      expect(s.predicateType).toBe('WG');
      expect(s.tokens.some(t => t.role === 'ng')).toBe(false);
      expect(s.tokens.at(-1)!.role).toBe('bwb');
    }
  });

  it('bevat geen letterlijk dubbele zinnen', () => {
    const texts = all.map(s => s.tokens.map(t => t.text).join(' ').toLowerCase());
    expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
  });

  it('bevat geen zinnen met "er" als eigen zinsdeel (docentbesluit: niet eenduidig te benoemen)', () => {
    const offenders = all.filter(s => s.tokens.some(t => /^er[.,!?]?$/i.test(t.text))).map(s => s.id);
    expect(offenders).toEqual([]);
  });
});

describe('zinnendata — bijzinontleding', () => {
  it('geeft een betrekkelijk of vragend verbindingswoord geen label onderschikkend voegwoord', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter(t => t.bijzinAnalyse?.verbindingswoord && (t.subRole === 'vw_onder' || t.bijzinAnalyse.role === 'vw_onder'))
      .map(t => `${s.id}:${t.text}`));
    expect(offenders).toEqual([]);
  });

  it('annoteert elke bijzin volledig of niet, met een PV en alleen rollen uit de bijzinkeuzelijst', () => {
    const problems = all.flatMap(s => getBijzinAnalyseProblems(s).map(p => `zin ${s.id}: ${p}`));
    expect(problems).toEqual([]);
  });

  it('heeft voor elke ingebouwde bijzin een bijzinontleding', () => {
    const missing = all.flatMap(s => getBijzinTokenGroups(s)
      .filter(group => !group.some(t => t.bijzinAnalyse))
      .map(group => `${s.id}:${group[0].text}`));
    expect(missing).toEqual([]);
  });
});

describe('zinnendata — wederkerende voornaamwoorden horen bij het WG', () => {
  it('rekent een verplicht wederkerend voornaamwoord tot het WG (zinnen 465, 466; 464 in de bijzin)', () => {
    expect(byId(465).tokens.find(t => t.text === 'zich,')?.role).toBe('wg');
    expect(byId(466).tokens.find(t => t.text === 'mij')?.role).toBe('wg');
    expect(byId(464).tokens.find(t => t.text === 'zich')?.bijzinAnalyse?.role).toBe('wg');
  });

  it('rekent ook een niet-verplicht wederkerend voornaamwoord tot het WG (zin 132)', () => {
    expect(byId(132).tokens.find(t => t.text === 'zich')?.role).toBe('wg');
  });

  it('labelt "zich" overal als deel van het WG, ook binnen een bijzin', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter(t => /^zich[,.!?]?$/i.test(t.text))
      .filter(t => (t.role === 'bijzin' ? t.bijzinAnalyse?.role : t.role) !== 'wg')
      .map(t => `${s.id}:${t.text}`));
    expect(offenders).toEqual([]);
  });

  it('"zich vergissen in" heeft een voorzetselvoorwerp (zin 466)', () => {
    expect(byId(466).tokens.filter(t => ['in', 'het', 'lokaal,'].includes(t.text)).map(t => t.role)).toEqual(['vv', 'vv', 'vv']);
  });
});

describe('zinnendata — betrekkelijke bijzinnen', () => {
  it('staan alleen op het hoogste niveau', () => {
    const tooLow = all
      .filter(s => s.tokens.some(t => t.bijzinFunctie === 'bijv_bep'))
      .filter(s => s.level < BETREKKELIJKE_BIJZIN_LEVEL)
      .map(s => s.id);
    expect(tooLow).toEqual([]);
  });
});

describe('zinnendata — rollen per niveau en bijvoeglijke bepalingen', () => {
  it('gebruikt per niveau alleen hoofdrollen die op dat niveau bestaan (Instap: geen WG/NG)', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter(t => !ROLES_PER_LEVEL[s.level].includes(t.role))
      .map(t => `${s.id}:${t.text} (${t.role})`));
    expect(offenders).toEqual([]);
  });

  it('geeft elke bijvoeglijke bepaling een doelwoord: op woordniveau, binnen een bijzin en als hele bijzin', () => {
    const wijstGoed = (s: Sentence, id: string, target?: string) =>
      !!target && target !== id && s.tokens.some(o => o.id === target);
    // Een bijvoeglijke bijzin bepaalt een woord in de hoofdzin, dus niet een woord van een bijzin.
    const wijstBuitenBijzin = (s: Sentence, target?: string) =>
      s.tokens.some(o => o.id === target && o.role !== 'bijzin');
    const offenders = all.flatMap(s => s.tokens.flatMap(t => [
      ...(t.subRole === 'bijv_bep' && !wijstGoed(s, t.id, t.bijvBepTarget) ? [`${s.id}:${t.text}`] : []),
      ...(t.bijzinAnalyse?.subRole === 'bijv_bep' && !wijstGoed(s, t.id, t.bijzinAnalyse.bijvBepTarget)
        ? [`${s.id}:${t.text} (in bijzin)`] : []),
      ...(t.bijzinFunctie === 'bijv_bep' && !wijstBuitenBijzin(s, t.bijvBepTarget)
        ? [`${s.id}:${t.text} (bijvoeglijke bijzin)`] : []),
    ]));
    expect(offenders).toEqual([]);
  });
});

describe('zinnendata — wederkerende werkwoorden', () => {
  const REFLEXIEF = /^(zich|me|mij|je|ons|jullie|u)[,.!?]?$/i;

  it('staan pas vanaf niveau Hoog, ook in een bijzin', () => {
    const tooLow = all
      .filter(s => s.level < 3)
      .filter(s => s.tokens.some(t => REFLEXIEF.test(t.text) && (t.role === 'bijzin' ? t.bijzinAnalyse?.role : t.role) === 'wg'))
      .map(s => s.id);
    expect(tooLow).toEqual([]);
  });
});

describe('zinnendata — lidwoordachtige woorden als bijvoeglijke bepaling', () => {
  const DETERMINATOR = /^(die|dat|deze|dit|elke|iedere|mijn|jouw|zijn|haar|onze|ons|hun|je|jullie|uw|twee|drie|veel|alle)$/i;

  it('markeert een bezittelijk, aanwijzend of onbepaald woord of telwoord vóór zijn kern altijd als BB', () => {
    const offenders = all.flatMap(s => s.tokens
      .filter((t, i) => {
        const next = s.tokens[i + 1];
        return DETERMINATOR.test(t.text) && !t.subRole && !!next && next.role === t.role && !next.newChunk
          && !['pv', 'bijzin', 'vw_neven'].includes(t.role);
      })
      .map(t => `${s.id}:${t.text}`));
    expect(offenders).toEqual([]);
  });
});
