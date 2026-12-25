import React, { useEffect, useRef } from 'react';
import { getFetchClient } from '@strapi/strapi/admin';
import { mountDesk } from './desk';
import template from './desk.html?raw';
import styles from './desk.css?raw';

export default function QuestionBank() {
  const host = useRef(null);
  useEffect(() => {
    // Isolate the editor's existing form styles from Strapi's admin theme.
    const root =
      host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = styles;
    const page = document.createElement('template');
    page.innerHTML = template;
    root.replaceChildren(style, page.content);
    return mountDesk(root, getFetchClient());
  }, []);
  return (
    <div
      ref={host}
      style={{ display: 'block', width: '100%', minHeight: '100vh' }}
    />
  );
}
