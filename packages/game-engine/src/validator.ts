import {
  ContentBundleSchema,
  type ContentBundle,
} from '@cbg/schema';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateContentBundle(bundle: ContentBundle): ValidationResult {
  const errors: string[] = [];
  const parsed = ContentBundleSchema.safeParse(bundle);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join('.')}: ${issue.message}`);
    }
    return { valid: false, errors };
  }

  const cardMap = new Map(bundle.cards.map((c) => [c.id, c]));
  const hasBomb = bundle.cards.some((c) => c.type === 'bomb');
  const hasDefuse = bundle.cards.some((c) => c.type === 'defuse');
  if (!hasBomb) errors.push('Bộ thẻ bài phải có ít nhất 1 lá loại bomb.');
  if (!hasDefuse) errors.push('Bộ thẻ bài phải có ít nhất 1 lá loại defuse.');

  for (const deck of bundle.decks) {
    for (const countKey of ['2', '3', '4', '5', '6'] as const) {
      const counts = deck.countsByPlayerCount[countKey];
      if (!counts) {
        errors.push(`Bộ bài "${deck.name}" thiếu cấu hình cho ${countKey} người.`);
        continue;
      }
      let totalNonBomb = 0;
      for (const [cardId, qty] of Object.entries(counts)) {
        const card = cardMap.get(cardId);
        if (!card) {
          errors.push(`Bộ bài "${deck.name}" (${countKey} người) tham chiếu thẻ không tồn tại: ${cardId}`);
          continue;
        }
        if (card.type !== 'bomb') {
          totalNonBomb += qty;
        }
      }
      const playerCount = Number(countKey);
      const maxStartingHand = Math.max(...bundle.ruleSets.map((r) => r.startingHandSize));
      if (totalNonBomb < playerCount * maxStartingHand) {
        errors.push(
          `Bộ bài "${deck.name}" (${countKey} người) chỉ có ${totalNonBomb} lá thường, không đủ chia ${maxStartingHand} lá/người.`
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
