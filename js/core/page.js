import { onLangChange, t } from '../i18n/index.js';
import { html, patch } from './html.js';
import { showTimes } from './clock-view.js';

/** 목록과 내용을 나란히 놓을 만큼 넓은 PC 화면 */
const wide = matchMedia('(min-width: 1024px)');
export const isWide = () => wide.matches;

/**
 * 화면 하나를 연다. view는 지금 상태에 맞는 HTML 전체를 돌려주는 함수다.
 * 값이 바뀔 때마다 page.redraw()를 부르면 view를 다시 불러 달라진 곳만 고친다.
 */
export function openPage(root, view) {
  /** 화면 일부가 쓰는 상태와 구독. 이름으로 찾는다. */
  const parts = new Map();
  let used = new Set();
  let waiting = false;
  let closed = false;

  const page = {
    /** 여러 값이 한꺼번에 바뀌어도 한 번만 그린다. */
    redraw() {
      if (waiting || closed) return;
      waiting = true;
      queueMicrotask(draw);
    },
    /**
     * key라는 이름의 부품을 가져온다. 없으면 create로 만든다.
     * 다음에 그릴 때 쓰지 않은 부품은 stop을 불러 정리한다. 그래서 구독을 끊는 것을 잊지 않는다.
     */
    use(key, create) {
      used.add(key);
      if (!parts.has(key)) parts.set(key, create());
      return parts.get(key);
    },
    /** 이름이 겹치지 않는 자리. 같은 화면을 다른 상태로 한 번 더 쓸 때(연습의 제어판) 나눠 준다. */
    inside: (name) => ({ ...page, use: (key, create) => page.use(`${name}/${key}`, create) }),
    close() {
      closed = true;
      for (const part of parts.values()) part.stop?.();
      parts.clear();
      stops.forEach((stop) => stop());
    },
  };

  function draw() {
    waiting = false;
    if (closed) return;
    used = new Set();
    try {
      patch(root, view(page));
    } catch (error) {
      console.error(error);
      page.close();
      patch(root, broken());
      return;
    }
    for (const [key, part] of parts) {
      if (used.has(key)) continue;
      parts.delete(key);
      part.stop?.();
    }
    // HTML에 쓴 dialog는 그것만으로 열리지 않는다.
    for (const dialog of root.querySelectorAll('dialog:not([open])')) dialog.showModal();
    for (const part of parts.values()) part.drawn?.();
  }

  const listen = (target, type) => {
    target.addEventListener(type, page.redraw);
    return () => target.removeEventListener(type, page.redraw);
  };
  const ticking = setInterval(() => showTimes(root), 200);
  const stops = [
    onLangChange(page.redraw),
    listen(window, 'online'),
    listen(window, 'offline'),
    listen(wide, 'change'),
    () => clearInterval(ticking),
  ];
  draw();
  return page;
}

/** 예상하지 못한 오류로 빈 화면이 남지 않게 한다. 진행 상황은 서버에 있어 새로고침하면 이어진다. */
export const broken = () => html`
  <main class="message">
    <div class="message-body">
      <h1 class="text-2xl strong">${t('화면을 불러오지 못했습니다')}</h1>
      <p class="text-lg soft">
        ${t('인터넷 연결을 확인하고 아래 버튼을 눌러 주세요. 하던 곳에서 이어집니다.')}
      </p>
      <button type="button" class="button primary" onclick="${() => location.reload()}">
        ${t('다시 열기')}
      </button>
    </div>
  </main>
`;

/**
 * 계속 지켜보는 값. watch(바뀔 때 부를 함수, 실패했을 때 부를 함수)는 구독을 끊는 함수를 돌려준다.
 */
export function watched(page, key, first, watch) {
  return page.use(key, () => {
    const it = { value: first, failed: false, stop: () => {} };
    const stop = watch(
      (value) => {
        it.value = value;
        page.redraw();
      },
      () => {
        it.failed = true;
        page.redraw();
      },
    );
    it.stop = () => stop?.();
    return it;
  });
}

/** 화면에 남겨 둘 값. set으로 바꾸면 다시 그린다. */
export function state(page, key, first) {
  return page.use(key, () => ({
    value: typeof first === 'function' ? first() : first,
    set(value) {
      this.value = value;
      page.redraw();
    },
  }));
}

/** active가 정한 시간 동안 이어졌을 때만 참. 잠깐 스친 상태로 화면이 깜박이지 않게 한다. */
export function lasting(page, key, active, delay) {
  const it = page.use(`lasting/${key}`, () => ({
    timer: undefined,
    on: false,
    stop() {
      clearTimeout(this.timer);
    },
  }));
  if (active && it.timer === undefined) {
    it.timer = setTimeout(() => {
      it.on = true;
      page.redraw();
    }, delay);
  }
  if (!active) {
    clearTimeout(it.timer);
    it.timer = undefined;
    it.on = false;
  }
  return it.on;
}

/** 버튼을 눌렀을 때의 저장 작업. 하는 동안 다시 눌리지 않게 하고, 실패하면 할 일을 알린다. */
export function action(page, key) {
  const it = page.use(`action/${key}`, () => ({
    busy: false,
    problem: null,
    async run(
      work,
      describe = () => t('저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
    ) {
      if (it.busy) return;
      it.busy = true;
      it.problem = null;
      page.redraw();
      try {
        await work();
      } catch (reason) {
        it.problem = describe(reason);
      } finally {
        it.busy = false;
        page.redraw();
      }
    },
  }));
  // 연결이 끊긴 동안의 저장은 실패하지 않고 연결되기를 기다린다.
  const slow = lasting(page, `action/${key}`, it.busy, 6000);
  it.error =
    it.problem ??
    (slow ? t('아직 저장하는 중입니다. 화면을 닫지 말고 인터넷 연결을 확인해 주세요.') : null);
  return it;
}
