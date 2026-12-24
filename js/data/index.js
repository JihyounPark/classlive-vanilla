import { createFirebaseBackend } from './firebase/backend.js';

export const backend = createFirebaseBackend();
export * from './types.js';
export * from './clock.js';
export * from './settings.js';
export * from './titles.js';
