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
};
export type IconName = keyof typeof icons;
export function Icon({ name }: { name: IconName }) {
  const Symbol = icons[name];
  return (
    <Symbol
      aria-hidden="true"
      className="cm-icon"
      size={20}
      strokeWidth={1.8}
    />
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
