import { useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { GameEventLog } from '@cbg/schema';

interface RectBox {
  x: number;
  y: number;
}

interface TableEffectsOverlayProps {
  activeEvent: GameEventLog | null;
  myPlayerId: string;
  getRectForTarget: (target: 'draw' | 'discard' | 'hand' | string) => RectBox | null;
  onSkip: () => void;
}

const CONFETTI_COLORS = ['#fbbf24', '#f43f5e', '#34d399', '#38bdf8', '#a78bfa'];

export function TableEffectsOverlay({
  activeEvent,
  myPlayerId,
  getRectForTarget,
  onSkip,
}: TableEffectsOverlayProps) {
  const reducedMotion = useReducedMotion();

  const confettiSeeds = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => ({
        id: i,
        left: `${(i * 5 + 3) % 96}%`,
        delay: (i % 5) * 0.08,
        drift: ((i % 2 === 0 ? 1 : -1) * (18 + (i % 4) * 10)),
        rotate: (i % 2 === 0 ? 1 : -1) * 260,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    []
  );

  const shardSeeds = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2;
        const dist = 70 + (i % 3) * 35;
        return {
          id: i,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          rot: (i * 47) % 360,
        };
      }),
    []
  );

  if (!activeEvent) return null;

  const isBigMoment =
    activeEvent.type === 'bomb_drawn' ||
    activeEvent.type === 'player_eliminated' ||
    activeEvent.type === 'game_finished';

  // Compute flying card trajectory
  let flyFrom: RectBox | null = null;
  let flyTo: RectBox | null = null;
  let flyIcon = '🎴';
  let flipOnArrive = false;

  if (activeEvent.type === 'card_drawn' && activeEvent.actorId) {
    flyFrom = getRectForTarget('draw');
    flyTo = getRectForTarget(activeEvent.actorId === myPlayerId ? 'hand' : activeEvent.actorId);
    flipOnArrive = activeEvent.actorId === myPlayerId;
  } else if (activeEvent.type === 'card_played' && activeEvent.actorId) {
    if (
      (activeEvent.cardId === 'favor' || activeEvent.cardId === 'combo_cat') &&
      activeEvent.targetId
    ) {
      flyFrom = getRectForTarget(activeEvent.targetId === myPlayerId ? 'hand' : activeEvent.targetId);
      flyTo = getRectForTarget(activeEvent.actorId === myPlayerId ? 'hand' : activeEvent.actorId);
      flyIcon = '🃏';
    } else if (activeEvent.cardId === 'attack') {
      flyFrom = getRectForTarget(activeEvent.actorId === myPlayerId ? 'hand' : activeEvent.actorId);
      flyTo = getRectForTarget('discard');
      flyIcon = '⚡';
    } else {
      flyFrom = getRectForTarget(activeEvent.actorId === myPlayerId ? 'hand' : activeEvent.actorId);
      flyTo = getRectForTarget('discard');
      flyIcon = '✨';
    }
  }

  const bombCenter =
    (activeEvent.type === 'bomb_drawn' || activeEvent.type === 'player_eliminated') &&
    activeEvent.actorId
      ? getRectForTarget(activeEvent.actorId === myPlayerId ? 'hand' : activeEvent.actorId)
      : null;

  return (
    <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden">
      <AnimatePresence>
        {/* Flying Card */}
        {flyFrom && flyTo && (
          <motion.div
            key={activeEvent.id}
            initial={{
              x: flyFrom.x - 28,
              y: flyFrom.y - 38,
              scale: 0.75,
              opacity: 0.95,
              rotateY: flipOnArrive && !reducedMotion ? 180 : 0,
            }}
            animate={{
              x: [flyFrom.x - 28, (flyFrom.x + flyTo.x) / 2 - 28, flyTo.x - 28],
              y: [flyFrom.y - 38, Math.min(flyFrom.y, flyTo.y) - 64, flyTo.y - 38],
              scale: [0.85, 1.08, 0.72],
              opacity: [1, 1, 0],
              rotateY: 0,
            }}
            transition={{ duration: 0.36, ease: 'easeOut' }}
            className="absolute top-0 left-0 w-14 h-20 rounded-xl border-2 border-amber-300 bg-gradient-to-br from-slate-800 to-slate-950 shadow-2xl flex items-center justify-center text-2xl"
          >
            {flyIcon}
          </motion.div>
        )}

        {/* Bomb Explosion Flash + Shards */}
        {(activeEvent.type === 'bomb_drawn' || activeEvent.type === 'player_eliminated') && (
          <>
            {!reducedMotion && (
              <motion.div
                key={`${activeEvent.id}-flash`}
                initial={{ opacity: 0.55 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="absolute inset-0 bg-red-600/35"
              />
            )}
            {bombCenter && !reducedMotion && (
              <div
                style={{ left: bombCenter.x, top: bombCenter.y }}
                className="absolute"
              >
                {shardSeeds.map((s) => (
                  <motion.div
                    key={s.id}
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                    animate={{ x: s.dx, y: s.dy, scale: 0.2, opacity: 0, rotate: s.rot }}
                    transition={{ duration: 0.75, ease: 'easeOut' }}
                    className="absolute w-3 h-3 rounded-sm bg-gradient-to-br from-amber-300 to-rose-600"
                  />
                ))}
              </div>
            )}
            <motion.div
              key={`${activeEvent.id}-banner`}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-x-0 top-1/3 flex flex-col items-center justify-center text-center px-4"
            >
              <div className="rounded-3xl border-2 border-rose-500 bg-rose-950/90 px-6 py-4 shadow-2xl">
                <div className="text-5xl">💥</div>
                <div className="mt-1 font-display text-xl font-extrabold text-white">
                  {activeEvent.type === 'player_eliminated' ? 'CÁI ĐÙNGG!!' : 'BỐC TRÚNG BOM!'}
                </div>
                <div className="text-xs text-rose-200 mt-0.5">{activeEvent.message}</div>
              </div>
            </motion.div>
          </>
        )}

        {/* Defuse Relief */}
        {activeEvent.type === 'bomb_defused' && (
          <motion.div
            key={`${activeEvent.id}-defuse`}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-x-0 top-1/3 flex justify-center px-4"
          >
            <div className="rounded-2xl border border-emerald-400 bg-emerald-950/90 px-5 py-3 shadow-xl flex items-center gap-2.5 text-emerald-200 font-bold text-sm">
              <span className="text-2xl">🧯</span>
              <span>{activeEvent.message}</span>
            </div>
          </motion.div>
        )}

        {/* Victory Confetti */}
        {activeEvent.type === 'game_finished' && !reducedMotion && (
          <div className="absolute inset-0">
            {confettiSeeds.map((c) => (
              <motion.div
                key={c.id}
                initial={{ y: -20, x: 0, opacity: 1, rotate: 0 }}
                animate={{
                  y: '100vh',
                  x: c.drift,
                  opacity: [1, 1, 0],
                  rotate: c.rotate,
                }}
                transition={{ duration: 1.35, delay: c.delay, ease: 'easeIn' }}
                style={{ left: c.left, backgroundColor: c.color }}
                className="absolute top-0 w-2.5 h-4 rounded-xs"
              />
            ))}
          </div>
        )}
      </AnimatePresence>

      {/* Skip button for big moments */}
      {isBigMoment && (
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto fixed bottom-24 right-4 rounded-full border border-white/25 bg-black/70 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-black/90"
        >
          Bỏ qua hiệu ứng ⏭
        </button>
      )}
    </div>
  );
}
