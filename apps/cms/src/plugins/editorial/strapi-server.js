const contentTypes = require('./models');
const { bank, domains } = require('./bank');
const { Problem, roles } = require('./workflow');
const { matches, notify } = require('./delivery');
const permissions = [...new Set(Object.values(roles))];

function actor(ctx) {
  const { user, userAbility } = ctx.state;
  const granted = permissions.filter((role) =>
    userAbility.can('plugin::editorial.' + role),
  );
  if (!granted.length) ctx.throw(403, 'Question Bank access required.');
  return { id: 'admin:' + user.id, name: user.email, roles: granted };
}

function adminRoute(method, path, handler) {
  return {
    method,
    path,
    handler: 'desk.' + handler,
    config: { policies: ['admin::isAuthenticatedAdmin'] },
  };
}

function checkConfig(env) {
  const token = env.CMS_READ_TOKEN;
  if (!/^[!-~]{32,256}$/.test(token || ''))
    throw Error('Set CMS_READ_TOKEN before starting Strapi.');
  if (!env.CMS_WEBHOOK_URL) return;
  const url = new URL(env.CMS_WEBHOOK_URL);
  if (
    url.protocol !== 'https:' &&
    !(
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname)
    )
  )
    throw Error('Webhook requires HTTPS or loopback.');
  if (
    !/^[!-~]{32,256}$/.test(env.CMS_WEBHOOK_SECRET || '') ||
    env.CMS_WEBHOOK_SECRET === token
  )
    throw Error('Set a distinct CMS_WEBHOOK_SECRET.');
}

module.exports = {
  contentTypes,
  routes: {
    admin: {
      type: 'admin',
      routes: [
        adminRoute('GET', '/items', 'list'),
        adminRoute('GET', '/items/:code', 'detail'),
        adminRoute('POST', '/items', 'change'),
      ],
    },
  },
  controllers: {
    desk: ({ strapi }) => ({
      async list(ctx) {
        const user = actor(ctx);
        ctx.set('Cache-Control', 'no-store');
        ctx.body = { user, domains, items: await bank(strapi).list() };
      },
      async detail(ctx) {
        actor(ctx);
        ctx.set('Cache-Control', 'no-store');
        try {
          ctx.body = await bank(strapi).detail(ctx.params.code);
        } catch (error) {
          if (error instanceof Problem) ctx.throw(error.status, error.message);
          throw error;
        }
      },
      async change(ctx) {
        const user = actor(ctx);
        const body = ctx.request.body;
        if (!body || typeof body.action !== 'string')
          ctx.throw(400, 'Expected a JSON action.');
        try {
          const item = await bank(strapi).change(user, body);
          const webhook = ['publish', 'withdraw'].includes(body.action)
            ? await notify(process.env, item.id, item.revision)
            : null;
          ctx.body = { item, webhook };
        } catch (error) {
          if (error instanceof Problem) ctx.throw(error.status, error.message);
          throw error;
        }
      },
    }),
  },
  register({ strapi }) {
    checkConfig(process.env);
    // The Question Bank writes through the query engine inside its own transaction.
    // Prevent the generic Content Manager from bypassing approvals or rewriting history.
    strapi.documents.use(async ({ uid, action }, next) => {
      if (
        uid.startsWith('plugin::editorial.') &&
        !['findOne', 'findFirst', 'findMany', 'count'].includes(action)
      ) {
        const ctx = strapi.requestContext.get();
        if (ctx)
          ctx.throw(403, 'Use Question Bank to change editorial content.');
        throw new Error('Direct editorial writes are disabled.');
      }
      return next();
    });
    // Preserve NestJS's existing integration URL and dedicated read-only credential.
    strapi.server.routes([
      {
        method: 'GET',
        path: '/export/CLF-C02',
        config: { auth: false },
        async handler(ctx) {
          ctx.set('Cache-Control', 'no-store');
          if (!matches(ctx.get('authorization'), process.env.CMS_READ_TOKEN))
            return ctx.unauthorized();
          ctx.body = await bank(strapi).feed();
        },
      },
    ]);
  },
  async bootstrap({ strapi }) {
    await strapi.admin.services.permission.actionProvider.registerMany(
      permissions.map((uid) => ({
        section: 'plugins',
        displayName: uid,
        uid,
        pluginName: 'editorial',
      })),
    );
    await bank(strapi).seed();
  },
};
