import { TOTP } from 'otpauth';

// Only returning sign-ins allow a short transmission delay across a rollover.
// Store the matched step, so the same code cannot be consumed twice.
export function acceptedStep(
  secret,
  token,
  previous,
  timestamp,
  returningLogin,
) {
  const interval = 30_000;
  const step = Math.floor(timestamp / interval);
  if (!/^\d{6}$/.test(token) || step <= previous) return null;
  const authenticator = new TOTP({ secret });
  if (authenticator.validate({ token, timestamp, window: 0 }) === 0)
    return step;
  if (!returningLogin || timestamp % interval >= 5000 || step - 1 <= previous)
    return null;
  return authenticator.validate({
    token,
    timestamp: timestamp - interval,
    window: 0,
  }) === 0
    ? step - 1
    : null;
}
