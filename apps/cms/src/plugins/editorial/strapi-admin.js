import { createElement } from 'react';

const Icon = () => createElement('span', { 'aria-hidden': true }, 'Q');

export default {
  register(app) {
    app.addMenuLink({
      to: 'plugins/editorial',
      icon: Icon,
      intlLabel: { id: 'editorial.title', defaultMessage: 'Question Bank' },
      Component: () => import('./QuestionBank.jsx'),
      permissions: ['author', 'reviewer', 'publisher'].map((role) => ({
        action: 'plugin::editorial.' + role,
        subject: null,
      })),
    });
    app.registerPlugin({ id: 'editorial', name: 'Question Bank' });
  },
};
