'use client';

import { useTheme } from '@payloadcms/ui';
import { Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const themes = [
  { id: 'light', label: 'Light' },
  { id: 'charcoal', label: 'Charcoal' },
  { id: 'blue-glow', label: 'Blue Glow' },
] as const;

type StudioTheme = (typeof themes)[number]['id'];

const glowCookie = 'certymentor-studio-blue-glow';

export function AppearanceSettings() {
  const dialog = useRef<HTMLDialogElement>(null);
  const { theme, setTheme } = useTheme();
  const [blueGlow, setBlueGlow] = useState(false);
  const selected =
    theme === 'light' ? 'light' : blueGlow ? 'blue-glow' : 'charcoal';

  useEffect(() => {
    const glow = document.cookie.split('; ').includes(glowCookie + '=1');
    document.documentElement.toggleAttribute('data-studio-blue-glow', glow);
    setBlueGlow(glow);
  }, []);

  function selectTheme(next: StudioTheme) {
    const glow = next === 'blue-glow';
    const preference = glow ? '=1; Max-Age=31536000' : '=; Max-Age=0';
    document.cookie = glowCookie + preference + '; Path=/admin; SameSite=Lax';
    document.documentElement.toggleAttribute('data-studio-blue-glow', glow);
    setBlueGlow(glow);
    setTheme(next === 'light' ? 'light' : 'dark');
  }

  return (
    <>
      <button
        type="button"
        aria-label="Settings"
        aria-haspopup="dialog"
        title="Settings"
        onClick={() => dialog.current?.showModal()}
      >
        <Settings size={19} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        className="cm-settings"
        aria-labelledby="cm-settings-title"
      >
        <h2 id="cm-settings-title">Settings</h2>
        <fieldset>
          <legend>Theme</legend>
          {themes.map(({ id, label }) => (
            <label key={id}>
              <input
                type="radio"
                name="studio-theme"
                checked={selected === id}
                onChange={() => selectTheme(id)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <form method="dialog">
          <button>Done</button>
        </form>
      </dialog>
    </>
  );
}
