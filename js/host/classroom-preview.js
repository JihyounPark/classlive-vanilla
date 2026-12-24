import { html, patch } from '../core/html.js';
import { showTimes } from '../core/clock-view.js';
import { t } from '../i18n/index.js';

const WIDTH = 1280;
const HEIGHT = 720;
const EMPTY = '<!doctype html><html lang="ko" data-stage><head></head><body></body></html>';

/**
 * 강의실 화면을 작게 비춘다. 글자 크기가 창 크기를 따르므로, 강의실 창과 같은 크기의 틀 안에 그린 뒤 통째로 줄인다.
 * 내용은 이 화면이 이미 읽은 것을 그대로 쓰고 DB를 더 읽지 않는다.
 */
export function classroomPreview(page, content) {
  const it = page.use('classroom-preview', () => {
    const preview = { content, box: null, frame: null, body: null, scale: 0 };
    const observer = new ResizeObserver(([entry]) => {
      preview.scale = entry.contentRect.width / WIDTH;
      preview.frame.style.transform = `scale(${preview.scale})`;
    });
    const ticking = setInterval(() => preview.body && showTimes(preview.body), 200);
    return Object.assign(preview, {
      attach(box) {
        if (box === preview.box) return;
        preview.box = box;
        observer.disconnect();
        observer.observe(box);
      },
      /** 틀 안에도 같은 CSS를 넣는다. */
      fill({ target }) {
        const inside = target.contentDocument;
        for (const style of document.head.querySelectorAll('link[rel="stylesheet"]')) {
          const copy = inside.createElement('link');
          copy.rel = 'stylesheet';
          copy.href = style.href;
          inside.head.append(copy);
        }
        preview.body = inside.body;
        preview.drawn();
      },
      drawn() {
        if (preview.body) patch(preview.body, preview.content);
      },
      stop() {
        observer.disconnect();
        clearInterval(ticking);
      },
    });
  });
  it.content = content;
  return html`<div class="classroom-preview" ref="${it.attach}">
    <iframe
      title="${t('강의실 화면 미리 보기')}"
      srcdoc="${EMPTY}"
      onload="${it.fill}"
      ref="${(frame) => (it.frame = frame)}"
      tabindex="-1"
      inert
      width="${WIDTH}"
      height="${HEIGHT}"
      style="transform: scale(${it.scale})"
    ></iframe>
  </div>`;
}
