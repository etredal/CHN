import { test, expect } from '@playwright/test';
import { hsk6ZhuangziOak as story } from '../src/data/hsk6_zhuangzi_oak';

const storyAudio = (page: import('@playwright/test').Page) => page.locator('audio[data-testid="audio-player"]');

test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:5174');
  await page.getByText(story.title.cn).click();
});

test('opening a word while the story plays pauses it there; closing carries on', async ({ page }) => {
  await page.locator('button[title="Play"]').click();
  await expect.poll(() => storyAudio(page).evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(1);

  await page.locator('.story-sentence .word-token').nth(30).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => storyAudio(page).evaluate((el: HTMLAudioElement) => el.paused)).toBe(true);
  const pausedAt = await storyAudio(page).evaluate((el: HTMLAudioElement) => el.currentTime);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => storyAudio(page).evaluate((el: HTMLAudioElement) => el.paused)).toBe(false);
  // Carries on from where it stopped, not from the start or the word.
  const resumedAt = await storyAudio(page).evaluate((el: HTMLAudioElement) => el.currentTime);
  expect(Math.abs(resumedAt - pausedAt)).toBeLessThan(1);
});

test('opening a word while paused stays paused after closing', async ({ page }) => {
  await page.locator('.story-sentence .word-token').nth(30).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await storyAudio(page).evaluate((el: HTMLAudioElement) => el.paused)).toBe(true);
});

test('resting the mouse on a word shows its pinyin and meaning, like ↑', async ({ page }) => {
  const word = page.locator('.story-sentence .word-token[data-word="木匠"]').first();
  await word.hover();
  const gloss = page.getByTestId('word-gloss');
  await expect(gloss).toBeVisible();
  await expect(gloss).toContainText('mù jiàng');
  await expect(gloss).toContainText(/carpenter/i);
  // The word itself still reads as the word.
  await expect(word).toHaveText('木匠');

  // Headings work the same way.
  await page.locator('main h2 .word-token').first().hover();
  await expect(gloss).toHaveCount(1);

  await page.mouse.move(5, 5);
  await expect(gloss).toHaveCount(0);
});

test('with English on, the title, summary and headings show theirs too', async ({ page }) => {
  await page.locator('button[title="Reading Settings"]').click();
  await page.getByText('English translation').locator('..').getByRole('button').click();
  await expect(page.locator('main h1')).toContainText(story.title.en);
  await expect(page.locator('main header')).toContainText(story.summary.en);
  await expect(page.locator('main h2').first()).toContainText(story.sections[0].partTitle.en);
});
