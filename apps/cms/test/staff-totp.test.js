import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Secret, TOTP } from 'otpauth';
import { acceptedStep } from '../staff-totp.js';

test('Only an unused returning sign-in code gets up to five seconds of transmission delay', () => {
  const secret = new Secret({ size: 20 }).base32;
  const totp = new TOTP({ secret });
  const code = (step) => totp.generate({ timestamp: step * 30000 });
  let step = 100;
  while (
    new Set([code(step - 2), code(step - 1), code(step), code(step + 1)])
      .size !== 4
  )
    step++;
  const at = (offset, token, previous = step - 2, login = true) =>
    acceptedStep(secret, token, previous, step * 30000 + offset, login);
  const past = code(step - 1);
  assert.equal(at(3000, past), step - 1);
  assert.equal(at(4999, past), step - 1);
  assert.equal(at(5000, past), null);
  assert.equal(at(3000, past, step - 1), null);
  assert.equal(at(3000, past, step - 2, false), null);
  assert.equal(at(3000, code(step), step - 1), step);
  assert.equal(at(3000, code(step), step), null);
  assert.equal(at(3000, code(step + 1)), null);
  assert.equal(at(3000, code(step - 2), step - 3), null);
});
