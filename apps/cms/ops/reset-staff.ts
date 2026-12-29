import { userInfo, hostname } from 'node:os';
import {
  getPayload,
  createLocalReq,
  initTransaction,
  commitTransaction,
  killTransaction,
} from 'payload';
import config from '../payload.config';
import { resetStaff } from '../staff';

const id = process.env.CM_RESET_ID ?? '';
const reason = process.env.CM_RESET_REASON?.trim();
if (!/^[1-9][0-9]*$/.test(id) || !reason || !process.stdout.isTTY)
  throw Error(
    'Use a private interactive terminal with CM_RESET_ID and CM_RESET_REASON.',
  );
const payload = await getPayload({ config });
try {
  const req = await createLocalReq({}, payload);
  if (!(await initTransaction(req))) throw Error('Transaction required');
  try {
    const ticket = await resetStaff(
      req,
      id,
      reason,
      userInfo().username + '@' + hostname(),
    );
    await commitTransaction(req);
    console.log('Single-use reset ticket, valid 15 minutes:', ticket);
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
} finally {
  await payload.destroy();
}
