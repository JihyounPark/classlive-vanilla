// 단어의 자리는 d3-cloud가 정한다. 이 파일은 전역 변수 d3에 기능을 붙인다.
import '../../vendor/d3.layout.cloud.js';
import { attr, html, patch } from '../core/html.js';
import { t } from '../i18n/index.js';

const FAMILY = 'Pretendard Variable';
/** 교실 뒤에서도 읽히는 가장 작은 글자 */
const MIN_SIZE = 24;

/** 자리에 다 들어가지 않으면 큰 글자부터 줄여 다시 놓는다. */
function place(words, width, height, done) {
  const most = Math.max(...words.map((word) => word.count));
  let largest = Math.max(MIN_SIZE, Math.min(height / 3, width / 8));
  const attempt = () => {
    window.d3.layout
      .cloud()
      .size([Math.floor(width), Math.floor(height)])
      .words(words.map((word) => ({ word, text: word.label })))
      .font(FAMILY)
      .fontWeight(700)
      .fontSize((item) => MIN_SIZE + (largest - MIN_SIZE) * Math.sqrt(item.word.count / most))
      .rotate(0)
      .padding(6)
      // 같은 답이면 늘 같은 자리에 놓여 화면이 덜 흔들린다.
      .random(() => 0.5)
      .on('end', (placed) => {
        if (placed.length === words.length || largest <= MIN_SIZE + 1) return done(placed);
        largest = Math.max(MIN_SIZE, largest * 0.8);
        attempt();
      })
      .start();
  };
  attempt();
}

/** 칸의 크기를 재고 단어를 놓는 일은 시간이 걸리므로, 이 칸 안은 page와 따로 그린다. */
function createCloud(page) {
  const it = { box: null, size: { width: 0, height: 0 }, placed: null, words: [], onHide: null };
  let asked = '';

  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    it.size = { width, height };
    arrange();
  });

  function arrange() {
    const { width, height } = it.size;
    if (!width || !height) return;
    const words = it.words;
    const request = JSON.stringify([words, width, height]);
    if (request === asked) return draw();
    asked = request;
    const show = (placed) => {
      // 놓는 동안 답이나 크기가 바뀌었으면 다음 것을 기다린다.
      if (request !== asked) return;
      it.placed = placed;
      draw();
      // 자리가 없는 단어의 수는 칸 밖에 적는다.
      page.redraw();
    };
    if (words.length === 0) return show([]);
    // 글꼴을 받기 전에 크기를 재면 글자가 겹친다.
    const text = words.map((word) => word.label).join('');
    const start = () => request === asked && place(words, width, height, show);
    document.fonts.load(`700 40px "${FAMILY}"`, text).then(start, start);
  }

  /** 숨긴 답은 다시 놓기를 기다리지 않고 바로 지운다. */
  const shown = () => {
    const current = new Set(it.words.map((word) => word.key));
    return it.placed?.filter((item) => current.has(item.word.key)) ?? [];
  };

  function draw() {
    if (!it.box) return;
    const { width, height } = it.size;
    patch(
      it.box,
      html`<svg
        viewBox="${-width / 2} ${-height / 2} ${width || 1} ${height || 1}"
        aria-label="${t('워드클라우드')}"
        role="group"
      >
        ${shown().map((item, index) => wordMark(item, index, it.onHide))}
      </svg>`,
    );
  }

  return Object.assign(it, {
    attach(box) {
      if (box === it.box) return;
      observer.disconnect();
      it.box = box;
      observer.observe(box);
    },
    drawn: arrange,
    missing: () => (it.placed ? it.words.length - shown().length : 0),
    stop() {
      asked = null;
      observer.disconnect();
    },
  });
}

function wordMark(item, index, onHide) {
  const { word, x, y, size } = item;
  const press = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onHide(word);
  };
  const button =
    onHide &&
    html`role="button" tabindex="0"
    aria-label="${t('{1} {2}명, 누르면 숨기기', word.label, word.count)}"
    onclick="${() => onHide(word)}" onkeydown="${press}"`;
  return html`<g class="cloud-word" data-key="${word.key}" style="transform: translate(${x}px, ${y}px)">
    <text class="tone-${index % 3}" ${button} ${attr('style', `font-size: ${size}px`)}>${word.label}</text>
  </g>`;
}

/** words는 [{ key, label, count }]. onHide가 없으면 보기만 한다. */
export function wordCloud(page, key, words, onHide) {
  const cloud = page.use(`cloud/${key}`, () => createCloud(page));
  cloud.words = words;
  cloud.onHide = onHide;
  const missing = cloud.missing();
  return html`<div class="cloud">
    <div class="cloud-box" data-own ref="${cloud.attach}"></div>
    ${missing > 0 &&
    html`<p class="cloud-missing">
      ${t('{1}개는 자리가 없습니다. 목록에서 볼 수 있습니다.', missing)}
    </p>`}
  </div>`;
}
