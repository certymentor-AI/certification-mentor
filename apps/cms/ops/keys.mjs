import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
export const vault =
  process.env.CM_KEY_DIR || join(homedir(), '.certymentor-keys');
export function initialize() {
  mkdirSync(vault, { recursive: true, mode: 0o700 });
  for (const name of ['mfa', 'backup']) {
    const path = join(vault, name + '.key');
    try {
      writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    key(name);
  }
}
export function key(name) {
  const data = readFileSync(join(vault, name + '.key'));
  if (data.length !== 32) throw Error('Invalid key length');
  return data;
}
export function encrypt(bytes, secret, context) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, iv);
  cipher.setAAD(Buffer.from(context));
  const content = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]);
}
export function decrypt(bytes, secret, context) {
  const cipher = createDecipheriv('aes-256-gcm', secret, bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
}
