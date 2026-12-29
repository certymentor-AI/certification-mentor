import { authorized, headers } from '../../access';
export const dynamic = 'force-dynamic';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const payload = await authorized(request);
  if (!payload) return new Response(null, { status: 401, headers });
  const { slug } = await params;
  const { docs } = await payload.find({
    collection: 'landing-pages',
    where: {
      and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }],
    },
    depth: 1,
    limit: 1,
    draft: false,
  });
  const page = docs[0];
  if (!page) return new Response(null, { status: 404, headers });
  const { title, layout, intro, catalogHeading, methodHeading, steps, sample } =
    page;
  const catalog = page.catalog
    .filter((exam: { availability: string }) => exam.availability !== 'retired')
    .map(
      ({
        provider,
        title,
        code,
        icon,
        availability,
        path,
      }: Record<string, string>) => ({
        provider,
        title,
        code,
        icon,
        availability,
        path: availability === 'available' ? path : undefined,
      }),
    );
  return Response.json(
    {
      slug,
      title,
      layout,
      intro,
      catalogHeading,
      methodHeading,
      steps,
      sample,
      catalog,
    },
    { headers },
  );
}
