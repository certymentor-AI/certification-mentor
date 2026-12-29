import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { resolve, join, relative, sep } from 'node:path';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  renameSync,
  unlinkSync,
  existsSync,
} from 'node:fs';
import { initialize, key, encrypt, decrypt, vault } from './keys.mjs';
import { randomUUID } from 'node:crypto';

const root =
  process.env.CM_TEST_STORAGE || join(homedir(), '.certymentor-test-storage');
const mailbox = join(homedir(), '.certymentor-test-mail');
const container = process.env.CM_POSTGRES_CONTAINER || 'certymentor-postgres-1';
const databases = ['certymentor_payload', 'certymentor_app'];
const context = 'certymentor-backup-v1';
const [command, archive, prefix] = process.argv.slice(2);
function docker(args, input) {
  const result = spawnSync('docker', ['exec', '-i', container, ...args], {
    input,
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.status !== 0)
    throw Error(
      'Docker ' + args[0] + ' failed. Check the local container and database.',
    );
  return result.stdout;
}
function event(status, detail) {
  mkdirSync(mailbox, { recursive: true, mode: 0o700 });
  const when = new Date();
  writeFileSync(
    join(mailbox, when.getTime() + '-' + randomUUID() + '.json'),
    JSON.stringify({ when, status, detail }),
  );
  if (status === 'failed') {
    writeFileSync(
      join(mailbox, when.getTime() + '.eml'),
      [
        'From: backup@example.invalid',
        'To: owner@example.invalid',
        'Date: ' + when.toUTCString(),
        'Subject: [LOCAL TEST] CertyMentor backup failed',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        '',
        detail,
      ].join('\r\n'),
    );
  }
}
function media(dir = 'data/media', base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = join(dir, item.name);
    if (item.isDirectory()) return media(path, base);
    if (!item.isFile()) throw Error('Unexpected media entry');
    return [
      [
        relative(base, path).split(sep).join('/'),
        readFileSync(path).toString('base64'),
      ],
    ];
  });
}
function backup() {
  if (
    resolve(root) === resolve(vault) ||
    resolve(root).startsWith(resolve(vault) + sep) ||
    resolve(vault).startsWith(resolve(root) + sep)
  )
    throw Error('Separate key storage required');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const dumps = databases.map((name) =>
    docker(['pg_dump', '-U', 'postgres', '-Fc', name]).toString('base64'),
  );
  const data = Buffer.from(JSON.stringify({ dumps, files: media() }));
  const encrypted = encrypt(data, key('backup'), context);
  const file = join(root, 'cm-' + Date.now() + '.enc');
  writeFileSync(file + '.tmp', encrypted, { flag: 'wx', mode: 0o600 });
  decrypt(readFileSync(file + '.tmp'), key('backup'), context);
  renameSync(file + '.tmp', file);
  for (const name of readdirSync(root)) {
    if (
      /^cm-\d{13}\.enc$/.test(name) &&
      Number(name.slice(3, -4)) < Date.now() - 30 * 86400000
    )
      unlinkSync(join(root, name));
  }
  event('success', file);
  console.log('LOCAL TEST archive', file);
}
function restore() {
  if (!/^cm_[a-z0-9_]{1,26}_review$/.test(prefix || ''))
    throw Error('Use a fresh cm_NAME_review prefix');
  const bytes = decrypt(readFileSync(archive), key('backup'), context);
  const { dumps, files } = JSON.parse(bytes.toString());
  if (dumps.length !== databases.length) throw Error('Missing database');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const dest = join(root, prefix);
  mkdirSync(dest, { recursive: false, mode: 0o700 });
  for (const [name, b64] of files) {
    const path = resolve(dest, name);
    if (!path.startsWith(resolve(dest) + sep))
      throw Error('Invalid media path');
    mkdirSync(resolve(path, '..'), { recursive: true });
    writeFileSync(path, Buffer.from(b64, 'base64'), { flag: 'wx' });
  }
  for (const [i, dump] of dumps.entries()) {
    const db = prefix + (i === 0 ? '_cms_review' : '_app_review');
    docker(['createdb', '-U', 'postgres', '-T', 'template0', db]);
    docker(
      [
        'pg_restore',
        '--exit-on-error',
        '--single-transaction',
        '--no-owner',
        '--no-privileges',
        '-U',
        'postgres',
        '-d',
        db,
      ],
      Buffer.from(dump, 'base64'),
    );
    console.log('Restored to clean database', db);
  }
  console.log('Restored media files', files.length);
}
try {
  if (command === 'init') initialize();
  else if (command === 'backup') backup();
  else if (command === 'restore') restore();
  else if (command === 'watch') {
    const check = () => {
      try {
        const now = new Date(Date.now() + 19800000);
        const due =
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate(),
            2,
          ) - 19800000;
        if (
          Date.now() >= due &&
          (!existsSync(root) ||
            !readdirSync(root).some(
              (n) =>
                /^cm-\d{13}\.enc$/.test(n) && Number(n.slice(3, -4)) >= due,
            ))
        )
          backup();
      } catch {
        event(
          'failed',
          'Daily backup failed. Check Docker, keys, storage and database availability.',
        );
      }
    };
    check();
    setInterval(check, 15 * 60 * 1000);
  } else throw Error('Expected init, backup, watch or restore');
} catch (error) {
  if (command === 'backup')
    event(
      'failed',
      'Backup failed. Check Docker, keys, storage and database availability.',
    );
  console.error(error.message);
  process.exitCode = 1;
}
