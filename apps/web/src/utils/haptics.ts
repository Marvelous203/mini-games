export type HapticKind = 'turn' | 'bomb' | 'eliminated' | 'defuse' | 'cancel';

class HapticsManager {
  public enabled = true;

  trigger(kind: HapticKind): void {
    if (!this.enabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;

    switch (kind) {
      case 'turn':
        navigator.vibrate(25);
        break;
      case 'cancel':
        navigator.vibrate([20, 20, 20]);
        break;
      case 'defuse':
        navigator.vibrate([25, 35, 35]);
        break;
      case 'bomb':
        navigator.vibrate([80, 40, 120]);
        break;
      case 'eliminated':
        navigator.vibrate([140, 50, 140]);
        break;
    }
  }
}

export const haptics = new HapticsManager();
