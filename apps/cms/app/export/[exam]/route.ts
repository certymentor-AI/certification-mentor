import { authorized, headers, findExam } from '../access';
export const dynamic = 'force-dynamic';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ exam: string }> },
) {
  const payload = await authorized(request);
  if (!payload) return new Response(null, { status: 401, headers });
  const { exam } = await params;
  const track = await findExam(payload, exam);
  if (!track) return new Response(null, { status: 404, headers });
  const { docs } = await payload.find({
    collection: 'questions',
    where: { certification: { equals: track.id } },
    pagination: false,
    depth: 0,
    sort: 'id',
    select: { live: true, liveRewardPoints: true },
  });
  return Response.json(
    docs
      .filter((d) => d.live)
      .map(({ live, liveRewardPoints }) => ({
        rewardPoints: liveRewardPoints ?? 0,
        status: 'published',
        verificationStatus: 'verified',
        citationUrl: (live as { citation: { url: string } }).citation.url,
        question: live,
      })),
    { headers },
  );
}
