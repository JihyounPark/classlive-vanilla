import { t } from '../i18n/index.js';

const WIDTH = 1200;
const QR = 900;
const FONT = '"Pretendard Variable", Pretendard, sans-serif';

/**
 * 강의실 창을 띄울 수 없을 때 대신 쓸 그림. QR 아래에 접속할 주소와 방 번호를 적는다.
 * 이 기기 안에서 그리고, 주소를 밖으로 보내지 않는다.
 */
export async function saveQrImage(qr, { address, code }) {
  const guide = t('카메라로 QR을 찍거나 접속해 방 번호를 입력하세요');
  // 글꼴을 받기 전에 그리면 다른 글꼴로 남는다.
  await document.fonts.load(`700 48px ${FONT}`, guide + address + code).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = 1440;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = false;
  context.drawImage(qr, (WIDTH - QR) / 2, 150, QR, QR);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const write = (text, y, size, color) => {
    context.fillStyle = color;
    context.font = `700 ${size}px ${FONT}`;
    context.fillText(text, WIDTH / 2, y, WIDTH - 120);
  };
  write(guide, 90, 48, '#14213d');
  write(address, 1110, 48, '#1757ac');
  write([...code].join(' '), 1270, 170, '#14213d');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('no image');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `classlive-QR-${code}.png`;
  link.click();
  // 저장이 시작되기 전에 지우면 빈 파일이 될 수 있다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
