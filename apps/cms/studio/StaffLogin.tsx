'use client';
import { useState } from 'react';
import { Secret } from 'otpauth';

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
export default function StaffLogin() {
  const [enroll, setEnroll] = useState<ReturnType<typeof setup>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <main style={{ maxWidth: 480, margin: '6vh auto', padding: 24 }}>
      <form
        className="cm-login"
        style={{ display: 'grid', gap: 16 }}
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          try {
            const data = Object.fromEntries(new FormData(event.currentTarget));
            const response = await fetch('/api/users/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...data, ...enroll }),
            });
            if (response.ok) {
              location.assign('/admin');
              return;
            }
            setError(
              response.status === 429
                ? 'Try again in five minutes.'
                : 'Check your credentials and use a fresh code. First visit? Set up your authenticator below.',
            );
          } catch {
            setError('Unable to reach the CMS.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <small>CertyMentor / Staff</small>
        <h1>{enroll ? 'Set up your authenticator' : 'Staff sign in'}</h1>
        <style>
          {
            'main form.cm-login input:not([type=checkbox]){display:block;width:100%;margin-top:6px;padding:12px;background:var(--theme-elevation-50);color:inherit;border:1px solid var(--theme-elevation-250);border-radius:6px}'
          }
        </style>
        <label>
          Email
          <input type="email" name="email" autoComplete="username" required />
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
        {enroll && (
          <>
            <label>
              Server reset ticket (only after reset)
              <input name="resetTicket" autoComplete="off" />
            </label>
            <p>
              Add a time-based account in your authenticator using this setup
              key.
            </p>
            <code style={{ overflowWrap: 'anywhere' }}>
              {enroll.enrollSecret}
            </code>
            <strong>
              Save these single-use recovery codes in a private vault.
            </strong>
            <pre style={{ overflow: 'auto' }}>
              {enroll.recoveryCodes.join('\n')}
            </pre>
            <label>
              <input type="checkbox" required /> I saved my codes. They will not
              be shown again.
            </label>
          </>
        )}
        <label>
          {enroll
            ? 'Six-digit authenticator code'
            : 'Authenticator or recovery code'}
          <input
            key={String(!!enroll)}
            name="otp"
            autoComplete="one-time-code"
            required
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button
          style={{
            background: '#245adc',
            color: 'white',
            border: 0,
            borderRadius: 8,
            padding: 14,
            cursor: 'pointer',
          }}
          disabled={busy}
        >
          Sign in
        </button>
        <button
          type="button"
          disabled={busy}
          style={{
            background: 'transparent',
            border: 0,
            color: 'inherit',
            cursor: 'pointer',
            padding: 10,
          }}
          onClick={() => {
            setError('');
            setEnroll(enroll ? undefined : setup());
          }}
        >
          {enroll
            ? 'Back to sign in'
            : 'First sign-in or server reset? Set up authenticator'}
        </button>
      </form>
    </main>
  );
}
