/*
  자동 시험에서만 쓰는 작은 서버. 사이트 파일을 그대로 주되 두 가지만 바꾼다.
  - Firebase 설정: 실제 프로젝트 대신 이 컴퓨터의 에뮬레이터에 연결한다.
  - Firebase 라이브러리: 구글 주소 대신 node_modules의 같은 파일을 준다.
*/
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const PORT = Number(process.env.PORT ?? 4174);
const CDN = /https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//g;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const EMULATOR_CONFIG = `export const firebaseConfig = { apiKey: 'demo', projectId: 'demo-classlive' };
export const USE_EMULATOR = true;
`;

async function read(path) {
  if (path === '/js/firebase-config.js' && !process.env.REAL_CONFIG) return EMULATOR_CONFIG;
  if (path.startsWith('/firebasejs/')) {
    const file = join(HERE, 'node_modules/firebase', path.slice('/firebasejs/'.length));
    return (await readFile(file, 'utf8')).replace(CDN, '/firebasejs/');
  }
  if (path === '/index.html') {
    return (await readFile(join(ROOT, path), 'utf8')).replace(CDN, '/firebasejs/');
  }
  return readFile(join(ROOT, path));
}

createServer(async (request, response) => {
  const asked = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  const path = asked === '/' ? '/index.html' : asked;
  try {
    const body = await read(path);
    response.writeHead(200, {
      'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}/`));
