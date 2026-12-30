'use client';
import styles from './StaffLogin.module.css';
import { useState, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Secret, TOTP } from 'otpauth';

function setup() {
  return {
    enrollSecret: new Secret({ size: 20 }).base32,
    recoveryCodes: Array.from({ length: 10 }, () =>
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join(''),
    ),
  };
}
type Step = 'credentials' | 'setup' | 'reset' | 'verify' | 'recovery' | 'saved';
const titles = {
  credentials: 'Staff sign in',
  setup: 'Set up your authenticator',
  reset: 'Reset your authenticator',
  verify: 'Verify your sign-in',
  recovery: 'Use a recovery code',
  saved: 'Save your recovery codes',
};
export default function StaffLogin() {
  const [step, setStep] = useState<Step>('credentials');
  const credentials = useRef({ email: '', password: '' });
  const [enroll, setEnroll] = useState<ReturnType<typeof setup>>();
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  function go(next: Step) {
    setError('');
    setStep(next);
    window.scrollTo(0, 0);
    if (next === 'credentials') {
      setEnroll(undefined);
      credentials.current.password = '';
    }
  }
  const first = step === 'credentials',
    saved = step === 'saved',
    recovery = step === 'recovery';
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.brand}>
          <span aria-hidden> C </span>CertyMentor CMS
        </div>
        <h1 aria-live="polite">{titles[step]}</h1>
        {!first && !saved && <p>{credentials.current.email}</p>}
        <form
          key={step}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            if (saved) {
              location.replace('/admin');
              return;
            }
            const form = event.currentTarget;
            const fields = Object.fromEntries(new FormData(form));
            if (first)
              credentials.current = {
                email: String(fields.email).trim(),
                password: String(fields.password),
              };
            setBusy(true);
            setError('');
            try {
              const response = await fetch('/api/users/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...credentials.current,
                  ...(first
                    ? { checkFactor: true }
                    : {
                        ...enroll,
                        ...fields,
                        otp: String(fields.otp)
                          .trim()
                          .replace(/\s/g, '')
                          .toLowerCase(),
                      }),
                }),
              });
              if (first && response.status === 401) {
                const next = (await response.json()).errors?.[0]?.data?.next;
                if (next === 'setup' || next === 'reset' || next === 'verify') {
                  if (next !== 'verify') setEnroll(setup());
                  go(next);
                  return;
                }
              }
              if (response.ok) {
                credentials.current.password = '';
                if (enroll) {
                  setCodes(enroll.recoveryCodes);
                  setEnroll(undefined);
                  go('saved');
                } else location.replace('/admin');
                return;
              }
              if (!first) {
                const otp = form.querySelector(
                  'input[name=otp]',
                ) as HTMLInputElement;
                otp.select();
              }
              if (first) credentials.current.password = '';
              setError(
                response.status === 429
                  ? 'Too many attempts. Try again in five minutes.'
                  : response.status >= 500
                    ? 'The CMS is unavailable. Try again shortly.'
                    : first
                      ? 'Check your email and password.'
                      : step === 'reset' && response.status === 403
                        ? 'Check your reset ticket. Tickets expire after 15 minutes.'
                        : recovery
                          ? 'Use an unused recovery code.'
                          : 'Enter a fresh six-digit code from your authenticator. Wait for the next code if you just used one.',
              );
            } catch {
              setError(
                'Unable to reach the CMS. Check your connection and try again.',
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {first ? (
            <>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  defaultValue={credentials.current.email}
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            </>
          ) : saved ? (
            <>
              <p>
                Your authenticator is connected. Store these codes in a private
                vault. Each works once if you lose your phone.
              </p>
              <pre>{codes.join('\n')}</pre>
              <button
                type="button"
                className={styles.link}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(codes.join('\n'));
                    setCopied(true);
                    setError('');
                  } catch {
                    setError('Select the codes above and copy them manually.');
                  }
                }}
              >
                {copied ? 'Codes copied' : 'Copy all codes'}
              </button>
              <label>
                <input type="checkbox" required /> I saved my codes. They won’t
                appear again.
              </label>
            </>
          ) : (
            <>
              {step === 'reset' && (
                <label>
                  Server reset ticket
                  <input name="resetTicket" required autoComplete="off" />
                </label>
              )}
              {enroll ? (
                <>
                  <p>
                    In your authenticator app, tap <b>+</b> and scan this QR
                    code. Then enter the code from your phone.
                  </p>
                  <QRCodeCanvas
                    title="CertyMentor authenticator setup"
                    value={new TOTP({
                      issuer: 'CertyMentor CMS',
                      label: credentials.current.email.replaceAll(':', ''),
                      secret: enroll.enrollSecret,
                    }).toString()}
                    size={212}
                    marginSize={4}
                    level="M"
                  />
                  <details>
                    <summary>Can’t scan? Enter the key manually</summary>
                    <p>Choose a time-based account and enter this key.</p>
                    <code>{enroll.enrollSecret}</code>
                  </details>
                </>
              ) : (
                <p>
                  {recovery
                    ? 'Enter one unused code you saved during setup.'
                    : 'Open your authenticator app and find CertyMentor CMS.'}
                </p>
              )}
              <label>
                {recovery ? 'Recovery code' : 'Six-digit code'}
                <input
                  name="otp"
                  inputMode={recovery ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  autoFocus={!enroll}
                  pattern={recovery ? undefined : '[0-9]{6}'}
                  required
                />
              </label>
            </>
          )}
          {error && <div role="alert">{error}</div>}
          <button className={styles.primary} disabled={busy}>
            {busy
              ? 'Checking…'
              : first
                ? 'Continue'
                : saved
                  ? 'Open dashboard'
                  : enroll
                    ? 'Verify and connect'
                    : 'Sign in'}
          </button>
          {!enroll && !saved && !first && (
            <button
              type="button"
              disabled={busy}
              className={styles.link}
              onClick={() => go(recovery ? 'verify' : 'recovery')}
            >
              {recovery ? 'Use authenticator instead' : 'Use a recovery code'}
            </button>
          )}
          {!saved && !first && (
            <button
              type="button"
              disabled={busy}
              className={styles.link}
              onClick={() => go('credentials')}
            >
              Back to sign in
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
