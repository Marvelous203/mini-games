import { z } from 'zod';
import type { CharacterId, SecretRoleId } from './characters.js';

export const CardTypeSchema = z.enum([
  'bomb',
  'defuse',
  'peek',
  'shuffle',
  'skip',
  'attack',
  'favor',
  'cancel',
  'combo',
  'time_bomb',
  'hot_potato',
  'fake_bomb',
]);
export type CardType = z.infer<typeof CardTypeSchema>;

export const TwistIdSchema = z.enum([
  'time_bomb',
  'round_event',
  'ghost_trap',
  'secret_roles',
  'diverse_bombs',
]);
export type TwistId = z.infer<typeof TwistIdSchema>;

export const CardEffectSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('draw_bomb') }),
  z.object({ kind: z.literal('defuse_bomb') }),
  z.object({ kind: z.literal('peek_deck'), count: z.number().int().min(1).max(10) }),
  z.object({ kind: z.literal('shuffle_deck') }),
  z.object({ kind: z.literal('skip_turn') }),
  z.object({ kind: z.literal('attack_next'), extraTurns: z.number().int().min(1).max(4) }),
  z.object({ kind: z.literal('steal_card') }),
  z.object({ kind: z.literal('cancel_last') }),
  z.object({ kind: z.literal('combo_steal') }),
  z.object({ kind: z.literal('time_bomb_trigger'), countdownTurns: z.number().int().min(1).max(5) }),
]);
export type CardEffect = z.infer<typeof CardEffectSchema>;

export const CardDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  type: CardTypeSchema,
  description: z.string().min(1).max(200),
  effects: z.array(CardEffectSchema).min(1),
  rarity: z.enum(['common', 'uncommon', 'rare', 'special']).default('common'),
  playableInTurn: z.boolean().default(true),
  playableInCounter: z.boolean().default(false),
  requiresTarget: z.boolean().default(false),
  icon: z.string().min(1).max(16),
  colorToken: z.string().min(1).max(32),
});
export type CardDefinition = z.infer<typeof CardDefinitionSchema>;

export const ThemeCardOverrideSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  description: z.string().min(1).max(200).optional(),
  icon: z.string().min(1).max(16).optional(),
  imageUrl: z.string().url().optional(),
});
export type ThemeCardOverride = z.infer<typeof ThemeCardOverrideSchema>;

export const ThemeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  description: z.string().max(200).default(''),
  palette: z.object({
    primary: z.string(),
    secondary: z.string(),
    background: z.string(),
    surface: z.string(),
    accent: z.string(),
    danger: z.string(),
  }),
  soundPreset: z.enum(['arcade', 'tet', 'spooky']).default('arcade'),
  cardOverrides: z.record(z.string(), ThemeCardOverrideSchema).default({}),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const DeckConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  countsByPlayerCount: z.record(
    z.enum(['2', '3', '4', '5', '6']),
    z.record(z.string(), z.number().int().min(0).max(30))
  ),
});
export type DeckConfig = z.infer<typeof DeckConfigSchema>;

export const RoomLimitsSchema = z.object({
  minPlayers: z.number().int().min(2).max(6).default(2),
  maxPlayers: z.number().int().min(2).max(6).default(6),
  allowedTurnSeconds: z.array(z.number().int().min(0).max(120)).default([15, 30, 60, 0]),
  allowedCounterSeconds: z.array(z.number().int().min(0).max(10)).default([0, 2, 3, 4, 5]),
});
export type RoomLimits = z.infer<typeof RoomLimitsSchema>;

export const RuleSetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  description: z.string().max(200).default(''),
  startingHandSize: z.number().int().min(2).max(8).default(4),
  startingDefuseCount: z.number().int().min(0).max(2).default(1),
  bombsPerPlayerOffset: z.number().int().min(-2).max(2).default(-1),
  defaultTurnSeconds: z.number().int().min(0).max(120).default(30),
  defaultCounterSeconds: z.number().int().min(0).max(10).default(3),
  allowedTwists: z.array(TwistIdSchema).default(['time_bomb', 'round_event', 'ghost_trap']),
  roomLimits: RoomLimitsSchema.default({}),
});
export type RuleSet = z.infer<typeof RuleSetSchema>;

export const ContentBundleSchema = z.object({
  version: z.number().int().min(1),
  status: z.enum(['draft', 'published']),
  publishedAt: z.string().nullable(),
  cards: z.array(CardDefinitionSchema).min(1),
  themes: z.array(ThemeSchema).min(1),
  decks: z.array(DeckConfigSchema).min(1),
  ruleSets: z.array(RuleSetSchema).min(1),
});
export type ContentBundle = z.infer<typeof ContentBundleSchema>;

export const GameModeSchema = z.enum(['ffa', 'team']);
export type GameMode = z.infer<typeof GameModeSchema>;
export type TeamId = 'red' | 'blue';

export const RoomConfigSchema = z.object({
  maxPlayers: z.number().int().min(2).max(6).default(4),
  gameMode: GameModeSchema.default('ffa'),
  themeId: z.string().min(1),
  ruleSetId: z.string().min(1),
  deckId: z.string().min(1),
  twists: z.object({
    time_bomb: z.boolean().default(false),
    round_event: z.boolean().default(false),
    ghost_trap: z.boolean().default(false),
    secret_roles: z.boolean().default(true),
    diverse_bombs: z.boolean().default(false),
  }),
  turnSeconds: z.number().int().min(0).max(120).default(30),
  counterSeconds: z.number().int().min(0).max(10).default(3),
  allowSpectators: z.boolean().default(true),
  fillWithBots: z.boolean().default(true),
});
export type RoomConfig = z.infer<typeof RoomConfigSchema>;

export const PlayerJoinSchema = z.object({
  name: z.string().trim().min(1).max(20),
  avatar: z.string().min(1).max(16).default('🐱'),
  asSpectator: z.boolean().default(false),
});
export type PlayerJoinInput = z.infer<typeof PlayerJoinSchema>;

export type GamePhase =
  | 'waiting'
  | 'playing'
  | 'counter_window'
  | 'defusing'
  | 'finished';

export interface CardInstance {
  instanceId: string;
  cardId: string;
}

export interface PendingPlay {
  playerId: string;
  cardInstances: CardInstance[];
  targetPlayerId?: string;
  cancelCount: number;
  lastCancelerId?: string;
  expiresAt: number;
}

export interface PendingDefuse {
  playerId: string;
  bombCard: CardInstance;
  expiresAt: number;
}

export interface ActiveTimeBomb {
  holderId: string;
  turnsRemaining: number;
}

export interface RoundEventInfo {
  id: string;
  title: string;
  description: string;
  round: number;
}

export interface GameEventLog {
  id: string;
  round?: number;
  type:
    | 'game_started'
    | 'card_played'
    | 'card_canceled'
    | 'card_drawn'
    | 'bomb_drawn'
    | 'bomb_defused'
    | 'player_eliminated'
    | 'deck_shuffled'
    | 'turn_changed'
    | 'round_event'
    | 'ghost_trap'
    | 'skill_used'
    | 'role_ability'
    | 'hot_potato_passed'
    | 'fake_bomb_drawn'
    | 'game_finished';
  actorId?: string;
  targetId?: string;
  cardId?: string;
  message: string;
  timestamp: number;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isAlive: boolean;
  isConnected: boolean;
  handCount: number;
  turnsRemaining: number;
  hasGhostTrapAvailable: boolean;
  characterId: CharacterId;
  skillCooldownRemaining: number;
  team: TeamId | null;
  hasHotPotato: boolean;
  revealedRole?: SecretRoleId;
}

export interface RevealedSecret {
  id: string;
  title: string;
  detail: string;
}

export interface ClientGameView {
  gameId: string;
  contentVersion: number;
  gameMode: GameMode;
  phase: GamePhase;
  round: number;
  currentPlayerId: string;
  turnsRemainingForCurrent: number;
  drawPileCount: number;
  discardPile: CardInstance[];
  players: PublicPlayerView[];
  myPlayerId: string;
  myHand: CardInstance[];
  myCharacterId: CharacterId;
  mySkillCooldownRemaining: number;
  mySecretRole: SecretRoleId | null;
  myRoleAbilityUsed: boolean;
  myTeam: TeamId | null;
  isSilenced: boolean;
  revealedSecret: RevealedSecret | null;
  peekCards: CardInstance[] | null;
  pendingPlay: {
    playerId: string;
    cardId: string;
    targetPlayerId?: string;
    cancelCount: number;
    isCanceled: boolean;
    expiresAt: number;
  } | null;
  pendingDefuse: {
    playerId: string;
    deckSize: number;
    expiresAt: number;
  } | null;
  activeTimeBomb: ActiveTimeBomb | null;
  lastRoundEvent: RoundEventInfo | null;
  winnerId: string | null;
  winnerTeam: TeamId | null;
  turnExpiresAt: number | null;
  logs: GameEventLog[];
}

export type PlayerAction =
  | { type: 'play_card'; playerId: string; instanceIds: string[]; targetPlayerId?: string }
  | { type: 'play_cancel'; playerId: string; instanceId: string }
  | { type: 'resolve_counter'; now?: number }
  | { type: 'draw_card'; playerId: string }
  | { type: 'insert_bomb'; playerId: string; position: number }
  | { type: 'ghost_shuffle'; playerId: string }
  | { type: 'use_character_skill'; playerId: string; targetPlayerId?: string }
  | { type: 'use_role_ability'; playerId: string; targetPlayerId?: string }
  | { type: 'pass_hot_potato'; playerId: string; targetPlayerId: string }
  | { type: 'tick_timeout'; now?: number };

export const AVATAR_OPTIONS = ['🐱', '🦊', '🐸', '🐼', '🐯', '🐙', '🦄', '🤖', '👻', '🐲'] as const;
export const QUICK_EMOJIS = ['😱', '💣', '😂', '🙏', '🔥', '👀'] as const;

export { DEFAULT_CONTENT_BUNDLE } from './defaultContent.js';
export * from './characters.js';
