import { authorized, findExam, headers } from '../../access';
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
  const certification = { equals: track.id };
  const { docs: domains } = await payload.find({
    collection: 'domains',
    where: { certification },
    depth: 1,
    pagination: false,
    sort: 'number',
    select: {
      name: true,
      number: true,
      tasks: true,
      weightPercent: true,
      topics: true,
    },
  });
  const { docs: materials } = await payload.find({
    collection: 'study-materials',
    where: {
      and: [{ certification }, { visibility: { equals: 'published' } }],
    },
    pagination: false,
    depth: 0,
    select: {
      topics: true,
      title: true,
      description: true,
      kind: true,
      body: true,
      resourceKey: true,
      release: true,
    },
  });
  return Response.json(
    {
      exam,
      domains,
      materials: materials.map(({ release, ...doc }) =>
        release ? { id: doc.id, ...(release as object) } : doc,
      ),
    },
    { headers },
  );
}
