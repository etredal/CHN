import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { hsk5NightTrain as story } from '../src/data/hsk5_night_train';

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

const sentences = story.sections.flatMap(s => s.paragraphs).flatMap(p => p.sentences);

/** The page arrows beside the slider. */
const turn = (page: Page, dir: 'next' | 'prev') =>
  page.getByRole('button', { name: dir === 'next' ? '下一页' : '上一页' }).click();

test.describe('Picture-book reader', () => {
  test.beforeEach(async ({ page }) => {
    // Ensure the app is served at localhost:5174 (e.g. `npx vite preview --port 5174`)
    await page.goto('http://localhost:5174');
    await page.getByText(story.title.cn).click();
    await expect(page.getByTestId('story-page')).toBeVisible();
  });

  test('each page is a picture and three lines of text, with only a slider below', async ({ page }) => {
    const pageEl = page.getByTestId('story-page');
    const count = page.getByTestId('page-count');
    await expect(pageEl.locator('img')).toBeVisible();
    await expect(count).toHaveText(/^1 \/ \d+$/);
    // No player buttons: just this page's slider.
    await expect(page.getByTestId('page-bar').getByRole('slider')).toBeAttached();
    await expect(page.locator('button[title="Next Sentence"]')).toHaveCount(0);
    await expect(page.locator('button[title="Play"]')).toHaveCount(0);

    // Every page is three lines, except perhaps the last of each act; and
    // reading all the pages gives the whole story, in order.
    const total = Number((await count.innerText()).match(/\/ (\d+)/)![1]);
    const lines: number[] = [];
    let text = '';
    for (let i = 0; i < total; i++) {
      await expect(count).toHaveText(`${i + 1} / ${total}`);
      const t = page.getByTestId('page-text');
      text += (await t.innerText()).replace(/\s/g, '');
      lines.push(await t.evaluate(el => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map(rect => Math.round(rect.top))).size;
      }));
      if (i < total - 1) await turn(page, 'next');
    }
    expect(text).toBe(sentences.map(s => s.cn).join('').replace(/\s/g, ''));
    expect(Math.max(...lines)).toBe(3);
    expect(lines.filter(n => n === 3).length).toBeGreaterThanOrEqual(total - story.sections.length);

    // On the last page, there's no next; back goes back.
    await expect(page.getByRole('button', { name: '下一页' })).toBeDisabled();
    await turn(page, 'prev');
    await expect(count).toHaveText(`${total - 1} / ${total}`);
  });

  test('← / → move the highlight word by word and say each word', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __clips: unknown[] }).__clips = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        if (this.dataset.testid !== 'audio-player') {
          (window as unknown as { __clips: unknown[] }).__clips.push({ src: this.src, at: this.currentTime, rate: this.playbackRate });
        }
        return play.call(this);
      };
    });
    await page.reload();
    await page.getByText(story.title.cn).click();
    await expect(page.getByTestId('page-text')).toBeVisible();
    const count = page.getByTestId('page-count');
    const spoken = page.locator('.word-token.is-spoken');
    const words = sentences[0].tokens.filter(t => !/^[，。、：；！？“”]$/.test(t.text));
    const clips = () => page.evaluate(() => (window as unknown as { __clips: { src: string; at: number; rate: number }[] }).__clips);

    // Nothing is highlighted until the first press, which picks the first word.
    await expect(spoken).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(spoken).toHaveText(words[0].text);
    // ...and says it, from the word's own recording (not a slice of the
    // story, which runs into its neighbours), at 1x (0.6).
    await expect.poll(async () => (await clips()).length).toBe(1);
    const [clip] = await clips();
    expect(clip.src).toMatch(/audio\/words\/hsk5_night_train\.mp3$/);
    expect(clip.at).toBeCloseTo(story.wordAudio!.clips[words[0].text][0], 1);
    expect(clip.rate).toBeCloseTo(0.6);

    await page.waitForTimeout(400); // not a double press
    await page.keyboard.press('ArrowRight');
    await expect(spoken).toHaveText(words[1].text);
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowRight');
    await expect(spoken).toHaveText(words[2].text);
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowLeft');
    await expect(spoken).toHaveText(words[1].text);
    await expect.poll(async () => (await clips()).length).toBe(4);
    expect((await clips())[3].at).toBeCloseTo(story.wordAudio!.clips[words[1].text][0], 1);
    await expect(count).toHaveText(/^1 \//);

    // A quick second press is just another step, not a page turn.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(spoken).toHaveText(words[3].text);
    await expect(count).toHaveText(/^1 \//);

    // Turning the page highlights its first word; one step back from there
    // lands on page 1's last word.
    await turn(page, 'next');
    await expect(count).toHaveText(/^2 \//);
    await expect(spoken).toHaveCount(1);
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowLeft');
    await expect(count).toHaveText(/^1 \//);
    await expect(spoken).toHaveCount(1);
  });

  test('the slider moves through the page; ← / → still work after using it', async ({ page }) => {
    const spoken = page.locator('.word-token.is-spoken');
    const bar = page.getByTestId('page-bar');
    const box = (await bar.getByRole('slider').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
    await expect(spoken).toHaveCount(1);
    const mid = await spoken.innerText();
    expect(mid).not.toBe(sentences[0].tokens[0].text);
    await expect(page.locator('audio[data-testid="audio-player"]')).toHaveJSProperty('paused', true);
    // Focus left the slider, so → steps on from there.
    await page.keyboard.press('ArrowRight');
    await expect(spoken).not.toHaveText(mid);
    await expect(page.getByTestId('page-count')).toHaveText(/^1 \//);
  });

  test('speed is set in the reading settings; 1x is 0.6 of the recording', async ({ page }) => {
    const rate = () => page.locator('audio[data-testid="audio-player"]').evaluate(a => (a as HTMLAudioElement).playbackRate);
    expect(await rate()).toBeCloseTo(0.6);
    await page.locator('button[title="Reading Settings"]').click();
    await expect(page.getByRole('button', { name: '1x', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '1.25x', exact: true }).click();
    expect(await rate()).toBeCloseTo(0.75);
  });

  test.describe('on a phone', () => {
    // A narrow page, so page 1 ends early in the recording.
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('tapping the picture steps words, even quickly; the arrows turn the page', async ({ page }) => {
      const spoken = page.locator('.word-token.is-spoken');
      await page.getByTestId('tap-next').tap();
      await expect(spoken).toHaveText(sentences[0].tokens[0].text);
      await page.waitForTimeout(400);
      await page.getByTestId('tap-next').tap();
      await expect(spoken).toHaveText(sentences[0].tokens[1].text);
      await page.waitForTimeout(400);
      await page.getByTestId('tap-next').dblclick();
      await expect(spoken).toHaveText(sentences[0].tokens[3].text);
      await expect(page.getByTestId('page-count')).toHaveText(/^1 \//);
      await page.getByRole('button', { name: '下一页' }).tap();
      await expect(page.getByTestId('page-count')).toHaveText(/^2 \//);
    });

    test('Space reads on and carries on to the next page; Space again pauses', async ({ page }) => {
      // Once the story's recording is attached to the player.
      await expect(page.locator('audio[data-testid="audio-player"]')).toHaveAttribute('src', /hsk5_night_train/);
      await page.keyboard.press('Space');
      await expect(page.locator('.word-token.is-spoken')).toHaveCount(1);
      await expect(page.getByTestId('page-count')).toHaveText(/^2 \//, { timeout: 10000 });
      await page.keyboard.press('Space');
      await expect.poll(() => page.locator('audio[data-testid="audio-player"]').evaluate(a => (a as HTMLAudioElement).paused)).toBe(true);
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

    // Where each word sits along its line.
    const xs = () => page.locator('[data-testid="page-text"] .word-token').evaluateAll(els =>
      els.map(el => Math.round(el.getBoundingClientRect().left)));
    const before = await xs();

    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('sentence-gloss')).toHaveText(sentences[0].en);
    expect(await gloss.count()).toBeGreaterThan(5);
    // The glosses fit over their words: nothing moves sideways to make room.
    expect(await xs()).toEqual(before);
    // It stays after letting go; Esc hides it.
    await page.waitForTimeout(500);
    await expect(page.getByTestId('sentence-gloss')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(gloss).toHaveCount(0);
  });

  test('while reading on, holding ↑ pauses on the word; letting go reads on', async ({ page }) => {
    const audio = page.locator('audio[data-testid="audio-player"]');
    const paused = () => audio.evaluate(a => (a as HTMLAudioElement).paused);
    await expect(audio).toHaveAttribute('src', /hsk5_night_train/);
    await page.keyboard.press('Space');
    await expect(page.locator('.word-token.is-spoken')).toHaveCount(1);
    await expect.poll(paused).toBe(false);

    await page.keyboard.down('ArrowUp');
    await expect(page.getByTestId('word-gloss')).toHaveCount(1);
    await expect.poll(paused).toBe(true);
    // The gloss is over the word being read.
    const spoken = await page.locator('.word-token.is-spoken').innerText();
    await expect(page.locator('.word-token.is-spoken').locator('xpath=..').getByTestId('word-gloss')).toHaveCount(1);
    await page.waitForTimeout(600);
    expect(await page.locator('.word-token.is-spoken').innerText()).toBe(spoken);

    await page.keyboard.up('ArrowUp');
    await expect(page.getByTestId('word-gloss')).toHaveCount(0);
    await expect.poll(paused).toBe(false);
  });

  test('while paused, ↑ leaves the story paused', async ({ page }) => {
    const audio = page.locator('audio[data-testid="audio-player"]');
    await page.keyboard.down('ArrowUp');
    await page.keyboard.up('ArrowUp');
    await page.waitForTimeout(600);
    expect(await audio.evaluate(a => (a as HTMLAudioElement).paused)).toBe(true);
  });

  test('resting the mouse on a word shows the same gloss as ↑', async ({ page }) => {
    const word = page.locator('[data-testid="page-text"] .word-token').nth(3);
    await word.hover();
    const gloss = page.getByTestId('word-gloss');
    await expect(gloss).toHaveCount(1);
    await expect(gloss).toContainText(/[a-z]{3,}/);
    await page.mouse.move(5, 5);
    await expect(gloss).toHaveCount(0);
  });

  test.describe('before the recording has loaded', () => {
    // Phones and Safari don't load a story's recording until play is pressed.
    test.use({ serviceWorkers: 'block' });

    test('← / → still move the highlight', async ({ page }) => {
      await page.route('**/audio/hsk5_night_train.mp3', () => {}); // never arrives
      await page.reload();
      await page.getByText(story.title.cn).click();
      await expect(page.getByTestId('page-text')).toBeVisible();
      await expect(page.locator('audio[data-testid="audio-player"]')).toHaveAttribute('src', /hsk5_night_train/);
      const spoken = page.locator('.word-token.is-spoken');
      await page.keyboard.press('ArrowRight');
      await expect(spoken).toHaveText(sentences[0].tokens[0].text);
      await page.waitForTimeout(400);
      await page.keyboard.press('ArrowRight');
      await expect(spoken).toHaveText(sentences[0].tokens[1].text);
      await turn(page, 'next');
      await expect(page.getByTestId('page-count')).toHaveText(/^2 \//);
    });
  });
});
