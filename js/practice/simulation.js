import { startTimer } from '../data/clock.js';
import { englishOf, originalOf } from '../data/english.js';
import { answersId } from '../data/types.js';
import { answerer, normal } from './answers.js';

export const STUDENTS = 50;
/** 연습을 다시 시작할 때마다 다른 이름을 붙여, 화면이 앞 연습의 구독과 섞지 않게 한다. */
let created = 0;
const JOIN_SPREAD_MS = 3000;
/** 답하는 데 걸리는 시간: 평균 5초, 표준편차 1.5초, 아무리 빨라도 0.5초 */
const ANSWER_MEAN_MS = 5000;
const ANSWER_DEVIATION_MS = 1500;
const ANSWER_MIN_MS = 500;

/** 값이 바뀌면 구독한 화면에 알린다. */
export function cell(value) {
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      value = next;
      for (const listener of [...listeners]) listener(value);
    },
    watch(listener) {
      listeners.add(listener);
      listener(value);
      return () => void listeners.delete(listener);
    },
  };
}

/** 이 브라우저 안에서만 움직이는 방. DB를 읽거나 쓰지 않으므로 실제 결과와 섞이지 않는다. */
export function createSimulation(room, saved) {
  const live = cell(null);
  const settings = cell(room.settings);
  const questions = cell(saved.map((question) => ({ ...question, asked: false, revoted: false })));
  const joined = cell(0);
  /** 문제마다 가상 학생이 낸 답. 끝낸 뒤에 모아 보기 위해 남겨 둔다. */
  const answers = cell({});
  const answersTo = (questionId) => answers.get()[questionId] ?? new Map();
  const hidden = cell({});
  let pending = [];
  let answer = () => 0;

  const begin = Date.now();
  const joinAt = Array.from({ length: STUDENTS }, () => begin + Math.random() * JOIN_SPREAD_MS);
  const joining = joinAt.map((at) => setTimeout(() => joined.set(joined.get() + 1), at - begin));

  const snapshot = () => {
    const current = live.get();
    const places = current ? [current.baseId, current.questionId] : [];
    return {
      live: current,
      settings: settings.get(),
      present: joined.get(),
      answers: Object.fromEntries(places.map((id) => [id, [...answersTo(id).values()]])),
      hidden: Object.fromEntries(places.map((id) => [id, hidden.get()[id] ?? []])),
    };
  };

  function cancelAnswers() {
    pending.forEach(clearTimeout);
    pending = [];
  }

  /** 아직 답하지 않은 학생이 저마다의 속도로 답한다. */
  function collect(questionId) {
    cancelAnswers();
    const values = answersTo(questionId);
    pending = joinAt.flatMap((at, student) => {
      if (values.has(student)) return [];
      const thinking = Math.max(ANSWER_MIN_MS, normal(ANSWER_MEAN_MS, ANSWER_DEVIATION_MS));
      const wait = Math.max(0, at - Date.now()) + thinking;
      return setTimeout(() => {
        const next = new Map(answersTo(questionId)).set(student, answer());
        answers.set({ ...answers.get(), [questionId]: next });
      }, wait);
    });
  }

  return {
    name: `practice-${(created += 1)}`,
    watchJoined: (_code, onChange) => joined.watch(onChange),
    watchSnapshot(onChange) {
      const send = () => onChange(snapshot());
      const stops = [
        live.watch(send),
        settings.watch(send),
        answers.watch(send),
        hidden.watch(send),
        joined.watch(send),
      ];
      return () => stops.forEach((stop) => stop());
    },
    stop() {
      joining.forEach(clearTimeout);
      cancelAnswers();
    },

    watchOwnRoom(_code, onChange) {
      const send = () =>
        onChange({ status: 'ready', room: { ...room, settings: settings.get(), live: live.get() } });
      const stops = [live.watch(send), settings.watch(send)];
      return () => stops.forEach((stop) => stop());
    },
    watchAnswers(_code, questionId, onChange) {
      const send = () => {
        onChange({ values: [...answersTo(questionId).values()], present: joined.get() });
      };
      const stops = [answers.watch(send), joined.watch(send)];
      return () => stops.forEach((stop) => stop());
    },
    watchHiddenWords: (_code, questionId, onChange) =>
      hidden.watch((words) => onChange(words[questionId] ?? [])),
    watchQuestions: (_code, onChange) => questions.watch(onChange),

    async hideWord(_code, questionId, word) {
      const words = hidden.get();
      hidden.set({ ...words, [questionId]: [...(words[questionId] ?? []), word] });
    },
    async showAllWords(_code, questionId) {
      hidden.set({ ...hidden.get(), [questionId]: [] });
    },
    async saveSettings(_code, changed) {
      settings.set(changed);
    },
    async setSeconds(_code, ids, seconds) {
      questions.set(questions.get().map((old) => (ids.includes(old.id) ? { ...old, seconds } : old)));
    },
    async startQuestion(_code, question, { showResult, once, round = 1 }) {
      const { id: baseId, type, seconds } = question;
      const questionId = answersId(baseId, round);
      answer = answerer(question, Math.random, round);
      answers.set({ ...answers.get(), [questionId]: new Map() });
      questions.set(
        questions
          .get()
          .map((old) =>
            old.id === baseId ? { ...old, asked: true, revoted: old.revoted || round === 2 } : old,
          ),
      );
      live.set({
        ...{ questionId, baseId, round, type, showResult, once },
        ...originalOf(question),
        en: englishOf(question),
        open: true,
        review: false,
        answer: null,
        shown: 'both',
        qr: false,
        timer: startTimer(seconds),
      });
      collect(questionId);
    },
    async reviewQuestion(_code, question) {
      const { id: baseId, type, revoted } = question;
      cancelAnswers();
      const round = revoted ? 2 : 1;
      live.set({
        ...{ questionId: answersId(baseId, round), baseId, round, type },
        ...originalOf(question),
        en: englishOf(question),
        open: false,
        showResult: true,
        review: true,
        answer: null,
        once: false,
        shown: 'both',
        qr: false,
        timer: null,
      });
    },
    async updateLive(_code, change) {
      const current = live.get();
      if (!current) return;
      live.set({ ...current, ...change });
      if (change.open === true) collect(current.questionId);
      if (change.open === false) cancelAnswers();
    },
    async endQuestion() {
      cancelAnswers();
      live.set(null);
    },
  };
}
