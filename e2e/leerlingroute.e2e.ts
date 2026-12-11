import { expect, test, type Locator, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { LEVEL_NAMES, ROLES } from '../src/constants';
import { buildUserChunks, computeCorrectSplits, requiresPredicateChoice } from '../src/logic/validation';
import type { Sentence } from '../src/types';
import instap from '../src/data/sentences-level-0.json' with { type: 'json' };
import midden from '../src/data/sentences-level-2.json' with { type: 'json' };
import hoog from '../src/data/sentences-level-4.json' with { type: 'json' };

const schermen = {
  chromebook: { width: 1366, height: 768 },
  laptop: { width: 1920, height: 1080 },
  tablet: { width: 1024, height: 768 },
};
const zinnen = [instap.find(s => s.id === 5001), midden.find(s => s.id === 109), hoog.find(s => s.id === 400)] as Sentence[];
const invoerwijzen = ['muis', 'touch', 'toetsenbord'] as const;
type Invoer = typeof invoerwijzen[number];

async function tabNaar(page: Page, doel: Locator) {
  await expect(doel).toBeVisible();
  for (let i = 0; i < 100; i++) {
    if (await doel.evaluate(el => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Doel niet bereikbaar met Tab: ' + doel);
}

async function activeer(page: Page, doel: Locator, invoer: Invoer) {
  if (invoer === 'muis') return doel.click();
  if (invoer === 'touch') return doel.tap();
  await tabNaar(page, doel);
  await page.keyboard.press('Enter');
}

for (const [scherm, viewport] of Object.entries(schermen)) {
  for (const invoer of invoerwijzen) {
    test.describe(scherm + '-' + invoer, () => {
      test.use({ viewport, hasTouch: invoer === 'touch' });
      for (const zin of zinnen) {
        test('zin ' + zin.id, async ({ page, baseURL }, info) => {
          const prefix = [scherm, invoer, zin.id].join('-');
          const foto = (stap: string) => page.screenshot({ path: info.outputPath(prefix + '-' + stap + '.png'), animations: 'disabled' });
          const knop = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
          const kies = (doel: Locator) => activeer(page, doel, invoer);
          const typ = async (veld: Locator, tekst: string) => {
            if (invoer === 'toetsenbord') await tabNaar(page, veld);
            else await kies(veld);
            await page.keyboard.insertText(tekst);
          };
          // Houd fictieve leerlinggegevens en score binnen de testsessie.
          await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
            ? route.continue() : route.abort());
          await page.goto('/');
          await expect(knop(/Snel Starten/)).toBeVisible();
          await foto('01-start');
          const niveaus = page.getByRole('radiogroup', { name: /Kies je niveau/ });
          const niveau = niveaus.getByRole('radio', { name: new RegExp('^' + LEVEL_NAMES[zin.level]) });
          if (invoer === 'toetsenbord') {
            await tabNaar(page, niveaus.getByRole('radio', { checked: true }));
            await page.keyboard.press('Home');
            for (let i = 0; i <= zin.level; i++) await page.keyboard.press('ArrowRight');
          } else await kies(niveau);
          await expect(niveau).toBeChecked();
          await kies(knop(/Kies zinnen/));
          await typ(page.getByRole('textbox', { name: 'Zoek zinnen' }), zin.label);
          await kies(page.getByRole('option', { name: zin.label }));
          await foto('01b-zinkeuze');
          await kies(knop('Start met 1 zin').last());
          await typ(page.getByPlaceholder('bijv. Emma'), 'Test');
          await typ(page.getByPlaceholder('V', { exact: true }), 'T');
          await typ(page.getByPlaceholder('bijv. 2ga'), 'Test');
          await foto('02-identiteit');
          await kies(knop('Klaar, laten we beginnen!'));
          await expect(page.getByText('Zin ' + zin.id, { exact: false }).first()).toBeVisible();
          const grenzen = computeCorrectSplits(zin.tokens);
          for (const index of grenzen) await kies(knop('✂️').nth(index));
          await foto('03-zinsdeelproef');
          await kies(knop(/Naar benoemen/).first());
          const delen = buildUserChunks(zin.tokens, grenzen).map(c => c.tokens[0]);
          const pv = delen.find(t => t.role === 'pv')!;
          const ow = delen.find(t => t.role === 'ow')!;
          const rol = (key: string) => knop(ROLES.find(r => r.key === key)!.label);
          const blok = (id: string) => page.locator('[data-chunk-id="' + id + '"]');
          await expect(blok(pv.id)).toBeVisible();
          await foto('04-benoemen');
          // Zoek vanaf de geselecteerde rol een plaatsingsdoel binnen één tabcyclus.
          const tabNaarBlok = async (id: string, bron: Locator) => {
            for (let i = 0; i < 100; i++) {
              await page.keyboard.press('Tab');
              const opDoel = await blok(id).evaluate(el =>
                el.contains(document.activeElement) &&
                !document.activeElement?.matches('[aria-label^="Verwijder"], [aria-label="Splits hier"]'));
              if (opDoel) {
                await expect(page.locator(':focus')).not.toHaveCSS('box-shadow', 'none'); // zichtbare focus
                return true;
              }
              if (await bron.evaluate(el => el === document.activeElement)) return false;
            }
            throw new Error('Tabcyclus kwam niet terug bij de geselecteerde rol');
          };
          const plaats = async (key: string, token: typeof pv) => {
            const woord = blok(token.id).getByText(token.text, { exact: true }).last();
            if (invoer === 'muis') await rol(key).dragTo(woord);
            else {
              await kies(rol(key));
              if (invoer === 'touch') await kies(woord);
              else {
                expect(await tabNaarBlok(token.id, rol(key))).toBe(true);
                await page.keyboard.press('Enter');
              }
            }
          };
          await plaats('pv', pv);
          if (requiresPredicateChoice(zin)) await plaats(zin.predicateType.toLowerCase(), pv);
          for (const token of delen.filter(t => t !== pv)) {
            await plaats(token === ow ? 'bwb' : token.role, token);
            if (token.bijzinFunctie) await plaats(token.bijzinFunctie, token);
          }
          await expect(knop('Controleer')).toBeEnabled();
          await foto('05-controleer');
          await kies(knop('Controleer'));
          const feedback = page.getByText(/Bekijk de feedback hieronder/);
          await expect(feedback).toBeVisible();
          await foto('06-feedback');
          const meting = {
            viewport, scrollY: await page.evaluate(() => scrollY),
            feedback: await feedback.boundingBox(), onderwerp: await blok(ow.id).boundingBox(),
            pvVerwijderknop: await blok(pv.id).getByRole('button', { name: 'Verwijder benaming' }).boundingBox(),
          };
          await writeFile(info.outputPath(prefix + '-meting.json'), JSON.stringify(meting, null, 2));
          // Verwijderknopjes zijn minstens 24 × 24 CSS-pixels.
          const knopjes = [blok(pv.id).getByRole('button', { name: 'Verwijder benaming' })];
          if (requiresPredicateChoice(zin)) knopjes.push(blok(pv.id).getByRole('button', { name: 'Verwijder gezegdetype' }));
          for (const verwijder of knopjes) {
            const vak = (await verwijder.boundingBox())!;
            expect(vak.width).toBeGreaterThanOrEqual(24);
            expect(vak.height).toBeGreaterThanOrEqual(24);
          }
          if (invoer === 'touch') {
            // Probeer het foutieve label op zijn zichtbare kop te vervangen.
            await kies(rol('ow'));
            await kies(blok(ow.id).getByText('Bijwoordelijke Bepaling', { exact: true }));
            await foto('06b-na-tik-op-kop');
            // Eén tik vervangt het label: de kop wordt nooit leeg en de keuze is verbruikt.
            await expect(blok(ow.id).getByText(ROLES.find(r => r.key === 'ow')!.label, { exact: true })).toBeVisible();
            await expect(blok(ow.id).getByText('Sleep zinsdeel hier')).toHaveCount(0);
            await expect(rol('ow')).toHaveAttribute('aria-pressed', 'false');
            // Zelfde regel voor het gevulde gezegdetype en de bijzinfunctie: een tik met een gekozen rol wist niets.
            if (requiresPredicateChoice(zin)) {
              const type = zin.predicateType.toLowerCase();
              const label = ROLES.find(r => r.key === type)!.shortLabel;
              await kies(rol(type));
              await kies(blok(pv.id).getByText(label, { exact: true }));
              await expect(blok(pv.id).getByText(label, { exact: true })).toBeVisible();
              await expect(blok(pv.id).getByText('Sleep WG of NG hier')).toHaveCount(0);
              await expect(rol(type)).toHaveAttribute('aria-pressed', 'false');
            }
            const bijzin = delen.find(t => t.bijzinFunctie);
            if (bijzin) {
              const label = ROLES.find(r => r.key === bijzin.bijzinFunctie)!.label;
              await kies(rol(bijzin.bijzinFunctie!));
              await kies(blok(bijzin.id).getByText(label, { exact: true }));
              await expect(blok(bijzin.id).getByText(label, { exact: true })).toBeVisible();
              await expect(blok(bijzin.id).getByText('Bijzin', { exact: true })).toBeVisible(); // hoofdlabel blijft
            }
          } else {
            if (invoer === 'muis') {
              // Laat een bestaand label los buiten de zin.
              await blok(ow.id).getByText('Bijwoordelijke Bepaling', { exact: true })
                .dragTo(page.getByRole('heading', { name: 'Ontleedlab' }));
              await foto('06b-na-misdrop');
              // De mislukte sleep laat het label op het bronblok staan.
              await expect(blok(ow.id).getByText('Bijwoordelijke Bepaling', { exact: true })).toBeVisible();
              await expect(blok(ow.id).getByText('Sleep zinsdeel hier')).toHaveCount(0);
            }
            await plaats('ow', ow);
          }
          await foto('07-herpoging');
          await kies(knop('Controleer'));
          await expect(page.getByText(/Uitstekend! Je hebt alle zinsdelen/)).toBeVisible();
          await foto('08-hersteld');
          await kies(knop('Volgende'));
          await expect(page.getByRole('heading', { name: /Sessie Voltooid/ })).toBeVisible();
          await expect(page.getByText((delen.length - 1) + ' van de ' + delen.length + ' zinsdelen goed', { exact: true }).first()).toBeVisible();
          await foto('09-score');
        });
      }
    });
  }
}
