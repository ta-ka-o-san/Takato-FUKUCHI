export type CardColor = 'red' | 'yellow' | 'green' | 'blue' | 'purple';

export type SpecialEffect = 
  | 'skip' 
  | 'draw2' 
  | 'swap_hands' 
  | 'randomize_hand' 
  | 'remove_effect' 
  | 'reverse';

export interface Card {
  id: string;
  color: CardColor;
  number?: number; // 1〜10 (特殊カードの場合は undefined)
  effect?: SpecialEffect; // 特殊効果
  isEffectRemoved?: boolean; // 効果が削除されて「ただの色付きカード」になったか
}

export type PlayTurnState = {
  playedCount: number; // このターン何枚プレイしたか (0, 1, 2)
};

export interface GameLog {
  id: string;
  timestamp: string;
  message: string;
  type: 'system' | 'player' | 'cpu' | 'effect' | 'win';
}

export const COLOR_MAP: Record<CardColor, { name: string; hex: string; bg: string; text: string; border: string }> = {
  red: { name: '赤', hex: '#EF4444', bg: 'bg-red-500', text: 'text-red-500', border: 'border-red-600' },
  yellow: { name: '黄', hex: '#F59E0B', bg: 'bg-amber-500', text: 'text-amber-500', border: 'border-amber-600' },
  green: { name: '緑', hex: '#10B981', bg: 'bg-emerald-500', text: 'text-emerald-500', border: 'border-emerald-600' },
  blue: { name: '青', hex: '#3B82F6', bg: 'bg-indigo-600', text: 'text-indigo-600', border: 'border-indigo-700' },
  purple: { name: '紫', hex: '#8B5CF6', bg: 'bg-purple-600', text: 'text-purple-600', border: 'border-purple-700' },
};

export const EFFECT_MAP: Record<SpecialEffect, { name: string; desc: string; canDouble: boolean }> = {
  skip: { name: 'スキップ', desc: '次のプレイヤーのターンを1回休みにする', canDouble: true },
  draw2: { name: 'ドロー２', desc: '次のプレイヤーにカードを2枚引かせる', canDouble: true },
  swap_hands: { name: '手札入れ替え', desc: '全プレイヤーの手札を右回りに総入れ替えする（強化不可）', canDouble: false },
  randomize_hand: { name: '手札シャッフル', desc: 'ランダムな相手1人の手札全ての内容を完全にランダムに変化させる', canDouble: true },
  remove_effect: { name: '効果削除', desc: 'ランダムな相手1人の手札の特殊カード1枚から効果を消し、無効化カードにする', canDouble: true },
  reverse: { name: 'リバース', desc: 'ゲームの進行方向を逆にする（強化不可）', canDouble: false },
};

export function getCardName(card: Card): string {
  if (card.isEffectRemoved) {
    return `無効化された${COLOR_MAP[card.color].name}カード`;
  }
  if (card.effect) {
    return `${COLOR_MAP[card.color].name}の${EFFECT_MAP[card.effect].name}`;
  }
  return `${COLOR_MAP[card.color].name}の${card.number}`;
}

export function generateCardDeck(): Card[] {
  const deck: Card[] = [];
  const colors: CardColor[] = ['red', 'yellow', 'green', 'blue', 'purple'];
  const effects: SpecialEffect[] = ['skip', 'draw2', 'swap_hands', 'randomize_hand', 'remove_effect', 'reverse'];

  let idCounter = 1;

  colors.forEach(color => {
    // 数字カード 1〜10 (2枚ずつ)
    for (let num = 1; num <= 10; num++) {
      deck.push({ id: `card-${idCounter++}`, color, number: num });
      deck.push({ id: `card-${idCounter++}`, color, number: num });
    }

    // 特殊カード (各色 2枚ずつ)
    effects.forEach(effect => {
      deck.push({ id: `card-${idCounter++}`, color, effect });
      deck.push({ id: `card-${idCounter++}`, color, effect });
    });
  });

  return deck;
}
