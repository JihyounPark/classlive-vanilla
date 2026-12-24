/** 모든 문제의 기본 모양. 다음 결과와 새로고침 뒤에도 그대로 둔다. */
const BASE = 'classlive:choice-view';
/** 이 창에서 문제마다 따로 고른 모양 */
const EACH = 'classlive:question-views';

const isChart = (value) => value === 'bar' || value === 'pie';

/** 저장이 막혔거나 깨져 있으면 모두 기본 모양으로 본다. */
function readEach() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(EACH) ?? '{}');
    return Object.fromEntries(Object.entries(saved ?? {}).filter(([, value]) => isChart(value)));
  } catch {
    return {};
  }
}

/** 방을 열지 않고 결과를 볼 때의 차트 모양. 문제마다 따로 고르고, 한꺼번에 바꿀 수도 있다. */
export function chartChoices(page) {
  const my = page.use('chart-choices', () => {
    const read = () => (localStorage.getItem(BASE) === 'pie' ? 'pie' : 'bar');
    const it = { base: read(), each: readEach() };
    const follow = () => {
      it.base = read();
      page.redraw();
    };
    // 다른 창에서 바꾼 것도 따른다.
    addEventListener('storage', follow);
    it.stop = () => removeEventListener('storage', follow);
    return it;
  });
  const saveEach = (each) => {
    my.each = each;
    try {
      sessionStorage.setItem(EACH, JSON.stringify(each));
    } catch {
      // 새로고침하면 기본 모양으로 돌아갈 뿐이다.
    }
    page.redraw();
  };
  return {
    chartOf: (key) => my.each[key] ?? my.base,
    setChart: (key, chart) => saveEach({ ...my.each, [key]: chart }),
    /** 앞으로 볼 문제까지 모두 이 모양으로 바꾼다. */
    setAll(chart) {
      my.base = chart;
      localStorage.setItem(BASE, chart);
      saveEach({});
    },
  };
}
