import config from '@payload-config';
import { getPayload } from 'payload';
import { matches } from '../../../delivery.js';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  if (
    !process.env.CMS_READ_TOKEN ||
    !matches(request.headers.get('authorization'), process.env.CMS_READ_TOKEN)
  )
    return new Response(null, { status: 401, headers });
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'questions',
    pagination: false,
    depth: 0,
    sort: 'id',
    select: { live: true },
  });
  return Response.json(
    docs
      .filter((d) => d.live)
      .map(({ live }) => ({
        status: 'published',
        verificationStatus: 'verified',
        citationUrl: (live as { citation: { url: string } }).citation.url,
        question: live,
      })),
    { headers },
  );
}
