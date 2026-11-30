import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT_BUNDLE, type RoomConfig } from '@cbg/schema';
import {
  applyAction,
  createGame,
  getClientGameView,
  simulateGames,
  validateContentBundle,
} from './index.js';

const baseConfig: RoomConfig = {
  maxPlayers: 4,
  gameMode: 'ffa',
  themeId: 'cho-tet',
  ruleSetId: 'classic',
  deckId: 'standard-deck',
  twists: {
    time_bomb: false,
    round_event: false,
    ghost_trap: false,
    secret_roles: false,
    diverse_bombs: false,
  },
  turnSeconds: 30,
  counterSeconds: 3,
  allowSpectators: true,
  fillWithBots: true,
};

describe('validateContentBundle', () => {
  it('validates the default content bundle', () => {
    const res = validateContentBundle(DEFAULT_CONTENT_BUNDLE);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('rejects a bundle without bomb cards', () => {
    const invalid = {
      ...DEFAULT_CONTENT_BUNDLE,
      cards: DEFAULT_CONTENT_BUNDLE.cards.filter((c) => c.type !== 'bomb'),
    };
    const res = validateContentBundle(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });
});

describe('game engine core rules', () => {
  const players = [
    { id: 'p1', name: 'An', avatar: '🐱', isBot: false },
    { id: 'p2', name: 'Bình', avatar: '🦊', isBot: false },
    { id: 'p3', name: 'Chi', avatar: '🐼', isBot: false },
  ];

  it('deals starting hand + defuse and keeps other hands hidden in client view', () => {
    const state = createGame({
      gameId: 'g1',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 3 },
      players,
      seed: 42,
      now: 1000,
    });

    expect(state.players).toHaveLength(3);
    expect(state.players[0].hand).toHaveLength(5); // 4 starting + 1 defuse

    const view = getClientGameView(state, 'p1');
    expect(view.myHand).toHaveLength(5);
    expect(view.players.find((p) => p.id === 'p2')?.handCount).toBe(5);
  });

  it('handles counter window and cancel chains (cancel cancels cancel)', () => {
    let state = createGame({
      gameId: 'g2',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 3, counterSeconds: 3 },
      players,
      seed: 99,
      now: 1000,
    });

    // Inject known cards for deterministic test
    state = {
      ...state,
      players: [
        {
          ...state.players[0],
          hand: [
            { instanceId: 'skip-1', cardId: 'skip' },
            { instanceId: 'cancel-1', cardId: 'cancel' },
          ],
        },
        {
          ...state.players[1],
          hand: [{ instanceId: 'cancel-2', cardId: 'cancel' }],
        },
        state.players[2],
      ],
    };

    // P1 plays skip -> enters counter_window
    state = applyAction(
      state,
      { type: 'play_card', playerId: 'p1', instanceIds: ['skip-1'] },
      2000
    ).state;
    expect(state.phase).toBe('counter_window');
    expect(state.pendingPlay?.cancelCount).toBe(0);

    // P2 cancels -> cancelCount = 1 (odd = canceled)
    state = applyAction(
      state,
      { type: 'play_cancel', playerId: 'p2', instanceId: 'cancel-2' },
      2500
    ).state;
    expect(state.pendingPlay?.cancelCount).toBe(1);

    // P1 counter-cancels -> cancelCount = 2 (even = un-canceled!)
    state = applyAction(
      state,
      { type: 'play_cancel', playerId: 'p1', instanceId: 'cancel-1' },
      3000
    ).state;
    expect(state.pendingPlay?.cancelCount).toBe(2);

    // Resolve counter -> skip resolves and advances turn to p2
    state = applyAction(state, { type: 'resolve_counter' }, 7000).state;
    expect(state.phase).toBe('playing');
    expect(state.players[state.currentPlayerIndex].id).toBe('p2');
  });

  it('eliminates player without defuse when drawing a bomb and declares winner', () => {
    let state = createGame({
      gameId: 'g3',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 2, counterSeconds: 0 },
      players: players.slice(0, 2),
      seed: 123,
      now: 1000,
    });

    // Remove defuse from p1 and put bomb on top of drawPile
    state = {
      ...state,
      players: [
        { ...state.players[0], hand: [{ instanceId: 's1', cardId: 'skip' }] },
        state.players[1],
      ],
      drawPile: [{ instanceId: 'bomb-top', cardId: 'bomb' }, ...state.drawPile],
    };

    state = applyAction(state, { type: 'draw_card', playerId: 'p1' }, 2000).state;
    expect(state.players[0].isAlive).toBe(false);
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p2');
  });

  it('defuses bomb and inserts it back at chosen position', () => {
    let state = createGame({
      gameId: 'g4',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 2, counterSeconds: 0 },
      players: players.slice(0, 2),
      seed: 123,
      now: 1000,
    });

    state = {
      ...state,
      players: [
        { ...state.players[0], hand: [{ instanceId: 'd1', cardId: 'defuse' }] },
        state.players[1],
      ],
      drawPile: [{ instanceId: 'bomb-top', cardId: 'bomb' }, ...state.drawPile],
    };

    state = applyAction(state, { type: 'draw_card', playerId: 'p1' }, 2000).state;
    expect(state.phase).toBe('defusing');
    expect(state.pendingDefuse?.playerId).toBe('p1');

    state = applyAction(
      state,
      { type: 'insert_bomb', playerId: 'p1', position: 0 },
      3000
    ).state;
    expect(state.phase).toBe('playing');
    expect(state.drawPile[0].cardId).toBe('bomb');
    expect(state.players[state.currentPlayerIndex].id).toBe('p2');
  });

  it('rejects out-of-turn play_card (bad path)', () => {
    const state = createGame({
      gameId: 'g5',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: baseConfig,
      players,
      seed: 1,
      now: 1000,
    });

    const p2Card = state.players[1].hand[0];
    const next = applyAction(
      state,
      { type: 'play_card', playerId: 'p2', instanceIds: [p2Card.instanceId] },
      2000
    ).state;
    expect(next).toEqual(state);
  });

  it('simulates 50 bot games cleanly to completion', () => {
    const summary = simulateGames(DEFAULT_CONTENT_BUNDLE, baseConfig, 50);
    expect(summary.completedGames).toBe(50);
    expect(summary.averageRounds).toBeGreaterThan(0);
  });

  it('enforces 2-turn cooldown on character skills and decrements on turn end', () => {
    let state = createGame({
      gameId: 'g-skill',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 2, counterSeconds: 0 },
      players: [
        { id: 'p1', name: 'An', avatar: '🐱', isBot: false, characterId: 'guardian' },
        { id: 'p2', name: 'Bình', avatar: '🦊', isBot: false, characterId: 'medic' },
      ],
      seed: 10,
      now: 1000,
    });

    // P1 uses guardian skill -> skips draw, advances turn, cooldown becomes 2 -> 1 after P1's turn ends!
    state = applyAction(state, { type: 'use_character_skill', playerId: 'p1' }, 2000).state;
    expect(state.players[0].skillCooldownRemaining).toBe(1);
    expect(state.players[state.currentPlayerIndex].id).toBe('p2');
  });

  it('handles fake_bomb safely without elimination', () => {
    let state = createGame({
      gameId: 'g-fake',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, maxPlayers: 2, counterSeconds: 0 },
      players: players.slice(0, 2),
      seed: 10,
      now: 1000,
    });
    state = {
      ...state,
      drawPile: [{ instanceId: 'fb-1', cardId: 'fake_bomb' }, ...state.drawPile],
    };
    state = applyAction(state, { type: 'draw_card', playerId: 'p1' }, 2000).state;
    expect(state.players[0].isAlive).toBe(true);
    expect(state.phase).toBe('playing');
  });

  it('ends game immediately in team mode when one team member explodes', () => {
    let state = createGame({
      gameId: 'g-team',
      bundle: DEFAULT_CONTENT_BUNDLE,
      config: { ...baseConfig, gameMode: 'team', maxPlayers: 4, counterSeconds: 0 },
      players: [
        { id: 'p1', name: 'A1', avatar: '🐱', isBot: false, team: 'red' },
        { id: 'p2', name: 'B1', avatar: '🦊', isBot: false, team: 'blue' },
        { id: 'p3', name: 'A2', avatar: '🐼', isBot: false, team: 'red' },
        { id: 'p4', name: 'B2', avatar: '🐯', isBot: false, team: 'blue' },
      ],
      seed: 10,
      now: 1000,
    });
    state = {
      ...state,
      players: [
        { ...state.players[0], hand: [] },
        ...state.players.slice(1),
      ],
      drawPile: [{ instanceId: 'b-1', cardId: 'bomb' }, ...state.drawPile],
    };
    state = applyAction(state, { type: 'draw_card', playerId: 'p1' }, 2000).state;
    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('blue');
  });
});
