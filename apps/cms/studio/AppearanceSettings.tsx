'use client';

import { Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const themes = [
  { id: 'classic', label: 'Classic 3D' },
  { id: 'modern', label: 'Modern Outline' },
] as const;

type StudioTheme = (typeof themes)[number]['id'];

const classicThemeCookie = 'certymentor-studio-blue-glow';

export function AppearanceSettings() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<StudioTheme>('modern');

  useEffect(() => {
    const classic = document.cookie
      .split('; ')
      .includes(classicThemeCookie + '=1');
    document.documentElement.toggleAttribute('data-studio-classic', classic);
    setSelected(classic ? 'classic' : 'modern');
  }, []);

  function selectTheme(next: StudioTheme) {
    const classic = next === 'classic';
    const preference = classic ? '=1; Max-Age=31536000' : '=; Max-Age=0';
    document.cookie =
      classicThemeCookie + preference + '; Path=/admin; SameSite=Lax';
    document.documentElement.toggleAttribute('data-studio-classic', classic);
    setSelected(next);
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
