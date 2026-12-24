# 클래스라이브 바닐라 버전

수업 중 교사가 문제를 내면 학생이 휴대폰으로 답하고, 결과가 교실 화면에 바로 나타나는 웹앱입니다. [클래스라이브](https://github.com/JihyounPark/classlive)와 같은 기능을 React 같은 프레임워크와 빌드 없이 HTML, CSS, JavaScript 파일로만 만들었습니다.

- 학생 화면: https://jihyounpark.github.io/classlive-vanilla/
- 선생님 화면: https://jihyounpark.github.io/classlive-vanilla/#/host

두 버전의 기능, 구조, 속도, 비용 차이는 [DIFFERENCES.md](DIFFERENCES.md)에 있습니다.

## 폴더

| 위치 | 역할 |
|---|---|
| `index.html` | 시작하는 파일. 쓰는 CSS와 Firebase 주소가 여기 있다 |
| `css/` | 모양. 공통(`base`, `parts`), 학생, 교사, 제어판, 교실 화면으로 나눔 |
| `js/main.js` | 주소를 보고 어느 화면을 열지 정한다 |
| `js/core/` | 화면을 그리고 바뀐 곳만 고치는 코드. React가 하던 일을 대신한다 |
| `js/student/`, `js/host/`, `js/practice/` | 학생, 교사, 연습 화면 |
| `js/data/` | Firebase 읽기와 쓰기. 화면 코드는 Firebase를 직접 부르지 않는다 |
| `js/i18n/` | 화면 문구의 영어 |
| `js/firebase-config.js` | Firebase 설정값. 공개돼도 되는 값이다 |
| `firestore.rules` | DB 보안 규칙. React 버전과 같은 규칙이다 |
| `vendor/`, `fonts/` | 내려받아 둔 라이브러리와 글꼴 |
| `tests/` | 자동 시험. 사이트가 도는 데는 필요 없다 |

## 내 컴퓨터에서 열기

설치할 것은 없지만, `index.html`을 두 번 눌러 열면 브라우저가 JavaScript 모듈을 막습니다. VS Code의 Live Server 같은 간단한 웹 서버로 이 폴더를 엽니다. Python이 있으면 다음 명령도 됩니다.

```
python3 -m http.server 8000
```

그다음 http://localhost:8000 을 엽니다. 저장하고 새로고침하면 고친 내용이 보입니다. 실제 DB에 연결되므로 만든 방과 문제는 진짜로 저장됩니다.

## 자동 시험

시험에만 Node.js 24 이상과 Java가 필요합니다.

```
cd tests
npm ci
npm test
npm run e2e
```

## 라이선스 고지

라이브러리와 글꼴의 고지는 [licenses.txt](licenses.txt)에 있습니다. 라이브러리를 더하거나 버전을 올리면 이 파일도 직접 고쳐야 합니다.
