import { forwardRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface DrawPileProps {
  count: number;
  isMyTurn: boolean;
  isShuffling: boolean;
  isSuspense: boolean;
  onDraw: () => void;
}

export const DrawPile = forwardRef<HTMLButtonElement, DrawPileProps>(function DrawPile(
  { count, isMyTurn, isShuffling, isSuspense, onDraw },
  ref
) {
  const reducedMotion = useReducedMotion();

  const layers = count > 20 ? 4 : count > 10 ? 3 : count > 2 ? 2 : count > 0 ? 1 : 0;

  return (
    <div className="relative flex items-center justify-center">
      {/* Stacked thickness layers */}
      {Array.from({ length: layers }).map((_, i) => {
        const offset = (layers - i) * 3;
        return (
          <motion.div
            key={i}
            animate={
              isShuffling && !reducedMotion
                ? {
                    x: i % 2 === 0 ? [0, -28, 0] : [0, 28, 0],
                    rotate: i % 2 === 0 ? [0, -8, 0] : [0, 8, 0],
                  }
                : { x: 0, rotate: 0 }
            }
            transition={{ duration: 0.45, ease: 'easeInOut' }}
            style={{
              transform: `translate(${offset}px, ${offset}px)`,
            }}
            className="absolute inset-0 rounded-2xl border border-white/15 bg-slate-800/90 pointer-events-none"
          />
        );
      })}

      {/* Top interactive card */}
      <motion.button
        ref={ref}
        type="button"
        whileTap={isMyTurn ? { scale: 0.95 } : undefined}
        animate={
          isSuspense && !reducedMotion
            ? { x: [-2, 2, -2, 2, 0] }
            : isShuffling && !reducedMotion
              ? { scale: [1, 1.05, 1] }
              : {}
        }
        transition={
          isSuspense
            ? { duration: 0.35, repeat: Infinity, repeatDelay: 0.8 }
            : { duration: 0.4 }
        }
        onClick={onDraw}
        disabled={!isMyTurn}
        className={[
          'relative z-10 w-32 h-44 sm:w-36 sm:h-48 rounded-2xl border-2 flex flex-col items-center justify-center gap-2 shadow-2xl transition-colors',
          isMyTurn
            ? 'border-amber-400 bg-gradient-to-br from-slate-800 to-slate-950 ring-4 ring-amber-400/30 cursor-pointer'
            : 'border-white/20 bg-slate-900/95 opacity-85 cursor-default',
        ].join(' ')}
      >
        <div className="text-4xl">🎴</div>
        <div className="font-display font-bold text-sm text-white">CHỒNG BÀI</div>
        <div
          className={[
            'rounded-full px-3 py-0.5 text-xs font-mono font-bold',
            count <= 3 ? 'bg-rose-500/30 text-rose-200' : 'bg-white/15 text-amber-300',
          ].join(' ')}
        >
          Còn {count} lá
        </div>
        {isMyTurn && (
          <span className="text-[11px] font-bold text-amber-300 animate-pulse">
            Chạm để bốc!
          </span>
        )}
      </motion.button>
    </div>
  );
});
