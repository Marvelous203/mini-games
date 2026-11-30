import type { WebSocket } from 'ws';
import {
  AVATAR_OPTIONS,
  CHARACTERS,
  PlayerJoinSchema,
  QUICK_EMOJIS,
  RoomConfigSchema,
  type CharacterId,
  type ContentBundle,
  type GameEventLog,
  type PlayerAction,
  type RoomConfig,
  type TeamId,
} from '@cbg/schema';
import {
  applyAction,
  chooseBotAction,
  createGame,
  getClientGameView,
  type EngineState,
} from '@cbg/game-engine';
import type { ContentStore } from './contentStore.js';

export interface RoomMember {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isSpectator: boolean;
  isConnected: boolean;
  socket: WebSocket | null;
  lastEmojiAt: number;
  characterChoices: CharacterId[];
  selectedCharacterId: CharacterId;
  hasRerolled: boolean;
  team: TeamId;
}

function rollThreeCharacters(): CharacterId[] {
  const pool = [...CHARACTERS.map((c) => c.id)];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export interface Room {
  code: string;
  hostId: string;
  config: RoomConfig;
  bundleSnapshot: ContentBundle;
  members: RoomMember[];
  engine: EngineState | null;
  createdAt: number;
  lastBotStepAt: number;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sendJson(socket: WebSocket | null, payload: unknown): void {
  if (!socket || socket.readyState !== 1) return;
  socket.send(JSON.stringify(payload));
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToMember = new Map<WebSocket, { roomCode: string; memberId: string }>();
  private tickTimer: NodeJS.Timeout;

  constructor(private contentStore: ContentStore) {
    this.tickTimer = setInterval(() => this.tickAllRooms(), 400);
  }

  destroy(): void {
    clearInterval(this.tickTimer);
  }

  validateAndNormalizeConfig(rawConfig: unknown, bundle: ContentBundle): RoomConfig {
    const parsed = RoomConfigSchema.parse(rawConfig);
    const theme = bundle.themes.find((t) => t.id === parsed.themeId) ?? bundle.themes[0];
    const ruleSet = bundle.ruleSets.find((r) => r.id === parsed.ruleSetId) ?? bundle.ruleSets[0];
    const deck = bundle.decks.find((d) => d.id === parsed.deckId) ?? bundle.decks[0];

    const minP = ruleSet.roomLimits.minPlayers;
    const maxP = ruleSet.roomLimits.maxPlayers;
    const clampedMax = Math.min(maxP, Math.max(minP, parsed.maxPlayers));

    const turnSeconds = ruleSet.roomLimits.allowedTurnSeconds.includes(parsed.turnSeconds)
      ? parsed.turnSeconds
      : ruleSet.defaultTurnSeconds;
    const counterSeconds = ruleSet.roomLimits.allowedCounterSeconds.includes(parsed.counterSeconds)
      ? parsed.counterSeconds
      : ruleSet.defaultCounterSeconds;

    return {
      ...parsed,
      maxPlayers: clampedMax,
      themeId: theme.id,
      ruleSetId: ruleSet.id,
      deckId: deck.id,
      turnSeconds,
      counterSeconds,
      twists: {
        time_bomb: ruleSet.allowedTwists.includes('time_bomb') && parsed.twists.time_bomb,
        round_event: ruleSet.allowedTwists.includes('round_event') && parsed.twists.round_event,
        ghost_trap: ruleSet.allowedTwists.includes('ghost_trap') && parsed.twists.ghost_trap,
        secret_roles: ruleSet.allowedTwists.includes('secret_roles') && parsed.twists.secret_roles,
        diverse_bombs: ruleSet.allowedTwists.includes('diverse_bombs') && parsed.twists.diverse_bombs,
      },
    };
  }

  createRoom(rawConfig: unknown): { code: string; config: RoomConfig } {
    const bundle = structuredClone(this.contentStore.getPublished());
    const config = this.validateAndNormalizeConfig(rawConfig, bundle);

    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const room: Room = {
      code,
      hostId: '',
      config,
      bundleSnapshot: bundle,
      members: [],
      engine: null,
      createdAt: Date.now(),
      lastBotStepAt: 0,
    };
    this.rooms.set(code, room);
    return { code, config };
  }

  getRoomSummary(code: string) {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return null;
    const players = room.members.filter((m) => !m.isSpectator);
    return {
      code: room.code,
      config: room.config,
      playerCount: players.length,
      maxPlayers: room.config.maxPlayers,
      inGame: room.engine !== null && room.engine.phase !== 'finished',
    };
  }

  handleMessage(socket: WebSocket, raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      sendJson(socket, { type: 'error', message: 'Invalid JSON payload' });
      return;
    }

    const type = String(msg.type ?? '');
    switch (type) {
      case 'join_room':
        this.handleJoin(socket, msg);
        break;
      case 'update_config':
        this.handleUpdateConfig(socket, msg.config);
        break;
      case 'kick_player':
        this.handleKick(socket, String(msg.targetId ?? ''));
        break;
      case 'start_game':
        this.handleStartGame(socket);
        break;
      case 'play_again':
        this.handlePlayAgain(socket);
        break;
      case 'game_action':
        this.handleGameAction(socket, msg.action as Record<string, unknown>);
        break;
      case 'send_emoji':
        this.handleEmoji(socket, String(msg.emoji ?? ''));
        break;
      case 'select_character':
        this.handleSelectCharacter(socket, String(msg.characterId ?? '') as CharacterId);
        break;
      case 'reroll_characters':
        this.handleRerollCharacters(socket);
        break;
      case 'switch_team':
        this.handleSwitchTeam(socket);
        break;
      default:
        sendJson(socket, { type: 'error', message: `Unknown message type: ${type}` });
    }
  }

  handleDisconnect(socket: WebSocket): void {
    const ref = this.socketToMember.get(socket);
    if (!ref) return;
    this.socketToMember.delete(socket);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const member = room.members.find((m) => m.id === ref.memberId);
    if (!member) return;

    member.isConnected = false;
    member.socket = null;

    if (!room.engine) {
      room.members = room.members.filter((m) => m.id !== ref.memberId);
      if (room.hostId === ref.memberId) {
        const nextHost = room.members.find((m) => !m.isSpectator && !m.isBot);
        room.hostId = nextHost?.id ?? '';
      }
      if (room.members.filter((m) => !m.isBot).length === 0) {
        this.rooms.delete(room.code);
        return;
      }
    } else {
      const pIdx = room.engine.players.findIndex((p) => p.id === ref.memberId);
      if (pIdx !== -1) {
        const updated = [...room.engine.players];
        updated[pIdx] = { ...updated[pIdx], isConnected: false };
        room.engine = { ...room.engine, players: updated };
      }
    }

    this.broadcastRoomState(room);
  }

  private handleJoin(socket: WebSocket, msg: Record<string, unknown>): void {
    const code = String(msg.roomCode ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      sendJson(socket, { type: 'error', message: 'Không tìm thấy phòng với mã này.' });
      return;
    }

    const parsed = PlayerJoinSchema.safeParse({
      name: msg.name,
      avatar: msg.avatar,
      asSpectator: Boolean(msg.asSpectator),
    });
    if (!parsed.success) {
      sendJson(socket, { type: 'error', message: 'Tên người chơi không hợp lệ (1-20 ký tự).' });
      return;
    }

    const requestedId = typeof msg.playerId === 'string' ? msg.playerId : '';
    let member = requestedId ? room.members.find((m) => m.id === requestedId) : undefined;

    if (member) {
      member.socket = socket;
      member.isConnected = true;
      member.name = parsed.data.name;
      member.avatar = parsed.data.avatar;
    } else {
      const activePlayers = room.members.filter((m) => !m.isSpectator);
      let asSpectator = parsed.data.asSpectator;
      if (room.engine || activePlayers.length >= room.config.maxPlayers) {
        if (!room.config.allowSpectators) {
          sendJson(socket, { type: 'error', message: 'Phòng đã đầy hoặc đang chơi.' });
          return;
        }
        asSpectator = true;
      }

      const id = `p-${Math.random().toString(36).slice(2, 10)}`;
      const choices = rollThreeCharacters();
      member = {
        id,
        name: parsed.data.name,
        avatar: parsed.data.avatar,
        isBot: false,
        isSpectator: asSpectator,
        isConnected: true,
        socket,
        lastEmojiAt: 0,
        characterChoices: choices,
        selectedCharacterId: choices[0],
        hasRerolled: false,
        team: activePlayers.length % 2 === 0 ? 'red' : 'blue',
      };
      room.members.push(member);
      if (!room.hostId && !asSpectator) {
        room.hostId = id;
      }
    }

    this.socketToMember.set(socket, { roomCode: room.code, memberId: member.id });
    sendJson(socket, {
      type: 'joined',
      roomCode: room.code,
      memberId: member.id,
      bundle: room.bundleSnapshot,
    });
    this.broadcastRoomState(room);
  }

  private handleUpdateConfig(socket: WebSocket, rawConfig: unknown): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.engine || ctx.room.hostId !== ctx.member.id) return;
    try {
      ctx.room.config = this.validateAndNormalizeConfig(rawConfig, ctx.room.bundleSnapshot);
      this.broadcastRoomState(ctx.room);
    } catch {
      sendJson(socket, { type: 'error', message: 'Cấu hình phòng không hợp lệ.' });
    }
  }

  private handleKick(socket: WebSocket, targetId: string): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.engine || ctx.room.hostId !== ctx.member.id) return;
    if (targetId === ctx.member.id) return;

    const target = ctx.room.members.find((m) => m.id === targetId);
    if (!target) return;
    if (target.socket) {
      sendJson(target.socket, { type: 'kicked', message: 'Bạn đã bị chủ phòng mời ra.' });
      this.socketToMember.delete(target.socket);
      target.socket.close();
    }
    ctx.room.members = ctx.room.members.filter((m) => m.id !== targetId);
    this.broadcastRoomState(ctx.room);
  }

  private handleStartGame(socket: WebSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.hostId !== ctx.member.id) return;
    if (ctx.room.engine && ctx.room.engine.phase !== 'finished') return;

    // Remove previous bots
    ctx.room.members = ctx.room.members.filter((m) => !m.isBot);
    const humanPlayers = ctx.room.members.filter((m) => !m.isSpectator);

    if (humanPlayers.length < 2 && !ctx.room.config.fillWithBots) {
      sendJson(socket, { type: 'error', message: 'Cần ít nhất 2 người chơi để bắt đầu.' });
      return;
    }

    const playersForGame = humanPlayers.map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      isBot: false,
      characterId: m.selectedCharacterId,
      team: m.team,
    }));

    if (ctx.room.config.fillWithBots) {
      const needed = Math.max(2, ctx.room.config.maxPlayers) - playersForGame.length;
      for (let i = 0; i < needed; i++) {
        const botId = `bot-${i + 1}-${Math.random().toString(36).slice(2, 6)}`;
        const botAvatar = AVATAR_OPTIONS[(i + 7) % AVATAR_OPTIONS.length];
        const botChoices = rollThreeCharacters();
        const botTeam: TeamId = playersForGame.length % 2 === 0 ? 'red' : 'blue';
        const botMember: RoomMember = {
          id: botId,
          name: `Bot ${i + 1}`,
          avatar: botAvatar,
          isBot: true,
          isSpectator: false,
          isConnected: true,
          socket: null,
          lastEmojiAt: 0,
          characterChoices: botChoices,
          selectedCharacterId: botChoices[0],
          hasRerolled: false,
          team: botTeam,
        };
        ctx.room.members.push(botMember);
        playersForGame.push({
          id: botId,
          name: botMember.name,
          avatar: botMember.avatar,
          isBot: true,
          characterId: botMember.selectedCharacterId,
          team: botMember.team,
        });
      }
    }

    ctx.room.engine = createGame({
      gameId: `${ctx.room.code}-${Date.now()}`,
      bundle: ctx.room.bundleSnapshot,
      config: ctx.room.config,
      players: playersForGame,
      now: Date.now(),
    });
    ctx.room.lastBotStepAt = Date.now();
    this.broadcastRoomState(ctx.room);
  }

  private handlePlayAgain(socket: WebSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.hostId !== ctx.member.id) return;
    ctx.room.members = ctx.room.members.filter((m) => !m.isBot);
    ctx.room.engine = null;
    this.broadcastRoomState(ctx.room);
  }

  private handleGameAction(socket: WebSocket, rawAction: Record<string, unknown>): void {
    const ctx = this.getContext(socket);
    if (!ctx || !ctx.room.engine || ctx.member.isSpectator) return;

    const actionType = String(rawAction?.type ?? '');
    let action: PlayerAction | null = null;

    if (actionType === 'play_card' && Array.isArray(rawAction.instanceIds)) {
      action = {
        type: 'play_card',
        playerId: ctx.member.id,
        instanceIds: rawAction.instanceIds.map(String),
        targetPlayerId: rawAction.targetPlayerId ? String(rawAction.targetPlayerId) : undefined,
      };
    } else if (actionType === 'play_cancel' && typeof rawAction.instanceId === 'string') {
      action = {
        type: 'play_cancel',
        playerId: ctx.member.id,
        instanceId: rawAction.instanceId,
      };
    } else if (actionType === 'draw_card') {
      action = { type: 'draw_card', playerId: ctx.member.id };
    } else if (actionType === 'insert_bomb' && typeof rawAction.position === 'number') {
      action = { type: 'insert_bomb', playerId: ctx.member.id, position: rawAction.position };
    } else if (actionType === 'ghost_shuffle') {
      action = { type: 'ghost_shuffle', playerId: ctx.member.id };
    } else if (actionType === 'use_character_skill') {
      action = {
        type: 'use_character_skill',
        playerId: ctx.member.id,
        targetPlayerId: rawAction.targetPlayerId ? String(rawAction.targetPlayerId) : undefined,
      };
    } else if (actionType === 'use_role_ability') {
      action = {
        type: 'use_role_ability',
        playerId: ctx.member.id,
        targetPlayerId: rawAction.targetPlayerId ? String(rawAction.targetPlayerId) : undefined,
      };
    } else if (actionType === 'pass_hot_potato' && typeof rawAction.targetPlayerId === 'string') {
      action = {
        type: 'pass_hot_potato',
        playerId: ctx.member.id,
        targetPlayerId: rawAction.targetPlayerId,
      };
    }

    if (!action) return;

    const res = applyAction(ctx.room.engine, action, Date.now());
    if (res.state !== ctx.room.engine) {
      ctx.room.engine = res.state;
      ctx.room.lastBotStepAt = Date.now();
      this.broadcastRoomState(ctx.room, res.events);
    }
  }

  private handleEmoji(socket: WebSocket, emoji: string): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    if (!(QUICK_EMOJIS as readonly string[]).includes(emoji)) return;
    const now = Date.now();
    if (now - ctx.member.lastEmojiAt < 800) return;
    ctx.member.lastEmojiAt = now;

    for (const m of ctx.room.members) {
      sendJson(m.socket, {
        type: 'emoji',
        playerId: ctx.member.id,
        name: ctx.member.name,
        emoji,
      });
    }
  }

  private handleSelectCharacter(socket: WebSocket, characterId: CharacterId): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.engine) return;
    if (!ctx.member.characterChoices.includes(characterId)) return;
    ctx.member.selectedCharacterId = characterId;
    this.broadcastRoomState(ctx.room);
  }

  private handleRerollCharacters(socket: WebSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.engine || ctx.member.hasRerolled) return;
    const choices = rollThreeCharacters();
    ctx.member.characterChoices = choices;
    ctx.member.selectedCharacterId = choices[0];
    ctx.member.hasRerolled = true;
    this.broadcastRoomState(ctx.room);
  }

  private handleSwitchTeam(socket: WebSocket): void {
    const ctx = this.getContext(socket);
    if (!ctx || ctx.room.engine) return;
    ctx.member.team = ctx.member.team === 'red' ? 'blue' : 'red';
    this.broadcastRoomState(ctx.room);
  }

  private getContext(socket: WebSocket): { room: Room; member: RoomMember } | null {
    const ref = this.socketToMember.get(socket);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return null;
    const member = room.members.find((m) => m.id === ref.memberId);
    if (!member) return null;
    return { room, member };
  }

  private broadcastRoomState(room: Room, recentEvents: GameEventLog[] = []): void {
    const lobbyPlayers = room.members
      .filter((m) => !m.isSpectator)
      .map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        isBot: m.isBot,
        isConnected: m.isConnected,
        isHost: m.id === room.hostId,
        selectedCharacterId: m.selectedCharacterId,
        team: m.team,
      }));
    const spectatorsCount = room.members.filter((m) => m.isSpectator).length;

    for (const member of room.members) {
      if (!member.socket) continue;
      sendJson(member.socket, {
        type: 'room_state',
        roomCode: room.code,
        hostId: room.hostId,
        config: room.config,
        lobbyPlayers,
        myCharacterChoices: member.characterChoices,
        mySelectedCharacterId: member.selectedCharacterId,
        myHasRerolled: member.hasRerolled,
        spectatorsCount,
        recentEvents,
        game: room.engine ? getClientGameView(room.engine, member.id) : null,
      });
    }
  }

  private tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (!room.engine || room.engine.phase === 'finished') continue;

      let changed = false;
      const emittedEvents: GameEventLog[] = [];
      const timeoutRes = applyAction(room.engine, { type: 'tick_timeout', now }, now);
      if (timeoutRes.state !== room.engine) {
        room.engine = timeoutRes.state;
        emittedEvents.push(...timeoutRes.events);
        changed = true;
      }

      if (room.engine.phase !== 'finished' && now - room.lastBotStepAt >= 1000) {
        let botActorId: string | null = null;
        if (room.engine.phase === 'defusing' && room.engine.pendingDefuse) {
          const p = room.engine.players.find((x) => x.id === room.engine!.pendingDefuse!.playerId);
          if (p?.isBot) botActorId = p.id;
        } else if (room.engine.phase === 'counter_window') {
          const botCandidate = room.engine.players.find(
            (p) =>
              p.isBot &&
              p.isAlive &&
              p.id !== (room.engine!.pendingPlay?.lastCancelerId ?? room.engine!.pendingPlay?.playerId)
          );
          if (botCandidate && Math.random() < 0.35) {
            botActorId = botCandidate.id;
          }
        } else if (room.engine.phase === 'playing') {
          const cur = room.engine.players[room.engine.currentPlayerIndex];
          if (cur?.isBot) botActorId = cur.id;
        }

        if (botActorId) {
          const action = chooseBotAction(room.engine, botActorId);
          if (action) {
            const botRes = applyAction(room.engine, action, now);
            if (botRes.state !== room.engine) {
              room.engine = botRes.state;
              room.lastBotStepAt = now;
              emittedEvents.push(...botRes.events);
              changed = true;
            }
          }
        }
      }

      if (changed) {
        this.broadcastRoomState(room, emittedEvents);
      }
    }
  }
}
