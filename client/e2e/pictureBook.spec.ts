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

  test('each page is a picture and three lines of text, with its own bar', async ({ page }) => {
    const pageEl = page.getByTestId('story-page');
    const bar = page.getByTestId('page-bar');
    await expect(pageEl.locator('img')).toBeVisible();
    await expect(bar).toContainText(/1 \/ \d+/);
    // The story's usual audio bar is replaced, not doubled.
    await expect(page.locator('button[title="Next Sentence"]')).toHaveCount(0);

    // Every page is three lines, except perhaps the last of each act; and
    // reading all the pages gives the whole story, in order.
    const count = Number((await bar.innerText()).match(/\/ (\d+)/)![1]);
    const lines: number[] = [];
    let text = '';
    for (let i = 0; i < count; i++) {
      await expect(bar).toContainText(`${i + 1} / ${count}`);
      const t = page.getByTestId('page-text');
      text += (await t.innerText()).replace(/\s/g, '');
      lines.push(await t.evaluate(el => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map(rect => Math.round(rect.top))).size;
      }));
      if (i < count - 1) await page.keyboard.press('ArrowRight');
    }
    expect(text).toBe(sentences.map(s => s.cn).join('').replace(/\s/g, ''));
    expect(Math.max(...lines)).toBe(3);
    expect(lines.filter(n => n === 3).length).toBeGreaterThanOrEqual(count - story.sections.length);

    // ← and the arrow buttons turn pages back.
    await page.keyboard.press('ArrowLeft');
    await expect(bar).toContainText(`${count - 1} / ${count}`);
    await bar.getByRole('button', { name: '上一页' }).click();
    await expect(bar).toContainText(`${count - 2} / ${count}`);
  });

  test.describe('on a phone', () => {
    // A narrow page, so page 1 ends early in the recording.
    test.use({ viewport: { width: 390, height: 844 } });

    test('playing reads word by word and carries on to the next page', async ({ page }) => {
      const bar = page.getByTestId('page-bar');
      // Start near the end of page 1, then play on past it.
      const scrub = bar.locator('input[type=range]');
      const [min, max] = [Number(await scrub.getAttribute('min')), Number(await scrub.getAttribute('max'))];
      // A value on the slider's 0.05 s steps.
      await scrub.fill((min + Math.floor((max - 1.5 - min) / 0.05) * 0.05).toFixed(2));
      await bar.locator('button[title="Play"]').click();
      await expect(page.locator('.word-token.is-spoken')).toHaveCount(1);
      await expect(bar).toContainText(/2 \/ \d+/, { timeout: 6000 });
      await expect(bar.locator('button[title="Pause"]')).toBeVisible();
      await bar.locator('button[title="Pause"]').click();
    });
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
