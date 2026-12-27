'use client';

import { Check, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { Panel } from '@/components/portfolio/Panel';
import { DEFAULT_ACCENT } from '@/components/theme/ThemeApplier';
import { Button } from '@/components/ui/Button';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { AVATARS } from '@/data/avatars';
import { playKeyClick } from '@/lib/audio';
import { useLabels } from '@/lib/i18n';
import { KEYBOARD_LAYOUTS, KEYBOARD_LAYOUT_IDS } from '@/lib/keyboardLayouts';
import type { KeyboardThemeId, SwitchProfile, ThemeId } from '@/store/useGameStore';
import { Field, Range, useProfile } from './controls';
import { ThemePreview } from './ThemePreview';

/** Each swatch shows a theme that is not active, so its colours are copied from tokens.css. */
const THEMES: { id: ThemeId; name: string; detail: string; canvas: string; surface: string; accent: string }[] = [
  { id: 'aurora', name: 'Obsidian Aurora', detail: 'Deep blue, sky accent', canvas: '#080c16', surface: '#1a2336', accent: '#38bdf8' },
  { id: 'cyberpunk', name: 'Cyberpunk Neon', detail: 'Violet night, pink accent', canvas: '#0b0717', surface: '#211838', accent: '#f472b6' },
  { id: 'matrix', name: 'Emerald Matrix', detail: 'Dark jade, green accent', canvas: '#050f0a', surface: '#14291e', accent: '#34d399' },
  { id: 'ember', name: 'Solar Ember', detail: 'Warm brown, orange accent', canvas: '#120a08', surface: '#2c1e19', accent: '#fb923c' },
  { id: 'arctic', name: 'Arctic Frost', detail: 'Cold navy, ice accent', canvas: '#07111c', surface: '#182b3f', accent: '#7dd3fc' },
];

const ACCENTS = [
  { hex: DEFAULT_ACCENT, name: 'Theme colour' },
  { hex: '#f472b6', name: 'Pink' },
  { hex: '#34d399', name: 'Green' },
  { hex: '#fb923c', name: 'Orange' },
  { hex: '#a78bfa', name: 'Violet' },
  { hex: '#facc15', name: 'Yellow' },
];

const KEYBOARD_THEMES: { id: KeyboardThemeId; name: string; cap: string; edge: string }[] = [
  { id: 'midnight', name: 'Midnight Glass', cap: '#1e293b', edge: '#22d3ee' },
  { id: 'vaporwave', name: 'Vaporwave', cap: '#3a1652', edge: '#e879f9' },
  { id: 'carbon', name: 'Carbon Orange', cap: '#292524', edge: '#fb923c' },
  { id: 'mint', name: 'Mint Cyber', cap: '#022c22', edge: '#34d399' },
];

const SWITCHES: { id: SwitchProfile; label: string; title: string }[] = [
  { id: 'thock', label: 'Thock', title: 'Tactile Thock: deep and warm' },
  { id: 'clicky', label: 'Clicky', title: 'Clicky Blue: crisp and snappy' },
  { id: 'linear', label: 'Linear', title: 'Linear Silent: soft and muted' },
];

const CHOICE = 'ui-card !rounded-control min-h-10 text-left text-sm font-semibold text-ink';

export function AppearanceTab() {
  const s = useProfile();
  const { t, language } = useLabels();
  const [typedName, setTypedName] = useState<string | null>(null);
  const theme = THEMES.find((item) => item.id === s.themeId) ?? THEMES[0];
  const accent = ACCENTS.find((item) => item.hex === s.accentColor);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="lg:col-span-2">
        <h2 className="sr-only">Preview</h2>
        <ThemePreview avatar={s.avatarIcon} name={s.avatarName} theme={theme.name} />
        <p className="mt-2 text-[13px] text-ink-3">Changes are saved at once and apply to the whole studio.</p>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="Theme">
          <div role="group" aria-label="Theme" className="grid gap-2 sm:grid-cols-2">
            {THEMES.map((item) => (
              <button key={item.id} type="button" aria-pressed={item.id === theme.id} onClick={() => s.setThemeId(item.id)} className={`${CHOICE} flex items-center gap-3 p-3 sm:last:col-span-2`}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-end gap-0.5 rounded-lg border border-line p-1.5" style={{ background: item.canvas }}>
                  <span className="h-full flex-1 rounded-[3px]" style={{ background: item.surface }} />
                  <span className="h-3/5 flex-1 rounded-[3px]" style={{ background: item.accent }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.name}</span>
                  <span className="block truncate text-[13px] font-normal text-ink-3">{item.detail}</span>
                </span>
                {item.id === theme.id && <Check className="size-4 shrink-0 text-accent-text" aria-hidden="true" />}
              </button>
            ))}
          </div>

          <Field label="Accent colour" action={<span className="text-[13px] text-ink-3">{accent?.name ?? <span className="ui-num">{s.accentColor}</span>}</span>}>
            <div role="group" aria-label="Accent colour" className="flex flex-wrap items-center gap-2">
              {ACCENTS.map(({ hex, name }) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={name}
                  aria-pressed={s.accentColor === hex}
                  title={name}
                  onClick={() => s.setAccentColor(hex)}
                  className="grid size-10 place-items-center rounded-control border border-transparent hover:border-line-strong aria-pressed:border-ink"
                >
                  <span
                    className="grid size-7 place-items-center rounded-md text-canvas"
                    style={{ background: hex === DEFAULT_ACCENT ? 'var(--theme-accent)' : hex }}
                  >
                    {s.accentColor === hex && <Check className="size-4" strokeWidth={3} />}
                  </span>
                </button>
              ))}
              <span className="ui-divider mx-1" aria-hidden="true" />
              <label className="flex min-h-10 items-center gap-2 text-sm text-ink-2">
                <input
                  type="color"
                  value={s.accentColor === DEFAULT_ACCENT ? theme.accent : s.accentColor}
                  onChange={(e) => s.setAccentColor(e.target.value)}
                  className="h-9 w-11 cursor-pointer rounded-control border border-line bg-well p-1"
                />
                Custom
              </label>
            </div>
          </Field>

          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Range label="Glass blur" value={s.glassBlurPx} unit="px" min={8} max={32} onChange={s.setGlassBlurPx} />
            <Range label="Glass opacity" value={s.glassOpacity} unit="%" min={35} max={90} onChange={s.setGlassOpacity} />
          </div>
        </Panel>

        <Panel title="Sound" className="flex-1">
          <Range label="Volume" value={s.audioVolume} unit="%" min={0} max={100} onChange={s.setAudioVolume} />
          <Field
            label="Key switch"
            action={<Button size="sm" className="max-sm:min-h-10" icon={<Volume2 />} disabled={!s.soundEnabled} onClick={() => playKeyClick(s.soundEnabled, false, s.switchProfile)}>Test sound</Button>}
            hint={s.soundEnabled ? 'The sound each key makes while you type.' : 'Sound effects are off. Turn them on in the bar at the top.'}
          >
            <SegmentedTabs
              kind="filter"
              size="lg"
              stretch
              label="Key switch"
              value={s.switchProfile}
              onChange={(id) => {
                s.setSwitchProfile(id);
                playKeyClick(s.soundEnabled, false, id);
              }}
              items={SWITCHES}
            />
          </Field>
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="Profile">
          <label className="block text-sm font-semibold text-ink">
            Creator name
            <input
              type="text"
              className="ui-input mt-2"
              placeholder="Creator"
              value={typedName ?? s.avatarName}
              onChange={(e) => {
                setTypedName(e.target.value);
                s.setProfile(e.target.value, s.avatarIcon);
              }}
              onBlur={() => setTypedName(null)}
            />
          </label>
          <Field label="Emblem">
            <div role="group" aria-label="Emblem" className="grid grid-cols-6 gap-2 sm:grid-cols-12 lg:grid-cols-6 xl:grid-cols-12">
              {AVATARS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={s.avatarIcon === id}
                  title={label}
                  onClick={() => s.setProfile(s.avatarName, id)}
                  className="ui-card !rounded-control grid h-10 place-items-center"
                >
                  <StudioIcon name={id} size={20} />
                </button>
              ))}
            </div>
          </Field>
          <Field label={t('Menu language')} hint={t('Menus and coaching follow this. Lesson texts stay in English.')}>
            <SegmentedTabs
              kind="filter"
              size="lg"
              stretch
              label={t('Menu language')}
              value={language}
              onChange={s.setUiLanguage}
              items={[{ id: 'en', label: 'English' }, { id: 'tr', label: <span lang="tr">Türkçe</span> }]}
            />
          </Field>
        </Panel>

        <Panel title="Keyboard" className="flex-1">
          <Field label="Key colours">
            <div role="group" aria-label="Key colours" className="grid gap-2 sm:grid-cols-2">
              {KEYBOARD_THEMES.map((item) => (
                <button key={item.id} type="button" aria-pressed={s.keyboardTheme === item.id} onClick={() => s.setKeyboardTheme(item.id)} className={`${CHOICE} flex items-center gap-3 px-3 py-2`}>
                  <span aria-hidden="true" className="size-5 shrink-0 rounded-md border-2" style={{ background: item.cap, borderColor: item.edge }} />
                  {item.name}
                </button>
              ))}
            </div>
          </Field>
          <Field label={t('Keyboard layout')} hint={t('Choose the layout your computer uses. It changes the keys shown on screen and the finger guide.')}>
            <div role="group" aria-label={t('Keyboard layout')} className="grid gap-2 sm:grid-cols-3">
              {KEYBOARD_LAYOUT_IDS.map((id) => (
                <button key={id} type="button" aria-pressed={s.keyboardLayout === id} onClick={() => s.setKeyboardLayout(id)} className={`${CHOICE} px-3 py-2`}>
                  {KEYBOARD_LAYOUTS[id].name}
                </button>
              ))}
            </div>
          </Field>
        </Panel>
      </div>
    </div>
  );
}
