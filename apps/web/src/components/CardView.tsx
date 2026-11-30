import { motion } from 'framer-motion';
import type { CardDefinition, Theme } from '@cbg/schema';
import { CARD_TYPE_STYLES, resolveCardPresentation } from '../utils/theme';

interface CardViewProps {
  card: CardDefinition;
  theme?: Theme;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

export function CardView({
  card,
  theme,
  selected = false,
  disabled = false,
  compact = false,
  onClick,
}: CardViewProps) {
  const style = CARD_TYPE_STYLES[card.type] ?? CARD_TYPE_STYLES.combo;
  const info = resolveCardPresentation(card, theme);

  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.96 }}
      whileHover={disabled ? undefined : { y: -4 }}
      onClick={disabled ? undefined : onClick}
      disabled={disabled && !onClick}
      className={[
        'relative flex flex-col justify-between text-left rounded-2xl border-2 bg-gradient-to-br p-3 shadow-lg transition-colors select-none shrink-0 touch-pan-x',
        style.bg,
        selected ? 'border-white ring-4 ring-amber-400/60' : style.border,
        disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing',
        compact ? 'w-28 h-40 p-2.5' : 'w-32 h-48 sm:w-36 sm:h-52',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${style.badge}`}
        >
          {style.label}
        </span>
        {selected && (
          <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
            CHỌN
          </span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center justify-center text-center">
        <span className={compact ? 'text-3xl' : 'text-4xl sm:text-5xl'}>{info.icon}</span>
        <div className={`mt-1.5 font-bold leading-tight text-white ${compact ? 'text-xs' : 'text-sm sm:text-base'}`}>
          {info.name}
        </div>
      </div>

      {!compact && (
        <p className="line-clamp-2 text-[11px] leading-snug text-slate-200/85">
          {info.description}
        </p>
      )}
    </motion.button>
  );
}
