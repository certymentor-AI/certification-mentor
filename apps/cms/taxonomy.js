export const getDomains = (taxonomy) =>
  taxonomy.domains.map(({ number, name, taskStatements, topics }) => ({
    number,
    name,
    taskStatements,
    topics: topics.map((t) => t.name),
  }));
