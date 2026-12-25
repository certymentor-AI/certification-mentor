module.exports = [
  'strapi::logger',
  'strapi::errors',
  'strapi::security',
  'strapi::cors',
  'strapi::poweredBy',
  'strapi::query',
  { name: 'strapi::body', config: { jsonLimit: '128kb' } },
  'strapi::session',
  { name: 'strapi::favicon', config: { path: '../frontend/public/favicon.svg' } },
  'strapi::public',
];
