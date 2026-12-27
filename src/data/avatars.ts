/** Creator emblems. Each id is a drawing in StudioIcons. */
export const AVATARS = [
  { id: 'bolt', label: 'Lightning' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'pad', label: 'Gamepad' },
  { id: 'palette', label: 'Palette' },
  { id: 'quill', label: 'Quill' },
  { id: 'mage', label: 'Mage' },
  { id: 'bot', label: 'Robot' },
  { id: 'cat', label: 'Fox' },
  { id: 'owl', label: 'Owl' },
  { id: 'dragon', label: 'Dragon' },
  { id: 'gem', label: 'Gem' },
  { id: 'sword', label: 'Sword' },
] as const;

/** Profiles saved before the emblems stored an emoji. */
const OLD_AVATARS: Record<string, string> = {
  '⚡': 'bolt', '🚀': 'rocket', '🎮': 'pad', '🎨': 'palette', '✍️': 'quill', '✍': 'quill', '🧙': 'mage', '🤖': 'bot', '🦊': 'cat',
};

export function avatarId(saved: string): string {
  const id = OLD_AVATARS[saved] ?? saved;
  return AVATARS.some((a) => a.id === id) ? id : AVATARS[0].id;
}
