/** The studio's sound choice, read from the saved profile. The one-file IDE does not include the store. */
export function savedSound(): { soundEnabled: boolean; volume: number } {
  try {
    const { state } = JSON.parse(localStorage.getItem('keycraft-studio-v1') ?? '{}');
    const volume = Number(state?.audioVolume ?? 100) / 100;
    return { soundEnabled: state?.soundEnabled !== false, volume: Number.isFinite(volume) ? volume : 1 };
  } catch {
    return { soundEnabled: true, volume: 1 };
  }
}
