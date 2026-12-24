import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { firebaseConfig, USE_EMULATOR } from '../../firebase-config.js';
import { reconnectOnWake } from './connection.js';

function connect(name) {
  return initializeApp(firebaseConfig, name);
}

function openDb(app) {
  const db = getFirestore(app);
  if (USE_EMULATOR) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  reconnectOnWake(db);
  return db;
}

function once(create) {
  let value;
  return () => (value ??= create());
}

// 학생 쪽은 로그인 기능을 아예 켜지 않는다. 선생님과 앱을 나눠, 선생님이 같은 브라우저에서
// 학생 화면을 열어도 학생으로 답하게 한다.
export const studentDb = once(() => openDb(connect('student')));

export const teacherClient = once(() => {
  const app = connect('teacher');
  const auth = getAuth(app);
  if (USE_EMULATOR) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return { auth, db: openDb(app) };
});
