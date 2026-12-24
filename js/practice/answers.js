import { getLang } from '../i18n/index.js';

/** 평균과 표준편차에 맞는 정규분포 난수 */
export function normal(mean, deviation, random = Math.random) {
  const radius = Math.sqrt(-2 * Math.log(1 - random()));
  return mean + deviation * radius * Math.cos(2 * Math.PI * random());
}

/**
 * 흔한 질문과 그에 맞는 답. 위에서부터 처음 맞는 것을 쓰고, 많이 나올 답을 앞에 둔다.
 * AI가 아니라 낱말로 가르므로, 여기 없는 질문은 선생님이 쓴 예상 답이 있어야 뜻에 맞는다.
 */
const THEMES = [
  [
    /(어려|힘들|헷갈|막히|막혔|모르겠).*(부분|점|것|개념|내용|무엇|뭐|\?)/,
    [
      '용어',
      '오류 찾기',
      '전부 다',
      '없어요',
      '실습',
      '개념 이해',
      '속도가 빨라요',
      '코드 읽기',
      '순서',
      '예제 따라가기',
    ],
    [
      'terms',
      'finding errors',
      'everything',
      'nothing',
      'practice',
      'the concepts',
      'the pace is fast',
      'reading code',
      'the order',
      'following examples',
    ],
  ],
  [
    /(배운|배웠|알게 된|기억에 남|인상 ?깊)/,
    [
      '직접 만들어 본 것',
      '실습',
      '새로운 용어',
      '예제',
      '친구 발표',
      '오류 고치기',
      '처음 해 본 것',
      '마지막 활동',
      '질문하는 법',
    ],
    [
      'making something myself',
      'practice',
      'new terms',
      'the examples',
      "a classmate's talk",
      'fixing errors',
      'trying something new',
      'the last activity',
      'how to ask questions',
    ],
  ],
  [
    /(좋아하는|먹고 싶은|추천).*(음식|메뉴|간식)|(점심|저녁|아침).*(메뉴|뭐|무엇|먹)/,
    [
      '김치찌개',
      '떡볶이',
      '치킨',
      '돈가스',
      '라면',
      '제육볶음',
      '비빔밥',
      '햄버거',
      '초밥',
      '샐러드',
      '마라탕',
    ],
    [
      'kimchi stew',
      'tteokbokki',
      'fried chicken',
      'pork cutlet',
      'ramen',
      'spicy pork',
      'bibimbap',
      'burgers',
      'sushi',
      'salad',
      'malatang',
    ],
  ],
  [
    /좋아하는.*(색|컬러)/,
    ['파란색', '검은색', '초록색', '하늘색', '보라색', '노란색', '빨간색', '흰색', '분홍색'],
    ['blue', 'black', 'green', 'sky blue', 'purple', 'yellow', 'red', 'white', 'pink'],
  ],
  [/좋아하는.*계절/, ['가을', '봄', '여름', '겨울'], ['autumn', 'spring', 'summer', 'winter']],
  [
    /좋아하는.*동물/,
    ['강아지', '고양이', '토끼', '펭귄', '햄스터', '판다', '여우', '돌고래'],
    ['dogs', 'cats', 'rabbits', 'penguins', 'hamsters', 'pandas', 'foxes', 'dolphins'],
  ],
  [
    /좋아하는.*과목/,
    ['체육', '음악', '수학', '영어', '미술', '역사', '과학', '국어', '컴퓨터'],
    ['PE', 'music', 'math', 'English', 'art', 'history', 'science', 'Korean', 'computers'],
  ],
  [
    /(취미|여가|쉬는 날|주말|방학).*/,
    [
      '잠자기',
      '여행',
      '운동',
      '게임',
      '영화 보기',
      '음악 듣기',
      '친구 만나기',
      '독서',
      '산책',
      '아르바이트',
      '요리',
    ],
    [
      'sleeping',
      'travel',
      'sports',
      'games',
      'movies',
      'music',
      'meeting friends',
      'reading',
      'walking',
      'part-time job',
      'cooking',
    ],
  ],
  [
    /(여행|가 ?보고 싶은|가고 싶은)/,
    ['제주도', '일본', '유럽', '부산', '강릉', '미국', '스위스', '경주', '호주', '태국'],
    [
      'Jeju',
      'Japan',
      'Europe',
      'Busan',
      'Gangneung',
      'USA',
      'Switzerland',
      'Gyeongju',
      'Australia',
      'Thailand',
    ],
  ],
  [
    /(바라는|원하는|건의|개선|아쉬|하고 싶은 말)/,
    [
      '없어요',
      '실습 더 많이',
      '쉬는 시간',
      '천천히 해 주세요',
      '예시 더 보고 싶어요',
      '지금이 좋아요',
      '자료 공유',
      '과제 줄여 주세요',
    ],
    [
      'nothing',
      'more practice',
      'a break',
      'slower please',
      'more examples',
      'happy as it is',
      'sharing slides',
      'less homework',
    ],
  ],
  [
    /(한 ?단어|한 ?마디|소감|느낌|느낀|기분|어땠|어떤가요|어때|수업.*(평가|표현))/,
    [
      '재미있어요',
      '어려워요',
      '신기해요',
      '유익해요',
      '새로워요',
      '피곤해요',
      '뿌듯해요',
      '알차요',
      '배고파요',
      '할 만해요',
      '집중',
    ],
    ['fun', 'difficult', 'amazing', 'useful', 'new', 'tired', 'proud', 'full', 'hungry', 'doable', 'focused'],
  ],
  [
    /(기대|목표|얻고 싶은|배우고 싶은)/,
    ['재미', '새로운 지식', '좋은 학점', '자신감', '내 작품 만들기', '기초 다지기', '실력 향상', '친구'],
    [
      'fun',
      'new knowledge',
      'a good grade',
      'confidence',
      'making my own work',
      'learning the basics',
      'better skills',
      'friends',
    ],
  ],
  [
    /(기말|시험|과제).*(걱정|준비|부담)/,
    ['시간 부족', '복습', '걱정돼요', '괜찮아요', '문제 풀이', '요약 노트', '벼락치기'],
    ['not enough time', 'review', 'worried', 'fine', 'solving problems', 'summary notes', 'cramming'],
  ],
];

const GENERIC_ENGLISH = [
  'not sure',
  'still thinking',
  'it is hard',
  'an example would help',
  'I think I get it',
  'I need more explanation',
];
const GENERIC = [
  '잘 모르겠어요',
  '생각 중이에요',
  '어려워요',
  '예시가 궁금해요',
  '조금 알 것 같아요',
  '설명이 더 필요해요',
];

/** 주관식 문제에 가상 학생이 쓸 답. fits가 거짓이면 질문의 뜻에 맞춘 답이 아니다. */
export function shortAnswers(question) {
  const { samples } = question;
  // 질문의 뜻은 한국어 원문에서 찾고, 답은 화면의 말로 쓴다.
  const { text } = question.original ?? question;
  const english = getLang() === 'en';
  if (samples.length) return { answers: samples, fits: true };
  const theme = THEMES.find(([pattern]) => pattern.test(text));
  return theme
    ? { answers: theme[english ? 2 : 1], fits: true }
    : { answers: english ? GENERIC_ENGLISH : GENERIC, fits: false };
}

function weighted(weights, random) {
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const index = weights.findIndex((weight) => (left -= weight) < 0);
  return index < 0 ? weights.length - 1 : index;
}

/** 문제 하나에 답할 때마다 새 답을 돌려주는 함수를 만든다. 반 전체의 쏠림은 문제마다 한 번 정한다. */
export function answerer(question, random = Math.random, round = 1) {
  if (question.type === 'choice') {
    // 정답이 있으면 조금 더 많이 고르고, 토론한 뒤에는 훨씬 더 많이 고른다.
    const known = round === 2 ? 4 : 1.2;
    const weights = question.options.map(
      (_, index) => 0.3 + random() + (index === question.answer ? known : 0),
    );
    return () => weighted(weights, random);
  }
  if (question.type === 'scale') {
    const mean = 2.5 + random() * 2;
    return () => Math.min(5, Math.max(1, Math.round(normal(mean, 1, random))));
  }
  const { answers } = shortAnswers(question);
  // 앞에 적힌 답일수록 많이 나와야 워드클라우드의 크기 차이가 보인다.
  const weights = answers.map((_, index) => 1 / (index + 1.5));
  return () => answers[weighted(weights, random)];
}
