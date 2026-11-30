import type { ContentBundle, PlayerAction, RoomConfig } from '@cbg/schema';
import { applyAction, createGame, type EngineState } from './engine.js';

export function chooseBotAction(state: EngineState, botId: string): PlayerAction | null {
  if (state.phase === 'finished') return null;

  if (state.phase === 'defusing' && state.pendingDefuse?.playerId === botId) {
    const pos = Math.floor(Math.random() * (state.drawPile.length + 1));
    return { type: 'insert_bomb', playerId: botId, position: pos };
  }

  if (state.phase === 'counter_window' && state.pendingPlay) {
    const bot = state.players.find((p) => p.id === botId && p.isAlive);
    if (!bot) return null;
    const lastActor = state.pendingPlay.lastCancelerId ?? state.pendingPlay.playerId;
    if (lastActor === botId) return null;

    const cancelCard = bot.hand.find((c) => state.cardsById[c.cardId]?.playableInCounter);
    if (!cancelCard) return null;

    // Cancel if targeted directly or randomly 25% of the time
    const isTargeted = state.pendingPlay.targetPlayerId === botId;
    if (isTargeted || Math.random() < 0.25) {
      return { type: 'play_cancel', playerId: botId, instanceId: cancelCard.instanceId };
    }
    return null;
  }

  if (state.phase === 'playing') {
    const current = state.players[state.currentPlayerIndex];
    if (!current || current.id !== botId || !current.isAlive) return null;

    const aliveOthers = state.players.filter((p) => p.isAlive && p.id !== botId);
    const target = aliveOthers.length > 0 ? aliveOthers[Math.floor(Math.random() * aliveOthers.length)] : null;

    // Pass Hot Potato immediately if holding it
    if (current.hasHotPotato && target) {
      return { type: 'pass_hot_potato', playerId: botId, targetPlayerId: target.id };
    }

    // 45% chance to play an action card before drawing (if not silenced)
    if (!current.isSilenced && Math.random() < 0.45) {

      // Check for combo pair
      const counts = new Map<string, string[]>();
      for (const c of current.hand) {
        if (state.cardsById[c.cardId]?.type === 'combo') {
          const arr = counts.get(c.cardId) ?? [];
          arr.push(c.instanceId);
          counts.set(c.cardId, arr);
        }
      }
      for (const ids of counts.values()) {
        if (ids.length >= 2 && target && target.hand.length > 0) {
          return {
            type: 'play_card',
            playerId: botId,
            instanceIds: [ids[0], ids[1]],
            targetPlayerId: target.id,
          };
        }
      }

      const playable = current.hand.filter((c) => {
        const def = state.cardsById[c.cardId];
        if (!def || !def.playableInTurn || def.type === 'combo') return false;
        if (def.requiresTarget && (!target || target.hand.length === 0)) return false;
        return true;
      });

      if (playable.length > 0) {
        const chosen = playable[Math.floor(Math.random() * playable.length)];
        const def = state.cardsById[chosen.cardId];
        return {
          type: 'play_card',
          playerId: botId,
          instanceIds: [chosen.instanceId],
          targetPlayerId: def?.requiresTarget ? target?.id : undefined,
        };
      }
    }

    return { type: 'draw_card', playerId: botId };
  }

  return null;
}

export interface SimulationSummary {
  gamesRun: number;
  completedGames: number;
  averageRounds: number;
  winsBySeat: Record<number, number>;
}

export function simulateGames(
  bundle: ContentBundle,
  config: RoomConfig,
  count = 100
): SimulationSummary {
  const winsBySeat: Record<number, number> = {};
  let completedGames = 0;
  let totalRounds = 0;

  const players = Array.from({ length: config.maxPlayers }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: `Bot ${i + 1}`,
    avatar: '🤖',
    isBot: true,
  }));

  for (let g = 0; g < count; g++) {
    let state = createGame({
      gameId: `sim-${g}`,
      bundle,
      config: { ...config, counterSeconds: 0, turnSeconds: 0 },
      players,
      seed: 1000 + g * 37,
      now: 1000000,
    });

    let steps = 0;
    while (state.phase !== 'finished' && steps < 500) {
      steps++;
      const current = state.players[state.currentPlayerIndex];
      const actorId =
        state.phase === 'defusing' && state.pendingDefuse
          ? state.pendingDefuse.playerId
          : current.id;
      const action = chooseBotAction(state, actorId);
      if (!action) break;
      state = applyAction(state, action, 1000000 + steps * 1000).state;
    }

    if (state.phase === 'finished' && state.winnerId) {
      completedGames++;
      totalRounds += state.round;
      const seat = state.players.findIndex((p) => p.id === state.winnerId);
      winsBySeat[seat] = (winsBySeat[seat] ?? 0) + 1;
    }
  }

  return {
    gamesRun: count,
    completedGames,
    averageRounds: completedGames > 0 ? Number((totalRounds / completedGames).toFixed(2)) : 0,
    winsBySeat,
  };
}
