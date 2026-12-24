import { qrcode } from '../../vendor/qrcode.js';
import { html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { joinUrl } from './join-url.js';

/** 이 방으로 바로 들어오는 주소의 QR 칸들. true면 검은 칸이다. */
function cells(code) {
  const qr = qrcode(0, 'M');
  qr.addData(joinUrl(location, code));
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => qr.isDark(y, x)));
}

/** 휴대폰 카메라로 찍으면 이 방으로 바로 들어오는 QR 코드. 앱 안에서 그려 주소를 밖에 보내지 않는다. */
export function joinQr(code, look = '') {
  const rows = cells(code);
  const margin = 4;
  const size = rows.length + margin * 2;
  // 이웃한 검은 칸을 한 줄로 이어 그려야 칸 사이에 흰 틈이 보이지 않는다.
  const path = rows
    .flatMap((row, y) =>
      row.map((dark, x) => {
        if (!dark || row[x - 1]) return '';
        const length = row.slice(x).findIndex((next) => !next);
        return `M${x + margin} ${y + margin}h${length < 0 ? row.length - x : length}v1H${x + margin}z`;
      }),
    )
    .join('');
  return html`<svg
    class="join-qr ${look}"
    role="img"
    viewBox="0 0 ${size} ${size}"
    shape-rendering="crispEdges"
  >
    <title>${t('{1}번 방 입장 QR 코드', code)}</title>
    <path fill="#ffffff" d="M0 0h${size}v${size}H0z" />
    <path fill="#000000" d="${path}" />
  </svg>`;
}

/** 이미지로 저장할 QR. 한 칸을 몇 점으로 그려도 흐려지지 않게 큰 캔버스에 그린다. */
export function qrCanvas(code) {
  const rows = cells(code);
  const margin = 2;
  const canvas = document.createElement('canvas');
  const scale = Math.ceil(900 / (rows.length + margin * 2));
  canvas.width = canvas.height = (rows.length + margin * 2) * scale;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000000';
  rows.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
    }),
  );
  return canvas;
}
