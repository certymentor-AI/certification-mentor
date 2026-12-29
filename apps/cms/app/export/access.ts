import config from '@payload-config';
import { getPayload } from 'payload';
import { matches } from '../../delivery.js';
export const headers = { 'Cache-Control': 'no-store' };
export async function authorized(request: Request) {
  const token = process.env.CMS_READ_TOKEN;
  if (!token || !matches(request.headers.get('authorization'), token))
    return null;
  return getPayload({ config });
}
export async function findExam(
  payload: NonNullable<Awaited<ReturnType<typeof authorized>>>,
  code: string,
) {
  const { docs } = await payload.find({
    collection: 'certifications',
    where: {
      and: [
        { code: { equals: code } },
        { availability: { equals: 'available' } },
      ],
    },
    limit: 1,
    depth: 0,
  });
  return docs[0];
}
