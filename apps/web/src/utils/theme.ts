import type { CardDefinition, CardType, Theme } from '@cbg/schema';

export function resolveCardPresentation(card: CardDefinition, theme?: Theme) {
  const override = theme?.cardOverrides?.[card.id];
  return {
    name: override?.name ?? card.name,
    description: override?.description ?? card.description,
    icon: override?.icon ?? card.icon,
    imageUrl: override?.imageUrl,
  };
}

export const CARD_TYPE_STYLES: Record<
  CardType,
  { bg: string; border: string; badge: string; label: string }
> = {
  bomb: {
    bg: 'from-rose-950 via-red-900 to-rose-950',
    border: 'border-red-500',
    badge: 'bg-red-500/25 text-red-200 border-red-400/50',
    label: 'BOM',
  },
  defuse: {
    bg: 'from-emerald-950 via-teal-900 to-emerald-950',
    border: 'border-emerald-400',
    badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    label: 'GỠ BOM',
  },
  peek: {
    bg: 'from-sky-950 via-blue-900 to-indigo-950',
    border: 'border-sky-400',
    badge: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
    label: 'XEM TRƯỚC',
  },
  shuffle: {
    bg: 'from-violet-950 via-purple-900 to-fuchsia-950',
    border: 'border-violet-400',
    badge: 'bg-violet-500/25 text-violet-200 border-violet-400/50',
    label: 'XÁO BÀI',
  },
  skip: {
    bg: 'from-amber-950 via-yellow-900 to-amber-950',
    border: 'border-amber-400',
    badge: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
    label: 'BỎ LƯỢT',
  },
  attack: {
    bg: 'from-orange-950 via-red-900 to-orange-950',
    border: 'border-orange-400',
    badge: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    label: 'TẤN CÔNG',
  },
  favor: {
    bg: 'from-pink-950 via-rose-900 to-pink-950',
    border: 'border-pink-400',
    badge: 'bg-pink-500/25 text-pink-200 border-pink-400/50',
    label: 'XIN BÀI',
  },
  cancel: {
    bg: 'from-slate-900 via-zinc-800 to-slate-950',
    border: 'border-rose-400',
    badge: 'bg-rose-500/30 text-rose-100 border-rose-400/60',
    label: 'HỦY BÀI',
  },
  combo: {
    bg: 'from-cyan-950 via-teal-900 to-cyan-950',
    border: 'border-cyan-400',
    badge: 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50',
    label: 'BÀI CẶP',
  },
  time_bomb: {
    bg: 'from-red-950 via-orange-950 to-red-950',
    border: 'border-red-400',
    badge: 'bg-red-500/25 text-red-200 border-red-400/50',
    label: 'HẸN GIỜ',
  },
  hot_potato: {
    bg: 'from-amber-950 via-orange-900 to-red-950',
    border: 'border-orange-400',
    badge: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    label: 'CHUYỀN TAY',
  },
  fake_bomb: {
    bg: 'from-fuchsia-950 via-purple-900 to-slate-900',
    border: 'border-fuchsia-400',
    badge: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50',
    label: 'BOM GIẢ',
  },
};
