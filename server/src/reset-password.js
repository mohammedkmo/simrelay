import { join } from 'node:path';
import { newPassword } from './auth.js';
import { Store } from './store.js';

const store = new Store(join(process.env.DATA_DIR ?? 'data', 'simrelay.db'));
const lockOut = process.argv.includes('--lock-out');
const password = newPassword();
await store.setPassword(password, { temporary: true });
if (lockOut) store.lockOut(); // Only now, when nobody is signed in who could undo it.
store.close();
console.log(
  lockOut
    ? 'Everyone is signed out, the phone is disconnected, the API token no longer works, and waiting messages are cancelled.'
    : 'Everyone is signed out. The phone and the API token still work. If someone else got in, run "npm run lock-out" instead.',
);
console.log(`Sign in with this password, then choose your own: ${password}`);
