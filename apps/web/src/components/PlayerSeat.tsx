import { forwardRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { CHARACTERS, type PublicPlayerView } from '@cbg/schema';
import { AlertTriangle, Bot, Ghost, WifiOff, RotateCw } from 'lucide-react';

interface PlayerSeatProps {
  player: PublicPlayerView;
  isCurrentTurn: boolean;
  isWinner: boolean;
  turnProgress: number | null; // 0..1 remaining
  turnRemainingSec: number | null;
  timeBombTurns: number | null;
  activeEmoji: string | null;
  isExploding?: boolean;
  className?: string;
}

export const PlayerSeat = forwardRef<HTMLDivElement, PlayerSeatProps>(function PlayerSeat(
  {
    player,
    isCurrentTurn,
    isWinner,
    turnProgress,
    turnRemainingSec,
    timeBombTurns,
    activeEmoji,
    isExploding = false,
    className = '',
  },
  ref
) {
  const reducedMotion = useReducedMotion();
  const charDef = CHARACTERS.find((c) => c.id === player.characterId);
  const isUrgent = isCurrentTurn && turnRemainingSec !== null && turnRemainingSec <= 5;
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    turnProgress !== null ? circumference * (1 - Math.max(0, Math.min(1, turnProgress))) : 0;

  return (
    <motion.div
      ref={ref}
      animate={
        isExploding && !reducedMotion
          ? { x: [-6, 6, -5, 5, -3, 3, 0], scale: [1, 1.08, 0.95, 1] }
          : { scale: isCurrentTurn ? 1.05 : 1 }
      }
      transition={{ duration: 0.35 }}
      className={[
        'relative rounded-2xl border px-3 py-2 min-w-[118px] sm:min-w-[144px] transition-colors backdrop-blur-sm',
        !player.isAlive
          ? 'border-white/10 bg-slate-950/60 opacity-60'
          : !player.isConnected
            ? 'border-slate-600/50 bg-slate-900/70 grayscale'
            : isWinner
              ? 'border-amber-300 bg-amber-500/25 ring-4 ring-amber-400/50 shadow-xl shadow-amber-500/25'
              : isCurrentTurn
                ? isUrgent
                  ? 'border-rose-400 bg-rose-950/50 ring-2 ring-rose-400/60 shadow-lg shadow-rose-500/25'
                  : 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/50 shadow-lg shadow-amber-500/20'
                : 'border-white/10 bg-slate-900/75',
        className,
      ].join(' ')}
    >
      {/* Floating Quick Emoji */}
      <AnimatePresence>
        {activeEmoji && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.6 }}
            animate={{ opacity: 1, y: -22, scale: 1.25 }}
            exit={{ opacity: 0 }}
            className="absolute -top-2 right-2 text-2xl pointer-events-none z-20"
          >
            {activeEmoji}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2.5">
        {/* Avatar with SVG Circular Turn Timer */}
        <div className="relative w-13 h-13 flex items-center justify-center shrink-0">
          {isCurrentTurn && player.isAlive && turnProgress !== null && (
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="3.5"
              />
              <circle
                cx="28"
                cy="28"
                r={radius}
                fill="none"
                stroke={isUrgent ? '#fb7185' : '#fbbf24'}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-200"
              />
            </svg>
          )}
          <span
            className={[
              'text-2xl select-none',
              !player.isAlive ? 'opacity-45' : '',
            ].join(' ')}
          >
            {player.avatar}
          </span>
          {isCurrentTurn && player.isAlive && (
            <span
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow"
              title="Đang đến lượt"
            >
              <RotateCw className="w-3 h-3" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {player.team && (
              <span
                className={[
                  'w-2.5 h-2.5 rounded-full shrink-0',
                  player.team === 'red' ? 'bg-rose-500' : 'bg-sky-500',
                ].join(' ')}
                title={player.team === 'red' ? 'Đội Đỏ' : 'Đội Xanh'}
              />
            )}
            <span className="text-xs font-bold truncate text-white">{player.name}</span>
            {charDef && (
              <span className="text-xs shrink-0" title={charDef.name}>
                {charDef.avatar}
              </span>
            )}
            {isUrgent && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
          </div>

          {/* Status & Card Count Badge */}
          <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
            {player.isAlive ? (
              <motion.span
                key={player.handCount}
                initial={reducedMotion ? false : { scale: 1.35 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.2 }}
                className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-bold text-slate-200"
              >
                🃏 {player.handCount}
              </motion.span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/20 border border-violet-400/30 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                <Ghost className="w-3 h-3" /> Hồn ma
              </span>
            )}

            {!player.isConnected && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                <WifiOff className="w-3 h-3" /> Mất mạng
              </span>
            )}

            {player.isBot && player.isAlive && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-500/15 px-1 py-0.5 text-[10px] text-sky-300">
                <Bot className="w-3 h-3" /> Bot
              </span>
            )}
          </div>
        </div>
      </div>

      {timeBombTurns !== null && player.isAlive && (
        <div className="mt-1 text-[10px] font-bold text-rose-200 bg-rose-950/90 border border-rose-500/40 rounded px-1.5 py-0.5 inline-block mr-1">
          ⏳ Bom hẹn giờ: {timeBombTurns}
        </div>
      )}
      {player.hasHotPotato && player.isAlive && (
        <div className="mt-1 text-[10px] font-bold text-amber-200 bg-orange-950/90 border border-orange-400/50 rounded px-1.5 py-0.5 inline-block animate-pulse">
          🥔 Bom chuyền tay!
        </div>
      )}
    </motion.div>
  );
});
