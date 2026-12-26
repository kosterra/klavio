import { expect, test } from '@playwright/test';
import { audit } from './audit';
import { seedCompletedLessons, signUpWithEmail, uniqueEmail, skipSetup, greeting } from './helpers';

test('free play, metronome, wardrobe, family overview, placement and data export', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signUpWithEmail(page, uniqueEmail('tools'), 'Familie');
  await page.getByRole('button', { name: 'Profil hinzufügen' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Lina');
  await page.getByRole('dialog').getByLabel('Geburtsjahr').fill('2016');
  await page.getByRole('button', { name: 'Profil erstellen' }).click();
  await skipSetup(page);
  await page.getByRole('heading', { name: greeting('Lina') }).waitFor();

  // free play: the note played shows up big
  await page.goto('/play');
  // the real piano first (the default): no screen keys, the microphone button leads
  await expect(page.getByTestId('real-piano-mic')).toBeVisible();
  await expect(page.getByRole('button', { name: 'E4', exact: true })).toHaveCount(0);
  await page.getByTestId('free-show-keys').click();
  await page.getByRole('button', { name: 'E4', exact: true }).click();
  await expect(page.getByTestId('free-note')).toHaveText('E');
  // … where it sits in the notes, and the last notes as a trail
  await expect(page.getByTestId('free-staff').locator('svg .vf-stavenote')).toHaveCount(1);
  await page.getByRole('button', { name: 'G4', exact: true }).click();
  await expect(page.getByTestId('free-note')).toHaveText('G');
  await expect(page.getByRole('list', { name: 'Deine letzten Töne' })).toHaveText('EG');
  await page.getByText('Spieluhr').click();
  // record, then listen to it
  await page.getByTestId('rec-start').click();
  await expect(page.getByTestId('rec-live')).toBeVisible();
  for (const k of ['C4', 'D4', 'E4'])
    await page.getByRole('button', { name: k, exact: true }).click();
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('rec-play')).toContainText('Anhören (3 Töne');
  await page.getByTestId('rec-play').click();
  await expect(page.getByTestId('rec-play')).toHaveText('Anhören stoppen');
  await expect(page.getByTestId('rec-play')).toContainText('Anhören (3 Töne', { timeout: 10_000 });
  await audit(page);

  // metronome: tap tempo and start/stop
  await page.goto('/play/metronome');
  await page.getByRole('button', { name: 'Tempo tippen' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Tempo tippen' }).click();
  await expect(page.getByTestId('tempo')).not.toHaveText(/^80/);
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-toggle')).toHaveText('Stopp');
  await page.getByTestId('metronome-toggle').click();
  // the tempo is remembered for this profile
  const tapped = await page.getByTestId('tempo').textContent();
  await page.reload();
  await expect(page.getByTestId('tempo')).toHaveText(tapped!);
  await audit(page);

  // wardrobe: level 1 → only «Nichts»; the cap needs level 2
  await page.goto('/profile');
  const wardrobe = page.getByTestId('wardrobe');
  await expect(wardrobe.getByRole('radio', { name: 'Zipfelmütze – ab Level 2' })).toBeVisible();
  await expect(wardrobe.getByRole('radio', { name: 'Nichts' })).toBeChecked();

  // placement: start at chapter 3 → the dashboard goes on there
  page.once('dialog', (d) => void d.accept());
  await page.getByTestId('placement').getByLabel('Beginnen bei').click();
  await page.getByRole('option', { name: /Kapitel 3/ }).click();
  await page.getByRole('button', { name: 'Hier beginnen' }).click();
  await expect(page.getByText('Kapitel 3 · Noten-Meer').first()).toBeVisible();

  // the learning path switched off: the start page shows the pieces, every lesson is open
  await page.goto('/profile');
  await page.getByRole('switch', { name: 'Lernpfad verwenden' }).click({ force: true });
  await expect(page.getByText('Der Lernpfad ist ausgeschaltet.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('free-home')).toBeVisible();
  await expect(page.getByTestId('own-pieces')).toBeVisible();
  await audit(page);
  await page.getByTestId('free-lessons-toggle').click();
  await page.goto('/lesson/accomp-finale');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Abschlusskonzert');
  // … and back on
  await page.goto('/profile');
  await page.getByRole('switch', { name: 'Lernpfad verwenden' }).click({ force: true });
  await expect(page.getByText('Der Lernpfad ist wieder da.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('free-home')).toHaveCount(0);

  // family overview
  await seedCompletedLessons(page, ['read-c-d-e']);
  await page.goto('/family');
  await expect(page.getByTestId('progress-Lina')).toContainText('Lektionen');
  await expect(page.getByTestId('family-next')).toContainText('Als Nächstes: «');
  await expect(page.getByTestId('family-last')).toHaveText(/Zuletzt geübt: (heute|noch nie)/);
  await audit(page);

  // data export
  await page.goto('/account');
  const download = page.waitForEvent('download');
  await page.getByTestId('export').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^klavio-.*\.json$/);
});
