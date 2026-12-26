export function getStudioRank(xp: number): { title: string; nextXp: number; level: number } {
  if (xp >= 15000) return { title: 'Principal Director', nextXp: 25000, level: 5 };
  if (xp >= 6000) return { title: 'Senior Architect', nextXp: 15000, level: 4 };
  if (xp >= 2000) return { title: 'Studio Specialist', nextXp: 6000, level: 3 };
  if (xp >= 400) return { title: 'Junior Creator', nextXp: 2000, level: 2 };
  return { title: 'Apprentice', nextXp: 400, level: 1 };
}
