import {
  CHARACTERS,
  SECRET_ROLES,
  type ActiveTimeBomb,
  type CardDefinition,
  type CardEffect,
  type CardInstance,
  type CharacterId,
  type ClientGameView,
  type ContentBundle,
  type GameEventLog,
  type GamePhase,
  type PendingDefuse,
  type PendingPlay,
  type PlayerAction,
  type RevealedSecret,
  type RoomConfig,
  type RoundEventInfo,
  type SecretRoleId,
  type TeamId,
} from '@cbg/schema';

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isAlive: boolean;
  isConnected: boolean;
  hand: CardInstance[];
  hasGhostTrapAvailable: boolean;
  characterId: CharacterId;
  skillCooldownRemaining: number;
  secretRole: SecretRoleId | null;
  roleAbilityUsed: boolean;
  team: TeamId | null;
  hasHotPotato: boolean;
  isSilenced: boolean;
  revealedSecret: RevealedSecret | null;
}

export interface EngineState {
  gameId: string;
  contentVersion: number;
  cardsById: Record<string, CardDefinition>;
  config: RoomConfig;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  currentPlayerIndex: number;
  turnsRemainingForCurrent: number;
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  peekCards: CardInstance[] | null;
  pendingPlay: PendingPlay | null;
  pendingDefuse: PendingDefuse | null;
  activeTimeBomb: ActiveTimeBomb | null;
  lastRoundEvent: RoundEventInfo | null;
  winnerId: string | null;
  winnerTeam: TeamId | null;
  turnExpiresAt: number | null;
  logs: GameEventLog[];
  rngSeed: number;
  nextInstanceSeq: number;
  turnsTakenInRound: number;
}

export interface CreateGameInput {
  gameId: string;
  bundle: ContentBundle;
  config: RoomConfig;
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    isBot: boolean;
    characterId?: CharacterId;
    team?: TeamId | null;
  }>;
  seed?: number;
  now?: number;
}

export interface ActionResult {
  state: EngineState;
  events: GameEventLog[];
}

function nextRandom(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (seed * 1664525 + 1013904223) >>> 0;
  return { value: nextSeed / 4294967296, nextSeed };
}

function shuffleWithSeed<T>(items: T[], seed: number): { items: T[]; nextSeed: number } {
  const arr = [...items];
  let curSeed = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    const r = nextRandom(curSeed);
    curSeed = r.nextSeed;
    const j = Math.floor(r.value * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { items: arr, nextSeed: curSeed };
}

function makeLog(
  type: GameEventLog['type'],
  message: string,
  now: number,
  extra?: Partial<Omit<GameEventLog, 'id' | 'type' | 'message' | 'timestamp'>>
): GameEventLog {
  return {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    message,
    timestamp: now,
    ...extra,
  };
}

function computeTurnExpiresAt(config: RoomConfig, now: number): number | null {
  return config.turnSeconds > 0 ? now + config.turnSeconds * 1000 : null;
}

export function createGame(input: CreateGameInput): EngineState {
  const now = input.now ?? Date.now();
  let seed = (input.seed ?? now) >>> 0;
  let seq = 1;

  const cardsById: Record<string, CardDefinition> = {};
  for (const card of input.bundle.cards) {
    cardsById[card.id] = card;
  }

  const ruleSet =
    input.bundle.ruleSets.find((r) => r.id === input.config.ruleSetId) ??
    input.bundle.ruleSets[0];
  const deckConfig =
    input.bundle.decks.find((d) => d.id === input.config.deckId) ??
    input.bundle.decks[0];

  const countKey = String(Math.min(6, Math.max(2, input.players.length))) as
    | '2'
    | '3'
    | '4'
    | '5'
    | '6';
  const deckCounts = deckConfig.countsByPlayerCount[countKey] ?? {};

  const nonBombDeck: CardInstance[] = [];
  for (const [cardId, qty] of Object.entries(deckCounts)) {
    const def = cardsById[cardId];
    if (!def || def.type === 'bomb' || def.type === 'hot_potato' || def.type === 'fake_bomb') {
      continue;
    }
    for (let i = 0; i < qty; i++) {
      nonBombDeck.push({ instanceId: `c-${seq++}`, cardId });
    }
  }

  const shuffledNonBomb = shuffleWithSeed(nonBombDeck, seed);
  seed = shuffledNonBomb.nextSeed;
  const drawPile = [...shuffledNonBomb.items];

  const defuseCard = input.bundle.cards.find((c) => c.type === 'defuse') ?? input.bundle.cards[0];
  const bombCard = input.bundle.cards.find((c) => c.type === 'bomb') ?? input.bundle.cards[0];

  // Secret roles pool
  let rolePool: SecretRoleId[] = [];
  if (input.config.twists.secret_roles) {
    const baseRoles = SECRET_ROLES.map((r) => r.id);
    while (rolePool.length < input.players.length) {
      rolePool.push(...baseRoles);
    }
    const shufRoles = shuffleWithSeed(rolePool, seed);
    seed = shufRoles.nextSeed;
    rolePool = shufRoles.items;
  }

  const players: PlayerState[] = input.players.map((p, idx) => {
    const hand: CardInstance[] = [];
    for (let i = 0; i < ruleSet.startingDefuseCount; i++) {
      hand.push({ instanceId: `c-${seq++}`, cardId: defuseCard.id });
    }
    for (let i = 0; i < ruleSet.startingHandSize; i++) {
      const drawn = drawPile.shift();
      if (drawn) hand.push(drawn);
    }
    const defaultChar = CHARACTERS[idx % CHARACTERS.length].id;
    const team: TeamId | null =
      input.config.gameMode === 'team'
        ? p.team ?? (idx % 2 === 0 ? 'red' : 'blue')
        : null;

    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      isAlive: true,
      isConnected: true,
      hand,
      hasGhostTrapAvailable: input.config.twists.ghost_trap,
      characterId: p.characterId ?? defaultChar,
      skillCooldownRemaining: 0,
      secretRole: input.config.twists.secret_roles ? rolePool[idx] : null,
      roleAbilityUsed: false,
      team,
      hasHotPotato: false,
      isSilenced: false,
      revealedSecret: null,
    };
  });

  const bombCount = Math.max(1, players.length + ruleSet.bombsPerPlayerOffset);
  for (let i = 0; i < bombCount; i++) {
    drawPile.push({ instanceId: `c-${seq++}`, cardId: bombCard.id });
  }

  if (input.config.twists.diverse_bombs) {
    if (cardsById['hot_potato']) {
      drawPile.push({ instanceId: `c-${seq++}`, cardId: 'hot_potato' });
    }
    if (cardsById['fake_bomb']) {
      drawPile.push({ instanceId: `c-${seq++}`, cardId: 'fake_bomb' });
      drawPile.push({ instanceId: `c-${seq++}`, cardId: 'fake_bomb' });
    }
  }

  const finalShuffle = shuffleWithSeed(drawPile, seed);
  seed = finalShuffle.nextSeed;

  let activeTimeBomb: ActiveTimeBomb | null = null;
  if (input.config.twists.time_bomb && players.length > 0) {
    const r = nextRandom(seed);
    seed = r.nextSeed;
    const holder = players[Math.floor(r.value * players.length)];
    activeTimeBomb = { holderId: holder.id, turnsRemaining: 2 };
  }

  const modeLabel = input.config.gameMode === 'team' ? ' (Chế độ 2 Đội 🔴 vs 🔵)' : '';
  const startLog = makeLog(
    'game_started',
    `Ván CÁI ĐÙNGG${modeLabel} bắt đầu với ${players.length} người chơi!`,
    now,
    { round: 1 }
  );

  return {
    gameId: input.gameId,
    contentVersion: input.bundle.version,
    cardsById,
    config: input.config,
    phase: 'playing',
    round: 1,
    players,
    currentPlayerIndex: 0,
    turnsRemainingForCurrent: 1,
    drawPile: finalShuffle.items,
    discardPile: [],
    peekCards: null,
    pendingPlay: null,
    pendingDefuse: null,
    activeTimeBomb,
    lastRoundEvent: null,
    winnerId: null,
    winnerTeam: null,
    turnExpiresAt: computeTurnExpiresAt(input.config, now),
    logs: [startLog],
    rngSeed: seed,
    nextInstanceSeq: seq,
    turnsTakenInRound: 0,
  };
}

function getNextAliveIndex(players: PlayerState[], fromIndex: number): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromIndex + offset) % n;
    if (players[idx].isAlive) return idx;
  }
  return fromIndex;
}

function checkWinner(state: EngineState, now: number, events: GameEventLog[]): EngineState {
  if (state.config.gameMode === 'team') {
    const redDead = state.players.some((p) => p.team === 'red' && !p.isAlive);
    const blueDead = state.players.some((p) => p.team === 'blue' && !p.isAlive);
    if (redDead || blueDead) {
      const winnerTeam: TeamId = redDead ? 'blue' : 'red';
      const teamLabel = winnerTeam === 'red' ? '🔴 ĐỘI ĐỎ' : '🔵 ĐỘI XANH';
      const firstWinner = state.players.find((p) => p.team === winnerTeam && p.isAlive);
      const log = makeLog(
        'game_finished',
        `🏆 ${teamLabel} CHIẾN THẮNG! (Đối phương đã nổ bom)`,
        now,
        { actorId: firstWinner?.id }
      );
      events.push(log);
      return {
        ...state,
        phase: 'finished',
        winnerId: firstWinner?.id ?? null,
        winnerTeam,
        turnExpiresAt: null,
        pendingPlay: null,
        pendingDefuse: null,
        logs: [...state.logs.slice(-149), log],
      };
    }
    return state;
  }

  const alive = state.players.filter((p) => p.isAlive);
  if (alive.length <= 1) {
    const winner = alive[0] ?? null;
    const log = makeLog(
      'game_finished',
      winner ? `🏆 ${winner.name} là người sống sót cuối cùng và chiến thắng!` : 'Ván đấu kết thúc!',
      now,
      { actorId: winner?.id }
    );
    events.push(log);
    return {
      ...state,
      phase: 'finished',
      winnerId: winner?.id ?? null,
      winnerTeam: null,
      turnExpiresAt: null,
      pendingPlay: null,
      pendingDefuse: null,
      logs: [...state.logs.slice(-149), log],
    };
  }
  return state;
}

function triggerRoundEvent(state: EngineState, round: number, now: number, events: GameEventLog[]): EngineState {
  const r = nextRandom(state.rngSeed);
  let seed = r.nextSeed;
  const roll = r.value;
  let nextState = { ...state, rngSeed: seed };
  let eventInfo: RoundEventInfo;

  if (roll < 0.22) {
    // Đổi tay bài toàn bàn (Swap hands clockwise)
    const aliveIndices = nextState.players
      .map((p, idx) => (p.isAlive ? idx : -1))
      .filter((idx) => idx !== -1);
    if (aliveIndices.length >= 2) {
      const updated = [...nextState.players];
      const lastHand = updated[aliveIndices[aliveIndices.length - 1]].hand;
      for (let i = aliveIndices.length - 1; i > 0; i--) {
        updated[aliveIndices[i]] = {
          ...updated[aliveIndices[i]],
          hand: updated[aliveIndices[i - 1]].hand,
        };
      }
      updated[aliveIndices[0]] = { ...updated[aliveIndices[0]], hand: lastHand };
      nextState.players = updated;
    }
    eventInfo = {
      id: `round-${round}`,
      title: 'Đổi Tay Bài!',
      description: `Vòng ${round}: Toàn bộ người chơi vừa hoán đổi tay bài cho người kế bên!`,
      round,
    };
  } else if (roll < 0.44) {
    // Hai bom cùng lúc (Thêm 1 bom thật vào chồng bài)
    const bombId = Object.values(nextState.cardsById).find((c) => c.type === 'bomb')?.id ?? 'bomb';
    const nextPile = [
      ...nextState.drawPile,
      { instanceId: `evb-${nextState.nextInstanceSeq}`, cardId: bombId },
    ];
    const shuf = shuffleWithSeed(nextPile, nextState.rngSeed);
    nextState.drawPile = shuf.items;
    nextState.rngSeed = shuf.nextSeed;
    nextState.nextInstanceSeq += 1;
    eventInfo = {
      id: `round-${round}`,
      title: 'Hai Bom Cùng Lúc!',
      description: `Vòng ${round}: Nguy hiểm! Đã thả thêm 1 quả Bom thật vào chồng bài!`,
      round,
    };
  } else if (roll < 0.66) {
    // Cấm ra bài 1 lượt
    nextState.players = nextState.players.map((p) => (p.isAlive ? { ...p, isSilenced: true } : p));
    eventInfo = {
      id: `round-${round}`,
      title: 'Cấm Ra Bài!',
      description: `Vòng ${round}: Mọi người bị cấm đánh bài hành động ở lượt tiếp theo (chỉ được bốc)!`,
      round,
    };
  } else if (roll < 0.84 && nextState.cardsById['fake_bomb']) {
    // Mưa Bom Giả
    const nextPile = [
      ...nextState.drawPile,
      { instanceId: `evf1-${nextState.nextInstanceSeq}`, cardId: 'fake_bomb' },
      { instanceId: `evf2-${nextState.nextInstanceSeq + 1}`, cardId: 'fake_bomb' },
    ];
    const shuf = shuffleWithSeed(nextPile, nextState.rngSeed);
    nextState.drawPile = shuf.items;
    nextState.rngSeed = shuf.nextSeed;
    nextState.nextInstanceSeq += 2;
    eventInfo = {
      id: `round-${round}`,
      title: 'Mưa Bom Giả!',
      description: `Vòng ${round}: Trộn thêm 2 quả Bom Giả vào chồng bài để hù dọa!`,
      round,
    };
  } else {
    // Xáo trộn chồng bài
    const shuffled = shuffleWithSeed(nextState.drawPile, nextState.rngSeed);
    nextState.drawPile = shuffled.items;
    nextState.rngSeed = shuffled.nextSeed;
    eventInfo = {
      id: `round-${round}`,
      title: 'Cơn Gió Hỗn Loạn!',
      description: `Vòng ${round}: Chồng bài vừa được tự động xáo trộn!`,
      round,
    };
  }

  const evLog = makeLog('round_event', `🌀 ${eventInfo.description}`, now, { round });
  events.push(evLog);
  return {
    ...nextState,
    lastRoundEvent: eventInfo,
    logs: [...nextState.logs.slice(-149), evLog],
  };
}

function advanceTurn(
  state: EngineState,
  now: number,
  events: GameEventLog[],
  options?: { forceNextPlayer?: boolean; nextPlayerExtraTurns?: number; passTimeBomb?: boolean }
): EngineState {
  let nextState: EngineState = { ...state, peekCards: null };
  const finishingPlayer = nextState.players[nextState.currentPlayerIndex];

  // Decrement skill cooldown & clear silence for the player finishing their turn
  if (finishingPlayer) {
    const updatedPlayers = [...nextState.players];
    updatedPlayers[nextState.currentPlayerIndex] = {
      ...finishingPlayer,
      skillCooldownRemaining: Math.max(0, finishingPlayer.skillCooldownRemaining - 1),
      isSilenced: false,
    };
    nextState.players = updatedPlayers;
  }

  // Handle Time Bomb pass if requested (e.g. Skip / Attack)
  if (options?.passTimeBomb && nextState.activeTimeBomb && finishingPlayer) {
    if (nextState.activeTimeBomb.holderId === finishingPlayer.id) {
      const nextIdx = getNextAliveIndex(nextState.players, nextState.currentPlayerIndex);
      nextState.activeTimeBomb = {
        holderId: nextState.players[nextIdx].id,
        turnsRemaining: nextState.activeTimeBomb.turnsRemaining,
      };
    }
  }

  let nextPlayerIndex = nextState.currentPlayerIndex;
  let turnsRemaining = nextState.turnsRemainingForCurrent - 1;

  if (options?.forceNextPlayer || turnsRemaining <= 0) {
    nextPlayerIndex = getNextAliveIndex(nextState.players, nextState.currentPlayerIndex);
    turnsRemaining = options?.nextPlayerExtraTurns ?? 1;
  } else if (options?.nextPlayerExtraTurns && options.nextPlayerExtraTurns > 1) {
    nextPlayerIndex = getNextAliveIndex(nextState.players, nextState.currentPlayerIndex);
    turnsRemaining = options.nextPlayerExtraTurns;
  }

  let round = nextState.round;
  let turnsTakenInRound = nextState.turnsTakenInRound + 1;
  const aliveCount = nextState.players.filter((p) => p.isAlive).length;

  if (turnsTakenInRound >= aliveCount) {
    turnsTakenInRound = 0;
    round += 1;
    if (nextState.config.twists.round_event) {
      nextState = triggerRoundEvent(nextState, round, now, events);
    }
  }

  const nextPlayer = nextState.players[nextPlayerIndex];
  const turnLog = makeLog('turn_changed', `Đến lượt ${nextPlayer.name} (${turnsRemaining} lượt).`, now, {
    actorId: nextPlayer.id,
    round,
  });
  events.push(turnLog);

  return {
    ...nextState,
    phase: 'playing',
    round,
    turnsTakenInRound,
    currentPlayerIndex: nextPlayerIndex,
    turnsRemainingForCurrent: turnsRemaining,
    turnExpiresAt: computeTurnExpiresAt(nextState.config, now),
    logs: [...nextState.logs.slice(-149), turnLog],
  };
}

function executeCardEffects(
  state: EngineState,
  pending: PendingPlay,
  now: number,
  events: GameEventLog[]
): EngineState {
  const actorIndex = state.players.findIndex((p) => p.id === pending.playerId);
  if (actorIndex === -1) return state;
  const actor = state.players[actorIndex];
  const firstCard = pending.cardInstances[0];
  const cardDef = state.cardsById[firstCard.cardId];
  if (!cardDef) return state;

  let nextState: EngineState = {
    ...state,
    pendingPlay: null,
    phase: 'playing',
  };

  let endedTurnWithoutDraw = false;
  let extraTurnsForNext = 1;
  let passTimeBomb = false;

  for (const effect of cardDef.effects as CardEffect[]) {
    switch (effect.kind) {
      case 'peek_deck': {
        nextState.peekCards = nextState.drawPile.slice(0, effect.count);
        break;
      }
      case 'shuffle_deck': {
        const shuffled = shuffleWithSeed(nextState.drawPile, nextState.rngSeed);
        nextState.drawPile = shuffled.items;
        nextState.rngSeed = shuffled.nextSeed;
        nextState.peekCards = null;
        const log = makeLog('deck_shuffled', `🔀 ${actor.name} đã xáo trộn chồng bài!`, now, {
          actorId: actor.id,
        });
        events.push(log);
        nextState.logs = [...nextState.logs.slice(-149), log];
        break;
      }
      case 'skip_turn': {
        endedTurnWithoutDraw = true;
        passTimeBomb = true;
        break;
      }
      case 'attack_next': {
        endedTurnWithoutDraw = true;
        passTimeBomb = true;
        extraTurnsForNext =
          nextState.turnsRemainingForCurrent > 1
            ? nextState.turnsRemainingForCurrent + effect.extraTurns
            : effect.extraTurns;
        break;
      }
      case 'steal_card':
      case 'combo_steal': {
        const targetIdx = nextState.players.findIndex(
          (p) => p.id === pending.targetPlayerId && p.isAlive && p.id !== actor.id
        );
        if (targetIdx !== -1) {
          const target = nextState.players[targetIdx];
          if (target.hand.length > 0) {
            const r = nextRandom(nextState.rngSeed);
            nextState.rngSeed = r.nextSeed;
            const stealIdx = Math.floor(r.value * target.hand.length);
            const stolen = target.hand[stealIdx];
            const updatedPlayers = [...nextState.players];
            updatedPlayers[targetIdx] = {
              ...target,
              hand: target.hand.filter((_, i) => i !== stealIdx),
            };
            updatedPlayers[actorIndex] = {
              ...updatedPlayers[actorIndex],
              hand: [...updatedPlayers[actorIndex].hand, stolen],
            };
            nextState.players = updatedPlayers;
            const log = makeLog(
              'card_played',
              `🤲 ${actor.name} đã lấy 1 lá từ ${target.name}!`,
              now,
              { actorId: actor.id, targetId: target.id }
            );
            events.push(log);
            nextState.logs = [...nextState.logs.slice(-149), log];
          }
        }
        break;
      }
      default:
        break;
    }
  }

  if (endedTurnWithoutDraw) {
    return advanceTurn(nextState, now, events, {
      forceNextPlayer: true,
      nextPlayerExtraTurns: extraTurnsForNext,
      passTimeBomb,
    });
  }

  return {
    ...nextState,
    turnExpiresAt: computeTurnExpiresAt(nextState.config, now),
  };
}

function handleBombDrawn(
  state: EngineState,
  playerIndex: number,
  bombCard: CardInstance,
  now: number,
  events: GameEventLog[]
): EngineState {
  const player = state.players[playerIndex];
  const bombLog = makeLog('bomb_drawn', `💣 ${player.name} vừa bốc trúng CÁI ĐÙNGG!`, now, {
    actorId: player.id,
    cardId: bombCard.cardId,
  });
  events.push(bombLog);

  const defuseIdx = player.hand.findIndex((c) => state.cardsById[c.cardId]?.type === 'defuse');
  if (defuseIdx !== -1) {
    const defuseCard = player.hand[defuseIdx];
    const updatedPlayers = [...state.players];
    updatedPlayers[playerIndex] = {
      ...player,
      hasHotPotato: false,
      hand: player.hand.filter((_, i) => i !== defuseIdx),
    };
    const defuseLog = makeLog('bomb_defused', `🧯 ${player.name} đã dùng Gỡ Bom để thoát hiểm!`, now, {
      actorId: player.id,
      cardId: defuseCard.cardId,
    });
    events.push(defuseLog);

    return {
      ...state,
      phase: 'defusing',
      players: updatedPlayers,
      discardPile: [...state.discardPile, defuseCard],
      pendingDefuse: {
        playerId: player.id,
        bombCard,
        expiresAt: now + 15000,
      },
      turnExpiresAt: null,
      logs: [...state.logs.slice(-149), bombLog, defuseLog],
    };
  }

  // Eliminated!
  const updatedPlayers = [...state.players];
  updatedPlayers[playerIndex] = {
    ...player,
    isAlive: false,
    hasHotPotato: false,
    hand: [],
  };
  const elimLog = makeLog('player_eliminated', `💥 ĐÙNGG! ${player.name} đã bị loại khỏi cuộc chơi!`, now, {
    actorId: player.id,
  });
  events.push(elimLog);

  let nextState: EngineState = {
    ...state,
    players: updatedPlayers,
    discardPile: [...state.discardPile, ...player.hand, bombCard],
    logs: [...state.logs.slice(-149), bombLog, elimLog],
  };

  nextState = checkWinner(nextState, now, events);
  if (nextState.phase === 'finished') return nextState;

  return advanceTurn(nextState, now, events, { forceNextPlayer: true, nextPlayerExtraTurns: 1 });
}

export function applyAction(state: EngineState, action: PlayerAction, now = Date.now()): ActionResult {
  const res = applyActionInternal(state, action, now);
  if (res.state === state && res.events.length === 0) return res;

  const fallbackRound = state.round;
  const stampedEvents = res.events.map((ev) => (ev.round !== undefined ? ev : { ...ev, round: fallbackRound }));
  const stampedLogs = res.state.logs.map((l) => (l.round !== undefined ? l : { ...l, round: fallbackRound }));

  return {
    state: {
      ...res.state,
      logs: stampedLogs.slice(-150),
    },
    events: stampedEvents,
  };
}

function applyActionInternal(state: EngineState, action: PlayerAction, now = Date.now()): ActionResult {
  const events: GameEventLog[] = [];
  if (state.phase === 'finished') return { state, events };

  switch (action.type) {
    case 'play_card': {
      if (state.phase !== 'playing') return { state, events };
      const currentPlayer = state.players[state.currentPlayerIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId || !currentPlayer.isAlive) {
        return { state, events };
      }
      if (currentPlayer.isSilenced) return { state, events };
      if (action.instanceIds.length === 0) return { state, events };

      const selected: CardInstance[] = [];
      for (const id of action.instanceIds) {
        const found = currentPlayer.hand.find((c) => c.instanceId === id);
        if (!found) return { state, events };
        selected.push(found);
      }

      const firstDef = state.cardsById[selected[0].cardId];
      if (!firstDef || !firstDef.playableInTurn) return { state, events };

      if (firstDef.type === 'combo') {
        if (selected.length !== 2 || selected[0].cardId !== selected[1].cardId) {
          return { state, events };
        }
      } else if (selected.length !== 1) {
        return { state, events };
      }

      if (firstDef.requiresTarget) {
        const target = state.players.find(
          (p) => p.id === action.targetPlayerId && p.isAlive && p.id !== currentPlayer.id
        );
        if (!target) return { state, events };
      }

      const selectedSet = new Set(action.instanceIds);
      const updatedPlayers = [...state.players];
      updatedPlayers[state.currentPlayerIndex] = {
        ...currentPlayer,
        hand: currentPlayer.hand.filter((c) => !selectedSet.has(c.instanceId)),
      };

      const playLog = makeLog('card_played', `${currentPlayer.name} ra lá ${firstDef.name}.`, now, {
        actorId: currentPlayer.id,
        targetId: action.targetPlayerId,
        cardId: firstDef.id,
      });
      events.push(playLog);

      const pending: PendingPlay = {
        playerId: currentPlayer.id,
        cardInstances: selected,
        targetPlayerId: action.targetPlayerId,
        cancelCount: 0,
        expiresAt: now + state.config.counterSeconds * 1000,
      };

      const nextState: EngineState = {
        ...state,
        players: updatedPlayers,
        discardPile: [...state.discardPile, ...selected],
        peekCards: null,
        logs: [...state.logs.slice(-149), playLog],
      };

      if (state.config.counterSeconds > 0) {
        return {
          state: {
            ...nextState,
            phase: 'counter_window',
            pendingPlay: pending,
            turnExpiresAt: null,
          },
          events,
        };
      }

      return {
        state: executeCardEffects(nextState, pending, now, events),
        events,
      };
    }

    case 'play_cancel': {
      if (state.phase !== 'counter_window' || !state.pendingPlay) return { state, events };
      const playerIdx = state.players.findIndex((p) => p.id === action.playerId && p.isAlive);
      if (playerIdx === -1) return { state, events };
      const player = state.players[playerIdx];

      const lastActor = state.pendingPlay.lastCancelerId ?? state.pendingPlay.playerId;
      if (player.id === lastActor) return { state, events };

      const card = player.hand.find((c) => c.instanceId === action.instanceId);
      if (!card) return { state, events };
      const cardDef = state.cardsById[card.cardId];
      if (!cardDef || !cardDef.playableInCounter) return { state, events };

      const updatedPlayers = [...state.players];
      updatedPlayers[playerIdx] = {
        ...player,
        hand: player.hand.filter((c) => c.instanceId !== action.instanceId),
      };

      const nextCancelCount = state.pendingPlay.cancelCount + 1;
      const cancelLog = makeLog(
        'card_canceled',
        `🛑 ${player.name} tung ${cardDef.name}! (${nextCancelCount % 2 === 1 ? 'Đang bị hủy' : 'Hủy ngược thành công!'})`,
        now,
        { actorId: player.id, cardId: cardDef.id }
      );
      events.push(cancelLog);

      return {
        state: {
          ...state,
          players: updatedPlayers,
          discardPile: [...state.discardPile, card],
          pendingPlay: {
            ...state.pendingPlay,
            cancelCount: nextCancelCount,
            lastCancelerId: player.id,
            expiresAt: now + state.config.counterSeconds * 1000,
          },
          logs: [...state.logs.slice(-149), cancelLog],
        },
        events,
      };
    }

    case 'resolve_counter': {
      if (state.phase !== 'counter_window' || !state.pendingPlay) return { state, events };
      if (state.pendingPlay.cancelCount % 2 === 1) {
        const cancelLog = makeLog('card_canceled', `❌ Lá bài đã bị hủy hoàn toàn!`, now);
        events.push(cancelLog);
        return {
          state: {
            ...state,
            phase: 'playing',
            pendingPlay: null,
            turnExpiresAt: computeTurnExpiresAt(state.config, now),
            logs: [...state.logs.slice(-149), cancelLog],
          },
          events,
        };
      }
      return {
        state: executeCardEffects(state, state.pendingPlay, now, events),
        events,
      };
    }

    case 'draw_card': {
      if (state.phase !== 'playing') return { state, events };
      const currentPlayer = state.players[state.currentPlayerIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId || !currentPlayer.isAlive) {
        return { state, events };
      }

      // If player still holds Hot Potato when drawing at end of turn -> EXPLODES!
      if (currentPlayer.hasHotPotato) {
        const potatoBomb: CardInstance = {
          instanceId: `hp-${state.nextInstanceSeq}`,
          cardId: Object.values(state.cardsById).find((c) => c.type === 'bomb')?.id ?? 'bomb',
        };
        return {
          state: handleBombDrawn(
            { ...state, nextInstanceSeq: state.nextInstanceSeq + 1 },
            state.currentPlayerIndex,
            potatoBomb,
            now,
            events
          ),
          events,
        };
      }

      let drawPile = [...state.drawPile];
      let discardPile = [...state.discardPile];
      let rngSeed = state.rngSeed;

      if (drawPile.length === 0) {
        const nonBombs = discardPile.filter((c) => state.cardsById[c.cardId]?.type !== 'bomb');
        if (nonBombs.length === 0) {
          return { state: advanceTurn(state, now, events), events };
        }
        const reshuffled = shuffleWithSeed(nonBombs, rngSeed);
        drawPile = reshuffled.items;
        rngSeed = reshuffled.nextSeed;
        discardPile = discardPile.filter((c) => state.cardsById[c.cardId]?.type === 'bomb');
      }

      const drawn = drawPile.shift()!;
      const drawnDef = state.cardsById[drawn.cardId];
      let nextState: EngineState = {
        ...state,
        drawPile,
        discardPile,
        rngSeed,
        peekCards: null,
      };

      if (drawnDef?.type === 'bomb') {
        return {
          state: handleBombDrawn(nextState, state.currentPlayerIndex, drawn, now, events),
          events,
        };
      }

      if (drawnDef?.type === 'fake_bomb') {
        const fakeLog = makeLog(
          'fake_bomb_drawn',
          `🤡 ${currentPlayer.name} bốc trúng BOM GIẢ (Xì Khói)! Hú hồn, không bị sao cả!`,
          now,
          { actorId: currentPlayer.id, cardId: drawn.cardId }
        );
        events.push(fakeLog);
        nextState = {
          ...nextState,
          discardPile: [...nextState.discardPile, drawn],
          logs: [...nextState.logs.slice(-149), fakeLog],
        };
        return { state: advanceTurn(nextState, now, events), events };
      }

      if (drawnDef?.type === 'hot_potato') {
        const updatedPlayers = [...nextState.players];
        updatedPlayers[state.currentPlayerIndex] = {
          ...currentPlayer,
          hasHotPotato: true,
        };
        const hpLog = makeLog(
          'hot_potato_passed',
          `🥔 ${currentPlayer.name} bốc trúng Bom Chuyền Tay! Phải chuyền trước khi hết lượt kế!`,
          now,
          { actorId: currentPlayer.id, cardId: drawn.cardId }
        );
        events.push(hpLog);
        nextState = {
          ...nextState,
          players: updatedPlayers,
          discardPile: [...nextState.discardPile, drawn],
          logs: [...nextState.logs.slice(-149), hpLog],
        };
        return { state: advanceTurn(nextState, now, events), events };
      }

      const updatedPlayers = [...nextState.players];
      updatedPlayers[state.currentPlayerIndex] = {
        ...currentPlayer,
        hand: [...currentPlayer.hand, drawn],
      };

      const drawLog = makeLog('card_drawn', `${currentPlayer.name} đã bốc 1 lá bài.`, now, {
        actorId: currentPlayer.id,
      });
      events.push(drawLog);
      nextState = {
        ...nextState,
        players: updatedPlayers,
        logs: [...nextState.logs.slice(-149), drawLog],
      };

      // Check time bomb tick on holder
      if (nextState.activeTimeBomb && nextState.activeTimeBomb.holderId === currentPlayer.id) {
        const rem = nextState.activeTimeBomb.turnsRemaining - 1;
        if (rem <= 0) {
          const newBomb: CardInstance = {
            instanceId: `tb-${nextState.nextInstanceSeq}`,
            cardId: Object.values(nextState.cardsById).find((c) => c.type === 'bomb')?.id ?? 'bomb',
          };
          nextState = {
            ...nextState,
            nextInstanceSeq: nextState.nextInstanceSeq + 1,
            activeTimeBomb: null,
          };
          return {
            state: handleBombDrawn(nextState, state.currentPlayerIndex, newBomb, now, events),
            events,
          };
        }
        nextState.activeTimeBomb = { holderId: currentPlayer.id, turnsRemaining: rem };
      }

      return { state: advanceTurn(nextState, now, events), events };
    }

    case 'pass_hot_potato': {
      if (state.phase !== 'playing') return { state, events };
      const currentPlayer = state.players[state.currentPlayerIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId || !currentPlayer.hasHotPotato) {
        return { state, events };
      }
      const targetIdx = state.players.findIndex(
        (p) => p.id === action.targetPlayerId && p.isAlive && p.id !== currentPlayer.id
      );
      if (targetIdx === -1) return { state, events };

      const updatedPlayers = [...state.players];
      updatedPlayers[state.currentPlayerIndex] = { ...currentPlayer, hasHotPotato: false };
      updatedPlayers[targetIdx] = { ...updatedPlayers[targetIdx], hasHotPotato: true };

      const log = makeLog(
        'hot_potato_passed',
        `🥔 ${currentPlayer.name} đã chuyền Bom Chuyền Tay sang ${updatedPlayers[targetIdx].name}!`,
        now,
        { actorId: currentPlayer.id, targetId: updatedPlayers[targetIdx].id }
      );
      events.push(log);

      return {
        state: {
          ...state,
          players: updatedPlayers,
          logs: [...state.logs.slice(-149), log],
        },
        events,
      };
    }

    case 'use_character_skill': {
      if (state.phase !== 'playing') return { state, events };
      const currentPlayer = state.players[state.currentPlayerIndex];
      if (!currentPlayer || currentPlayer.id !== action.playerId || !currentPlayer.isAlive) {
        return { state, events };
      }
      if (currentPlayer.skillCooldownRemaining > 0) return { state, events };

      const charDef = CHARACTERS.find((c) => c.id === currentPlayer.characterId);
      if (!charDef) return { state, events };

      let nextState = { ...state };
      const updatedPlayers = [...nextState.players];
      updatedPlayers[state.currentPlayerIndex] = {
        ...currentPlayer,
        skillCooldownRemaining: 2,
      };
      nextState.players = updatedPlayers;

      const skillLog = makeLog(
        'skill_used',
        `✨ ${currentPlayer.name} kích hoạt kỹ năng ${charDef.skillName}!`,
        now,
        { actorId: currentPlayer.id, targetId: action.targetPlayerId }
      );
      events.push(skillLog);
      nextState.logs = [...nextState.logs.slice(-149), skillLog];

      switch (currentPlayer.characterId) {
        case 'medic': {
          nextState.peekCards = nextState.drawPile.slice(0, 2);
          return { state: nextState, events };
        }
        case 'magician': {
          const shuf = shuffleWithSeed(nextState.drawPile, nextState.rngSeed);
          nextState.drawPile = shuf.items;
          nextState.rngSeed = shuf.nextSeed;
          nextState.peekCards = null;
          return { state: nextState, events };
        }
        case 'spy': {
          const target = nextState.players.find(
            (p) => p.id === action.targetPlayerId && p.isAlive && p.id !== currentPlayer.id
          );
          if (!target) return { state, events };
          const sample = target.hand
            .slice(0, 2)
            .map((c) => nextState.cardsById[c.cardId]?.name ?? c.cardId);
          const u2 = [...nextState.players];
          u2[state.currentPlayerIndex] = {
            ...u2[state.currentPlayerIndex],
            revealedSecret: {
              id: `sec-${now}`,
              title: `Đọc vị ${target.name}`,
              detail:
                sample.length > 0
                  ? `Trên tay có: ${sample.join(', ')}`
                  : `${target.name} không còn lá nào.`,
            },
          };
          nextState.players = u2;
          return { state: nextState, events };
        }
        case 'thief': {
          const targetIdx = nextState.players.findIndex(
            (p) => p.id === action.targetPlayerId && p.isAlive && p.id !== currentPlayer.id
          );
          if (targetIdx === -1) return { state, events };
          const target = nextState.players[targetIdx];
          if (target.hand.length > 0) {
            const r = nextRandom(nextState.rngSeed);
            nextState.rngSeed = r.nextSeed;
            const stealIdx = Math.floor(r.value * target.hand.length);
            const stolen = target.hand[stealIdx];
            const u2 = [...nextState.players];
            u2[targetIdx] = { ...target, hand: target.hand.filter((_, i) => i !== stealIdx) };
            u2[state.currentPlayerIndex] = {
              ...u2[state.currentPlayerIndex],
              hand: [...u2[state.currentPlayerIndex].hand, stolen],
            };
            nextState.players = u2;
          }
          return { state: nextState, events };
        }
        case 'guardian': {
          return {
            state: advanceTurn(nextState, now, events, { forceNextPlayer: true, nextPlayerExtraTurns: 1 }),
            events,
          };
        }
        case 'pyro': {
          return {
            state: advanceTurn(nextState, now, events, {
              forceNextPlayer: true,
              nextPlayerExtraTurns: nextState.turnsRemainingForCurrent + 1,
              passTimeBomb: true,
            }),
            events,
          };
        }
      }
      return { state: nextState, events };
    }

    case 'use_role_ability': {
      if (state.phase !== 'playing') return { state, events };
      const currentPlayer = state.players[state.currentPlayerIndex];
      if (
        !currentPlayer ||
        currentPlayer.id !== action.playerId ||
        !currentPlayer.isAlive ||
        !currentPlayer.secretRole ||
        currentPlayer.roleAbilityUsed
      ) {
        return { state, events };
      }

      const roleDef = SECRET_ROLES.find((r) => r.id === currentPlayer.secretRole);
      if (!roleDef) return { state, events };

      let nextState = { ...state };
      const updatedPlayers = [...nextState.players];
      updatedPlayers[state.currentPlayerIndex] = {
        ...currentPlayer,
        roleAbilityUsed: true,
      };
      nextState.players = updatedPlayers;

      const roleLog = makeLog(
        'role_ability',
        `🎭 ${currentPlayer.name} đã kích hoạt kỹ năng Vai Bí Mật!`,
        now,
        { actorId: currentPlayer.id }
      );
      events.push(roleLog);
      nextState.logs = [...nextState.logs.slice(-149), roleLog];

      switch (currentPlayer.secretRole) {
        case 'rescuer': {
          const defuseId =
            Object.values(nextState.cardsById).find((c) => c.type === 'defuse')?.id ?? 'defuse';
          const u2 = [...nextState.players];
          u2[state.currentPlayerIndex] = {
            ...u2[state.currentPlayerIndex],
            hand: [
              ...u2[state.currentPlayerIndex].hand,
              { instanceId: `role-def-${nextState.nextInstanceSeq}`, cardId: defuseId },
            ],
          };
          nextState.players = u2;
          nextState.nextInstanceSeq += 1;
          return { state: nextState, events };
        }
        case 'saboteur': {
          const shuf = shuffleWithSeed(nextState.drawPile, nextState.rngSeed);
          nextState.rngSeed = shuf.nextSeed;
          const fakeCard: CardInstance = {
            instanceId: `sab-fake-${nextState.nextInstanceSeq}`,
            cardId: nextState.cardsById['fake_bomb'] ? 'fake_bomb' : 'bomb',
          };
          nextState.drawPile = [fakeCard, ...shuf.items];
          nextState.nextInstanceSeq += 1;
          return { state: nextState, events };
        }
        case 'detective': {
          const target = nextState.players.find(
            (p) => p.id === action.targetPlayerId && p.isAlive && p.id !== currentPlayer.id
          );
          if (!target) return { state, events };
          const targetRole = SECRET_ROLES.find((r) => r.id === target.secretRole);
          const u2 = [...nextState.players];
          u2[state.currentPlayerIndex] = {
            ...u2[state.currentPlayerIndex],
            revealedSecret: {
              id: `det-${now}`,
              title: `Vai bí mật của ${target.name}`,
              detail: targetRole ? `${targetRole.icon} ${targetRole.name}` : 'Không có vai ngầm',
            },
          };
          nextState.players = u2;
          return { state: nextState, events };
        }
        case 'survivor': {
          return {
            state: advanceTurn(nextState, now, events, { forceNextPlayer: true, nextPlayerExtraTurns: 1 }),
            events,
          };
        }
      }
      return { state: nextState, events };
    }

    case 'insert_bomb': {
      if (state.phase !== 'defusing' || !state.pendingDefuse) return { state, events };
      if (state.pendingDefuse.playerId !== action.playerId) return { state, events };

      const pos = Math.max(0, Math.min(state.drawPile.length, Math.floor(action.position)));
      const newDrawPile = [...state.drawPile];
      newDrawPile.splice(pos, 0, state.pendingDefuse.bombCard);

      const log = makeLog('bomb_defused', `🔒 Bom đã được giấu lại vào chồng bài!`, now, {
        actorId: action.playerId,
      });
      events.push(log);

      const nextState: EngineState = {
        ...state,
        drawPile: newDrawPile,
        pendingDefuse: null,
        logs: [...state.logs.slice(-149), log],
      };
      return { state: advanceTurn(nextState, now, events), events };
    }

    case 'ghost_shuffle': {
      if (!state.config.twists.ghost_trap) return { state, events };
      const idx = state.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return { state, events };
      const player = state.players[idx];
      if (player.isAlive || !player.hasGhostTrapAvailable) return { state, events };

      const shuffled = shuffleWithSeed(state.drawPile, state.rngSeed);
      const updatedPlayers = [...state.players];
      updatedPlayers[idx] = { ...player, hasGhostTrapAvailable: false };

      const log = makeLog(
        'ghost_trap',
        `👻 Hồn ma ${player.name} vừa quấy phá và xáo trộn chồng bài!`,
        now,
        { actorId: player.id }
      );
      events.push(log);

      return {
        state: {
          ...state,
          players: updatedPlayers,
          drawPile: shuffled.items,
          rngSeed: shuffled.nextSeed,
          peekCards: null,
          logs: [...state.logs.slice(-149), log],
        },
        events,
      };
    }

    case 'tick_timeout': {
      if (state.phase === 'counter_window' && state.pendingPlay && now >= state.pendingPlay.expiresAt) {
        return applyActionInternal(state, { type: 'resolve_counter', now }, now);
      }
      if (state.phase === 'defusing' && state.pendingDefuse && now >= state.pendingDefuse.expiresAt) {
        const r = nextRandom(state.rngSeed);
        const pos = Math.floor(r.value * (state.drawPile.length + 1));
        return applyActionInternal(
          { ...state, rngSeed: r.nextSeed },
          { type: 'insert_bomb', playerId: state.pendingDefuse.playerId, position: pos },
          now
        );
      }
      if (state.phase === 'playing' && state.turnExpiresAt && now >= state.turnExpiresAt) {
        const cur = state.players[state.currentPlayerIndex];
        if (cur) {
          return applyActionInternal(state, { type: 'draw_card', playerId: cur.id }, now);
        }
      }
      return { state, events };
    }
  }
}

export function getClientGameView(state: EngineState, viewerId: string): ClientGameView {
  const viewer = state.players.find((p) => p.id === viewerId);
  const currentPlayer = state.players[state.currentPlayerIndex];
  const isCurrentViewer = currentPlayer?.id === viewerId;

  return {
    gameId: state.gameId,
    contentVersion: state.contentVersion,
    gameMode: state.config.gameMode,
    phase: state.phase,
    round: state.round,
    currentPlayerId: currentPlayer?.id ?? '',
    turnsRemainingForCurrent: state.turnsRemainingForCurrent,
    drawPileCount: state.drawPile.length,
    discardPile: state.discardPile.slice(-12),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      isAlive: p.isAlive,
      isConnected: p.isConnected,
      handCount: p.hand.length,
      turnsRemaining: p.id === currentPlayer?.id ? state.turnsRemainingForCurrent : 0,
      hasGhostTrapAvailable: p.hasGhostTrapAvailable,
      characterId: p.characterId,
      skillCooldownRemaining: p.skillCooldownRemaining,
      team: p.team,
      hasHotPotato: p.hasHotPotato,
      revealedRole: state.phase === 'finished' ? p.secretRole ?? undefined : undefined,
    })),
    myPlayerId: viewerId,
    myHand: viewer ? viewer.hand : [],
    myCharacterId: viewer?.characterId ?? 'medic',
    mySkillCooldownRemaining: viewer?.skillCooldownRemaining ?? 0,
    mySecretRole: viewer?.secretRole ?? null,
    myRoleAbilityUsed: viewer?.roleAbilityUsed ?? false,
    myTeam: viewer?.team ?? null,
    isSilenced: viewer?.isSilenced ?? false,
    revealedSecret: viewer?.revealedSecret ?? null,
    peekCards: isCurrentViewer ? state.peekCards : null,
    pendingPlay: state.pendingPlay
      ? {
          playerId: state.pendingPlay.playerId,
          cardId: state.pendingPlay.cardInstances[0].cardId,
          targetPlayerId: state.pendingPlay.targetPlayerId,
          cancelCount: state.pendingPlay.cancelCount,
          isCanceled: state.pendingPlay.cancelCount % 2 === 1,
          expiresAt: state.pendingPlay.expiresAt,
        }
      : null,
    pendingDefuse: state.pendingDefuse
      ? {
          playerId: state.pendingDefuse.playerId,
          deckSize: state.drawPile.length,
          expiresAt: state.pendingDefuse.expiresAt,
        }
      : null,
    activeTimeBomb: state.activeTimeBomb,
    lastRoundEvent: state.lastRoundEvent,
    winnerId: state.winnerId,
    winnerTeam: state.winnerTeam,
    turnExpiresAt: state.turnExpiresAt,
    logs: state.logs.slice(-100),
  };
}
