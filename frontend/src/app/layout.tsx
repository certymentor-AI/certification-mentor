import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../index.css';

export const metadata: Metadata = {
    title: 'AWS CLF-C02 Certification Learning Workspace',
    description: 'Study the AWS Cloud Practitioner (CLF-C02) curriculum and practice fact-checked questions.',
    icons: { icon: '/aws-logo.svg' },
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
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
                <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet" />
                <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
            </head>
            <body><div id="root">{children}</div></body>
        </html>
    );
}
