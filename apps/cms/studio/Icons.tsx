import {
  LayoutDashboard,
  Inbox,
  GraduationCap,
  Layers3,
  Tags,
  CircleHelp,
  BookOpenText,
  PanelsTopLeft,
  Images,
  UsersRound,
  ShieldCheck,
  History,
} from 'lucide-react';

const icons = {
  Overview: LayoutDashboard,
  Reviews: Inbox,
  Certifications: GraduationCap,
  Domains: Layers3,
  Topics: Tags,
  Questions: CircleHelp,
  Materials: BookOpenText,
  Pages: PanelsTopLeft,
  Media: Images,
  Users: UsersRound,
  Policies: ShieldCheck,
  Audit: History,
};
export type IconName = keyof typeof icons;
const symbols: Record<IconName, string> = {
  Overview: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
  Reviews: 'M5 3h4V1h6v2h4v19H5z M7 12l4 4 6-7-1.6-1.4-4.5 5.2-2.4-2.3z',
  Certifications: 'M12 2 1 8l11 6 11-6-11-6zM5 12v5l7 4 7-4v-5l-7 4-7-4z',
  Domains:
    'M12 2l11 6-11 6L1 8zM1 12l2-1 9 5 9-5 2 1-11 6zM1 16l2-1 9 5 9-5 2 1-11 6z',
  Topics: 'M2 5h8l3 3h9v13H2z',
  Questions:
    'M2 3h20v15H10l-6 4v-4H2z M8 8h2c0-2.4 4-2.4 4 0 0 1-3 1-3 4h2c0-1.5 3-1.5 3-4 0-5-8-5-8 0z M11 13v2h2v-2z',
  Materials: 'M1 4q5-2 10 1v16q-5-3-10-1zM13 5q5-3 10-1v16q-5-2-10 1z',
  Pages: 'M2 3h20v18H2zM4 6v2h16V6zM5 11v7h4v-7zM11 11v2h8v-2zM11 15v2h8v-2z',
  Media: 'M2 3h20v18H2zM4 18h16l-5-8-4 5-3-3zM6 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  Policies: 'M12 2 3 5v6q0 7 9 11 9-4 9-11V5zM7 11l3 3 6-6 2 2-8 8-5-5z',
  Audit: 'M4 3h16v18H4zM7 7v2h10V7zM7 11v2h10v-2zM7 15v2h6v-2z',
  Users: 'M12 2a5 5 0 1 0 .1 0zM3 22c0-12 18-12 18 0z',
};

export function Icon({ name }: { name: IconName }) {
  const Symbol = icons[name];
  return (
    <>
      <Symbol
        aria-hidden="true"
        className="cm-icon cm-icon-outline"
        size={20}
        strokeWidth={1.8}
      />
      <svg
        aria-hidden="true"
        className={`cm-icon cm-icon-3d cm-icon-${name}`}
        viewBox="0 0 32 34"
      >
        <rect
          x="1"
          y="4"
          width="30"
          height="29"
          rx="8"
          fill="var(--cm-icon-depth, #1546c1)"
        />
        <rect
          x="1"
          y="1"
          width="30"
          height="29"
          rx="8"
          fill="var(--cm-icon-face, #427ffc)"
        />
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
    </>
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
