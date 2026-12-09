import { test, expect } from '@playwright/test';
import { hsk5NightTrain as story } from '../src/data/hsk5_night_train';

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

const sentences = story.sections.flatMap(s => s.paragraphs).flatMap(p => p.sentences);

test.describe('Picture-book reader', () => {
  test.beforeEach(async ({ page }) => {
    // Ensure the app is served at localhost:5174 (e.g. `npx vite preview --port 5174`)
    await page.goto('http://localhost:5174');
    await page.getByText(story.title.cn).click();
    await expect(page.getByTestId('story-page')).toBeVisible();
  });

  test('each page is a picture and a few lines of text, with its own bar', async ({ page }) => {
    const pageEl = page.getByTestId('story-page');
    await expect(pageEl.locator('img')).toBeVisible();
    await expect(pageEl.locator('.story-sentence').first()).toHaveText(sentences[0].cn);
    const chars = (await pageEl.locator('.story-sentence').allInnerTexts()).join('').length;
    expect(chars).toBeLessThanOrEqual(80);

    const bar = page.getByTestId('page-bar');
    await expect(bar).toContainText(/1 \/ \d+/);
    // The story's usual audio bar is replaced, not doubled.
    await expect(page.locator('button[title="Next Sentence"]')).toHaveCount(0);

    // → and the arrow button turn pages; ← goes back.
    await page.keyboard.press('ArrowRight');
    await expect(bar).toContainText(/2 \/ \d+/);
    await expect(pageEl.locator('.story-sentence').first()).toHaveText(sentences[1].cn);
    await bar.getByRole('button', { name: '下一页' }).click();
    await expect(bar).toContainText(/3 \/ \d+/);
    await page.keyboard.press('ArrowLeft');
    await expect(bar).toContainText(/2 \/ \d+/);
  });

  test('playing reads word by word and carries on to the next page', async ({ page }) => {
    const bar = page.getByTestId('page-bar');
    await bar.locator('button[title="Play"]').click();
    await expect(page.locator('.word-token.is-spoken')).toHaveCount(1);
    // Page 1's audio ends at the first sentence's end; then page 2 shows.
    await expect(bar).toContainText(/2 \/ \d+/, { timeout: (sentences[0].endTime + 4) * 1000 });
    await expect(bar.locator('button[title="Pause"]')).toBeVisible();
    await bar.locator('button[title="Pause"]').click();
  });

  test('↑ held explains the word; ↑ twice explains the whole sentence', async ({ page }) => {
    const gloss = page.getByTestId('word-gloss');
    await expect(gloss).toHaveCount(0);

    await page.keyboard.down('ArrowUp');
    await expect(gloss).toHaveCount(1);
    await expect(gloss).toContainText(sentences[0].tokens[0].pinyin);
    await expect(gloss).toContainText(/[a-z]{3,}/);
    await page.keyboard.up('ArrowUp');
    await expect(gloss).toHaveCount(0);

    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('sentence-gloss')).toHaveText(sentences[0].en);
    expect(await gloss.count()).toBeGreaterThan(5);
    // It stays after letting go; Esc hides it.
    await page.waitForTimeout(500);
    await expect(page.getByTestId('sentence-gloss')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(gloss).toHaveCount(0);
  });
});
