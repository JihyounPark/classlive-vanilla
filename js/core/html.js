/**
 * HTML을 글자로 쓰고, 화면에서 달라진 곳만 고치는 도구.
 * React 같은 라이브러리가 대신해 주던 일을 이 파일이 한다.
 */

/** 이미 안전하게 만든 HTML 조각. 그냥 글자와 구별하려고 따로 싼다. */
class Markup {
  constructor(text) {
    this.text = text;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (text) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]);

/** onclick="${함수}"의 함수를 HTML 글자로 옮길 수 없어, 번호만 적고 여기에 맡겨 둔다. */
const handlers = new Map();
let lastHandler = 0;

function takeHandler(id) {
  const handler = handlers.get(id);
  handlers.delete(id);
  return handler ?? null;
}

function toText(value, quoted) {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map((item) => toText(item, false)).join('');
  if (typeof value === 'function') {
    handlers.set(`@${++lastHandler}`, value);
    return `@${lastHandler}`;
  }
  if (value === null || value === undefined) return '';
  // aria-checked="${참거짓}"에는 true나 false를 그대로 쓰고, 그 밖의 자리에서는 아무것도 쓰지 않는다.
  if (typeof value === 'boolean') return quoted ? String(value) : '';
  return escape(String(value));
}

/**
 * html`<p>${글자}</p>`처럼 쓴다. 끼워 넣은 글자는 태그로 읽히지 않게 바꾼다.
 * 학생이 답에 <script>를 써도 글자로만 보인다.
 */
export function html(strings, ...values) {
  let text = strings[0];
  values.forEach((value, index) => {
    text += toText(value, strings[index].endsWith('="')) + strings[index + 1];
  });
  return new Markup(text);
}

/** 조건에 따라 붙는 속성. 값이 거짓이거나 없으면 속성을 쓰지 않는다. */
export function attr(name, value) {
  if (value === false || value === null || value === undefined) return '';
  return new Markup(value === true ? name : `${name}="${escape(String(value))}"`);
}

/** 화면에 있는 요소를 새 HTML과 같게 고친다. 바뀌지 않은 요소는 그대로 두어 커서와 움직임이 끊기지 않는다. */
export function patch(target, markup) {
  const template = document.createElement('template');
  template.innerHTML = markup.text;
  patchChildren(target, template.content);
}

const keyOf = (node) => (node.nodeType === Node.ELEMENT_NODE ? node.getAttribute('data-key') : null);

/** 태그와 첫 번째 클래스 이름이 같으면 같은 요소가 바뀐 것으로 본다. */
const alike = (a, b) =>
  a.nodeName === b.nodeName &&
  (a.nodeType !== Node.ELEMENT_NODE || (!keyOf(a) && a.id === b.id && a.classList[0] === b.classList[0]));

function patchChildren(parent, next) {
  const free = [...parent.childNodes];
  const take = (index) => (index < 0 ? null : free.splice(index, 1)[0]);
  const plan = [...next.childNodes].map((wanted) => {
    const key = keyOf(wanted);
    const found = take(
      free.findIndex((node) =>
        key ? keyOf(node) === key && node.nodeName === wanted.nodeName : alike(node, wanted),
      ),
    );
    return { wanted, found };
  });
  // 쓰지 않게 된 것부터 지워야 남은 요소를 옮기지 않아도 된다.
  for (const node of free) node.remove();
  let place = parent.firstChild;
  for (const { wanted, found } of plan) {
    const node = found ?? parent.ownerDocument.importNode(wanted, false);
    if (node === place) place = place.nextSibling;
    else parent.insertBefore(node, place);
    if (node.nodeType === Node.ELEMENT_NODE) patchElement(node, wanted);
    else if (node.nodeValue !== wanted.nodeValue) node.nodeValue = wanted.nodeValue;
  }
}

function patchElement(node, wanted) {
  const refs = [];
  for (const { name, value } of [...wanted.attributes]) {
    if (name === 'ref') {
      refs.push(takeHandler(value));
      node.removeAttribute(name);
    } else if (name.startsWith('on')) {
      // 속성을 지우면 붙여 둔 함수도 함께 사라지므로 먼저 지운다.
      node.removeAttribute(name);
      node[name] = takeHandler(value);
    } else if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
  for (const { name } of [...node.attributes]) {
    // 창과 접는 칸이 열려 있는지는 브라우저가 적어 둔 것이다.
    const browsers = name === 'open' && (node.nodeName === 'DIALOG' || node.nodeName === 'DETAILS');
    if (!wanted.hasAttribute(name) && !browsers) node.removeAttribute(name);
  }
  // data-own인 요소의 안쪽은 다른 코드가 직접 그린다.
  if (!wanted.hasAttribute('data-own') && node.nodeName !== 'TEXTAREA') patchChildren(node, wanted);
  patchInput(node, wanted);
  for (const ref of refs) ref?.(node);
}

/** 입력란에 보이는 값은 속성이 아니라 프로퍼티에 있어 따로 맞춘다. 같으면 건드리지 않아야 한글 입력이 끊기지 않는다. */
function patchInput(node, wanted) {
  if (node.nodeName === 'SELECT') {
    const index = [...wanted.options].findIndex((option) => option.hasAttribute('selected'));
    if (index >= 0 && node.selectedIndex !== index) node.selectedIndex = index;
  } else if (node.nodeName === 'TEXTAREA') {
    if (node.value !== wanted.textContent) node.value = wanted.textContent;
  } else if (node.nodeName === 'INPUT') {
    if (node.type === 'checkbox' || node.type === 'radio') {
      node.checked = wanted.hasAttribute('checked');
      node.indeterminate = wanted.hasAttribute('data-partly');
    } else if (wanted.hasAttribute('value') && node.value !== wanted.getAttribute('value')) {
      node.value = wanted.getAttribute('value');
    }
  }
}
