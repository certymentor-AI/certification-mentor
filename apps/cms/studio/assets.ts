import sheets from '../../frontend/src/data/aws/clf-c02/cheat-sheets.json';
export const assets = {
  'cheat-sheet': sheets.map((s) => ({ value: s.id, label: s.title })),
  diagram: Object.entries({
    ha: 'Highly available architecture',
    vpc: 'VPC baseline',
    decoupled: 'Decoupled applications',
    containers: 'Containers',
    analytics: 'Analytics',
  }).map(([value, label]) => ({ value, label })),
  lesson: [] as { value: string; label: string }[],
};
export function slug(title: string) {
  return (
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'lesson'
  );
}
