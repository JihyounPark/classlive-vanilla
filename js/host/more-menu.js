import { html } from '../core/html.js';

/** 자주 쓰지 않는 일을 담는 "⋯" 메뉴. 고르거나 다른 곳을 누르면 닫힌다. items는 [{ label, onClick, danger }] */
export function moreMenu(page, key, label, items) {
  const menu = page.use(`menu/${key}`, () => {
    const it = { open: false, box: null };
    const close = () => {
      if (!it.open) return;
      it.open = false;
      page.redraw();
    };
    const outside = (event) => !it.box?.contains(event.target) && close();
    const escape = (event) => event.key === 'Escape' && close();
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    it.stop = () => {
      removeEventListener('pointerdown', outside);
      removeEventListener('keydown', escape);
    };
    return it;
  });
  const set = (open) => {
    menu.open = open;
    page.redraw();
  };
  return html`<div class="more-menu" ref="${(box) => (menu.box = box)}">
    <button
      type="button"
      class="more-button"
      aria-label="${label}"
      aria-expanded="${menu.open}"
      onclick="${() => set(!menu.open)}"
    >
      ⋯
    </button>
    ${menu.open &&
    html`<div class="more-items" role="group" aria-label="${label}">
      ${items.filter(Boolean).map(
        (item) => html`<button
          type="button"
          class="more-item ${item.danger ? 'bad' : ''}"
          onclick="${() => {
            set(false);
            item.onClick();
          }}"
        >
          ${item.label}
        </button>`,
      )}
    </div>`}
  </div>`;
}
