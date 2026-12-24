import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('실제 Firebase 설정이 들어 있고, 라이브러리 버전이 서로 같다', () => {
  const config = read('js/firebase-config.js');
  for (const key of ['apiKey', 'authDomain', 'projectId', 'appId']) {
    expect(config, key).toMatch(new RegExp(`${key}: '.+'`));
  }
  expect(config).toContain('USE_EMULATOR = false');
  const versions = [...read('index.html').matchAll(/firebasejs\/([\d.]+)\//g)].map(([, version]) => version);
  const tested = JSON.parse(read('tests/package.json')).devDependencies.firebase;
  expect(versions).toEqual([tested, tested, tested]);
  expect(read('licenses.txt')).toContain(`Firebase JavaScript SDK ${tested}`);
});

test('쓴 글꼴과 라이브러리의 저작권 표시가 함께 올라간다', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: '오픈소스 라이선스' }).click();
  const names = ['Jason Davies', 'Mike Bostock', 'Kazuhiko Arase', 'SIL OPEN FONT LICENSE', 'Apache License'];
  for (const name of names) await expect(page.locator('body')).toContainText(name);
});

test('첫 화면은 교사 화면의 코드를 받지 않고, 없는 파일을 찾지 않는다', async ({ page }) => {
  const asked = [];
  const missing = [];
  page.on('response', (response) => {
    asked.push(new URL(response.url()).pathname);
    if (response.status() >= 400) missing.push(response.url());
  });
  await page.goto('');
  await expect(page.getByLabel('방 번호를 입력하세요')).toBeVisible();
  expect(asked.filter((path) => path.startsWith('/js/host/'))).toEqual([]);
  await page.getByRole('link', { name: '선생님 화면 열기' }).click();
  await expect(page.getByRole('button', { name: '구글로 로그인' })).toBeVisible();
  expect(missing).toEqual([]);
});

test('탭과 홈 화면 아이콘이 모두 열린다', async ({ page }) => {
  await page.goto('');
  await expect(page.getByLabel('방 번호를 입력하세요')).toBeVisible();
  const manifestUrl = await page.locator('link[rel="manifest"]').evaluate((link) => link.href);
  const manifest = await (await page.request.get(manifestUrl)).json();
  const linked = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => link.href));
  const listed = manifest.icons.map((icon) => new URL(icon.src, manifestUrl).href);
  expect(linked).toHaveLength(3);
  expect(listed).toHaveLength(3);
  for (const url of [...linked, ...listed]) {
    const response = await page.request.get(url);
    expect(response.headers()['content-type'], url).toMatch(/^image\//);
  }
});

test('예전 결과 주소는 제어판으로 이어진다', async ({ page }) => {
  await page.goto('#/host/123456/results');
  await expect(page).toHaveURL(/#\/host\/123456$/);
});
