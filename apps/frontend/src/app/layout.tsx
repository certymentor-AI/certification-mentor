import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import '@fortawesome/fontawesome-free/css/all.min.css';
import '../index.css';

export const metadata: Metadata = {
    title: 'Certification Mentor | Exam preparation',
    description: 'Explore certification tracks and prepare for AWS Cloud Practitioner with lessons, flashcards and practice exams.',
    icons: { icon: '/mentor.svg' },
    manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = { themeColor: '#f7f7f5' };

const initializeTheme = `(function () {
        try {
          var stored = localStorage.getItem('aws_clf_theme_v1');
          var pref = (stored === 'light' || stored === 'dark') ? stored : 'system';
          var dark = pref === 'dark' ||
            (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
          document.documentElement.dataset.theme = dark ? 'dark' : 'light';
          document.querySelector('meta[name="theme-color"]')
            ?.setAttribute('content', dark ? '#1f1f1f' : '#f7f7f5');
        } catch (e) {
          document.documentElement.dataset.theme = 'light';
        }
      })();`;

export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
            </head>
            <body><div id="root">{children}</div></body>
        </html>
    );
}
