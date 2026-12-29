const symbols: Record<string, string> = {
  Overview: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
  Reviews: 'M5 3h4V1h6v2h4v19H5z M7 12l4 4 6-7-1.6-1.4-4.5 5.2-2.4-2.3z',
  Certifications:
    'M12 1l3 2 3 .4.6 3.2L21 9l-2.4 2.4-.6 3.2-3 .4-3 2-3-2-3-.4-.6-3.2L3 9l2.4-2.4L6 3.4 9 3zM7 16l5 3 5-3v7l-5-2-5 2z',
  Domains:
    'M12 2l11 6-11 6L1 8zM1 12l2-1 9 5 9-5 2 1-11 6zM1 16l2-1 9 5 9-5 2 1-11 6z',
  Topics: 'M2 5h8l3 3h9v13H2z',
  Questions:
    'M2 3h20v15H10l-6 4v-4H2z M8 8h2c0-2.4 4-2.4 4 0 0 1-3 1-3 4h2c0-1.5 3-1.5 3-4 0-5-8-5-8 0z M11 13v2h2v-2z',
  Materials: 'M1 4q5-2 10 1v16q-5-3-10-1zM13 5q5-3 10-1v16q-5-2-10 1z',
  Pages: 'M2 3h20v18H2zM4 6v2h16V6zM5 11v7h4v-7zM11 11v2h8v-2zM11 15v2h8v-2z',
  Media: 'M2 3h20v18H2zM4 18h16l-5-8-4 5-3-3zM6 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  Users: 'M12 2a5 5 0 1 0 .1 0zM3 22c0-12 18-12 18 0z',
};
export function Icon({ name }: { name: string }) {
  return (
    <span className={'cm-icon cm-' + name} aria-hidden="true">
      <svg viewBox="0 0 32 34">
        <rect x="1" y="4" width="30" height="29" rx="8" fill="var(--deep)" />
        <rect x="1" y="1" width="30" height="29" rx="8" fill="var(--face)" />
        <path
          d="M4 8Q4 4 9 4H23"
          fill="none"
          stroke="white"
          opacity=".3"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          transform="translate(6.5 6) scale(.8)"
          fill="white"
          fillRule="evenodd"
          d={symbols[name]}
        />
      </svg>
    </span>
  );
}
export function Mark() {
  return (
    <svg width="31" height="32" viewBox="0 0 36 36" aria-hidden="true">
      <path fill="#2355cc" d="M18 0 36 18 18 36 0 18z" />
      <path fill="#75b5ff" d="M0 18 18 0v10l-8 8z" />
      <path fill="#4785fa" d="M18 0l18 18H26l-8-8z" />
      <path fill="#123bb5" d="M18 36 0 18h10l8 8z" />
      <path fill="#ecf6ff" d="M18 10l8 8-8 8-8-8z" />
    </svg>
  );
}
