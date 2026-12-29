import { getPayload } from 'payload';
import config from '../payload.config';
const payload = await getPayload({ config });
try {
  await payload.count({ collection: 'staff-factors' });
  console.log('Staff schema ready');
} finally {
  await payload.destroy();
}
