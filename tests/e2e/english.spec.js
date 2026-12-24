import { expect, test } from '@playwright/test';

const SCREEN = { width: 1280, height: 720 };
const PHONE = { width: 360, height: 740 };

/** 시험용 브라우저에는 번역기가 없어 정해 둔 말로 옮기는 가짜를 넣는다. */
async function fakeTranslator(context) {
  await context.addInitScript(() => {
    const words = {
      '하늘은 무슨 색인가요?': 'What color is the sky?',
      파랑: 'Blue',
      빨강: 'Red',
      '바다는 무슨 색인가요?': 'What color is the sea?',
    };
    Object.assign(globalThis, {
      Translator: {
        availability: async () => 'available',
        create: async () => ({ translate: async (text) => words[text] ?? 'Another question' }),
      },
    });
  });
}

async function device(browser, viewport, translator = false) {
  const context = await browser.newContext({ viewport });
  if (translator) await fakeTranslator(context);
  return context.newPage();
}

const english = (page) => page.getByRole('button', { name: 'English' }).click();
const height = (page) => page.evaluate(() => document.documentElement.scrollHeight);
const HANGUL = /[\uAC00-\uD7A3]/;
/** 언어 버튼 말고는 한국어가 보이지 않아야 한다. */
async function expectEnglish(page) {
  const text = await page.evaluate(() => document.body.innerText.replaceAll('한국어', ''));
  expect(text).not.toMatch(HANGUL);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

test('영어를 고르면 문제까지 영어로 보이고, 고친 영어는 다음에도 남는다', async ({ browser }) => {
  const host = await device(browser, SCREEN, true);
  await host.goto('#/host');
  await english(host);
  await expectEnglish(host);
  await host.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(host.getByRole('navigation', { name: 'Home' })).toBeVisible();
  await expectEnglish(host);

  // 한국어로 문제를 쓴다.
  await host.getByRole('button', { name: '한국어' }).click();
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  await host.getByLabel('문제', { exact: true }).fill('하늘은 무슨 색인가요?');
  await host.getByLabel('보기 1').fill('파랑');
  await host.getByLabel('보기 2').fill('빨강');
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('button', { name: /하늘은 무슨 색인가요/ }).first()).toBeVisible();

  // 영어로 바꾸면 저절로 옮겨진다.
  await host.getByRole('link', { name: '클래스라이브' }).click();
  await english(host);
  await host.getByRole('link', { name: /^Create Questions/ }).click();
  await host
    .getByRole('button', { name: /What color is the sky/ })
    .first()
    .click();
  await expect(host.getByRole('textbox', { name: 'Option 1' })).toHaveValue('Blue');
  await expect(host.getByText('한국어: 파랑')).toHaveCount(0);
  await expect(host.getByText('Korean: 파랑')).toBeVisible();

  await expect(host.getByRole('group', { name: 'Question type' })).toHaveText(
    /Multiple choice\s*Scale 1–5\s*Short answer/,
  );

  // 영어만 고치면 한국어는 그대로다.
  await host.getByRole('textbox', { name: 'Option 1' }).fill('Sky blue');
  await host.getByRole('button', { name: 'Save changes' }).click();
  await expect(host.getByText('Changes saved.')).toBeVisible();
  await host.reload();
  await host
    .getByRole('button', { name: /What color is the sky/ })
    .first()
    .click();
  await expect(host.getByRole('textbox', { name: 'Option 1' })).toHaveValue('Sky blue');
  await host.getByRole('link', { name: 'ClassLive' }).click();
  await host.getByRole('button', { name: '한국어' }).click();
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  await host
    .getByRole('button', { name: /하늘은 무슨 색인가요/ })
    .first()
    .click();
  await expect(host.getByLabel('보기 1')).toHaveValue('파랑');

  // 한국어 문제를 고치면 그 부분만 새로 옮기고, 고친 영어는 남는다.
  await host.getByLabel('문제', { exact: true }).fill('바다는 무슨 색인가요?');
  await host.getByRole('button', { name: '고친 내용 저장' }).click();
  await host.getByRole('link', { name: '클래스라이브' }).click();
  await english(host);
  await host.getByRole('link', { name: /^Create Questions/ }).click();
  await host
    .getByRole('button', { name: /What color is the sea/ })
    .first()
    .click();
  await expect(host.getByRole('textbox', { name: 'Option 1' })).toHaveValue('Sky blue');

  // 방을 열면 학생이 저마다 고른 말로 본다. 번역기가 없는 휴대폰에서도 보인다.
  await host.getByRole('link', { name: 'Run a Quiz' }).click();
  await host.getByRole('button', { name: /^Questions not in a group/ }).click();
  await host.getByRole('checkbox', { name: 'What color is the sea?' }).first().check();
  await host.getByRole('button', { name: 'Add 1 question' }).click();
  await host.getByLabel('Template name').fill(`Test ${crypto.randomUUID().slice(0, 8)}`);
  await host.getByRole('button', { name: 'Create room with 1 question' }).click();
  await expect(host.getByRole('button', { name: 'Start quiz' })).toBeVisible();
  await expectEnglish(host);
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  const code = host.url().match(/#\/host\/(\d{6})/)[1];

  const [phone, korean] = [await device(browser, PHONE), await device(browser, PHONE)];
  for (const page of [phone, korean]) await page.goto(`#/r/${code}`);
  await english(phone);
  await expect(phone.getByText('The quiz will start soon')).toBeVisible();
  await expectEnglish(phone);
  await host.getByRole('button', { name: 'Start quiz' }).click();
  await expect(phone.getByRole('heading', { name: 'What color is the sea?' })).toBeVisible();
  await expect(korean.getByRole('heading', { name: '바다는 무슨 색인가요?' })).toBeVisible();
  await expectEnglish(phone);
  await phone.getByRole('radio', { name: 'Sky blue' }).click();
  await phone.getByRole('button', { name: 'Submit' }).click();
  await korean.getByRole('radio', { name: '파랑' }).click();
  await korean.getByRole('button', { name: '제출하기' }).click();
  await expect(host.getByTestId('answer-count')).toHaveText('2');
  await expectEnglish(host);
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  await host.getByRole('button', { name: 'Close voting' }).click();
  await expect(phone.getByText('Voting is closed')).toBeVisible();
  await expect(host.getByRole('button', { name: 'End room' })).toBeVisible();
  await expectEnglish(host);
  // 강의실 창도 같은 말로 열린다.
  const opening = host.waitForEvent('popup');
  await host.getByRole('button', { name: 'Open classroom window' }).click();
  const screen = await opening;
  await expect(screen.getByRole('heading', { name: 'What color is the sea?' })).toBeVisible();
  await expectEnglish(screen);

  // 결과도 영어로 본다.
  await host.goto(`#/host/previous/${code}/results`);
  await expect(host.getByRole('heading', { name: '1. What color is the sea?' })).toBeVisible();
  await expect(host.getByText('Sky blue')).toBeVisible();
  await expectEnglish(host);
  await host.goto(`#/host/previous/${code}`);
  await expect(host.getByRole('button', { name: 'Open new room' })).toBeVisible();
});

test('번역기가 없는 브라우저에서는 까닭을 알리고, 직접 쓴 영어를 저장한다', async ({ browser }) => {
  const host = await device(browser, PHONE);
  // 시험용 브라우저에 번역기가 들어 있어도 없는 것으로 본다.
  await host.addInitScript(() => Reflect.deleteProperty(globalThis, 'Translator'));
  await host.goto('#/host');
  await host.getByRole('button', { name: '구글로 로그인' }).click();
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  await host.getByRole('button', { name: '문제 출제' }).click();
  await host.getByLabel('문제', { exact: true }).fill('번역기 없는 문제');
  await host.getByRole('group', { name: '문제 유형' }).getByRole('button', { name: '주관식' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await host.getByRole('link', { name: '클래스라이브' }).click();
  await english(host);
  await host.getByRole('link', { name: /^Create Questions/ }).click();
  await expect(host.getByText('This browser cannot translate')).toBeVisible();
  await host.getByRole('button', { name: 'Edit 번역기 없는 문제' }).first().click();
  await host.getByLabel('Question', { exact: true }).fill('A question without a translator');
  await host.getByRole('button', { name: 'Save changes' }).click();
  await expect(host.getByText('A question without a translator').first()).toBeVisible();
  await host.getByRole('link', { name: 'ClassLive' }).click();
  await host.getByRole('button', { name: '한국어' }).click();
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  await expect(host.getByText('번역기 없는 문제').first()).toBeVisible();
});
