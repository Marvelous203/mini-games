import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameEventLog } from '@cbg/schema';

const ANIMATABLE_TYPES = new Set<GameEventLog['type']>([
  'card_drawn',
  'card_played',
  'card_canceled',
  'deck_shuffled',
  'bomb_drawn',
  'bomb_defused',
  'player_eliminated',
  'game_finished',
]);

function getDurationMs(type: GameEventLog['type']): number {
  switch (type) {
    case 'bomb_drawn':
    case 'player_eliminated':
      return 1250;
    case 'bomb_defused':
      return 900;
    case 'game_finished':
      return 1400;
    case 'deck_shuffled':
      return 520;
    default:
      return 380;
  }
}

export function useEventQueue() {
  const [activeEvent, setActiveEvent] = useState<GameEventLog | null>(null);
  const queueRef = useRef<GameEventLog[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  const advance = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const next = queueRef.current.shift() ?? null;
    setActiveEvent(next);
    if (next) {
      timerRef.current = window.setTimeout(() => {
        advance();
      }, getDurationMs(next.type));
    }
  }, []);

  const enqueue = useCallback(
    (events: GameEventLog[]) => {
      let added = false;
      for (const ev of events) {
        if (seenIdsRef.current.has(ev.id)) continue;
        seenIdsRef.current.add(ev.id);
        if (seenIdsRef.current.size > 200) {
          const first = seenIdsRef.current.values().next().value;
          if (first) seenIdsRef.current.delete(first);
        }
        if (ANIMATABLE_TYPES.has(ev.type)) {
          queueRef.current.push(ev);
          added = true;
        }
      }
      if (added && timerRef.current === null) {
        advance();
      }
    },
    [advance]
  );

  const skipCurrent = useCallback(() => {
    advance();
  }, [advance]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { activeEvent, enqueue, skipCurrent };
}
