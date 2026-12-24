import { expect, test } from '@playwright/test';

const LOST = '연결이 끊겼습니다. 다시 연결하는 중입니다.';
const DOCUMENTS = 'http://127.0.0.1:8080/v1/projects/demo-classlive/databases/(default)/documents';
const ADMIN = { Authorization: 'Bearer owner' };

async function device(browser, width, height) {
  return (await browser.newContext({ viewport: { width, height } })).newPage();
}

/** 문제 하나를 낸 교수 화면과, 그 문제를 보고 있는 휴대폰 */
async function start(browser) {
  const host = await device(browser, 1280, 720);
  await host.goto('#/host');
  await host.getByRole('button', { name: '구글로 로그인' }).click();
  await host.getByRole('link', { name: /^문제 내기/ }).click();
  await host.getByLabel('기본틀 이름').fill(`연결 시험 ${crypto.randomUUID()}`);
  await host.getByRole('button', { name: '방 만들기' }).click();
  await host.getByRole('link', { name: '새 문제 쓰기' }).click();
  const code = host.url().match(/\d{6}(?=\/edit)/)[0];
  await host.getByLabel('문제', { exact: true }).fill('들리나요?');
  await host.getByLabel('보기 1').fill('네');
  await host.getByLabel('보기 2').fill('아니요');
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();
  await expect(host.getByRole('heading', { name: '들리나요?' })).toBeVisible();
  const phone = await device(browser, 360, 740);
  await phone.goto(`#/r/${code}`);
  await expect(host.getByTestId('present-count')).toHaveText('1');
  return { host, phone, code };
}

const pick = (phone, name) => phone.getByRole('radio', { name, exact: false }).first().click();

test('끊긴 동안 낸 답은 연결되면 저절로 도착한다', async ({ browser }) => {
  const { host, phone } = await start(browser);
  await phone.context().setOffline(true);
  await expect(phone.getByText(LOST)).toBeVisible();
  // 보던 문제는 그대로 있고, 저장되기 전에는 제출됨으로 보이지 않는다.
  await pick(phone, '네');
  await phone.getByRole('button', { name: '제출하기' }).click();
  await expect(phone.getByText('연결되면 저절로 보냅니다. 이 화면을 닫지 마세요.')).toBeVisible();
  await expect(phone.getByRole('button', { name: '제출됨' })).toHaveCount(0);
  await phone.context().setOffline(false);
  await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByText(LOST)).toHaveCount(0);
  await expect(host.getByTestId('answer-count')).toHaveText('1');
});

test('끊긴 동안 마감되면 답이 저장되지 않았다고 알린다', async ({ browser }) => {
  const { host, phone } = await start(browser);
  await phone.context().setOffline(true);
  await expect(phone.getByText(LOST)).toBeVisible();
  await pick(phone, '네');
  await phone.getByRole('button', { name: '제출하기' }).click();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByText('모든 문제를 냈습니다')).toBeVisible();
  await phone.context().setOffline(false);
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByText('마감된 뒤에 도착해 저장되지 않았습니다.')).toBeVisible();
  await expect(host.getByTestId('answer-count')).toHaveText('0');
  // 마감을 취소하면 고른 답을 바로 낼 수 있다.
  await host.getByRole('button', { name: '마감 취소' }).click();
  await phone.getByRole('button', { name: '제출하기' }).click();
  await expect(host.getByTestId('answer-count')).toHaveText('1');
});

test('교수 화면이 끊겨도 보던 통계가 남고, 이어지면 밀린 답과 누른 버튼이 반영된다', async ({ browser }) => {
  const { host, phone } = await start(browser);
  await host.context().setOffline(true);
  await expect(host.getByText(LOST)).toBeVisible();
  await expect(host.getByRole('heading', { name: '들리나요?' })).toBeVisible();
  await pick(phone, '네');
  await phone.getByRole('button', { name: '제출하기' }).click();
  await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.context().setOffline(false);
  await expect(host.getByTestId('answer-count')).toHaveText('1', { timeout: 20_000 });
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible({ timeout: 20_000 });
  await expect(host.getByText(LOST)).toHaveCount(0);
});

test('휴대폰을 오래 껐다 켜면 바로 새로 연결하고, 막혀 있으면 되풀이해 시도한다', async ({ browser }) => {
  test.setTimeout(60_000);
  const { host, phone } = await start(browser);
  // 와이파이는 잡혀 있지만 인터넷이 안 되는 곳에서 화면을 다시 켠 상황
  await phone.context().route(/google\.firestore/, (route) => route.abort());
  await phone.evaluate(() => {
    const show = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    show(true);
    const now = Date.now;
    Date.now = () => now() + 60_000;
    show(false);
  });
  await expect(phone.getByText(LOST)).toBeVisible();
  await expect(phone.getByRole('heading', { name: '들리나요?' })).toBeVisible();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await phone.context().unroute(/google\.firestore/);
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible({ timeout: 25_000 });
  await expect(phone.getByText(LOST)).toHaveCount(0);
});

test('답 120개가 한꺼번에 들어와도 교수 화면에 모두 보인다', async ({ browser }) => {
  const { host, code } = await start(browser);
  const room = await (await host.request.get(`${DOCUMENTS}/rooms/${code}`, { headers: ADMIN })).json();
  const question = room.fields.live.mapValue.fields.questionId.stringValue;
  const sent = await Promise.all(
    Array.from({ length: 120 }, (_, index) =>
      host.request.post(`${DOCUMENTS}/rooms/${code}/questions/${question}/answers`, {
        headers: ADMIN,
        data: {
          fields: {
            value: { integerValue: index % 2 },
            at: { timestampValue: new Date().toISOString() },
          },
        },
      }),
    ),
  );
  expect(sent.every((response) => response.ok())).toBe(true);
  await expect(host.getByTestId('answer-count')).toHaveText('120');
  await expect(host.getByTestId('present-count')).toHaveText('121');
  await expect(host.getByRole('listitem').filter({ hasText: '아니요' })).toContainText('60명');
});

test('배포로 사라진 파일을 찾으면 한 번만 새로고침하고, 그래도 없으면 할 일을 알린다', async ({
  browser,
}) => {
  const page = await device(browser, 360, 740);
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto('');
  await page.context().route(/js\/host\/host\.js/, (route) => route.fulfill({ status: 404 }));
  await page.getByRole('link', { name: '선생님 화면 열기' }).click();
  await expect(page.getByText('화면을 불러오지 못했습니다')).toBeVisible();
  await expect.poll(() => loads).toBe(2);
  await page.context().unroute(/js\/host\/host\.js/);
  await page.getByRole('button', { name: '다시 열기' }).click();
  await expect(page.getByRole('button', { name: '구글로 로그인' })).toBeVisible();
});
