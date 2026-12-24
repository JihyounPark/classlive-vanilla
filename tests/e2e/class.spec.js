import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const PHONE = { width: 360, height: 740 };
const SCREEN = { width: 1280, height: 720 };
const DOCUMENTS = 'http://127.0.0.1:8080/v1/projects/demo-classlive/databases/(default)/documents';
const ADMIN = { Authorization: 'Bearer owner' };
const OPTIONS = ['완전히 이해했어요', '대체로 이해했어요', '조금 헷갈려요', '거의 모르겠어요'];

/** 서로 다른 기기처럼 저장 공간을 나눠 연다. */
async function device(browser, viewport) {
  return (await browser.newContext({ viewport })).newPage();
}

async function expectNoSideScroll(page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

async function signIn(host) {
  await host.goto('#/host');
  await host.getByRole('button', { name: '구글로 로그인' }).click();
  await expect(host.getByRole('navigation', { name: '홈' })).toBeVisible();
}

/** 로그인하고 방을 만든 뒤 방 번호를 돌려준다. 같은 이름의 기본틀은 만들 수 없어 이름을 매번 다르게 한다. */
async function openRoom(host, title = `시험 수업 ${crypto.randomUUID().slice(0, 8)}`) {
  await signIn(host);
  await host.getByRole('link', { name: /^문제 내기/ }).click();
  await host.getByLabel('기본틀 이름').fill(title);
  await host.getByRole('button', { name: '방 만들기' }).click();
  await expect(host.getByRole('link', { name: '새 문제 쓰기' })).toBeVisible();
  return codeOf(host);
}

/** 지금 연 방의 번호 */
const codeOf = (host) => host.url().match(/#\/host\/(?:previous\/)?(\d{6})/)[1];

/** 방에 문제를 쓰는 화면으로 간다. 답을 받는 중에는 들어갈 수 없다. */
async function openEditor(host) {
  await host.goto(`#/host/${codeOf(host)}/edit`);
  await expect(host.getByRole('heading', { name: '문제 목록' })).toBeVisible();
}

async function write(host, text, options) {
  await host.getByLabel('문제', { exact: true }).fill(text);
  for (const [index, option] of options.entries()) {
    await host.getByLabel(`보기 ${index + 1}`).fill(option);
  }
}

async function save(host, text, options) {
  await write(host, text, options);
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem').filter({ hasText: text })).toBeVisible();
}

async function ask(host, text, options) {
  await openEditor(host);
  await write(host, text, options);
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();
  await expect(host.getByRole('heading', { name: text })).toBeVisible();
}

/** 편집을 마치고 제어판으로 돌아온다. */
async function openPanel(host) {
  await host.getByRole('link', { name: '제어판' }).click();
  await expect(host.getByRole('button', { name: '퀴즈 시작' })).toBeVisible();
}

/** 강의실 화면에 지금 보일 것을 고른다. */
const show = (host, what) =>
  host.getByRole('group', { name: '지금 보일 것' }).getByRole('button', { name: what, exact: true }).click();

/** 이전 방에서 이 방의 줄 */
const roomRow = (host, code) =>
  host.getByRole('list', { name: '이 기본틀로 연 방' }).getByRole('listitem').filter({ hasText: code });

/** 이전 방의 ⋯ 메뉴에서 이 방의 답을 모두 지운다. */
async function clearAnswers(host, code, expected) {
  await roomRow(host, code)
    .getByRole('button', { name: /다른 메뉴$/ })
    .click();
  await host.getByRole('button', { name: '답 전체 삭제' }).click();
  await expect(host.getByRole('dialog')).toContainText(expected);
  await host.getByRole('button', { name: '답 지우기' }).click();
  await expect(host.getByText('답을 모두 지웠습니다.')).toBeVisible();
}

async function answer(phone, option) {
  await phone.getByRole('radio', { name: option }).click();
  await phone.getByRole('button', { name: /제출하기|이 답으로 바꾸기/ }).click();
  await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
}

test('다른 기기의 답이 선생님 화면에 바로 모인다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  const phones = [await device(browser, PHONE), await device(browser, PHONE), await device(browser, PHONE)];
  const [phone, second, third] = phones;

  await phone.goto('');
  await phone.getByLabel('방 번호를 입력하세요').fill(code);
  await phone.getByRole('button', { name: '들어가기' }).click();
  await second.goto(`#/r/${code}`);
  await third.goto(`#/r/${code}`);
  for (const page of phones) await expect(page.getByText('곧 문제가 시작됩니다')).toBeVisible();

  await ask(host, '얼마나 이해했나요?', OPTIONS);
  const count = host.getByTestId('answer-count');
  await answer(phone, '조금 헷갈려요');
  await expect(count).toHaveText('1');
  await Promise.all([answer(second, '조금 헷갈려요'), answer(third, '완전히 이해했어요')]);
  await expect(count).toHaveText('3');
  await expectNoSideScroll(phone);

  // 답을 고쳐도 응답 수는 늘지 않는다.
  await answer(third, '대체로 이해했어요');
  await expect(count).toHaveText('3');

  // 교수 화면에는 답을 받는 동안에도 통계가 보인다.
  await expect(host.getByRole('listitem').filter({ hasText: '조금 헷갈려요' })).toContainText('2명');
  await expect(host.getByRole('listitem').filter({ hasText: '완전히' })).toContainText('0명');

  await show(host, '문제+결과');
  // 원그래프로 바꿔도 같은 결과가 보이고, 새로고침해도 고른 모양이 남는다.
  await host.getByRole('button', { name: '원', exact: true }).click();
  await expect(host.getByRole('img', { name: '원그래프' })).toBeVisible();
  await expect(host.getByRole('listitem').filter({ hasText: '조금 헷갈려요' })).toContainText('2명');
  await host.reload();
  await expect(host.getByRole('img', { name: '원그래프' })).toBeVisible();
  await host.getByRole('button', { name: '막대', exact: true }).click();

  // 새로고침해도 낸 답과 진행 중이던 문제가 남는다.
  await phone.reload();
  await expect(phone.getByRole('radio', { name: '조금 헷갈려요' })).toBeChecked();
  await host.reload();
  await expect(count).toHaveText('3');

  // 고르기만 하고 내지 않은 답은 마감 뒤에 낸 답으로 보이지 않는다.
  await phone.getByRole('radio', { name: '거의 모르겠어요' }).click();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible();
  await expect(phone.getByRole('radio', { name: '조금 헷갈려요' })).toBeChecked();

  // 새 문제에서는 처음부터 다시 답한다.
  await ask(host, 'CSS는 글자 색을 바꾼다.', ['O', 'X']);
  await expect(phone.getByRole('radio')).toHaveCount(2);
  await expect(phone.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(count).toHaveText('0');
});

/** 강의실 창을 연다. */
async function openScreen(host) {
  const opening = host.waitForEvent('popup');
  await host.getByRole('button', { name: '강의실 창 열기' }).click();
  const screen = await opening;
  await screen.setViewportSize(SCREEN);
  await expect(host.getByText('창 열림')).toBeVisible();
  return screen;
}
const height = (page) => page.evaluate(() => document.documentElement.scrollHeight);

test('강의실 화면은 한 칸에서 고른 대로만 바뀐다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await write(host, '첫 문제', OPTIONS);
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(1);
  await save(host, '둘째 문제', OPTIONS);
  await save(host, '셋째 문제', OPTIONS);
  await openPanel(host);
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  await expect(host.getByText('창 닫힘')).toBeVisible();
  // 시작하기 전에는 QR만 보일 수 있다.
  await expect(host.getByRole('button', { name: '문제만' })).toBeDisabled();

  const screen = await openScreen(host);
  await expect(screen.getByRole('img', { name: `방 번호 ${code}` })).toBeVisible();
  const [phone, idle] = [await device(browser, PHONE), await device(browser, PHONE)];
  for (const page of [phone, idle]) {
    await page.goto(`#/r/${code}`);
    await expect(page.getByText('곧 문제가 시작됩니다')).toBeVisible();
  }

  // 기본은 문제만. 교수 화면에는 통계가 늘 보이고, 답하지 않은 학생도 전체 인원에 든다.
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await answer(phone, '조금 헷갈려요');
  for (const page of [host, screen]) {
    await expect(page.getByTestId('answer-count')).toHaveText('1');
    await expect(page.getByTestId('present-count')).toHaveText('2');
    await expect(page.getByText('조금 헷갈려요')).toBeVisible();
    expect(await height(page)).toBeLessThanOrEqual(SCREEN.height);
  }
  await expect(host.getByText('%')).toHaveCount(4);
  await expect(screen.getByText('%')).toHaveCount(0);
  await expect(screen.getByRole('button', { name: /마감|QR|차트/ })).toHaveCount(0);
  // 제어판의 작은 화면은 강의실 화면과 같은 내용이다.
  const small = host.frameLocator('iframe[title="강의실 화면 미리 보기"]');
  await expect(small.getByRole('heading', { name: '첫 문제' })).toBeVisible();
  await expect(small.getByText('%')).toHaveCount(0);

  // 마감하면 결과로 바뀐다. 정답은 교수에게만 보이다가, 표시해야 강의실에 나온다.
  await expect(host.getByRole('checkbox', { name: '한 문제가 끝나면 결과 표시하기' })).toBeChecked();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(screen.getByText('%')).toHaveCount(4);
  await expect(small.getByText('%')).toHaveCount(4);
  await expect(host.getByText('✓ 정답')).toBeVisible();
  await expect(screen.getByText(/정답/)).toHaveCount(0);
  await host.getByRole('checkbox', { name: '정답 표시' }).check();
  await expect(screen.getByText('✓ 정답')).toBeVisible();
  await expect(host.getByRole('group', { name: '차트 모양' })).toBeVisible();

  // 셋 가운데 하나만 보인다. QR을 띄워도 문제로 바로 돌아온다.
  await show(host, 'QR');
  await expect(screen.getByRole('img', { name: `${code}번 방 입장 QR 코드` })).toBeVisible();
  await expect(host.getByRole('group', { name: '차트 모양' })).toHaveCount(0);
  await show(host, '문제만');
  await expect(screen.getByRole('heading', { name: '첫 문제' })).toBeVisible();
  await expect(screen.getByText('%')).toHaveCount(0);

  // 체크를 풀면 마감해도 문제만 보인 채로 기다린다.
  await host.getByRole('checkbox', { name: '한 문제가 끝나면 결과 표시하기' }).uncheck();
  await host.getByRole('button', { name: '다음 문제 (2번)' }).click();
  await expect(screen.getByRole('heading', { name: '둘째 문제' })).toBeVisible();
  await answer(phone, '조금 헷갈려요');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible();
  await expect(screen.getByText('마감', { exact: true })).toBeVisible();
  await expect(screen.getByText('%')).toHaveCount(0);

  // 다음 문제부터 투표 중에도 결과를 보이게 고르면 처음부터 보이고, 새로고침해도 남는다.
  await show(host, '문제+결과');
  await host.getByRole('checkbox', { name: '다음 문제부터 투표 중에도 결과 보이기' }).check();
  await host.reload();
  await expect(host.getByRole('checkbox', { name: '다음 문제부터 투표 중에도 결과 보이기' })).toBeChecked();
  await host.getByRole('button', { name: '다음 문제 (3번)' }).click();
  await expect(screen.getByRole('heading', { name: '셋째 문제' })).toBeVisible();
  await expect(screen.getByText('%')).toHaveCount(4);

  // 창을 닫으면 제어판이 알아챈다.
  await screen.close();
  await expect(host.getByText('창 닫힘')).toBeVisible();
});

test('같은 브라우저에서 학생 화면을 열어도 선생님 로그인이 유지된다', async ({ context }) => {
  const host = await context.newPage();
  const code = await openRoom(host);
  await ask(host, '얼마나 이해했나요?', OPTIONS);
  const phone = await context.newPage();
  await phone.goto(`#/r/${code}`);
  await answer(phone, '완전히 이해했어요');
  await expect(host.getByTestId('answer-count')).toHaveText('1');
  await host.reload();
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible();
});

test('없는 방은 알려 준다', async ({ page }) => {
  await signIn(page);
  await page.goto('#/host/0000');
  await expect(page.getByText('0000번 방을 열 수 없습니다')).toBeVisible();
});

test('없는 방 번호는 다시 입력하게 안내한다', async ({ page }) => {
  await page.goto('#/r/0000');
  await expect(page.getByText('0000번 방을 찾을 수 없습니다')).toBeVisible();
  await page.getByRole('link', { name: '번호 다시 입력' }).click();
  await expect(page.getByLabel('방 번호를 입력하세요')).toBeVisible();
});

test('인터넷이 없으면 알리고, 연결되면 저절로 들어간다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  const phone = await device(browser, PHONE);
  await phone.goto('');
  await phone.getByLabel('방 번호를 입력하세요').fill(code);
  await phone.context().setOffline(true);
  await phone.getByRole('button', { name: '들어가기' }).click();
  await expect(phone.getByText('인터넷에 연결하는 중')).toBeVisible({ timeout: 20_000 });
  await phone.context().setOffline(false);
  await expect(phone.getByText('곧 문제가 시작됩니다')).toBeVisible({ timeout: 20_000 });
});

test('공유 화면은 1280×720에서 스크롤 없이 크게 보인다', async ({ browser }) => {
  const page = await device(browser, SCREEN);
  const room = await openRoom(page);
  expect(await height(page)).toBeLessThanOrEqual(SCREEN.height);
  // 강의실 화면의 QR과 방 번호가 겹치거나 잘리지 않고, 스크롤 없이 보여야 한다.
  const screen = await openScreen(page);
  const qr = await screen.getByRole('img', { name: `${room}번 방 입장 QR 코드` }).boundingBox();
  const number = await screen.getByRole('img', { name: `방 번호 ${room}` }).boundingBox();
  expect(qr.width).toBeGreaterThanOrEqual(400);
  expect(qr.x + qr.width).toBeLessThan(number.x);
  expect(number.x + number.width).toBeLessThanOrEqual(SCREEN.width);
  expect(await height(screen)).toBeLessThanOrEqual(SCREEN.height);
  await ask(page, '오늘 수업, 지금까지 얼마나 이해했나요?', OPTIONS);
  await show(page, '문제+결과');
  await expect(screen.getByText('%')).toHaveCount(4);
  expect(await height(screen)).toBeLessThanOrEqual(SCREEN.height);
  const size = await screen
    .getByRole('heading', { level: 1 })
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(size).toBeGreaterThanOrEqual(40);
  // 원그래프도 한 화면에 들어간다.
  await page.getByRole('button', { name: '원', exact: true }).click();
  for (const each of [page, screen]) {
    await expect(each.getByRole('img', { name: '원그래프' })).toBeVisible();
    expect(await height(each)).toBeLessThanOrEqual(SCREEN.height);
  }
});

test('선생님 화면도 휴대폰에서 옆으로 밀리지 않는다', async ({ browser }) => {
  const page = await device(browser, PHONE);
  await page.goto('#/host');
  await expectNoSideScroll(page);
  await openRoom(page);
  await expectNoSideScroll(page);
  await openEditor(page);
  await expectNoSideScroll(page);
  // 좁은 화면에서 버튼 글자가 세로로 꺾이지 않는다.
  expect((await page.getByRole('button', { name: '목록에 저장' }).boundingBox()).height).toBeLessThan(70);
  await save(page, '먼저 넣은 문제', ['O', 'X']);
  await openPanel(page);
  await expect(page.getByRole('img', { name: /입장 QR 코드/ })).toBeVisible();
  await expectNoSideScroll(page);
  // QR을 지나 내려가지 않아도 시작할 수 있다.
  await expect(page.getByRole('button', { name: '퀴즈 시작' })).toBeInViewport({ ratio: 1 });
  await ask(page, '얼마나 이해했나요?', OPTIONS);
  await expectNoSideScroll(page);
  await page.getByRole('tab', { name: '강의실 화면' }).click();
  await show(page, '문제+결과');
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: '원', exact: true }).click();
  await page.getByRole('tab', { name: '진행' }).click();
  await expect(page.getByRole('img', { name: '원그래프' })).toBeVisible();
  await expectNoSideScroll(page);
  await page.getByRole('tab', { name: '강의실 화면' }).click();
  await page.getByRole('button', { name: '막대', exact: true }).click();
  await page.getByRole('tab', { name: '진행' }).click();
  // 보기 글자가 한 글자씩 세로로 꺾이지 않아야 한다.
  const box = await page.getByText('완전히 이해했어요').boundingBox();
  expect(box.height).toBeLessThan(60);
  // 통계를 보는 동안에도 진행 버튼이 손에 닿는다.
  await page.getByRole('button', { name: '지금 마감' }).click();
  for (const name of ['마감 취소', '토론하고 다시 투표']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await expectNoSideScroll(page);
  // 나가는 버튼은 오른쪽 위 메뉴에 있다.
  await page.getByRole('button', { name: '나가기와 다른 메뉴' }).click();
  await expect(page.getByRole('button', { name: '투표 종료하고 나가기' })).toBeInViewport({ ratio: 1 });
  await expectNoSideScroll(page);
});

test('척도 문제는 점수 분포와 평균을 보여 준다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await host.getByRole('button', { name: '척도 1~5' }).click();
  await host.getByLabel('문제', { exact: true }).fill('오늘 수업이 도움이 됐나요?');
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();
  const phones = [await device(browser, PHONE), await device(browser, PHONE)];
  for (const [index, phone] of phones.entries()) {
    await phone.goto(`#/r/${code}`);
    await expect(phone.getByText('5 매우 그렇다')).toBeVisible();
    await answer(phone, index === 0 ? '4' : '5');
    await expectNoSideScroll(phone);
  }
  await expect(host.getByTestId('answer-count')).toHaveText('2');
  await expect(host.getByTestId('average')).toHaveText('4.5');
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(SCREEN.height);
});

test('주관식 답은 워드클라우드로 모이고, 선생님이 숨길 수 있다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await host.getByRole('button', { name: '주관식' }).click();
  await host.getByLabel('문제', { exact: true }).fill('오늘 수업을 한 단어로?');
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();

  const texts = ['웹 앱', '웹앱 ', '어려워요'];
  const phones = [];
  for (const text of texts) {
    const phone = await device(browser, PHONE);
    phones.push(phone);
    await phone.goto(`#/r/${code}`);
    await phone.getByLabel('내 답').fill(text);
    await phone.getByLabel('내 답').press('Enter');
    await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
    await expectNoSideScroll(phone);
  }
  await expect(host.getByTestId('answer-count')).toHaveText('3');
  // 띄어쓰기만 다른 답은 하나로 센다.
  await expect(host.getByRole('button', { name: /^웹 ?앱 2명/ })).toBeVisible();
  await host.getByRole('button', { name: /^어려워요 1명/ }).click();
  await expect(host.getByText('어려워요')).toHaveCount(0);

  // 숨긴 답은 새로고침해도 숨겨 둔다.
  await host.reload();
  await expect(host.getByRole('button', { name: /^웹 ?앱 2명/ })).toBeVisible();
  await expect(host.getByText('어려워요')).toHaveCount(0);
  await host.getByRole('button', { name: '목록' }).click();
  const list = host.getByRole('region', { name: '투표 현황' }).getByRole('listitem');
  await expect(list).toHaveCount(1);
  await host.getByRole('button', { name: '숨긴 답 1개 다시 보이기' }).click();
  await expect(list).toHaveCount(2);

  // 새로고침한 휴대폰에는 낸 답이 그대로 남는다.
  await phones[2].reload();
  await expect(phones[2].getByLabel('내 답')).toHaveValue('어려워요');
});

/** 화면에 그려진 QR 코드를 사진으로 찍어 읽는다. */
async function readQr(page, name) {
  return decodeQr(page, (await page.getByRole('img', { name }).screenshot()).toString('base64'));
}

async function decodeQr(page, shot) {
  await page.addScriptTag({ path: 'node_modules/jsqr/dist/jsQR.js' });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height);
    const read = window.jsQR;
    return read(pixels.data, image.width, image.height)?.data;
  }, shot);
}

test('QR 코드를 찍으면 그 방으로 들어온다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  const name = `${code}번 방 입장 QR 코드`;
  const address = await readQr(host, name);
  expect(address).toBe(`http://localhost:4174/#/r/${code}`);
  const phone = await device(browser, PHONE);
  await phone.goto(address);
  await expect(phone.getByText('곧 문제가 시작됩니다')).toBeVisible();

  // 강의실 창을 띄우지 못할 때 대신 쓸 그림도 같은 방으로 이어진다.
  const saving = host.waitForEvent('download');
  await host.getByRole('button', { name: 'QR 이미지 저장' }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe(`classlive-QR-${code}.png`);
  const image = await readFile(await file.path());
  expect(await decodeQr(host, image.toString('base64'))).toBe(address);
});

test('문제를 미리 써 두고 고치고 지우고 순서를 바꿔 차례로 낸다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await save(host, '첫째 문제', ['O', 'X']);
  await save(host, '둘째 문제', ['O', 'X']);
  await save(host, '지울 문제', ['O', 'X']);
  const items = host.getByRole('listitem');
  await host.getByRole('button', { name: '2번 문제 위로' }).click();
  await expect(items.nth(0)).toContainText('둘째 문제');
  await host.getByRole('button', { name: '3번 문제 삭제' }).click();
  await expect(host.getByRole('dialog')).toContainText('받은 답 0개');
  await host.getByRole('button', { name: '문제 지우기' }).click();
  await expect(items).toHaveCount(2);
  await items.nth(1).getByRole('button', { name: '고치기' }).click();
  await host.getByLabel('문제', { exact: true }).fill('첫째 문제 (고침)');
  await host.getByRole('button', { name: '고친 내용 저장' }).click();
  await expect(items.nth(1)).toContainText('첫째 문제 (고침)');

  // 화면을 공유 중이면 아직 내지 않은 문제를 가릴 수 있다.
  await openPanel(host);
  await expect(host.getByText('둘째 문제')).toBeVisible();
  await host.getByRole('button', { name: '내용 가리기' }).click();
  await expect(host.getByText('둘째 문제')).toHaveCount(0);
  await host.getByRole('button', { name: '내용 보이기' }).click();
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await answer(phone, 'O');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.getByRole('button', { name: '다음 문제 (2번)' }).click();
  await expect(host.getByRole('heading', { name: '첫째 문제 (고침)' })).toBeVisible();
  await answer(phone, 'X');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByText('모든 문제를 냈습니다')).toBeVisible();
  await expect(host.getByRole('button', { name: /^다음 문제/ })).toHaveCount(0);

  // 보기를 바꾸면 받은 답이 지워진다고 먼저 묻는다.
  await openEditor(host);
  await items.nth(0).getByRole('button', { name: '고치기' }).click();
  await host.getByLabel('보기 2').fill('아니오');
  await host.getByRole('button', { name: '고친 내용 저장' }).click();
  await expect(host.getByRole('dialog')).toContainText('받은 답 1개');
  await host.getByRole('button', { name: '취소' }).last().click();
  await expect(items.nth(0)).toContainText('O / X');
  await host.getByRole('button', { name: '고친 내용 저장' }).click();
  await host.getByRole('button', { name: '지우고 고치기' }).click();
  await expect(items.nth(0)).toContainText('O / 아니오');
  await expect(items.nth(0)).not.toContainText('낸 문제');

  // 답 전체 삭제: 문제는 남고 처음부터 다시 낼 수 있다.
  await host.goto(`#/host/previous/${code}`);
  await clearAnswers(host, code, '답 1개');
  await openEditor(host);
  await expect(host.getByText('낸 문제')).toHaveCount(0);
  await expect(items).toHaveCount(2);
  await items.nth(1).getByRole('button', { name: '시작' }).click();
  await expect(host.getByTestId('answer-count')).toHaveText('0');
  await answer(phone, 'O');
  await expect(host.getByTestId('answer-count')).toHaveText('1');
  // 순서를 건너뛰고 냈으면 앞에 남은 문제로 이어진다.
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByRole('button', { name: '다음 문제 (1번)' })).toBeVisible();

  // 방 삭제
  await host.goto(`#/host/previous/${code}`);
  await roomRow(host, code)
    .getByRole('button', { name: /다른 메뉴$/ })
    .click();
  await host.getByRole('button', { name: '방 삭제' }).click();
  await expect(host.getByRole('dialog')).toContainText('받은 답 1개');
  await host.getByRole('button', { name: '방 지우기' }).click();
  await expect(phone.getByText(`${code}번 방을 찾을 수 없습니다`)).toBeVisible();
  await expect(roomRow(host, code)).toHaveCount(0);
});

test('미리 만든 문제와 그룹을 골라 방을 만든다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  // 시험끼리 선생님 계정을 함께 쓰므로 이 시험의 문제를 이름으로 구분한다.
  const tag = `준비${Date.now()}`;
  const [one, two, three] = [`${tag} 하나`, `${tag} 둘`, `${tag} 셋`];
  const group = `${tag} 퀴즈`;
  const saved = host.getByRole('list', { name: /^만들어 둔/ });
  await signIn(host);
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  for (const text of [one, two, three]) await save(host, text, ['O', 'X']);

  // 그룹: 고른 순서를 바꿔 저장한다.
  await host.getByRole('button', { name: '문제 그룹' }).click();
  await host.getByRole('button', { name: '그룹 만들기' }).click();
  await host.getByLabel('그룹 이름').fill(group);
  for (const text of [one, two]) await host.getByRole('checkbox', { name: text }).check();
  await host.getByRole('button', { name: '2번 문제 위로' }).click();
  await expect(
    host.getByRole('list', { name: '그룹에 넣은 문제' }).getByRole('listitem').first(),
  ).toContainText(two);
  await host.getByRole('button', { name: '그룹 저장' }).click();
  await expect(saved.getByRole('button', { name: group })).toBeVisible();

  // 제목을 누르면 홈으로 간다.
  await host.getByRole('link', { name: '클래스라이브' }).click();
  await host.getByRole('link', { name: /^문제 내기/ }).click();
  const pick = host.getByRole('checkbox', { name: `${group} 전체` });
  await pick.check();
  const rows = host.getByRole('list', { name: '낼 문제' }).getByRole('listitem');
  await expect(rows).toHaveCount(0);
  await host.getByRole('button', { name: '고른 문제 2개 넣기' }).click();
  await expect(rows).toHaveCount(2);
  // 넣은 그룹은 체크상자가 사라지고 넣었다는 표시만 남는다.
  await expect(pick).toHaveCount(0);
  await expect(host.getByRole('button', { name: group })).toContainText('2개 모두 넣음');
  // 그룹에 이미 든 문제는 "그룹에 없는 문제"에 없어 겹치지 않는다.
  await host.getByRole('button', { name: /^그룹에 없는 문제/ }).click();
  const loose = host.getByRole('list', { name: '그룹에 없는 문제 문제' });
  await expect(loose.getByText(one)).toHaveCount(0);
  await loose.getByRole('checkbox', { name: three }).check();
  await host.getByRole('button', { name: '고른 문제 1개 넣기' }).click();
  await expect(rows).toHaveCount(3);
  await expect(loose.getByRole('checkbox', { name: three })).toHaveCount(0);
  // 화면을 공유 중이면 미리보기까지 내용을 가릴 수 있다.
  await host.getByRole('button', { name: '내용 가리기' }).click();
  await expect(host.getByText(tag, { exact: false }).filter({ hasText: /하나|둘|셋/ })).toHaveCount(0);
  await host.getByRole('button', { name: '내용 보이기' }).click();
  await host.getByLabel('기본틀 이름').fill(group);
  await host.getByRole('button', { name: '문제 3개로 방 만들기' }).click();
  await expect(host.getByRole('heading', { name: '문제 3개' })).toBeVisible();
  const code = codeOf(host);
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await expect(phone.getByText(`${group}에 들어왔습니다`)).toBeVisible();
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await expect(host.getByRole('heading', { name: two })).toBeVisible();
  await answer(phone, 'O');

  // 만들어 둔 문제를 고치거나 지워도 이미 만든 방은 그대로다.
  await host.getByRole('link', { name: '클래스라이브' }).click();
  await host.getByRole('link', { name: /^문제 만들기/ }).click();
  await saved.getByRole('button', { name: two }).click();
  await host.getByRole('button', { name: '이 문제 삭제' }).click();
  await host.getByRole('button', { name: '문제 지우기' }).click();
  await expect(saved.getByRole('button', { name: two })).toHaveCount(0);
  await saved.getByRole('button', { name: one }).click();
  await host.getByLabel('문제', { exact: true }).fill(`${one} 고침`);
  await host.getByRole('button', { name: '고친 내용 저장' }).click();
  await expect(saved.getByRole('button', { name: `${one} 고침` })).toBeVisible();
  await host.getByRole('button', { name: '문제 그룹' }).click();
  await saved.getByRole('button', { name: group }).click();
  const order = host.getByRole('list', { name: '그룹에 넣은 문제' }).getByRole('listitem');
  await expect(order).toHaveCount(1);
  await expect(order).toContainText(`${one} 고침`);

  await host.getByRole('link', { name: '문제 내기', exact: true }).click();
  await host
    .getByRole('region', { name: '투표 진행 중' })
    .filter({ hasText: group })
    .getByRole('button', { name: '다시 들어가기' })
    .click();
  await expect(host.getByRole('heading', { name: two })).toBeVisible();
  await expect(host.getByTestId('answer-count')).toHaveText('1');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByRole('button', { name: '다음 문제 (2번)' })).toBeVisible();
  await openEditor(host);
  await expect(host.getByRole('listitem').nth(1)).toContainText(one);
  await expect(host.getByRole('listitem').nth(1)).not.toContainText('고침');

  // 이 방에만 남은 문제를 되돌려 저장한다. 똑같은 문제는 겹치지 않는다.
  await host.getByRole('button', { name: '이 방 문제를 문제 만들기에 저장' }).click();
  await expect(host.getByText('문제 2개를 문제 만들기에 저장했습니다')).toBeVisible();
  await host.getByRole('button', { name: '이 방 문제를 문제 만들기에 저장' }).click();
  await expect(host.getByText('이미 문제 만들기에 모두 있습니다')).toBeVisible();

  // 이미 만든 방에도 가져올 수 있다.
  await host.getByRole('button', { name: '만들어 둔 문제 가져오기' }).click();
  await host.getByRole('checkbox', { name: `${group} 전체` }).check();
  await host.getByRole('button', { name: '고른 문제 1개 넣기' }).click();
  await host.getByRole('button', { name: '문제 1개 가져오기' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(4);
  await expect(host.getByRole('listitem').nth(3)).toContainText(`${one} 고침`);

  // 그룹을 지워도 문제는 남는다.
  await host.goto('#/host/questions');
  await host.getByRole('button', { name: '문제 그룹' }).click();
  await saved.getByRole('button', { name: group }).click();
  await host.getByRole('button', { name: '이 그룹 삭제' }).click();
  await host.getByRole('button', { name: '그룹 지우기' }).click();
  await expect(host.getByText(group)).toHaveCount(0);
  await host.getByRole('button', { name: '문제', exact: true }).click();
  await expect(saved.getByRole('button', { name: three })).toBeVisible();
});

test('예전에 쓰던 방도 목록에 이름으로 나타난다', async ({ browser }) => {
  // 5단계까지의 방은 목록에 없고, 마지막 번호만 브라우저에 남아 있다.
  const maker = await device(browser, SCREEN);
  const code = await openRoom(maker, '예전 수업');
  // 가상 서버의 관리자 권한으로 목록에서만 뺀다.
  const [base, headers] = [DOCUMENTS, ADMIN];
  const room = await (await maker.request.get(`${base}/rooms/${code}`, { headers })).json();
  const entry = `${base}/rooms/library-${room.fields.ownerUid.stringValue}/questions/room-${code}`;
  await maker.goto(`#/host/previous/${code}`);
  await expect(roomRow(maker, code)).toBeVisible();
  expect((await maker.request.delete(entry, { headers })).ok()).toBe(true);
  await expect(roomRow(maker, code)).toHaveCount(0);

  await maker.evaluate((last) => localStorage.setItem('classlive:last-room', last), code);
  await maker.goto('#/host');
  await maker.goto(`#/host/previous/${code}`);
  await expect(maker.getByRole('heading', { name: '예전 수업' })).toBeVisible();
  await expect(roomRow(maker, code)).toContainText('열려 있는 방');
  await expect.poll(() => maker.evaluate(() => localStorage.getItem('classlive:last-room'))).toBeNull();
});

test('홈과 문제 만들기, 문제 내기도 휴대폰에서 옆으로 밀리지 않는다', async ({ browser }) => {
  const page = await device(browser, PHONE);
  await signIn(page);
  await expectNoSideScroll(page);
  await page.goto('#/host/questions');
  await page.getByRole('button', { name: '문제 출제' }).click();
  await save(page, `아주 긴 문제 ${'가나다라마바사 '.repeat(12)}`, ['O', 'X']);
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: '문제 그룹' }).click();
  await page.getByRole('button', { name: '그룹 만들기' }).click();
  await page
    .getByRole('checkbox', { name: /^아주 긴 문제/ })
    .first()
    .check();
  await expectNoSideScroll(page);
  await page.goto('#/host/rooms');
  await page.getByRole('button', { name: /^그룹에 없는 문제/ }).click();
  await page
    .getByRole('checkbox', { name: /^아주 긴 문제/ })
    .first()
    .check();
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: '고른 문제 1개 넣기' }).click();
  await expect(page.getByRole('region', { name: '문제 미리보기' })).toContainText('아주 긴 문제');
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: '시간과 순서 바꾸기' }).click();
  await expect(page.getByLabel('1번째 문제 풀이 시간')).toBeVisible();
  await expectNoSideScroll(page);
});

test('정답은 마감하고 공개한 뒤에만 학생에게 보인다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  // 비워 둔 보기가 앞에 있어도 고른 보기가 정답으로 남는다.
  await write(host, '가장 큰 제목 태그는?', ['h6', '', 'h1']);
  await host.getByRole('button', { name: '3번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem').first()).toContainText('h6 / h1 · 정답: h1');
  await host.getByRole('button', { name: '시작', exact: true }).click();
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await answer(phone, 'h1');
  await show(host, '문제+결과');
  await expect(host.getByRole('checkbox', { name: /^정답 표시/ })).toBeDisabled();
  // 학생이 읽는 방 문서에 정답이 없어야 한다.
  const read = async () => {
    const url = `http://127.0.0.1:8080/v1/projects/demo-classlive/databases/(default)/documents/rooms/${code}`;
    return (await (await phone.request.get(url)).json()).fields.live.mapValue.fields.answer;
  };
  expect(await read()).toEqual({ nullValue: null });
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible();
  await expect(phone.getByText(/정답/)).toHaveCount(0);
  await expect(host.getByRole('region', { name: '투표 현황' }).getByRole('listitem').nth(1)).toContainText(
    '✓ 정답',
  );
  await host.getByRole('checkbox', { name: /^정답 표시/ }).check();
  await expect(phone.getByText('정답입니다.')).toBeVisible();
  await expectNoSideScroll(phone);
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(SCREEN.height);
  // 마감을 취소하면 정답도 다시 숨는다.
  await host.getByRole('button', { name: '마감 취소' }).click();
  await expect(phone.getByText(/정답/)).toHaveCount(0);
  expect(await read()).toEqual({ nullValue: null });
});

test('그룹에서 일부를 빼고 순서를 바꿔 방을 만든다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const tag = `조정${Date.now()}`;
  const [one, two, three] = [`${tag} 하나`, `${tag} 둘`, `${tag} 셋`];
  await signIn(host);
  await host.goto('#/host/questions');
  for (const text of [one, two, three]) await save(host, text, ['O', 'X']);
  await host.getByRole('button', { name: '문제 그룹' }).click();
  await host.getByRole('button', { name: '그룹 만들기' }).click();
  await host.getByLabel('그룹 이름').fill(tag);
  for (const text of [one, two, three]) await host.getByRole('checkbox', { name: text }).check();
  await host.getByRole('button', { name: '그룹 저장' }).click();
  await expect(
    host.getByRole('list', { name: '만들어 둔 그룹' }).getByRole('button', { name: tag }),
  ).toBeVisible();

  await host.goto('#/host/rooms');
  // 펼쳐서 일부만 고르면 그룹에는 일부만 골랐다고 나온다.
  await host.getByRole('button', { name: new RegExp(`^${tag}`) }).click();
  const inside = host.getByRole('list', { name: `${tag} 문제` });
  await inside.getByRole('checkbox', { name: one }).check();
  await expect(host.getByRole('button', { name: new RegExp(`^${tag}`) })).toContainText('1 / 3개');
  await host.getByRole('button', { name: '고른 문제 1개 넣기' }).click();
  // 남은 문제만 그룹째 고른다.
  await host.getByRole('checkbox', { name: `${tag} 전체` }).check();
  await host.getByRole('button', { name: '고른 문제 2개 넣기' }).click();
  await expect(inside.getByRole('checkbox')).toHaveCount(0);
  await expect(inside.getByRole('img', { name: '이미 넣음' })).toHaveCount(3);
  // ✕로 빼면 다시 고를 수 있다.
  await host.getByRole('button', { name: '1번째 문제 목록에서 빼기' }).click();
  await expect(inside.getByRole('checkbox', { name: one })).not.toBeChecked();
  await inside.getByRole('checkbox', { name: one }).check();
  await host.getByRole('button', { name: '고른 문제 1개 넣기' }).click();
  await host.getByRole('button', { name: '3번째 문제 위로' }).click();
  await host.getByRole('button', { name: '2번째 문제 위로' }).click();
  // 누른 문제가 목록 아래에 정답까지 보인다.
  const preview = host.getByRole('region', { name: '문제 미리보기' });
  await host.getByRole('button', { name: new RegExp(`^${two}`) }).click();
  await expect(preview).toContainText(two);
  await expect(preview).toContainText('2 / 3');
  await preview.getByRole('button', { name: '다음 문제' }).click();
  await expect(preview).toContainText(three);
  // 체크를 풀어도 자리에 남아 있고, 다시 체크하면 그 자리로 들어간다.
  const rows = host.getByRole('list', { name: '낼 문제' }).getByRole('listitem');
  await rows.nth(1).getByRole('checkbox').uncheck();
  await expect(rows.nth(1)).toContainText('이번에는 내지 않음');
  // 정리 목록의 체크는 "문제 고르기"를 바꾸지 않는다.
  await expect(inside.getByRole('img', { name: '이미 넣음' })).toHaveCount(3);
  await rows.nth(1).getByRole('checkbox').check();
  await expect(host.getByRole('button', { name: '문제 3개로 방 만들기' })).toBeVisible();
  await rows.nth(1).getByRole('checkbox').uncheck();
  await host.getByRole('button', { name: '3번째 문제 위로' }).click();
  await host.getByRole('button', { name: '2번째 문제 위로' }).click();
  // 풀이 시간도 이 방에서만 바뀐다.
  await host.getByLabel('1번째 문제 풀이 시간').selectOption('1분');
  await host.getByLabel('기본틀 이름').fill(`${tag} 방`);
  await host.getByRole('button', { name: '문제 2개로 방 만들기' }).click();
  await expect(host.getByRole('heading', { name: '문제 2개' })).toBeVisible();
  await openEditor(host);
  await expect(host.getByRole('listitem')).toHaveCount(2);
  await expect(host.getByRole('listitem').nth(0)).toContainText(three);
  await expect(host.getByRole('listitem').nth(0)).toContainText('1분');
  await expect(host.getByRole('listitem').nth(1)).toContainText(one);
  await host.goto('#/host/questions');
  await host.getByRole('button', { name: '문제 그룹' }).click();
  await host.getByRole('list', { name: '만들어 둔 그룹' }).getByRole('button', { name: tag }).click();
  const order = host.getByRole('list', { name: '그룹에 넣은 문제' }).getByRole('listitem');
  for (const [index, text] of [one, two, three].entries()) await expect(order.nth(index)).toContainText(text);
});

test('가상 학생 50명으로 연습해도 실제 방에는 남지 않는다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await save(host, '연습 문제', OPTIONS);
  await host.getByRole('button', { name: '주관식' }).click();
  await host.getByLabel('문제', { exact: true }).fill('대한민국의 수도는?');
  await host.getByLabel('연습용 예상 답 (선택)').fill('서울, 부산');
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(2);
  await openPanel(host);
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await host.getByRole('link', { name: '가상 학생으로 연습' }).click();
  await expect(host.getByTestId('joined-count')).toHaveText('50');
  // 강의실 화면도 연습을 따라간다.
  const screen = await openScreen(host);
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await expect(screen.getByText('연습 중')).toBeVisible();
  await expect(host.getByTestId('answer-count')).toHaveText('50', { timeout: 15_000 });
  await expect(screen.getByTestId('answer-count')).toHaveText('50');
  await expect(screen.getByTestId('present-count')).toHaveText('50');
  await expect(screen.getByText('%')).toHaveCount(0);
  await show(host, '문제+결과');
  await expect(screen.getByText('%')).toHaveCount(4);
  await expect(host.getByText('%')).toHaveCount(4);
  await host.getByRole('button', { name: '원', exact: true }).click();
  await expect(screen.getByRole('img', { name: '원그래프' })).toBeVisible();
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.getByRole('button', { name: '다음 문제 (2번)' }).click();
  await expect(host.getByTestId('answer-count')).toHaveText('50', { timeout: 15_000 });
  await expect(host.getByRole('button', { name: /^서울 \d+명/ })).toBeVisible();
  await expect(host.getByRole('button', { name: /^부산 \d+명/ })).toBeVisible();

  // 실제 학생은 그대로 기다리고, 방에는 답도 낸 표시도 없다.
  await expect(phone.getByText('곧 문제가 시작됩니다')).toBeVisible();
  await expect(screen.getByRole('heading', { name: '대한민국의 수도는?' })).toBeVisible();
  await host.getByRole('button', { name: '연습 끝내기' }).click();
  await expect(screen.getByRole('img', { name: `방 번호 ${code}` })).toBeVisible();
  await expect(screen.getByText('연습 중')).toHaveCount(0);
  await expect(host.getByRole('button', { name: '퀴즈 시작' })).toBeVisible();
  await expect(host.getByTestId('joined-count')).toHaveText('1');
  await openEditor(host);
  await expect(host.getByText('낸 문제')).toHaveCount(0);
});

/** 휴대폰에서는 연습도 오른쪽 위 메뉴에 있다. */
async function practice(page) {
  await page.getByRole('button', { name: '나가기와 다른 메뉴' }).click();
  await page.getByRole('button', { name: '가상 학생으로 연습' }).click();
  await expect(page.getByText('연습 중 · 가상 학생 50명')).toBeVisible();
}

test('휴대폰에서도 투표가 시작되면 통계가 바로 보인다', async ({ browser }) => {
  // 펼친 폴드처럼 폭에 비해 높이가 낮은 화면. 손가락으로 쓰는 기기는 창을 나눌 수 없다.
  const context = await browser.newContext({
    viewport: { width: 480, height: 554 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await openRoom(page);
  await openEditor(page);
  // 시간이 있으면 버튼이 늘어나도 통계를 가리지 않아야 한다.
  await page.getByLabel('풀이 시간').selectOption('30초');
  await save(page, '얼마나 이해했나요?', OPTIONS);
  await openPanel(page);
  await practice(page);
  await page.getByRole('button', { name: '퀴즈 시작' }).click();
  await expect(page.getByTestId('answer-count')).not.toHaveText('0');
  await expect(page.getByText('%')).toHaveCount(4);
  // 밀어 내리지 않아도 네 보기의 통계가 모두 보인다.
  for (let i = 0; i < 4; i++) await expect(page.getByText('%').nth(i)).toBeInViewport({ ratio: 1 });
  // 아래에 붙은 버튼 자리에도 가려지지 않는다.
  const last = await page.getByText('%').nth(3).boundingBox();
  const footer = await page.locator('main > footer').boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(footer.y);
  await expectNoSideScroll(page);

  // 강의실 화면은 새 탭이 아니라 이 자리에서 미리 보고 돌아온다.
  await page.getByRole('tab', { name: '강의실 화면' }).click();
  await page.getByRole('button', { name: '크게 미리 보기' }).click();
  const preview = page.getByRole('dialog', { name: '강의실 화면 미리 보기' });
  await expect(preview.getByRole('heading', { name: '얼마나 이해했나요?' })).toBeVisible();
  await expect(preview.getByText('%')).toHaveCount(0);
  expect(context.pages()).toHaveLength(1);
  await preview.getByRole('button', { name: '교수 화면으로' }).click();
  await expect(preview).toHaveCount(0);
  await page.getByRole('tab', { name: '진행' }).click();
  await expect(page.getByTestId('answer-count')).toHaveText('50', { timeout: 15_000 });
});

test('전체 결과에서 누른 것만 강의실 화면에 뜬다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await write(host, '첫 문제', OPTIONS);
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(1);
  await host.getByRole('button', { name: '주관식' }).click();
  await host.getByLabel('문제', { exact: true }).fill('한 단어로?');
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(2);
  await openPanel(host);
  const screen = await openScreen(host);
  const joining = screen.getByRole('img', { name: `방 번호 ${code}` });
  const phones = [await device(browser, PHONE), await device(browser, PHONE)];
  for (const phone of phones) await phone.goto(`#/r/${code}`);

  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await Promise.all(phones.map((phone) => answer(phone, '조금 헷갈려요')));
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByText('모든 문제를 냈습니다')).toHaveCount(0);
  await host.getByRole('button', { name: '다음 문제 (2번)' }).click();
  for (const [index, phone] of phones.entries()) {
    await phone.getByLabel('내 답').fill(['재미있어요', '숨길 말'][index]);
    await phone.getByLabel('내 답').press('Enter');
    await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
  }
  await host.getByRole('button', { name: /^숨길 말 1명/ }).click();
  await expect(host.getByText('숨길 말')).toHaveCount(0);
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.getByRole('button', { name: '전체 결과' }).click();

  // 바둑판은 교수 화면에만 있고, 숨긴 답은 나오지 않는다.
  const cards = host.getByRole('list', { name: '문제별 결과' });
  const first = cards.getByRole('button', { name: '1. 첫 문제' });
  const second = cards.getByRole('button', { name: '2. 한 단어로?' });
  await expect(cards.getByText('100%')).toBeVisible();
  await expect(cards.getByText('재미있어요')).toBeVisible();
  await expect(host.getByText('숨길 말')).toHaveCount(0);
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await show(host, 'QR');
  await expect(joining).toBeVisible();
  await expect(second).toHaveAttribute('aria-pressed', 'false');

  await first.click();
  await expect(screen.getByRole('heading', { name: '첫 문제' })).toBeVisible();
  await expect(screen.getByText('%')).toHaveCount(4);
  await expect(screen.getByText(/정답/)).toHaveCount(0);
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(phones[0].getByText('답변이 마감되었습니다')).toBeVisible();
  await expect(phones[0].getByRole('radio', { name: '조금 헷갈려요' })).toBeChecked();
  await host.getByRole('checkbox', { name: /^정답 표시/ }).check();
  await expect(screen.getByText('✓ 정답')).toBeVisible();

  // 바둑판에서 바로 다른 문제로 바꾸고, 새로고침해도 이어진다.
  await second.click();
  await expect(screen.getByRole('heading', { name: '한 단어로?' })).toBeVisible();
  await expect(screen.getByText('재미있어요')).toBeVisible();
  await expect(screen.getByText('숨길 말')).toHaveCount(0);
  await host.reload();
  await expect(second).toHaveAttribute('aria-pressed', 'true');

  // 하나씩 보면서도 답을 숨길 수 있다.
  await host.getByRole('button', { name: '이 문제' }).click();
  await host.getByRole('button', { name: /^재미있어요 1명/ }).click();
  await expect(screen.getByText('재미있어요')).toHaveCount(0);
  await host.getByRole('button', { name: '전체 결과' }).click();
  await expect(cards.getByText('보여 줄 답이 없습니다.')).toBeVisible();
  await expect(cards.getByRole('listitem').filter({ hasText: '첫 문제' })).toContainText('응답 2명');
});

test('연습에서도 휴대폰으로 결과를 모아 보고 강의실 화면을 미리 본다', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 480, height: 554 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await openRoom(page);
  await openEditor(page);
  await save(page, '얼마나 이해했나요?', OPTIONS);
  await save(page, '속도는 어땠나요?', ['빨라요', '알맞아요', '느려요']);
  await openPanel(page);
  await practice(page);
  await page.getByRole('button', { name: '퀴즈 시작' }).click();
  await expect(page.getByTestId('answer-count')).toHaveText('50', { timeout: 15_000 });
  await page.getByRole('button', { name: '지금 마감' }).click();
  await page.getByRole('button', { name: '다음 문제 (2번)' }).click();
  await expect(page.getByTestId('answer-count')).toHaveText('50', { timeout: 15_000 });
  await page.getByRole('button', { name: '지금 마감' }).click();
  await page.getByRole('button', { name: '전체 결과' }).click();
  const cards = page.getByRole('list', { name: '문제별 결과' }).getByRole('listitem');
  // 앞서 낸 문제의 결과도 남아 있고, 두 칸이 나란히 놓인다.
  await expect(page.getByText('응답 50명')).toHaveCount(2);
  const [left, right] = [
    await page.getByRole('button', { name: '1. 얼마나' }).boundingBox(),
    await page.getByRole('button', { name: '2. 속도는' }).boundingBox(),
  ];
  expect(right.x).toBeGreaterThan(left.x + left.width);
  await expect(cards.first()).toBeVisible();
  await expectNoSideScroll(page);

  await page.getByRole('button', { name: '1. 얼마나' }).click();
  await page.getByRole('tab', { name: '강의실 화면' }).click();
  await page.getByRole('button', { name: '크게 미리 보기' }).click();
  const preview = page.getByRole('dialog', { name: '강의실 화면 미리 보기' });
  await expect(preview.getByRole('heading', { name: '얼마나 이해했나요?' })).toBeVisible();
  await expect(preview.getByText('%')).toHaveCount(4);
  await preview.getByRole('button', { name: '교수 화면으로' }).click();
  await expectNoSideScroll(page);
  await page.setViewportSize(PHONE);
  await expectNoSideScroll(page);
  await page.getByRole('tab', { name: '진행' }).click();
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await expect(page.getByRole('button', { name: '퀴즈 시작' })).toBeVisible();
});

test('시간이 끝나면 저절로 마감되고, 토론 뒤 다시 투표하면 두 결과를 한 그래프에 견준다', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await write(host, '링크를 만드는 태그는?', ['a', 'p', 'img', 'div']);
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByLabel('풀이 시간').selectOption('10초');
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toContainText('객관식 · 10초');
  await openPanel(host);

  // 입장한 학생을 세고, 같은 창이 QR에서 문제로 바뀐다.
  const screen = await openScreen(host);
  await expect(screen.getByRole('img', { name: `${code}번 방 입장 QR 코드` })).toBeVisible();
  const phones = [await device(browser, PHONE), await device(browser, PHONE)];
  for (const phone of phones) await phone.goto(`#/r/${code}`);
  await expect(host.getByTestId('joined-count')).toHaveText('2');
  await expect(screen.getByText('들어온 학생 2명')).toBeVisible();

  await host.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(host.getByRole('dialog').getByRole('listitem').first()).toContainText('✓ 정답');
  await host.getByRole('button', { name: '닫기' }).click();

  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  for (const page of [host, screen, ...phones]) {
    await expect(page.getByRole('timer')).toHaveText(/^0:(10|0\d)$/);
  }
  // 시간을 멈추면 흐르지 않고, 늘릴 수 있다.
  await host.getByRole('button', { name: '시간 멈추기' }).click();
  await host.getByRole('button', { name: '+ 10초' }).click();
  await expect(phones[0].getByRole('timer')).toHaveText(/^0:(1[5-9]|20)$/);
  const stopped = await phones[0].getByRole('timer').textContent();
  await phones[0].waitForTimeout(1500);
  await expect(phones[0].getByRole('timer')).toHaveText(stopped);
  await answer(phones[0], 'p');
  await answer(phones[1], 'img');
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  await host.getByRole('button', { name: '시간 다시 재기' }).click();
  for (const phone of phones) {
    await expect(phone.getByText('답변이 마감되었습니다')).toBeVisible({ timeout: 25_000 });
  }

  // 다시 투표: 처음 낸 답을 보면서 새로 고른다.
  await host.getByRole('button', { name: '토론하고 다시 투표' }).click();
  await expect(phones[0].getByText('두 번째 투표입니다.')).toBeVisible();
  await expect(phones[0].getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(phones[0].getByRole('radio', { name: 'p 처음 낸 답' })).toBeVisible();
  await expectNoSideScroll(phones[0]);
  for (const phone of phones) await answer(phone, 'a');
  await host.getByRole('button', { name: '지금 마감' }).click();
  for (const page of [host, screen]) {
    const rows = page.getByRole('listitem').filter({ hasText: '%' });
    await expect(rows.nth(0)).toContainText(/처음\s*0명\s*0%\s*다시\s*2명\s*100%/);
    await expect(rows.nth(1)).toContainText(/처음\s*1명\s*50%\s*다시\s*0명\s*0%/);
    expect(await height(page)).toBeLessThanOrEqual(SCREEN.height);
  }
  await host.getByRole('button', { name: '처음만' }).click();
  await expect(screen.getByText('%')).toHaveCount(4);
  await expect(screen.getByRole('listitem').nth(1)).toContainText('1명');
  await host.getByRole('button', { name: '다시만' }).click();
  await expect(screen.getByRole('listitem').nth(0)).toContainText('2명');

  // 늦게 온 학생을 위해 같은 창에 QR을 잠깐 띄운다.
  await show(host, 'QR');
  await expect(screen.getByRole('img', { name: `${code}번 방 입장 QR 코드` })).toBeVisible();
  await show(host, '문제+결과');
  await expect(screen.getByRole('heading', { name: '링크를 만드는 태그는?' })).toBeVisible();

  // 두 번째 투표를 다시 하면 그때 받은 답만 지우고 새로 받는다.
  await host.getByRole('button', { name: '두 번째 투표 다시' }).click();
  await host.getByRole('button', { name: '지우고 다시 투표' }).click();
  await expect(phones[0].getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(phones[0].getByRole('radio', { name: 'p 처음 낸 답' })).toBeVisible();
  await expect(host.getByTestId('answer-count')).toHaveText('0');
  for (const phone of phones) await answer(phone, 'a');
  await expect(host.getByTestId('answer-count')).toHaveText('2');
  await host.getByRole('button', { name: '지금 마감' }).click();

  // 두 번의 답을 모두 세고 모두 지운다.
  await host.goto(`#/host/previous/${code}`);
  await clearAnswers(host, code, '답 4개');
  await openEditor(host);
  await expect(host.getByText('다시 투표함')).toHaveCount(0);
  await openPanel(host);
  await expect(host.getByTestId('joined-count')).toHaveText('2');
});

test('척도와 주관식도 두 투표를 나란히 보인다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await openEditor(host);
  await host.getByRole('button', { name: '척도 1~5' }).click();
  await host.getByLabel('문제', { exact: true }).fill('자신 있나요?');
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();
  await answer(phone, '2');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.getByRole('button', { name: '토론하고 다시 투표' }).click();
  await expect(phone.getByText('두 번째 투표입니다.')).toBeVisible();
  await answer(phone, '5');
  await expect(host.getByText('처음 평균 2.0점')).toBeVisible();
  await expect(host.getByText('다시 평균 5.0점')).toBeVisible();
  expect(await height(host)).toBeLessThanOrEqual(SCREEN.height);
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByText('모든 문제를 냈습니다')).toBeVisible();

  await openEditor(host);
  await host.getByRole('button', { name: '주관식' }).click();
  await host.getByLabel('문제', { exact: true }).fill('한 단어로?');
  await host.getByRole('button', { name: '저장하고 바로 시작' }).click();
  const write = async (text) => {
    await phone.getByLabel('내 답').fill(text);
    await phone.getByLabel('내 답').press('Enter');
    await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
  };
  await write('어려움');
  await host.getByRole('button', { name: '지금 마감' }).click();
  await host.getByRole('button', { name: '토론하고 다시 투표' }).click();
  await expect(phone.getByText('처음 낸 답: 어려움')).toBeVisible();
  await write('알겠음');
  await expect(host.getByRole('region', { name: '처음 낸 답' }).getByText('어려움')).toBeVisible();
  const second = host.getByRole('region', { name: '다시 낸 답' });
  // 다시 낸 답도 숨길 수 있다.
  await second.getByRole('button', { name: /^알겠음 1명/ }).click();
  await expect(second.getByText('알겠음')).toHaveCount(0);
});

test('마감을 두 번 눌러도 그 자리에 새로 온 버튼이 눌리지 않는다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  await openRoom(host);
  await openEditor(host);
  await save(host, '첫 문제', ['O', 'X']);
  await save(host, '둘째 문제', ['O', 'X']);
  await openPanel(host);
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  const close = host.getByRole('button', { name: '지금 마감' });
  await expect(close).toBeEnabled();
  const box = await close.boundingBox();
  const at = [box.x + box.width / 2, box.y + box.height / 2];
  await host.mouse.click(...at);
  await expect(host.getByRole('button', { name: '다음 문제 (2번)' })).toBeVisible();
  await host.mouse.click(...at);
  await host.waitForTimeout(1000);
  await expect(host.getByRole('heading', { name: '첫 문제' })).toBeVisible();

  // 버튼은 마감 뒤에 다른 버튼으로 바뀌어 쓰이지 않는다.
  await host.getByRole('button', { name: '마감 취소' }).click();
  const old = await close.elementHandle();
  await close.click();
  await expect(host.getByRole('button', { name: '다음 문제 (2번)' })).toBeEnabled();
  expect((await old.textContent()).trim()).toBe('지금 마감');
});

test('한 번만 내고 자동으로 넘어가게 정할 수 있다', async ({ browser }) => {
  test.setTimeout(60_000);
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  await openEditor(host);
  await write(host, '첫 문제', ['O', 'X']);
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(1);
  await save(host, '둘째 문제', ['O', 'X']);
  await openPanel(host);
  // 시작 버튼 바로 위에서 바꾼다.
  await host.getByRole('button', { name: '한 번만' }).click();
  await expect(host.getByRole('button', { name: '한 번만' })).toHaveAttribute('aria-pressed', 'true');
  await host.getByRole('button', { name: '자동으로' }).click();
  await expect(host.getByRole('button', { name: '자동으로' })).toHaveAttribute('aria-pressed', 'true');
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await host.getByRole('button', { name: '퀴즈 시작' }).click();
  await expect(phone.getByText('답은 한 번만 낼 수 있습니다.')).toBeVisible();
  await answer(phone, 'O');
  await expect(phone.getByRole('radio', { name: 'X' })).toBeDisabled();
  await phone.reload();
  await expect(phone.getByRole('radio', { name: 'O' })).toBeChecked();
  await expect(phone.getByRole('radio', { name: 'X' })).toBeDisabled();

  // 마감하면 정답까지 보이고, 10초 뒤 다음 문제가 저절로 시작된다.
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(phone.getByText('정답입니다.')).toBeVisible();
  await expect(host.getByRole('button', { name: '자동 넘기기 멈추기' })).toBeVisible();
  await expect(phone.getByRole('heading', { name: '둘째 문제' })).toBeVisible({ timeout: 20_000 });
  // 마지막 문제의 결과는 그대로 남는다.
  await host.getByRole('button', { name: '지금 마감' }).click();
  await expect(host.getByText('모든 문제를 냈습니다')).toBeVisible();
  await expect(host.getByRole('button', { name: '자동 넘기기 멈추기' })).toHaveCount(0);
});

test('입장을 마감하면 먼저 들어온 학생만 남고, 끝난 방에는 아무도 들어오지 못한다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host);
  expect(code).toMatch(/^[1-9]\d{5}$/);
  const early = await device(browser, PHONE);
  await early.goto(`#/r/${code}`);
  await expect(host.getByTestId('joined-count')).toHaveText('1');
  await host.getByRole('button', { name: '입장 마감' }).click();
  await expect(host.getByText('입장 마감됨')).toBeVisible();

  const late = await device(browser, PHONE);
  await late.goto(`#/r/${code}`);
  await expect(late.getByText('입장이 마감되었습니다')).toBeVisible();
  await early.reload();
  await ask(host, '들리나요?', ['네', '아니요']);
  await expect(early.getByRole('heading', { name: '들리나요?' })).toBeVisible();
  await answer(early, '네');
  await expect(late.getByRole('heading', { name: '들리나요?' })).toHaveCount(0);
  await expect(host.getByTestId('present-count')).toHaveText('1');

  // 진행하는 중에도 늦게 온 학생을 다시 받을 수 있다.
  await host.getByRole('button', { name: '입장 다시 허용' }).click();
  await expect(late.getByRole('heading', { name: '들리나요?' })).toBeVisible();
  await host.getByRole('button', { name: '지금 마감' }).click();

  await host.getByRole('button', { name: '방 끝내기' }).click();
  await expect(host.getByRole('dialog')).toContainText('이어서 다시 열 수 없습니다');
  await host.getByRole('dialog').getByRole('button', { name: '방 끝내기' }).click();
  await expect(roomRow(host, code)).toContainText('끝난 방');
  await expect(roomRow(host, code)).toContainText('2명 참여');
  await expect(roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' })).toHaveCount(0);
  const newcomer = await device(browser, PHONE);
  await newcomer.goto(`#/r/${code}`);
  for (const page of [early, late, newcomer]) await expect(page.getByText('끝난 퀴즈입니다')).toBeVisible();
  // 들어왔던 학생 기록은 지워지고, 낸 답은 남는다.
  const read = async (question) => {
    const path = `rooms/${code}/questions/${question}/answers`;
    const response = await host.request.get(`${DOCUMENTS}/${path}`, { headers: ADMIN });
    return ((await response.json()).documents ?? []).length;
  };
  expect(await read('lobby')).toBe(0);

  // 결과는 만든 교수만 다시 본다.
  await roomRow(host, code).getByRole('link', { name: '결과 보기' }).click();
  await expect(host.getByText('응답 1명')).toBeVisible();
  await newcomer.goto(`#/host/previous/${code}/results`);
  await expect(newcomer.getByRole('button', { name: '구글로 로그인' })).toBeVisible();
  // 방 하나의 결과에는 방별로 보기가 없다.
  await expect(host.getByRole('group', { name: '결과 보는 방법' })).toHaveCount(0);
  await host.goto(`#/host/${code}`);
  await expect(host.getByText('끝난 방입니다')).toBeVisible();
});

test('투표 중에 잠깐 나갔다 오고, 종료하고 나간 방은 이어서 연다', async ({ browser }) => {
  const host = await device(browser, SCREEN);
  const code = await openRoom(host, `잠깐 ${Date.now()}`);
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await openEditor(host);
  await save(host, '첫 문제', ['O', 'X']);
  await save(host, '둘째 문제', ['O', 'X']);
  await openPanel(host);
  await expect(host.getByRole('button', { name: '나가기', exact: true })).toBeVisible();
  await host.getByRole('button', { name: '입장 마감' }).click();
  await host.getByRole('button', { name: '퀴즈 시작' }).click();

  // 잠깐 나가도 투표는 계속되고, 문제 내기 화면에서 바로 돌아온다.
  await host.getByRole('button', { name: '잠깐 나갔다 오기' }).click();
  await answer(phone, 'O');
  const card = host
    .getByRole('region', { name: '투표 진행 중' })
    .filter({ has: host.getByRole('img', { name: `방 번호 ${code}` }) });
  await expect(card).toContainText('1번 문제 / 모두 2개');
  await expect(card).toContainText('1 / 1명 응답');
  await card.getByRole('button', { name: '다시 들어가기' }).click();
  await expect(host.getByTestId('answer-count')).toHaveText('1');

  // 종료하고 나갈 때는 먼저 묻는다.
  await host.getByRole('button', { name: '투표 종료하고 나가기' }).click();
  await expect(host.getByRole('dialog')).toContainText('퀴즈가 진행 중입니다');
  await host.getByRole('button', { name: '계속 진행하기' }).click();
  await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
  await host.getByRole('button', { name: '투표 종료하고 나가기' }).click();
  await host.getByRole('dialog').getByRole('button', { name: '투표 종료하고 나가기' }).click();
  await expect(roomRow(host, code)).toContainText('나간 방');
  await expect(roomRow(host, code)).toContainText('1명 참여');
  // 들어온 학생은 기다리고, 새 학생은 막는다.
  await expect(phone.getByText('잠시 쉬고 있습니다')).toBeVisible();
  const late = await device(browser, PHONE);
  await late.goto(`#/r/${code}`);
  await expect(late.getByText('입장이 마감되었습니다')).toBeVisible();
  await host.goto('#/host/rooms');
  await expect(host.getByRole('heading', { name: '1. 문제 고르기' })).toBeVisible();
  await expect(card).toHaveCount(0);

  // 이어서 열면 번호, 들어온 학생, 받은 답, 입장 상태가 그대로다.
  await host.goto(`#/host/previous/${code}`);
  // 문제 보기는 넘겨 보기만 하고 고칠 수 없다.
  await host.getByRole('button', { name: '문제 보기' }).click();
  const preview = host.getByRole('dialog', { name: '문제 미리보기' });
  await expect(preview).toContainText('첫 문제');
  await preview.getByRole('button', { name: '다음 문제' }).click();
  await expect(preview).toContainText('둘째 문제');
  await expect(preview.getByRole('button', { name: '이 문제 고치기' })).toHaveCount(0);
  await preview.getByRole('button', { name: '닫기' }).click();
  await roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' }).click();
  await expect(host.getByTestId('joined-count')).toHaveText('1');
  await expect(host.getByText('입장 마감됨')).toBeVisible();
  await expect(host.getByRole('list', { name: '문제별 결과' })).toContainText('응답 1명');
  await expect(late.getByText('입장이 마감되었습니다')).toBeVisible();
  await host.getByRole('button', { name: '2번 문제부터 이어서 시작' }).click();
  await expect(phone.getByRole('heading', { name: '둘째 문제' })).toBeVisible();
  await host.getByRole('button', { name: '지금 마감' }).click();

  // 모든 문제를 마쳐도 끝내지 않고 나갈 수 있고, 그러면 이어서 열 수 있다.
  await host.getByRole('button', { name: '방 끝내기' }).click();
  await host.getByRole('button', { name: '끝내지 않고 그냥 나가기' }).click();
  await expect(roomRow(host, code)).toContainText('나간 방');
  await expect(phone.getByText('잠시 쉬고 있습니다')).toBeVisible();
  await roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' }).click();
  await expect(host.getByTestId('joined-count')).toHaveText('1');
  await expect(host.getByRole('button', { name: '문제 더 넣기' })).toBeVisible();

  // 휴대폰의 ⋯ 메뉴에서 나갈 때도 고를 수 있다.
  await host.setViewportSize(PHONE);
  await host.getByRole('button', { name: '나가기와 다른 메뉴' }).click();
  await host.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(host.getByRole('button', { name: '끝내고 나가기' })).toBeInViewport({ ratio: 1 });
  await expectNoSideScroll(host);
  await host.getByRole('button', { name: '끝내지 않고 그냥 나가기' }).click();
  await expect(roomRow(host, code)).toContainText('나간 방');
  await roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' }).click();
  await host.setViewportSize(SCREEN);

  // 끝내고 나가면 이어서 열 수 없다.
  await host.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(host.getByRole('dialog')).toContainText('이어서 다시 열 수 없습니다');
  await host.getByRole('button', { name: '끝내고 나가기' }).click();
  await expect(roomRow(host, code)).toContainText('끝난 방');
  await expect(roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' })).toHaveCount(0);
  await expect(phone.getByText('끝난 퀴즈입니다')).toBeVisible();

  // 이 규칙이 생기기 전에 모두 마치고 나간 방에도 이어서 열기가 나오지 않는다.
  await host.goto('#/host');
  const room = await (await host.request.get(`${DOCUMENTS}/rooms/${code}`, { headers: ADMIN })).json();
  const entry = `rooms/library-${room.fields.ownerUid.stringValue}/questions/room-${code}`;
  const patch = async (path, fields, mask) => {
    const query = mask.map((field) => `updateMask.fieldPaths=${field}`).join('&');
    const response = await host.request.patch(`${DOCUMENTS}/${path}?${query}`, {
      headers: ADMIN,
      data: { fields },
    });
    expect(response.ok()).toBe(true);
  };
  await patch(`rooms/${code}`, { entry: { stringValue: 'left' } }, ['entry']);
  await patch(entry, { state: { stringValue: 'left' } }, ['state', 'finished']);
  await host.goto(`#/host/previous/${code}`);
  await expect(roomRow(host, code)).toContainText('나간 방');
  await expect
    .poll(
      async () =>
        (await (await host.request.get(`${DOCUMENTS}/${entry}`, { headers: ADMIN })).json()).fields.finished
          ?.booleanValue,
    )
    .toBe(true);
  await expect(roomRow(host, code).getByRole('button', { name: '이어서 다시 열기' })).toHaveCount(0);
  await host.goto(`#/host/${code}`);
  await expect(host.getByText('모든 문제를 마친 방이라')).toBeVisible();
  await expect(host.getByRole('button', { name: '이어서 다시 열기' })).toHaveCount(0);
});

test('같은 이름의 기본틀은 만들 수 없고, 목록에서 기본틀을 지운다', async ({ browser }) => {
  const host = await device(browser, PHONE);
  const title = `겹치는 이름 ${crypto.randomUUID().slice(0, 8)}`;
  const code = await openRoom(host, title);
  const other = `다른 이름 ${crypto.randomUUID().slice(0, 8)}`;
  await host.goto('#/host/rooms');
  // 띄어쓰기만 다른 이름도 같은 이름이다.
  await host.getByLabel('기본틀 이름').fill(title.replace(' ', '  '));
  await expect(host.getByRole('alert')).toContainText('같은 이름의 기본틀이 이미 있습니다');
  await expect(host.getByRole('button', { name: '방 만들기' })).toBeDisabled();
  await host.getByLabel('기본틀 이름').fill(other);
  await host.getByRole('button', { name: '방 만들기' }).click();
  await expect(host.getByRole('link', { name: '새 문제 쓰기' })).toBeVisible();

  // 이름을 바꿀 때도 막는다.
  await host.goto(`#/host/previous/${codeOf(host)}`);
  await host.getByRole('button', { name: '이 기본틀의 다른 메뉴' }).click();
  await host.getByRole('button', { name: '이름 바꾸기' }).click();
  await host.getByLabel('기본틀 이름').fill(title);
  await host.getByRole('button', { name: '바꾸기', exact: true }).click();
  await expect(host.getByRole('dialog').getByRole('alert')).toContainText(
    '같은 이름의 기본틀이 이미 있습니다',
  );
  await host.getByRole('dialog').getByRole('button', { name: '취소' }).click();

  await host.getByRole('link', { name: '목록으로' }).click();
  await expectNoSideScroll(host);
  await host.getByRole('button', { name: `${title} 기본틀 삭제` }).click();
  await expect(host.getByRole('dialog')).toContainText('이 기본틀로 연 방 1개와 받은 답 0개');
  await host.getByRole('button', { name: '기본틀 지우기' }).click();
  await expect(host.getByRole('dialog')).toHaveCount(0);
  await expect(host.getByRole('link', { name: title })).toHaveCount(0);
  await expect(host.getByRole('link', { name: other })).toBeVisible();
  const phone = await device(browser, PHONE);
  await phone.goto(`#/r/${code}`);
  await expect(phone.getByText('곧 문제가 시작됩니다')).toHaveCount(0);
  // 지운 이름은 다시 쓸 수 있다.
  await host.goto('#/host/rooms');
  await host.getByLabel('기본틀 이름').fill(title);
  await expect(host.getByRole('button', { name: '방 만들기' })).toBeEnabled();
});

test('기본틀 이름은 설문N으로 채워지고, 첫 방의 이름도 정한다', async ({ browser }) => {
  // 기본 이름을 쓰는 시험은 이것 하나라 다른 시험과 번호가 겹치지 않는다.
  const host = await device(browser, PHONE);
  await signIn(host);
  await host.getByRole('link', { name: /^문제 내기/ }).click();
  const title = host.getByLabel('기본틀 이름');
  await expect(title).toHaveValue(/^설문\d+$/);
  const first = await title.inputValue();
  await host.getByLabel('방 이름 (분반)').fill('가반');
  await expectNoSideScroll(host);
  await host.getByRole('button', { name: '방 만들기' }).click();
  await expect(host.getByRole('link', { name: '새 문제 쓰기' })).toBeVisible();
  const code = codeOf(host);
  await host.goto(`#/host/previous/${code}`);
  await expect(host.getByRole('heading', { name: first, exact: true })).toBeVisible();
  await expect(roomRow(host, code).getByRole('heading', { name: '가반' })).toBeVisible();

  // 다음 기본틀은 다음 번호를 받고, 이름을 지워도 그 번호를 쓴다.
  await host.goto('#/host/rooms');
  await expect(title).toHaveValue(/^설문\d+$/);
  const second = await title.inputValue();
  expect(Number(second.slice(2))).toBeGreaterThan(Number(first.slice(2)));
  await title.fill('');
  await host.getByRole('button', { name: '방 만들기' }).click();
  await expect(host.getByRole('link', { name: '새 문제 쓰기' })).toBeVisible();
  await host.goto(`#/host/previous/${codeOf(host)}`);
  await expect(host.getByRole('heading', { name: second, exact: true })).toBeVisible();
});

test('한 기본틀로 분반마다 방을 새로 열고, 결과를 합치거나 견준다', async ({ browser }) => {
  test.setTimeout(60_000);
  const host = await device(browser, SCREEN);
  const title = `분반 수업 ${Date.now()}`;
  const first = await openRoom(host, title);
  await openEditor(host);
  await write(host, '링크 태그는?', ['a', 'p']);
  await host.getByRole('button', { name: '1번을 정답으로' }).click();
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(1);
  await host.getByRole('button', { name: '주관식' }).click();
  await host.getByLabel('문제', { exact: true }).fill('한 단어로?');
  await host.getByRole('button', { name: '목록에 저장' }).click();
  await expect(host.getByRole('listitem')).toHaveCount(2);
  await openPanel(host);

  /** 두 문제를 모두 낸다. 첫 문제의 답은 students, 둘째 문제의 답은 words */
  const teach = async (code, students, words) => {
    const phones = await Promise.all(students.map(() => device(browser, PHONE)));
    for (const phone of phones) await phone.goto(`#/r/${code}`);
    await host.getByRole('button', { name: '퀴즈 시작' }).click();
    for (const [index, phone] of phones.entries()) await answer(phone, students[index]);
    await host.getByRole('button', { name: '지금 마감' }).click();
    await host.getByRole('button', { name: '다음 문제 (2번)' }).click();
    for (const [index, phone] of phones.entries()) {
      await phone.getByLabel('내 답').fill(words[index]);
      await phone.getByLabel('내 답').press('Enter');
      await expect(phone.getByRole('button', { name: '제출됨' })).toBeVisible();
    }
    await host.getByRole('button', { name: '지금 마감' }).click();
    return phones;
  };
  const [early] = await teach(first, ['a', 'p'], ['쉬움', '숨길 말']);
  await host.getByRole('button', { name: /^숨길 말 1명/ }).click();
  await host.getByRole('button', { name: '나가기', exact: true }).click();
  await host.getByRole('button', { name: '끝내고 나가기' }).click();
  await roomRow(host, first)
    .getByRole('button', { name: /다른 메뉴$/ })
    .click();
  await host.getByRole('button', { name: '이름 바꾸기' }).click();
  await host.getByLabel('방 이름 (분반)').fill('가반');
  await host.getByRole('button', { name: '바꾸기', exact: true }).click();
  await expect(roomRow(host, first)).toContainText('가반');

  // 새로 열면 번호가 새로 나오고, 끝난 방은 그대로 남는다.
  await host.getByRole('button', { name: '새로 열기' }).click();
  await host.getByLabel('방 이름 (분반)').fill('나반');
  await host.getByRole('button', { name: '방 열기' }).click();
  await expect(host.getByRole('heading', { name: '문제 2개' })).toBeVisible();
  const second = codeOf(host);
  expect(second).not.toBe(first);
  await expect(host.getByTestId('joined-count')).toHaveText('0');
  await expect(early.getByText('끝난 퀴즈입니다')).toBeVisible();
  await teach(second, ['a'], ['쉬움']);
  await host.getByRole('button', { name: '방 끝내기' }).click();
  await host.getByRole('dialog').getByRole('button', { name: '방 끝내기' }).click();
  await expect(roomRow(host, second)).toContainText('끝난 방');
  await expect(roomRow(host, first)).toContainText('끝난 방');
  await expect(host.getByRole('listitem').filter({ hasText: title })).toContainText('문제 2개 · 연 방 2개');

  // 모두 합친 결과. 방은 열리지 않고 학생 화면도 그대로다.
  await host.getByRole('link', { name: '모든 결과 보기' }).click();
  const cards = host.getByRole('list', { name: '문제별 결과' }).getByRole('listitem');
  const rows = (text) => cards.filter({ hasText: text });
  await expect(host.getByRole('heading', { name: '모두 합침' })).toContainText('방 2개 · 3명 참여');
  await expect(rows('링크 태그는?')).toHaveCount(1);
  await expect(rows('링크 태그는?').first()).toContainText('응답 3명');
  await expect(rows('링크 태그는?').first()).toContainText('67%');
  await expect(rows('한 단어로?')).toContainText('쉬움 2명');
  await expect(host.getByText('숨길 말')).toHaveCount(0);
  await expect(early.getByText('끝난 퀴즈입니다')).toBeVisible();
  await host.getByRole('button', { name: /^가반/ }).click();
  await expect(rows('링크 태그는?').first()).toContainText('응답 2명');
  // 차트 모양은 문제마다 따로 바꾸고, 새로고침해도 남는다.
  const shape = host.getByRole('group', { name: '1번 차트 모양' });
  await expect(rows('링크 태그는?').getByRole('img', { name: '원그래프' })).toHaveCount(0);
  await shape.getByRole('button', { name: '원', exact: true }).click();
  await expect(rows('링크 태그는?').getByRole('img', { name: '원그래프' })).toBeVisible();
  await host.reload();
  await expect(rows('링크 태그는?').getByRole('img', { name: '원그래프' })).toBeVisible();

  // 한 문제를 분반끼리 견준다.
  await host.getByRole('button', { name: '문제별로 보기' }).click();
  await expect(
    host.getByRole('region', { name: '나반' }).getByRole('img', { name: '원그래프' }),
  ).toBeVisible();
  await expect(host.getByRole('region', { name: '나반' })).toContainText('100%');
  await shape.getByRole('button', { name: '막대', exact: true }).click();
  const correct = host.getByRole('row').filter({ hasText: '✓ 정답' });
  await expect(host.getByRole('columnheader')).toHaveText([/모두 합침\s*3명/, /가반\s*2명/, /나반\s*1명/]);
  await expect(correct.getByRole('cell')).toHaveText([/67%\s*2명/, /50%\s*1명/, /100%\s*1명/]);
  await host.getByRole('button', { name: /^2\. 한 단어로/ }).click();
  await expect(host.getByRole('region', { name: '나반' })).toContainText('쉬움 1명');
  await host.setViewportSize(PHONE);
  await expectNoSideScroll(host);
  await host.getByRole('combobox', { name: '문제', exact: true }).selectOption('1. 링크 태그는?');
  await expect(correct).toContainText('나반');
  await expectNoSideScroll(host);
  await host.getByRole('button', { name: '방별로 보기' }).click();
  await expectNoSideScroll(host);
  await host.getByRole('link', { name: '나가기' }).click();
  await expect(roomRow(host, first)).toBeVisible();
  await expectNoSideScroll(host);

  // 처음 만든 방을 지워도 다른 분반은 남고, 다시 새로 열 수 있다.
  await roomRow(host, first)
    .getByRole('button', { name: /다른 메뉴$/ })
    .click();
  await host.getByRole('button', { name: '방 삭제' }).click();
  await host.getByRole('button', { name: '방 지우기' }).click();
  await expect(roomRow(host, first)).toHaveCount(0);
  await host.getByRole('button', { name: '새로 열기' }).click();
  await host.getByRole('button', { name: '방 열기' }).click();
  await expect(host.getByRole('button', { name: '퀴즈 시작' })).toBeVisible();
});

test('PC에서는 화면을 나눠 넓게 쓴다', async ({ browser }) => {
  const page = await device(browser, { width: 1440, height: 900 });
  await signIn(page);
  await page.goto('#/host/questions');
  await write(page, `넓은 화면 문제 ${Date.now()}`, ['가', '나']);
  // 쓰는 대로 옆에 학생 화면 모양이 나온다.
  const preview = page.getByRole('region', { name: '문제 미리보기' });
  await expect(preview).toContainText('넓은 화면 문제');
  await page.getByRole('button', { name: '1번을 정답으로' }).click();
  await expect(preview).toContainText('✓ 정답');
  // 저장하지 않고 옮기려 하면 먼저 묻는다.
  await page.getByRole('button', { name: '문제 그룹' }).click();
  await expect(page.getByRole('dialog')).toContainText('저장하지 않은 내용이 있습니다');
  await page.getByRole('button', { name: '계속 쓰기' }).click();
  await expect(preview).toContainText('넓은 화면 문제');
  await page.getByRole('button', { name: '목록에 저장' }).click();
  await expect(page.getByText('저장했습니다.')).toBeVisible();
  await expectNoSideScroll(page);
  const host = await device(browser, { width: 1440, height: 900 });
  const code = await openRoom(host);
  await ask(host, '넓은 화면', OPTIONS);

  // 학생이 노트북으로 들어오면 문제와 답이 나란히 놓인다.
  const laptop = await device(browser, { width: 1280, height: 720 });
  await laptop.goto(`#/r/${code}`);
  const question = await laptop.getByRole('heading', { name: '넓은 화면' }).boundingBox();
  const choice = await laptop.getByRole('radio').first().boundingBox();
  expect(choice.x).toBeGreaterThan(question.x + question.width);
  await expect(laptop.getByRole('button', { name: '제출하기' })).toBeInViewport({ ratio: 1 });
  expect(await height(laptop)).toBeLessThanOrEqual(720);
});
