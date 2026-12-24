/** Firebase 콘솔의 웹 앱 설정값. 공개돼도 되는 값이고, 데이터는 firestore.rules가 지킨다. */
export const firebaseConfig = {
  apiKey: 'AIzaSyDDJJNtwCISAdZZMUj7BYolJfjWgaDYkIo',
  authDomain: 'claive-33cf6.firebaseapp.com',
  projectId: 'claive-33cf6',
  appId: '1:7430407972:web:a636ce8751caa323ad95b1',
};

/** 자동 시험에서만 true로 바꾼 파일을 쓴다(tests/serve.mjs). */
export const USE_EMULATOR = false;
