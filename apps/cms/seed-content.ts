import { sql } from '@payloadcms/db-postgres';
import type { Payload } from 'payload';
import aiManifest from '../frontend/src/data/aws/aif-c01/learning-manifest.json';
import catalog from '../frontend/src/data/certifications.json';
import manifest from '../frontend/src/data/aws/clf-c02/learning-manifest.json';
import sheets from '../frontend/src/data/aws/clf-c02/cheat-sheets.json';

export async function seedContent(payload: Payload) {
  async function ensure(
    collection: string,
    field: string,
    value: string,
    data: Record<string, unknown>,
  ) {
    const { docs } = await payload.find({
      collection,
      where: { [field]: { equals: value } },
      limit: 1,
      depth: 0,
      draft: true,
    });
    if (docs[0]) return Number(docs[0].id);
    const created = await payload.create({
      collection,
      data,
      context: { initialImport: true },
    });
    return Number(created.id);
  }
  const exams = new Map<string, number>();
  for (const row of catalog) {
    const slug =
      row.path?.slice(1).replaceAll('/', '-') ??
      (row.provider + '-' + row.code).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    exams.set(
      row.code,
      await ensure('certifications', 'code', row.code, {
        ...row,
        slug,
        availability: row.path ? 'available' : 'planned',
      }),
    );
  }
  // Each exam owns its domain numbers and topic slugs.
  const ai = exams.get('AIF-C01')!;
  for (const domain of aiManifest.taxonomy.domains) {
    const topics = [];
    for (const { slug, name } of domain.topics) {
      topics.push(await ensure('topics', 'key', ai + ':' + slug, {
        certification: ai, slug, name,
      }));
    }
    await ensure('domains', 'key', ai + ':' + domain.number, {
      certification: ai,
      number: domain.number,
      name: domain.name,
      weightPercent: domain.weightPercent,
      topics,
      tasks: domain.taskStatements.map(({ id, statement }) => ({ code: id, statement })),
    });
  }
  const certification = exams.get('CLF-C02')!;
  const topics = new Map<string, number>();
  const resources = new Map<string, Set<number>>();
  const domains = manifest.taxonomy.domains;
  for (const domain of domains) {
    const ids: number[] = [];
    for (const t of domain.topics) {
      const id =
        topics.get(t.slug) ??
        (await ensure('topics', 'key', certification + ':' + t.slug, {
          certification,
          name: t.name,
          slug: t.slug,
        }));
      topics.set(t.slug, id);
      ids.push(id);
      for (const ref of [...t.materials.cheatsheets, t.materials.diagram]) {
        if (!ref) continue;
        if (!resources.has(ref)) resources.set(ref, new Set());
        resources.get(ref)!.add(id);
      }
    }
    await ensure('domains', 'key', certification + ':' + domain.number, {
      certification,
      number: domain.number,
      name: domain.name,
      weightPercent: domain.weightPercent,
      topics: ids,
      tasks: domain.taskStatements.map((t) => ({
        code: t.id,
        statement: t.statement,
      })),
    });
  }
  for (const [resourceKey, links] of resources) {
    const sheet = sheets.find((s) => s.id === resourceKey);
    const kind = sheet ? 'cheat-sheet' : 'diagram';
    await ensure(
      'study-materials',
      'key',
      certification + ':' + kind + ':' + resourceKey,
      {
        certification,
        kind,
        resourceKey,
        topics: [...links],
        title: sheet?.title ?? resourceKey.toUpperCase(),
        description: sheet?.desc,
        visibility: 'published',
      },
    );
  }
  const steps = [
    {
      icon: 'fa-book-open',
      title: 'Follow the curriculum',
      text: 'Work through exam domains and open a cheat sheet when you need a refresher.',
    },
    {
      icon: 'fa-stopwatch',
      title: 'Practice under time pressure',
      text: 'Take a timed exam or focus on a single topic with flashcards and practice questions.',
    },
    {
      icon: 'fa-rotate-left',
      title: 'Review missed questions',
      text: 'Pick up where you left off with progress saved in this browser.',
    },
  ];
  for (const search of [false, true]) {
    const slug = search ? 'catalog' : 'home';
    await ensure('landing-pages', 'slug', slug, {
      slug,
      layout: search ? 'search-first' : 'standard',
      catalog: [...exams.values()],
      steps,
      methodHeading: 'How it works',
      _status: 'published',
      title: search
        ? 'Which certification are you studying for?'
        : 'Build a study plan around your next exam.',
      intro: search
        ? 'Find your exam, explore the curriculum, and start practicing.'
        : 'Choose a certification, study one topic at a time, and practice the questions you find hardest.',
      catalogHeading: search
        ? 'Browse certifications'
        : 'Choose your next exam',
      sample: search
        ? undefined
        : {
            label: 'AWS Cloud Practitioner',
            prompt: 'Which AWS service stores files as objects in buckets?',
            choices: [
              {
                answer: 'Amazon S3',
                correct: true,
                feedback:
                  'S3 stores objects in buckets. EC2 runs virtual servers, and RDS manages relational databases.',
              },
              {
                answer: 'Amazon EC2',
                feedback:
                  'EC2 provides virtual servers. For files stored as objects in buckets, choose Amazon S3.',
              },
              {
                answer: 'Amazon RDS',
                feedback:
                  'RDS manages relational databases. Amazon S3 is the object storage service.',
              },
            ],
          },
    });
  }
  // Before this schema all question rows were CLF-C02. Backfill without
  // fabricating edits, changing published JSON or advancing revision numbers.
  const valid = domains.flatMap((d) =>
    d.taskStatements.map((t) => d.number + ':' + t.id),
  );
  const pairs = sql.join(
    valid.map((v) => sql`${v}`),
    sql`, `,
  );
  await payload.db.drizzle.transaction(async (tx) => {
    await tx.execute(sql`UPDATE questions SET certification_id=${certification},
 needs_mapping_review=concat(domain,':',task_statement) NOT IN (${pairs})
 WHERE certification_id IS NULL AND editor='manifest'`);
    await tx.execute(sql`UPDATE _questions_v SET version_certification_id=${certification},
 version_needs_mapping_review=concat(version_domain,':',version_task_statement) NOT IN (${pairs})
 WHERE version_certification_id IS NULL AND version_editor='manifest'`);
  });
  return { certification, ai };
}
