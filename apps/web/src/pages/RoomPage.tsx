import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CHARACTERS,
  QUICK_EMOJIS,
  SECRET_ROLES,
  type CardDefinition,
  type CharacterId,
  type ClientGameView,
  type ContentBundle,
  type GameEventLog,
  type RoomConfig,
  type TeamId,
  type Theme,
} from '@cbg/schema';
import {
  Copy,
  Check,
  Crown,
  LogOut,
  Play,
  ShieldAlert,
  Volume2,
  VolumeX,
  Vibrate,
  UserX,
  Ghost,
} from 'lucide-react';
import { CardView } from '../components/CardView';
import { PlayerSeat } from '../components/PlayerSeat';
import { DrawPile } from '../components/DrawPile';
import { TableEffectsOverlay } from '../components/TableEffectsOverlay';
import { GameLogPanel } from '../components/GameLogPanel';
import { useEventQueue } from '../hooks/useEventQueue';
import { resolveCardPresentation } from '../utils/theme';
import { sound } from '../utils/sound';
import { haptics } from '../utils/haptics';

interface LobbyPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  isConnected: boolean;
  isHost: boolean;
  selectedCharacterId?: CharacterId;
  team?: TeamId;
}

interface RoomStateMsg {
  type: 'room_state';
  roomCode: string;
  hostId: string;
  config: RoomConfig;
  lobbyPlayers: LobbyPlayer[];
  myCharacterChoices?: CharacterId[];
  mySelectedCharacterId?: CharacterId;
  myHasRerolled?: boolean;
  spectatorsCount: number;
  recentEvents?: GameEventLog[];
  game: ClientGameView | null;
}

interface RoomPageProps {
  roomCode: string;
  playerName: string;
  playerAvatar: string;
  initialBundle: ContentBundle;
  onLeave: () => void;
}

interface HandCardProps {
  instanceId: string;
  def: CardDefinition;
  theme?: Theme;
  isSelected: boolean;
  canPlay: boolean;
  fanAngle: number;
  fanLift: number;
  reducedMotion: boolean;
  onToggle: (instanceId: string, cardId: string) => void;
  onDragStartCard: () => void;
  onDragEndCard: (instanceId: string, def: CardDefinition, offsetY: number) => void;
}

const HandCard = memo(function HandCard({
  instanceId,
  def,
  theme,
  isSelected,
  canPlay,
  fanAngle,
  fanLift,
  reducedMotion,
  onToggle,
  onDragStartCard,
  onDragEndCard,
}: HandCardProps) {
  return (
    <motion.div
      drag={canPlay ? 'y' : false}
      dragSnapToOrigin
      dragElastic={0.28}
      dragConstraints={{ top: -180, bottom: 20 }}
      whileDrag={{ scale: 1.08, zIndex: 40, rotate: 0 }}
      onDragStart={canPlay ? onDragStartCard : undefined}
      onDragEnd={
        canPlay
          ? (_e, info) => onDragEndCard(instanceId, def, info.offset.y)
          : undefined
      }
      style={{
        transform: `translateY(${isSelected ? -10 : fanLift}px) rotate(${isSelected ? 0 : fanAngle}deg)`,
      }}
      className="shrink-0 transition-transform duration-150"
    >
      <CardView
        card={def}
        theme={theme}
        selected={isSelected}
        disabled={!canPlay}
        onClick={() => onToggle(instanceId, def.id)}
      />
    </motion.div>
  );
});

export function RoomPage({
  roomCode,
  playerName,
  playerAvatar,
  initialBundle,
  onLeave,
}: RoomPageProps) {
  const reducedMotion = useReducedMotion();
  const wsRef = useRef<WebSocket | null>(null);
  const drawPileRef = useRef<HTMLButtonElement | null>(null);
  const discardRef = useRef<HTMLDivElement | null>(null);
  const handRef = useRef<HTMLDivElement | null>(null);
  const seatRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [memberId, setMemberId] = useState<string>(() => {
    return sessionStorage.getItem(`cbg_member_${roomCode}`) ?? '';
  });
  const [bundle, setBundle] = useState<ContentBundle>(initialBundle);
  const [roomState, setRoomState] = useState<RoomStateMsg | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggingCard, setDraggingCard] = useState(false);
  const [pendingDragIds, setPendingDragIds] = useState<string[] | null>(null);
  const [targetMode, setTargetMode] = useState<'card' | 'skill' | 'role' | 'hot_potato' | null>(null);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [defusePos, setDefusePos] = useState(0);
  const [defuseSliding, setDefuseSliding] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [emojisByPlayer, setEmojisByPlayer] = useState<Record<string, { emoji: string; ts: number }>>({});
  const [peekDismissedKey, setPeekDismissedKey] = useState<string>('');

  const { activeEvent, enqueue, skipCurrent } = useEventQueue();

  const prevPhaseRef = useRef<string | null>(null);
  const prevTurnPlayerRef = useRef<string | null>(null);
  const lastCountdownSecRef = useRef<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 150);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join_room',
          roomCode,
          playerId: sessionStorage.getItem(`cbg_member_${roomCode}`) || undefined,
          name: playerName || 'Người chơi',
          avatar: playerAvatar || '🐱',
        })
      );
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string);
      if (msg.type === 'joined') {
        setMemberId(msg.memberId);
        sessionStorage.setItem(`cbg_member_${roomCode}`, msg.memberId);
        if (msg.bundle) setBundle(msg.bundle);
        setError(null);
      } else if (msg.type === 'room_state') {
        const nextState = msg as RoomStateMsg;
        setRoomState(nextState);
        if (nextState.recentEvents && nextState.recentEvents.length > 0) {
          enqueue(nextState.recentEvents);
        } else if (nextState.game?.logs && nextState.game.logs.length > 0) {
          enqueue(nextState.game.logs.slice(-3));
        }
      } else if (msg.type === 'emoji') {
        setEmojisByPlayer((prev) => ({
          ...prev,
          [msg.playerId]: { emoji: msg.emoji, ts: Date.now() },
        }));
      } else if (msg.type === 'kicked') {
        alert(msg.message ?? 'Bạn đã bị mời khỏi phòng.');
        onLeave();
      } else if (msg.type === 'error') {
        setError(msg.message ?? 'Có lỗi xảy ra.');
      }
    };

    return () => {
      ws.close();
    };
  }, [roomCode, playerName, playerAvatar, onLeave, enqueue]);

  const game = roomState?.game ?? null;
  const theme = useMemo(() => {
    return bundle.themes.find((t) => t.id === roomState?.config.themeId) ?? bundle.themes[0];
  }, [bundle.themes, roomState?.config.themeId]);

  const cardsById = useMemo(() => {
    return Object.fromEntries(bundle.cards.map((c) => [c.id, c]));
  }, [bundle.cards]);

  // Sound & Haptic triggers driven by authoritative server state/events
  useEffect(() => {
    if (!game) return;
    if (prevPhaseRef.current !== game.phase) {
      if (game.phase === 'defusing') {
        sound.play('bomb');
        haptics.trigger('bomb');
      }
      if (game.phase === 'finished') {
        if (game.winnerId === memberId) {
          sound.play('win');
        } else {
          sound.play('lose');
        }
      }
      if (game.phase === 'counter_window') {
        sound.play('play');
      }
      prevPhaseRef.current = game.phase;
    }

    if (prevTurnPlayerRef.current !== game.currentPlayerId) {
      if (game.currentPlayerId === memberId && game.phase === 'playing') {
        sound.play('turn');
        haptics.trigger('turn');
      }
      prevTurnPlayerRef.current = game.currentPlayerId;
      setSelectedIds([]);
      setShowTargetModal(false);
    }
  }, [game, memberId]);

  useEffect(() => {
    if (!activeEvent) return;
    if (activeEvent.type === 'card_drawn') sound.play('draw');
    if (activeEvent.type === 'card_canceled') {
      sound.play('cancel');
      haptics.trigger('cancel');
    }
    if (activeEvent.type === 'bomb_defused') {
      sound.play('defuse');
      haptics.trigger('defuse');
    }
    if (activeEvent.type === 'player_eliminated') {
      sound.play(activeEvent.actorId === memberId ? 'lose' : 'bomb');
      haptics.trigger(activeEvent.actorId === memberId ? 'eliminated' : 'bomb');
    }
  }, [activeEvent, memberId]);

  // 3-second countdown tick sound
  const turnRemainingSec = game?.turnExpiresAt
    ? Math.max(0, Math.ceil((game.turnExpiresAt - nowMs) / 1000))
    : null;

  useEffect(() => {
    if (!game || game.phase !== 'playing' || turnRemainingSec === null) return;
    if (turnRemainingSec > 0 && turnRemainingSec <= 3 && lastCountdownSecRef.current !== turnRemainingSec) {
      lastCountdownSecRef.current = turnRemainingSec;
      sound.play('countdown');
    }
    if (turnRemainingSec > 3) {
      lastCountdownSecRef.current = null;
    }
  }, [game, turnRemainingSec]);

  const getRectForTarget = useCallback((target: 'draw' | 'discard' | 'hand' | string) => {
    let el: HTMLElement | null = null;
    if (target === 'draw') el = drawPileRef.current;
    else if (target === 'discard') el = discardRef.current;
    else if (target === 'hand') el = handRef.current;
    else el = seatRefs.current[target] ?? null;

    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, []);

  const handleCardToggle = useCallback(
    (instanceId: string, cardId: string) => {
      if (!game || game.phase !== 'playing' || game.currentPlayerId !== memberId) return;
      const def = cardsById[cardId];
      if (!def || !def.playableInTurn) return;

      if (def.type === 'combo') {
        setSelectedIds((prev) => {
          if (prev.includes(instanceId)) return prev.filter((id) => id !== instanceId);
          const sameTypePrev = prev.filter((id) => {
            const inst = game.myHand.find((h) => h.instanceId === id);
            return inst?.cardId === cardId;
          });
          return [...sameTypePrev, instanceId].slice(0, 2);
        });
      } else {
        setSelectedIds((prev) => (prev.includes(instanceId) ? [] : [instanceId]));
      }
    },
    [game, memberId, cardsById]
  );

  const handleDragStartCard = useCallback(() => {
    setDraggingCard(true);
  }, []);

  const handleDragEndCard = useCallback(
    (instanceId: string, def: CardDefinition, offsetY: number) => {
      setDraggingCard(false);
      if (offsetY > -70 || !game || game.phase !== 'playing' || game.currentPlayerId !== memberId) {
        return;
      }

      let playIds: string[] = [instanceId];
      if (def.type === 'combo') {
        const pair = game.myHand.find(
          (c) => c.cardId === def.id && c.instanceId !== instanceId
        );
        if (!pair) return;
        playIds = [instanceId, pair.instanceId];
      }

      if (def.requiresTarget) {
        setPendingDragIds(playIds);
        setSelectedIds(playIds);
        setShowTargetModal(true);
        return;
      }

      sound.play('play');
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'game_action',
            action: {
              type: 'play_card',
              instanceIds: playIds,
            },
          })
        );
      }
      setSelectedIds([]);
      setPendingDragIds(null);
    },
    [game, memberId]
  );

  function send(payload: unknown) {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }

  function copyInviteLink() {
    const url = `${window.location.origin}/?room=${roomCode}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function toggleMute() {
    sound.muted = !muted;
    setMuted(!muted);
  }

  function toggleVibrate() {
    haptics.enabled = !vibrateEnabled;
    setVibrateEnabled(!vibrateEnabled);
  }

  if (error && !roomState) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="text-5xl">💥</div>
        <h2 className="font-display text-xl font-bold">{error}</h2>
        <button
          type="button"
          onClick={onLeave}
          className="rounded-xl bg-rose-600 px-5 py-3 font-bold text-sm min-h-[44px]"
        >
          Quay lại Sảnh
        </button>
      </div>
    );
  }

  if (!roomState) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center">
        Đang kết nối vào phòng {roomCode}...
      </div>
    );
  }

  const isHost = roomState.hostId === memberId;

  // WAITING ROOM
  if (!game) {
    return (
      <div
        className="min-h-screen text-slate-100 p-4 sm:p-6 flex flex-col items-center justify-center"
        style={{ backgroundColor: theme?.palette.background ?? '#090d16' }}
      >
        <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-slate-900/90 backdrop-blur p-6 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Phòng chờ CÁI ĐÙNGG!
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-3xl font-extrabold tracking-widest text-white">
                  {roomState.roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 transition min-h-[40px]"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Đã chép link!' : 'Chép link mời'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onLeave}
              className="rounded-xl border border-white/15 bg-white/5 p-2.5 text-slate-300 hover:bg-white/10 min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Rời phòng"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-black/25 p-4 text-xs text-slate-300 flex flex-wrap gap-3">
            <span>🎨 Chủ đề: <b>{theme?.name}</b></span>
            <span>🎮 Chế độ: <b>{roomState.config.gameMode === 'team' ? '2 Đội (Đỏ vs Xanh)' : 'Tự do'}</b></span>
            <span>👥 Tối đa: <b>{roomState.config.maxPlayers} người</b></span>
            <span>⏱️ Lượt: <b>{roomState.config.turnSeconds === 0 ? '∞' : `${roomState.config.turnSeconds}s`}</b></span>
            <span>🛑 Phản đòn: <b>{roomState.config.counterSeconds === 0 ? 'Tắt' : `${roomState.config.counterSeconds}s`}</b></span>
            {roomState.config.twists.secret_roles && <span>🎭 Vai bí mật</span>}
            {roomState.config.twists.diverse_bombs && <span>🥔 Bom đa dạng</span>}
            {roomState.config.fillWithBots && <span>🤖 Tự lấp Bot</span>}
          </div>

          {/* Character Selection (3 choices + 1 reroll) */}
          {roomState.myCharacterChoices && roomState.myCharacterChoices.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Chọn nhân vật của bạn (Kỹ năng mỗi 2 lượt)
                </div>
                <button
                  type="button"
                  disabled={roomState.myHasRerolled}
                  onClick={() => send({ type: 'reroll_characters' })}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-amber-200 transition"
                >
                  🎲 {roomState.myHasRerolled ? 'Đã hết lượt Roll' : 'Roll lại (1 lần)'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {roomState.myCharacterChoices.map((cid) => {
                  const charDef = CHARACTERS.find((c) => c.id === cid);
                  if (!charDef) return null;
                  const isPicked = roomState.mySelectedCharacterId === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => send({ type: 'select_character', characterId: cid })}
                      className={[
                        'rounded-2xl border p-3 text-left transition flex flex-col gap-1',
                        isPicked
                          ? 'border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/40'
                          : 'border-white/10 bg-white/5 hover:bg-white/10',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{charDef.avatar}</span>
                        <div>
                          <div className="font-bold text-xs text-white">{charDef.name}</div>
                          <div className="text-[10px] text-amber-300">{charDef.skillName}</div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-snug">
                        {charDef.skillDescription}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Người chơi trong phòng ({roomState.lobbyPlayers.length}/{roomState.config.maxPlayers})
              </div>
              {roomState.config.gameMode === 'team' && (
                <button
                  type="button"
                  onClick={() => send({ type: 'switch_team' })}
                  className="rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-bold text-white"
                >
                  🔄 Đổi đội
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {roomState.lobbyPlayers.map((p) => {
                const pChar = CHARACTERS.find((c) => c.id === p.selectedCharacterId);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{p.avatar}</span>
                      <div>
                        <div className="font-bold text-sm text-white flex items-center gap-1.5">
                          {roomState.config.gameMode === 'team' && p.team && (
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${p.team === 'red' ? 'bg-rose-500' : 'bg-sky-500'}`}
                            />
                          )}
                          {p.name}
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                          {p.id === memberId && (
                            <span className="text-[10px] rounded bg-white/15 px-1.5 py-0.5">Bạn</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <span>{p.isConnected ? 'Sẵn sàng' : 'Mất kết nối'}</span>
                          {pChar && <span>• {pChar.avatar} {pChar.name}</span>}
                        </div>
                      </div>
                    </div>

                  {isHost && p.id !== memberId && (
                    <button
                      type="button"
                      onClick={() => send({ type: 'kick_player', targetId: p.id })}
                      className="p-2 text-slate-400 hover:text-rose-400"
                      title="Mời ra"
                    >
                      <UserX className="w-4 h-4" />
                    </button>
                  )}
                </div>
                );
              })}
            </div>
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={() => send({ type: 'start_game' })}
              className="w-full rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 py-3.5 font-display font-bold text-base text-white shadow-lg flex items-center justify-center gap-2 min-h-[48px]"
            >
              <Play className="w-5 h-5 fill-current" /> Bắt đầu ván CÁI ĐÙNGG!
            </button>
          ) : (
            <div className="text-center text-sm text-slate-400 py-2">
              Đang chờ chủ phòng bắt đầu ván...
            </div>
          )}
        </div>
      </div>
    );
  }

  // ACTIVE GAME TABLE
  const myPlayer = game.players.find((p) => p.id === memberId);
  const isMyTurn = game.phase === 'playing' && game.currentPlayerId === memberId;

  // Arrange opponents in clockwise order starting after me
  const myIdx = game.players.findIndex((p) => p.id === memberId);
  const orderedOpponents =
    myIdx === -1
      ? game.players
      : [...game.players.slice(myIdx + 1), ...game.players.slice(0, myIdx)];

  const topDiscard = game.discardPile[game.discardPile.length - 1];
  const topDiscardDef = topDiscard ? cardsById[topDiscard.cardId] : null;

  const totalTurnSec = roomState.config.turnSeconds;
  const turnProgress =
    game.turnExpiresAt && totalTurnSec > 0
      ? Math.max(0, Math.min(1, (game.turnExpiresAt - nowMs) / (totalTurnSec * 1000)))
      : null;

  const counterRemainingMs = game.pendingPlay ? Math.max(0, game.pendingPlay.expiresAt - nowMs) : 0;
  const counterRemainingSec = game.pendingPlay ? (counterRemainingMs / 1000).toFixed(1) : null;
  const counterProgress =
    game.pendingPlay && roomState.config.counterSeconds > 0
      ? Math.max(0, Math.min(1, counterRemainingMs / (roomState.config.counterSeconds * 1000)))
      : 0;

  const myCancelCard = game.myHand.find((c) => cardsById[c.cardId]?.playableInCounter);
  const canCancelNow =
    game.phase === 'counter_window' &&
    Boolean(myCancelCard) &&
    myPlayer?.isAlive &&
    game.pendingPlay?.playerId !== memberId;

  const peekKey = game.peekCards?.map((c) => c.instanceId).join(',') ?? '';
  const showPeekModal = Boolean(game.peekCards && game.peekCards.length > 0 && peekDismissedKey !== peekKey);

  const isScreenShaking =
    !reducedMotion &&
    (activeEvent?.type === 'bomb_drawn' || activeEvent?.type === 'player_eliminated');

  const selectedFirstInst = game.myHand.find((c) => c.instanceId === selectedIds[0]);
  const selectedFirstDef = selectedFirstInst ? cardsById[selectedFirstInst.cardId] : null;
  const canPlaySelected =
    isMyTurn &&
    selectedFirstDef &&
    (selectedFirstDef.type === 'combo' ? selectedIds.length === 2 : selectedIds.length === 1);

  function submitSelectedPlay(targetPlayerId?: string) {
    const idsToPlay = pendingDragIds ?? selectedIds;
    const firstInst = game?.myHand.find((c) => c.instanceId === idsToPlay[0]);
    const firstDef = firstInst ? cardsById[firstInst.cardId] : null;
    if (!isMyTurn || !firstDef) return;
    if (firstDef.type === 'combo' ? idsToPlay.length !== 2 : idsToPlay.length !== 1) return;

    if (firstDef.requiresTarget && !targetPlayerId) {
      setTargetMode('card');
      setShowTargetModal(true);
      return;
    }
    sound.play('play');
    send({
      type: 'game_action',
      action: {
        type: 'play_card',
        instanceIds: idsToPlay,
        targetPlayerId,
      },
    });
    setSelectedIds([]);
    setPendingDragIds(null);
    setTargetMode(null);
    setShowTargetModal(false);
  }

  function handleTargetSelected(targetPlayerId: string) {
    if (targetMode === 'skill') {
      sound.play('play');
      send({ type: 'game_action', action: { type: 'use_character_skill', targetPlayerId } });
    } else if (targetMode === 'role') {
      sound.play('play');
      send({ type: 'game_action', action: { type: 'use_role_ability', targetPlayerId } });
    } else if (targetMode === 'hot_potato') {
      sound.play('play');
      send({ type: 'game_action', action: { type: 'pass_hot_potato', targetPlayerId } });
    } else {
      submitSelectedPlay(targetPlayerId);
      return;
    }
    setTargetMode(null);
    setShowTargetModal(false);
  }

  function handleDraw() {
    if (!isMyTurn) return;
    send({ type: 'game_action', action: { type: 'draw_card' } });
  }

  return (
    <motion.div
      animate={isScreenShaking ? { x: [-5, 5, -4, 4, -2, 2, 0], y: [-3, 3, -2, 2, 0] } : { x: 0, y: 0 }}
      transition={{ duration: 0.4 }}
      className="min-h-screen flex flex-col justify-between text-slate-100 select-none overflow-hidden"
      style={{ backgroundColor: theme?.palette.background ?? '#090d16' }}
    >
      <TableEffectsOverlay
        activeEvent={activeEvent}
        myPlayerId={memberId}
        getRectForTarget={getRectForTarget}
        onSkip={skipCurrent}
      />

      {/* Top Bar */}
      <header className="px-3 sm:px-5 h-14 border-b border-white/10 bg-black/35 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-2.5">
          <span className="font-display font-extrabold text-base text-white">CÁI ĐÙNGG!</span>
          <span className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-xs text-amber-300">
            {roomState.roomCode}
          </span>
          <span className="text-xs text-slate-400">Vòng {game.round}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            className={[
              'px-2.5 py-2 rounded-xl flex items-center gap-1 text-xs font-semibold min-h-[40px]',
              muted ? 'bg-rose-500/20 text-rose-200' : 'bg-white/10 hover:bg-white/20 text-slate-200',
            ].join(' ')}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{muted ? 'Tắt âm' : 'Âm thanh'}</span>
          </button>

          <button
            type="button"
            onClick={toggleVibrate}
            className={[
              'px-2.5 py-2 rounded-xl flex items-center gap-1 text-xs font-semibold min-h-[40px]',
              !vibrateEnabled
                ? 'bg-rose-500/20 text-rose-200'
                : 'bg-white/10 hover:bg-white/20 text-slate-200',
            ].join(' ')}
            title={vibrateEnabled ? 'Tắt rung' : 'Bật rung'}
          >
            <Vibrate className="w-4 h-4" />
            <span className="hidden sm:inline">{vibrateEnabled ? 'Rung' : 'Tắt rung'}</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/30 min-h-[40px] min-w-[40px] flex items-center justify-center"
            title="Rời phòng"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Oval Table Area */}
      <main className="flex-1 flex flex-col items-center justify-between px-3 py-3 gap-2 relative max-w-5xl w-full mx-auto">
        {/* Opponents: horizontal strip on mobile, arc/oval around table on md+ */}
        <div className="w-full flex items-center justify-center gap-2 sm:gap-4 overflow-x-auto pb-1 shrink-0">
          {orderedOpponents.map((opp, idx) => {
            const isTurn = game.currentPlayerId === opp.id && game.phase !== 'finished';
            const activeEmoji =
              emojisByPlayer[opp.id] && nowMs - emojisByPlayer[opp.id].ts < 2500
                ? emojisByPlayer[opp.id].emoji
                : null;
            // Subtle oval arc offset on desktop
            const mid = (orderedOpponents.length - 1) / 2;
            const arcY = orderedOpponents.length >= 3 ? Math.abs(idx - mid) * 10 : 0;

            return (
              <div
                key={opp.id}
                style={{ marginTop: `${arcY}px` }}
                className="shrink-0 transition-all"
              >
                <PlayerSeat
                  ref={(el) => {
                    seatRefs.current[opp.id] = el;
                  }}
                  player={opp}
                  isCurrentTurn={isTurn}
                  isWinner={game.winnerId === opp.id}
                  turnProgress={isTurn ? turnProgress : null}
                  turnRemainingSec={isTurn ? turnRemainingSec : null}
                  timeBombTurns={
                    game.activeTimeBomb?.holderId === opp.id
                      ? game.activeTimeBomb.turnsRemaining
                      : null
                  }
                  activeEmoji={activeEmoji}
                  isExploding={
                    (activeEvent?.type === 'bomb_drawn' ||
                      activeEvent?.type === 'player_eliminated') &&
                    activeEvent.actorId === opp.id
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Center Oval Felt + Right-Corner Log Panel */}
        <div className="flex-1 w-full flex flex-col lg:flex-row items-stretch gap-3">
          <div className="flex-1 rounded-[40px] border border-white/10 bg-black/25 px-4 py-4 flex flex-col items-center justify-center gap-3 relative shadow-inner">
          {game.lastRoundEvent && (
            <div className="rounded-full border border-violet-400/40 bg-violet-950/70 px-4 py-1 text-xs text-violet-200">
              🌀 {game.lastRoundEvent.description}
            </div>
          )}

          {/* Turn Status Banner */}
          <div className="text-center">
            {game.phase === 'playing' && (
              <div
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${
                  isMyTurn
                    ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/25'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {isMyTurn
                  ? `🔥 LƯỢT CỦA BẠN! (${game.turnsRemainingForCurrent} lượt)`
                  : `Đang chờ ${game.players.find((p) => p.id === game.currentPlayerId)?.name ?? '...'}...`}
                {turnRemainingSec !== null && (
                  <span className="font-mono rounded bg-black/20 px-1.5 py-0.5 text-xs">
                    {turnRemainingSec}s
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Counter Window Banner */}
          {game.phase === 'counter_window' && game.pendingPlay && (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={
                game.pendingPlay.isCanceled
                  ? { scale: [1, 0.96, 1], opacity: 1 }
                  : { scale: 1, opacity: 1 }
              }
              className="w-full max-w-md rounded-2xl border-2 border-rose-500 bg-rose-950/95 p-4 text-center shadow-2xl space-y-2.5 relative overflow-hidden"
            >
              {/* Smooth countdown bar */}
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-400 transition-all duration-150"
                  style={{ width: `${counterProgress * 100}%` }}
                />
              </div>

              <div className="flex items-center justify-center gap-2 text-rose-200 font-bold text-sm">
                <ShieldAlert className="w-5 h-5 text-rose-400 animate-pulse" />
                <span className={game.pendingPlay.isCanceled ? 'line-through opacity-75' : ''}>
                  {game.players.find((p) => p.id === game.pendingPlay?.playerId)?.name} vừa ra{' '}
                  <b>
                    {cardsById[game.pendingPlay.cardId]
                      ? resolveCardPresentation(cardsById[game.pendingPlay.cardId], theme).name
                      : game.pendingPlay.cardId}
                  </b>
                </span>
              </div>

              <div className="text-xs text-rose-300">
                {game.pendingPlay.isCanceled
                  ? '❌ Lá bài đang bị HỦY! Có ai hủy ngược không?'
                  : 'Cửa sổ phản đòn đang mở...'}{' '}
                <span className="font-mono font-bold text-white">({counterRemainingSec}s)</span>
              </div>

              {canCancelNow && myCancelCard && (
                <button
                  type="button"
                  onClick={() => {
                    sound.play('cancel');
                    haptics.trigger('cancel');
                    send({
                      type: 'game_action',
                      action: { type: 'play_cancel', instanceId: myCancelCard.instanceId },
                    });
                  }}
                  className="w-full rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-display font-extrabold py-3 text-base shadow-lg min-h-[48px]"
                >
                  🛑 CHẶN ĐỨNG NGAY!
                </button>
              )}
            </motion.div>
          )}

          {/* Draw Pile & Discard Pile */}
          <div className="flex items-center justify-center gap-6 sm:gap-10 py-1">
            <DrawPile
              ref={drawPileRef}
              count={game.drawPileCount}
              isMyTurn={isMyTurn}
              isShuffling={activeEvent?.type === 'deck_shuffled'}
              isSuspense={
                game.drawPileCount <= 3 ||
                activeEvent?.type === 'bomb_drawn'
              }
              onDraw={handleDraw}
            />

            <div ref={discardRef} className="flex flex-col items-center gap-1.5">
              {topDiscardDef ? (
                <motion.div
                  key={topDiscard?.instanceId}
                  initial={reducedMotion ? false : { scale: 0.85, rotate: -6 }}
                  animate={{ scale: 1, rotate: 0 }}
                >
                  <CardView card={topDiscardDef} theme={theme} compact disabled />
                </motion.div>
              ) : (
                <div className="w-28 h-40 rounded-2xl border-2 border-dashed border-white/15 flex items-center justify-center text-xs text-slate-500 text-center p-2">
                  Chồng bỏ trống
                </div>
              )}
              <span className="text-[11px] text-slate-400">Lá vừa đánh</span>
            </div>
          </div>

          </div>

          <GameLogPanel logs={game.logs} players={game.players} />
        </div>
      </main>

      {/* Bottom Hand & Controls (Thumb Zone) */}
      <footer
        ref={handRef}
        className="border-t border-white/10 bg-black/50 backdrop-blur px-3 pt-2.5 pb-4 space-y-2 shrink-0 z-20"
      >
        {/* Character Skill, Secret Role, Hot Potato & Silence Strip */}
        {myPlayer?.isAlive && (() => {
          const myChar = CHARACTERS.find((c) => c.id === game.myCharacterId);
          const myRole = game.mySecretRole
            ? SECRET_ROLES.find((r) => r.id === game.mySecretRole)
            : null;
          return (
            <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {game.myTeam && (
                  <span
                    className={[
                      'rounded-lg px-2 py-1 font-bold border',
                      game.myTeam === 'red'
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-sky-500/20 border-sky-400/50 text-sky-200',
                    ].join(' ')}
                  >
                    {game.myTeam === 'red' ? '🔴 Đội Đỏ' : '🔵 Đội Xanh'}
                  </span>
                )}

                {myChar && (
                  <button
                    type="button"
                    disabled={!isMyTurn || game.mySkillCooldownRemaining > 0}
                    onClick={() => {
                      if (myChar.requiresTarget) {
                        setTargetMode('skill');
                        setShowTargetModal(true);
                      } else {
                        sound.play('play');
                        send({ type: 'game_action', action: { type: 'use_character_skill' } });
                      }
                    }}
                    title={myChar.skillDescription}
                    className="rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-45 px-2.5 py-1.5 font-bold text-amber-200 flex items-center gap-1.5 min-h-[36px]"
                  >
                    <span>{myChar.avatar}</span>
                    <span>{myChar.skillName}</span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {game.mySkillCooldownRemaining === 0
                        ? 'Sẵn sàng'
                        : `Hồi ${game.mySkillCooldownRemaining}L`}
                    </span>
                  </button>
                )}

                {myRole && (
                  <button
                    type="button"
                    disabled={!isMyTurn || game.myRoleAbilityUsed}
                    onClick={() => {
                      if (myRole.requiresTarget) {
                        setTargetMode('role');
                        setShowTargetModal(true);
                      } else {
                        sound.play('play');
                        send({ type: 'game_action', action: { type: 'use_role_ability' } });
                      }
                    }}
                    title={`${myRole.name}: ${myRole.abilityDescription}`}
                    className="rounded-xl border border-violet-400/40 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-45 px-2.5 py-1.5 font-bold text-violet-200 flex items-center gap-1.5 min-h-[36px]"
                  >
                    <span>{myRole.icon}</span>
                    <span>Vai: {myRole.name}</span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {game.myRoleAbilityUsed ? 'Đã dùng' : '1 lần'}
                    </span>
                  </button>
                )}

                {myPlayer.hasHotPotato && (
                  <button
                    type="button"
                    disabled={!isMyTurn}
                    onClick={() => {
                      setTargetMode('hot_potato');
                      setShowTargetModal(true);
                    }}
                    className="rounded-xl border border-orange-400 bg-orange-500/30 hover:bg-orange-500/45 px-3 py-1.5 font-extrabold text-orange-100 animate-pulse min-h-[36px]"
                  >
                    🥔 Chuyền Bom Ngay!
                  </button>
                )}
              </div>

              {game.isSilenced && (
                <span className="rounded-lg bg-rose-500/25 border border-rose-400/50 px-2.5 py-1 font-bold text-rose-200">
                  🤫 Bị cấm ra bài lượt này — chỉ được Bốc!
                </span>
              )}

              {game.revealedSecret && (
                <span className="rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-sky-200">
                  🔎 <b>{game.revealedSecret.title}:</b> {game.revealedSecret.detail}
                </span>
              )}
            </div>
          );
        })()}

        {/* Action Bar */}
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => send({ type: 'send_emoji', emoji: em })}
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 text-lg flex items-center justify-center shrink-0"
              >
                {em}
              </button>
            ))}
          </div>

          {myPlayer && !myPlayer.isAlive && myPlayer.hasGhostTrapAvailable && (
            <button
              type="button"
              onClick={() => send({ type: 'game_action', action: { type: 'ghost_shuffle' } })}
              className="rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs font-bold text-white flex items-center gap-1.5 min-h-[44px]"
            >
              <Ghost className="w-4 h-4" /> Hồn ma xáo bài!
            </button>
          )}

          {myPlayer?.isAlive && (
            <div className="flex items-center gap-2 shrink-0">
              {canPlaySelected && (
                <button
                  type="button"
                  onClick={() => submitSelectedPlay()}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold px-4 py-2.5 text-sm shadow-lg min-h-[44px]"
                >
                  Ra bài ({selectedIds.length})
                </button>
              )}
              <button
                type="button"
                disabled={!isMyTurn}
                onClick={handleDraw}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-display font-bold px-4 py-2.5 text-sm shadow-lg min-h-[44px]"
              >
                Bốc bài
              </button>
            </div>
          )}
        </div>

        {/* Drag-to-Play Drop Zone Hint */}
        {draggingCard && (
          <div className="max-w-md mx-auto rounded-full border-2 border-dashed border-emerald-400 bg-emerald-500/20 px-4 py-1.5 text-center text-xs font-bold text-emerald-200">
            ⬆️ Kéo lên và thả để ra bài ngay!
          </div>
        )}

        {/* Fanned Horizontal Hand (Zero-jitter memoized cards with Drag-to-Play) */}
        {myPlayer ? (
          myPlayer.isAlive ? (
            <div className="hand-scroll flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto py-3 px-2">
              {game.myHand.map((inst, idx) => {
                const def = cardsById[inst.cardId];
                if (!def) return null;
                const isSelected = selectedIds.includes(inst.instanceId);
                const center = (game.myHand.length - 1) / 2;
                const offsetFromCenter = idx - center;
                const fanAngle = reducedMotion ? 0 : offsetFromCenter * 1.8;
                const fanLift = reducedMotion ? 0 : Math.abs(offsetFromCenter) * 1.5;

                return (
                  <HandCard
                    key={inst.instanceId}
                    instanceId={inst.instanceId}
                    def={def}
                    theme={theme}
                    isSelected={isSelected}
                    canPlay={Boolean(isMyTurn && !game.isSilenced && def.playableInTurn)}
                    fanAngle={fanAngle}
                    fanLift={fanLift}
                    reducedMotion={Boolean(reducedMotion)}
                    onToggle={handleCardToggle}
                    onDragStartCard={handleDragStartCard}
                    onDragEndCard={handleDragEndCard}
                  />
                );
              })}
            </div>
          ) : (
            <div className="text-center py-3 text-sm text-rose-300 font-semibold flex items-center justify-center gap-2">
              <Ghost className="w-4 h-4 text-violet-300" />
              Bạn đã hóa Hồn ma! Bạn vẫn có thể theo dõi ván đấu.
            </div>
          )
        ) : (
          <div className="text-center py-3 text-sm text-slate-400">
            👀 Bạn đang ở chế độ Người xem (Spectator).
          </div>
        )}
      </footer>

      {/* Target Picker Modal */}
      {showTargetModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-slate-900 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              {targetMode === 'hot_potato'
                ? '🥔 Chọn người nhận Bom Chuyền Tay'
                : targetMode === 'role'
                  ? '🔎 Chọn người chơi để soi Vai Bí Mật'
                  : targetMode === 'skill'
                    ? '✨ Chọn mục tiêu kỹ năng'
                    : 'Chọn người chơi để lấy bài'}
            </h3>
            <div className="space-y-2">
              {orderedOpponents
                .filter((o) =>
                  o.isAlive &&
                  (targetMode === 'card' || targetMode === 'skill' ? o.handCount > 0 || targetMode === 'skill' : true)
                )
                .map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleTargetSelected(o.id)}
                    className="w-full flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 hover:bg-white/15 px-4 py-3 min-h-[48px]"
                  >
                    <span className="flex items-center gap-2 font-bold">
                      <span className="text-xl">{o.avatar}</span> {o.name}
                    </span>
                    <span className="text-xs text-slate-300">🃏 {o.handCount} lá</span>
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowTargetModal(false);
                setTargetMode(null);
              }}
              className="w-full rounded-xl border border-white/15 py-2.5 text-sm text-slate-300 min-h-[44px]"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Peek 3 Cards Modal */}
      {showPeekModal && game.peekCards && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <motion.div
            initial={reducedMotion ? false : { y: 30, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            className="w-full max-w-md rounded-3xl border border-sky-400/40 bg-slate-900 p-5 space-y-4 text-center"
          >
            <h3 className="font-display text-lg font-bold text-sky-300">
              👀 3 lá trên cùng chồng bài (từ trên xuống)
            </h3>
            <div className="flex items-center justify-center gap-3 overflow-x-auto py-2">
              {game.peekCards.map((c, idx) => {
                const def = cardsById[c.cardId];
                if (!def) return null;
                return (
                  <motion.div
                    key={c.instanceId}
                    initial={reducedMotion ? false : { y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: idx * 0.08 }}
                    className="flex flex-col items-center gap-1"
                  >
                    <span className="text-xs font-bold text-slate-400">#{idx + 1}</span>
                    <CardView card={def} theme={theme} compact disabled />
                  </motion.div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPeekDismissedKey(peekKey)}
              className="w-full rounded-xl bg-sky-500 text-slate-950 font-bold py-3 text-sm min-h-[44px]"
            >
              Đã rõ! (Úp lại)
            </button>
          </motion.div>
        </div>
      )}

      {/* Defuse Bomb Placement Modal */}
      {game.phase === 'defusing' && game.pendingDefuse?.playerId === memberId && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-emerald-400 bg-slate-900 p-6 space-y-4 text-center">
            <motion.div
              animate={defuseSliding && !reducedMotion ? { y: -40, scale: 0.4, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }}
              transition={{ duration: 0.35 }}
              className="text-5xl"
            >
              🧯
            </motion.div>
            <h3 className="font-display text-xl font-extrabold text-emerald-300">
              GỠ BOM THÀNH CÔNG!
            </h3>
            <p className="text-sm text-slate-300">
              Chọn vị trí nhét quả bom lại vào chồng bài (0 = Trên cùng, {game.pendingDefuse.deckSize} = Dưới cùng):
            </p>
            <input
              type="range"
              min={0}
              max={game.pendingDefuse.deckSize}
              value={Math.min(defusePos, game.pendingDefuse.deckSize)}
              onChange={(e) => setDefusePos(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
            <div className="font-mono text-lg font-bold text-white">
              Vị trí: {Math.min(defusePos, game.pendingDefuse.deckSize)} / {game.pendingDefuse.deckSize}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setDefusePos(0)}
                className="rounded-xl border border-white/15 py-2 text-xs font-semibold min-h-[44px]"
              >
                Trên cùng
              </button>
              <button
                type="button"
                onClick={() => setDefusePos(Math.floor(game.pendingDefuse!.deckSize / 2))}
                className="rounded-xl border border-white/15 py-2 text-xs font-semibold min-h-[44px]"
              >
                Giữa chồng
              </button>
              <button
                type="button"
                onClick={() => setDefusePos(game.pendingDefuse!.deckSize)}
                className="rounded-xl border border-white/15 py-2 text-xs font-semibold min-h-[44px]"
              >
                Dưới cùng
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setDefuseSliding(true);
                sound.play('defuse');
                haptics.trigger('defuse');
                setTimeout(() => {
                  setDefuseSliding(false);
                  send({
                    type: 'game_action',
                    action: {
                      type: 'insert_bomb',
                      position: Math.min(defusePos, game.pendingDefuse!.deckSize),
                    },
                  });
                }, 260);
              }}
              className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold py-3.5 text-base min-h-[48px]"
            >
              Xác nhận giấu bom!
            </button>
          </div>
        </div>
      )}

      {/* Game Finished Overlay */}
      {game.phase === 'finished' && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <motion.div
            initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-sm rounded-3xl border-2 border-amber-400 bg-slate-900 p-6 space-y-4 text-center shadow-2xl"
          >
            <div className="text-6xl">🏆</div>
            <h2 className="font-display text-2xl font-extrabold text-amber-300">
              {game.winnerTeam
                ? game.winnerTeam === 'red'
                  ? '🔴 ĐỘI ĐỎ CHIẾN THẮNG!'
                  : '🔵 ĐỘI XANH CHIẾN THẮNG!'
                : `${game.players.find((p) => p.id === game.winnerId)?.name ?? 'Người chiến thắng'} THẮNG!`}
            </h2>
            <p className="text-sm text-slate-300">
              Ván đấu kết thúc sau {game.round} vòng.
            </p>
            {game.players.some((p) => p.revealedRole) && (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-3 text-left space-y-1.5 max-h-36 overflow-y-auto">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Tiết lộ Vai Bí Mật:
                </div>
                {game.players.map((p) => {
                  const r = SECRET_ROLES.find((sr) => sr.id === p.revealedRole);
                  return (
                    <div key={p.id} className="flex items-center justify-between text-xs">
                      <span>
                        {p.avatar} {p.name}
                      </span>
                      <span className="text-violet-300 font-semibold">
                        {r ? `${r.icon} ${r.name}` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="space-y-2 pt-2">
              {isHost && (
                <button
                  type="button"
                  onClick={() => send({ type: 'play_again' })}
                  className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold py-3 min-h-[48px]"
                >
                  Chơi ván mới
                </button>
              )}
              <button
                type="button"
                onClick={onLeave}
                className="w-full rounded-xl border border-white/15 py-3 text-sm text-slate-200 min-h-[44px]"
              >
                Về Sảnh chính
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
