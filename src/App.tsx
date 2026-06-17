import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, Cpu, ArrowRight, ArrowLeft, RotateCcw, Sparkles, 
  Trash2, RefreshCw, Layers, Check, AlertCircle, Play, Info, Eye,
  EyeOff, MessageSquare
} from 'lucide-react';
import { 
  Card, CardColor, SpecialEffect, GameLog, COLOR_MAP, EFFECT_MAP, 
  getCardName, generateCardDeck, PlayTurnState 
} from './types';

export default function App() {
  // --- ゲームの状態管理 ---
  const [deck, setDeck] = useState<Card[]>([]);
  const [discardPile, setDiscardPile] = useState<Card[]>([]);
  const [players, setPlayers] = useState<{
    player: Card[];
    cpu1: Card[];
    cpu2: Card[];
    cpu3: Card[];
  }>({
    player: [],
    cpu1: [],
    cpu2: [],
    cpu3: [],
  });

  const [turnIndex, setTurnIndex] = useState<number>(0); // 0: Player, 1: CPU1, 2: CPU2, 3: CPU3
  const [isReverse, setIsReverse] = useState<boolean>(false); // ターンの進行方向 (false: 正転 0->1->2->3, true: 逆転 0->3->2->1)
  const [playedThisTurn, setPlayedThisTurn] = useState<number>(0); // このターンにカードをプレイした枚数 (最大2)
  const [hasDrawnThisTurn, setHasDrawnThisTurn] = useState<boolean>(false); // ターン開始時に1枚引いたか
  const [isCpuThinking, setIsCpuThinking] = useState<boolean>(false); // CPUの思考中ステート(操作ブロック用)
  const [logs, setLogs] = useState<GameLog[]>([]); // 試合のログ

  // --- UI・インタラクション状態 ---
  const [selectedCards, setSelectedCards] = useState<Card[]>([]); // 手札から現在選択しているカード（最大2枚）
  const [hoveredCard, setHoveredCard] = useState<Card | null>(null); // マウスホバー中のカード(スマホでの詳細表示も兼ねる)
  const [doubleChoiceCard, setDoubleChoiceCard] = useState<Card | null>(null); // 重ね出し時の特殊カード
  const [isDoubleChoiceOpen, setIsDoubleChoiceOpen] = useState<boolean>(false); // 重ね出し効果選択ポップアップ
  const [isDiscardSelectMode, setIsDiscardSelectMode] = useState<boolean>(false); // 手札から1枚廃棄(削除)するモード
  const [winner, setWinner] = useState<string | null>(null); // 勝利したプレイヤーID
  const [activeTab, setActiveTab] = useState<'game' | 'rules'>('game'); // 画面のメイン画面、ルールの切り替え
  const [isLogOpen, setIsLogOpen] = useState<boolean>(true); // ログの開閉ステート

  const logEndRef = useRef<HTMLDivElement>(null);

  // --- ゲームログ追加用のヘルパー ---
  const addLog = (message: string, type: GameLog['type'] = 'system') => {
    const newLog: GameLog = {
      id: `log-${Date.now()}-${Math.random()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      message,
      type,
    };
    setLogs(prev => [...prev, newLog]);
  };

  // ログが追加されたら自動スクロール
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // --- ゲーム初期化 ---
  const initGame = () => {
    const fullDeck = generateCardDeck();
    
    // シャッフル
    const shuffled = [...fullDeck].sort(() => Math.random() - 0.5);

    // 各プレイヤーに10枚ずつ配る
    const initialPlayer = shuffled.splice(0, 10);
    const initialCpu1 = shuffled.splice(0, 10);
    const initialCpu2 = shuffled.splice(0, 10);
    const initialCpu3 = shuffled.splice(0, 10);

    // 最初の場札(数字カードが出るまでシャッフルから探す)
    let firstDiscardIdx = shuffled.findIndex(c => c.number !== undefined);
    if (firstDiscardIdx === -1) firstDiscardIdx = 0; // 最悪最初の1枚
    const firstDiscard = shuffled.splice(firstDiscardIdx, 1)[0];

    setPlayers({
      player: initialPlayer,
      cpu1: initialCpu1,
      cpu2: initialCpu2,
      cpu3: initialCpu3,
    });
    setDeck(shuffled);
    setDiscardPile([firstDiscard]);
    setTurnIndex(0);
    setIsReverse(false);
    setPlayedThisTurn(0);
    setHasDrawnThisTurn(true); // プレイヤーの最初のターンはカードを自動ドローして開始
    setIsCpuThinking(false);
    setSelectedCards([]);
    setHoveredCard(null);
    setDoubleChoiceCard(null);
    setIsDoubleChoiceOpen(false);
    setIsDiscardSelectMode(false);
    setWinner(null);

    setLogs([]);
    addLog('ゲームが開始されました！全員が手札を10枚持ってスタートします。', 'system');
    addLog(`最初の場札は「${getCardName(firstDiscard)}」です。`, 'system');
    addLog(`【あなたのターン】山札からカードを1枚自動で引きました。`, 'player');

    // プレイヤーの最初のドローを適用
    const playerWithStartDraw = [...initialPlayer];
    const topCard = shuffled.pop();
    if (topCard) {
      playerWithStartDraw.push(topCard);
      setPlayers(prev => ({ ...prev, player: playerWithStartDraw }));
      setDeck(shuffled);
    }
  };

  // 初回起動時の初期化
  useEffect(() => {
    initGame();
  }, []);

  // --- アクティブプレイヤーの取得 ---
  const getPlayerIdByIndex = (idx: number): 'player' | 'cpu1' | 'cpu2' | 'cpu3' => {
    const ids: ('player' | 'cpu1' | 'cpu2' | 'cpu3')[] = ['player', 'cpu1', 'cpu2', 'cpu3'];
    return ids[idx];
  };

  const currentTurnPlayerId = getPlayerIdByIndex(turnIndex);
  const currentHand = players[currentTurnPlayerId];
  const activeCard = discardPile[discardPile.length - 1];

  // --- ターンの順送り処理 ---
  const proceedToNextTurn = (currentPlayersState = players, currentReverse = isReverse) => {
    // 誰かの手札が0になったか確認(勝利判定)
    if (checkWinner(currentPlayersState)) return;

    const direction = currentReverse ? -1 : 1;
    const nextIdx = (turnIndex + direction + 4) % 4;

    setTurnIndex(nextIdx);
    setPlayedThisTurn(0);
    setHasDrawnThisTurn(false);
    setSelectedCards([]);

    const nextId = getPlayerIdByIndex(nextIdx);
    if (nextId === 'player') {
      // プレイヤーのターン開始：自動的にカードを1枚引く
      setTimeout(() => {
        setPlayers(prev => {
          const freshDeck = [...deck];
          const freshPlayers = { ...prev };
          let drawnCard: Card | undefined;
          
          if (freshDeck.length === 0) {
            // 山札がなくなったら墓地をリシャッフル
            const reshuffled = reshuffleDiscardPile();
            drawnCard = reshuffled.pop();
            setDeck(reshuffled);
          } else {
            drawnCard = freshDeck.pop();
            setDeck(freshDeck);
          }

          if (drawnCard) {
            freshPlayers.player = [...freshPlayers.player, drawnCard];
            addLog(`【あなたのターン】山札からカードを1枚引きました。`, 'player');
          }
          return freshPlayers;
        });
        setHasDrawnThisTurn(true);
      }, 600);
    } else {
      // CPUのターン
      setIsCpuThinking(true);
    }
  };

  // 山札が空になった場合のリシャッフル処理
  const reshuffleDiscardPile = (): Card[] => {
    if (discardPile.length <= 1) {
      // ほぼカードがプールにない場合、新規デッキを補充
      addLog('山札と捨て札が枯渇したため、新規デックを補充しました。', 'system');
      return generateCardDeck().sort(() => Math.random() - 0.5);
    }
    const currentActive = discardPile[discardPile.length - 1];
    const toShuffle = discardPile.slice(0, -1);
    
    // 特殊効果削除などの状態を初期化して戻す
    const cleaned = toShuffle.map(c => ({
      ...c,
      isEffectRemoved: false,
    }));

    addLog('山札が無くなったため、捨て札をリシャッフルしました。', 'system');
    setDiscardPile([currentActive]);
    return cleaned.sort(() => Math.random() - 0.5);
  };

  // --- 勝利条件チェック ---
  const checkWinner = (currentPlayersState = players): boolean => {
    const keys: ('player' | 'cpu1' | 'cpu2' | 'cpu3')[] = ['player', 'cpu1', 'cpu2', 'cpu3'];
    for (const key of keys) {
      if (currentPlayersState[key].length === 0) {
        const winnerName = key === 'player' ? 'あなた' : key.toUpperCase();
        setWinner(key);
        addLog(`🎉 ゲーム終了！${winnerName}がすべての手札を使い切り、勝利しました！`, 'win');
        return true;
      }
    }
    return false;
  };

  // --- カードのプレイ可否判定(UNO準拠) ---
  const canPlay = (card: Card): boolean => {
    if (!activeCard) return true;

    // 色、数字、効果のいずれかが一致しているカードを出すことができる
    if (card.color === activeCard.color) return true;

    // 特殊効果削除されたカードは「色だけの仕様」となるため、色が一致していない場合は出せない
    if (card.isEffectRemoved || activeCard.isEffectRemoved) {
      return false; 
    }

    // 数字の一致判定
    if (card.number !== undefined && activeCard.number !== undefined && card.number === activeCard.number) {
      return true;
    }

    // 特殊効果の一致判定
    if (card.effect !== undefined && activeCard.effect !== undefined && card.effect === activeCard.effect) {
      return true;
    }

    return false;
  };

  // --- カードのペア（2枚ちょうど / 重ね出し）チェック ---
  // 手札に、選択したカードと「色、効果、数字がすべて同じ」カードが存在するか
  const findMatchingPairCard = (hand: Card[], card: Card): Card | null => {
    const matches = hand.filter(c => 
      c.id !== card.id &&
      c.color === card.color &&
      c.number === card.number &&
      c.effect === card.effect &&
      c.isEffectRemoved === card.isEffectRemoved
    );
    return matches.length > 0 ? matches[0] : null;
  };

  // --- 効果：ターンスキップ（通常 / 3倍） ---
  const applySkipEffect = (isTriple: boolean, currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;
    
    if (isTriple) {
      addLog(`✨ [強化・3倍] ${actorName}が「自分以外の全員」のターンをスキップした！(連続でターンを獲得)`, 'effect');
      // 自分以外の全員をスキップ ＝ 実質もう一度自分のターン
      // ターン番号はそのまま、playedCountだけリセットして、山札から自動1枚ドローさせる
      setPlayedThisTurn(0);
      setHasDrawnThisTurn(false);
      
      setTimeout(() => {
        setPlayers(prev => {
          const freshDeck = [...deck];
          const freshPlayers = { ...prev };
          let drawnCard: Card | undefined;
          
          if (freshDeck.length === 0) {
            const reshuffled = reshuffleDiscardPile();
            drawnCard = reshuffled.pop();
            setDeck(reshuffled);
          } else {
            drawnCard = freshDeck.pop();
            setDeck(freshDeck);
          }

          if (drawnCard) {
            const id = getPlayerIdByIndex(turnIndex);
            freshPlayers[id] = [...freshPlayers[id], drawnCard];
            const name = id === 'player' ? 'あなた' : id.toUpperCase();
            addLog(`【連続ターン】${name}は山札から追加の1枚を引きました。`, id === 'player' ? 'player' : 'cpu');
          }
          return freshPlayers;
        });
        setHasDrawnThisTurn(true);
        if (turnIndex !== 0) {
          setIsCpuThinking(true);
        }
      }, 600);

    } else {
      // 1人のスキップ：次のターンプレイヤーを決定してさらにスキップする
      const direction = currentReverse ? -1 : 1;
      const targetIdx = (turnIndex + direction + 4) % 4;
      const targetId = getPlayerIdByIndex(targetIdx);
      const targetName = targetId === 'player' ? 'あなた' : targetId.toUpperCase();
      
      addLog(`🚫 ${actorName}の効果で、${targetName}のターンがスキップされました。`, 'effect');

      // 該当のターゲットを飛ばした次のプライヤーへ
      const afterSkipIdx = (targetIdx + direction + 4) % 4;
      setTurnIndex(afterSkipIdx);
      setPlayedThisTurn(0);
      setHasDrawnThisTurn(false);

      const nextId = getPlayerIdByIndex(afterSkipIdx);
      setTimeout(() => {
        setPlayers(prev => {
          const freshDeck = [...deck];
          const freshPlayers = { ...prev };
          let drawnCard: Card | undefined;

          if (freshDeck.length === 0) {
            const reshuffled = reshuffleDiscardPile();
            drawnCard = reshuffled.pop();
            setDeck(reshuffled);
          } else {
            drawnCard = freshDeck.pop();
            setDeck(freshDeck);
          }

          if (drawnCard) {
            freshPlayers[nextId] = [...freshPlayers[nextId], drawnCard];
            const name = nextId === 'player' ? 'あなた' : nextId.toUpperCase();
            addLog(`【${name}のターン】山札から1枚自動ドローして開始します。`, nextId === 'player' ? 'player' : 'cpu');
          }
          return freshPlayers;
        });
        setHasDrawnThisTurn(true);
        if (nextId !== 'player') {
          setIsCpuThinking(true);
        }
      }, 600);
    }
  };

  // --- 効果：ドロー2（通常 / 3倍） ---
  const applyDrawEffect = (isTriple: boolean, currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;
    const direction = currentReverse ? -1 : 1;
    const targetIdx = (turnIndex + direction + 4) % 4;
    const targetId = getPlayerIdByIndex(targetIdx);
    const targetName = targetId === 'player' ? 'あなた' : targetId.toUpperCase();

    const drawCount = isTriple ? 6 : 2;
    const effectStr = isTriple ? '✨ [強化・3倍] 怨恨の破局' : '💧 泥濘の足枷';
    addLog(`${effectStr}: ${actorName}の効果で、次のプレイヤーである ${targetName} は山札からカードを [${drawCount}枚] 強制的に追加されました！`, 'effect');

    setPlayers(prev => {
      const freshPlayers = { ...prev };
      const freshDeck = [...deck];
      const drawnCards: Card[] = [];

      for (let i = 0; i < drawCount; i++) {
        let card: Card | undefined;
        if (freshDeck.length === 0) {
          const reshuffled = reshuffleDiscardPile();
          card = reshuffled.pop();
          freshDeck.push(...reshuffled);
        } else {
          card = freshDeck.pop();
        }
        if (card) drawnCards.push(card);
      }

      freshPlayers[targetId] = [...freshPlayers[targetId], ...drawnCards];
      setDeck(freshDeck);
      return freshPlayers;
    });

    proceedToNextTurn(currentHandState, currentReverse);
  };

  // --- 効果：手札入れ替え（通常のみ / 右回り） ---
  const applySwapHandsEffect = (currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;
    addLog(`🔄 全員の手札入れ替え！ ${actorName}の効果で、すべてのプレイヤーの手札が「右回り」に入れ替わります。`, 'effect');

    setPlayers(prev => {
      // 右回り: Player -> CPU1, CPU1 -> CPU2, CPU2 -> CPU3, CPU3 -> Player
      return {
        player: prev.cpu3,
        cpu1: prev.player,
        cpu2: prev.cpu1,
        cpu3: prev.cpu2,
      };
    });

    // 入れ替え語の手札で進路判定
    setTimeout(() => {
      proceedToNextTurn({
        player: currentHandState.cpu3,
        cpu1: currentHandState.player,
        cpu2: currentHandState.cpu1,
        cpu3: currentHandState.cpu2,
      }, currentReverse);
    }, 600);
  };

  // --- 効果：相手の手札ランダム変更（通常 / 3倍） ---
  const applyRandomizeHandEffect = (isTriple: boolean, currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;

    setPlayers(prev => {
      const freshPlayers = { ...prev };
      const fullDeckForGeneration = generateCardDeck();

      if (isTriple) {
        addLog(`✨ [強化・3倍] 混沌の嵐！ ${actorName}が、自分以外の「全員（相手3人）」の手札情報をランダムな別カードに変化させた！`, 'effect');
        
        ['cpu1', 'cpu2', 'cpu3', 'player'].forEach(id => {
          if (id === getPlayerIdByIndex(turnIndex)) return; // 実行者は除外
          const pId = id as 'player' | 'cpu1' | 'cpu2' | 'cpu3';
          const size = freshPlayers[pId].length;
          
          // 同じ大きさの新規ランダムセット作成
          const randomized: Card[] = Array.from({ length: size }, (_, i) => {
            const randInx = Math.floor(Math.random() * fullDeckForGeneration.length);
            return {
              ...fullDeckForGeneration[randInx],
              id: `${pId}-rand-${Date.now()}-${i}-${Math.random()}`
            };
          });
          freshPlayers[pId] = randomized;
        });
      } else {
        // 通常: ランダムな相手1人
        const opponents: ('player' | 'cpu1' | 'cpu2' | 'cpu3')[] = [];
        ['player', 'cpu1', 'cpu2', 'cpu3'].forEach(id => {
          if (id !== getPlayerIdByIndex(turnIndex)) {
            opponents.push(id as 'player' | 'cpu1' | 'cpu2' | 'cpu3');
          }
        });
        const targetId = opponents[Math.floor(Math.random() * opponents.length)];
        const targetName = targetId === 'player' ? 'あなた' : targetId.toUpperCase();
        
        addLog(`🔮 狂気のシャッフル：${actorName}が ${targetName} の手札すべてのカードを、完全にランダムな別のカードに入れ替えた！`, 'effect');

        const size = freshPlayers[targetId].length;
        const randomized = Array.from({ length: size }, (_, i) => {
          const randInx = Math.floor(Math.random() * fullDeckForGeneration.length);
          return {
            ...fullDeckForGeneration[randInx],
            id: `${targetId}-rand-${Date.now()}-${i}-${Math.random()}`
          };
        });
        freshPlayers[targetId] = randomized;
      }

      return freshPlayers;
    });

    proceedToNextTurn(currentHandState, currentReverse);
  };

  // --- 効果：特殊カード効果削除（通常 / 3倍） ---
  const applyRemoveEffectEffect = (isTriple: boolean, currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;

    setPlayers(prev => {
      const freshPlayers = { ...prev };

      if (isTriple) {
        addLog(`✨ [強化・3倍] 呪詛の波及！ ${actorName}は、これ以外の「全プレイヤー」から、ランダムな特殊カードを1枚ずつ無力化させた！`, 'effect');

        ['player', 'cpu1', 'cpu2', 'cpu3'].forEach(id => {
          if (id === getPlayerIdByIndex(turnIndex)) return; // 実行者は除く
          const pId = id as 'player' | 'cpu1' | 'cpu2' | 'cpu3';
          
          const specials = freshPlayers[pId].filter(c => c.effect !== undefined && !c.isEffectRemoved);
          if (specials.length > 0) {
            const chosenToNullify = specials[Math.floor(Math.random() * specials.length)];
            freshPlayers[pId] = freshPlayers[pId].map(c => {
              if (c.id === chosenToNullify.id) {
                return { ...c, isEffectRemoved: true, effect: undefined, number: undefined };
              }
              return c;
            });
            const pName = pId === 'player' ? 'あなた' : pId.toUpperCase();
            addLog(`⚡ ${pName} の「${getCardName(chosenToNullify)}」が効果を剥奪され、ただの色付きカードに無力化しました。`, 'effect');
          }
        });
      } else {
        // 通常: ランダムな相手1名の手札
        const opponents: ('player' | 'cpu1' | 'cpu2' | 'cpu3')[] = [];
        ['player', 'cpu1', 'cpu2', 'cpu3'].forEach(id => {
          if (id !== getPlayerIdByIndex(turnIndex)) {
            opponents.push(id as 'player' | 'cpu1' | 'cpu2' | 'cpu3');
          }
        });
        const targetId = opponents[Math.floor(Math.random() * opponents.length)];
        const targetName = targetId === 'player' ? 'あなた' : targetId.toUpperCase();

        const specials = freshPlayers[targetId].filter(c => c.effect !== undefined && !c.isEffectRemoved);
        if (specials.length > 0) {
          const chosenToNullify = specials[Math.floor(Math.random() * specials.length)];
          freshPlayers[targetId] = freshPlayers[targetId].map(c => {
            if (c.id === chosenToNullify.id) {
              return { ...c, isEffectRemoved: true, effect: undefined, number: undefined };
            }
            return c;
          });
          addLog(`⚡ 破滅の宣告：${actorName}が ${targetName} の「${getCardName(chosenToNullify)}」の効果を消し去り、無力なカードに変えました。`, 'effect');
        } else {
          addLog(`⚡ ${actorName}の無力化効果は、${targetName} が特殊カードを1枚も持っていなかったため不発になった！`, 'system');
        }
      }

      return freshPlayers;
    });

    proceedToNextTurn(currentHandState, currentReverse);
  };

  // --- 効果：リバース ---
  const applyReverseEffect = (currentHandState: typeof players, currentReverse: boolean) => {
    const actorName = turnIndex === 0 ? 'あなた' : `CPU${turnIndex}`;
    const nextDir = !currentReverse;
    setIsReverse(nextDir);
    
    addLog(`🌀 逆転する歯車！ ${actorName}が「リバース」を使用し、ターンの進行を [${nextDir ? '左回り（逆回り）' : '右回り（順回り）'}] に反転させました！`, 'effect');

    proceedToNextTurn(currentHandState, nextDir);
  };

  // --- 特定の特殊効果の発動分岐 ---
  const triggerSpecialEffect = (effect: SpecialEffect, isTriple: boolean, currentHandState = players, currentReverse = isReverse) => {
    switch (effect) {
      case 'skip':
        applySkipEffect(isTriple, currentHandState, currentReverse);
        break;
      case 'draw2':
        applyDrawEffect(isTriple, currentHandState, currentReverse);
        break;
      case 'swap_hands':
        applySwapHandsEffect(currentHandState, currentReverse);
        break;
      case 'randomize_hand':
        applyRandomizeHandEffect(isTriple, currentHandState, currentReverse);
        break;
      case 'remove_effect':
        applyRemoveEffectEffect(isTriple, currentHandState, currentReverse);
        break;
      case 'reverse':
        applyReverseEffect(currentHandState, currentReverse);
        break;
      default:
        proceedToNextTurn(currentHandState, currentReverse);
    }
  };

  // --- カードの削除（選択肢B）を適用 ---
  const handleDeleteCardSelection = (selectedToTrash: Card) => {
    if (!isDiscardSelectMode) return;

    const actorId = getPlayerIdByIndex(turnIndex);
    const actorName = actorId === 'player' ? 'あなた' : actorId.toUpperCase();

    let updatedPlayers: typeof players;
    setPlayers(prev => {
      const fresh = { ...prev };
      fresh[actorId] = fresh[actorId].filter(c => c.id !== selectedToTrash.id);
      updatedPlayers = fresh;
      return fresh;
    });

    addLog(`💎 カード廃棄効果：${actorName}は自分自身の手札から「${getCardName(selectedToTrash)}」を1枚選んで完全に削除（廃棄）しました！`, 'player');

    setIsDiscardSelectMode(false);
    setSelectedCards([]);

    // 2枚重ね出しの本来の特殊効果も同時に解決する（強化されずに通常効果として発動する）
    if (doubleChoiceCard && doubleChoiceCard.effect) {
      setTimeout(() => {
        triggerSpecialEffect(doubleChoiceCard.effect!, false, updatedPlayers);
        setDoubleChoiceCard(null);
      }, 600);
    } else {
      proceedToNextTurn(updatedPlayers);
    }
  };

  // --- プレイヤー：カード出す操作（1枚出し） ---
  const handlePlayCard = (card: Card) => {
    if (turnIndex !== 0 || isCpuThinking || winner) return;
    if (!canPlay(card)) {
      alert('このカードは場に出せません！ (色、数字、または効果が一致している必要があります)');
      return;
    }

    // プレイヤーの手札更新
    let updatedPlayerHand: Card[] = [];
    setPlayers(prev => {
      const filtered = prev.player.filter(c => c.id !== card.id);
      updatedPlayerHand = filtered;
      return { ...prev, player: filtered };
    });

    // 捨札に追加
    const newDiscard = [...discardPile, card];
    setDiscardPile(newDiscard);

    addLog(`📤 あなたが「${getCardName(card)}」を出しました。`, 'player');
    setSelectedCards([]);

    const nextPlayedCount = playedThisTurn + 1;
    setPlayedThisTurn(nextPlayedCount);

    // もし手札が0枚になったら即座に勝利
    if (updatedPlayerHand.length === 0) {
      setTimeout(() => {
        setWinner('player');
        addLog('🎉 おめでとうございます！あなたがすべての手札を使い切り、勝利しました！', 'win');
      }, 500);
      return;
    }

    // もし特殊効果がある場合、ターン終了前に効果を即座に適用（1枚出しでのプレイ時）
    if (card.effect) {
      // 1枚でのプレイなので、3倍強化はなし（通常効果）
      // 2枚目のプレイを飛ばしてこの効果が解決された後、ターンが自動的に移行
      setTimeout(() => {
        triggerSpecialEffect(card.effect!, false, { ...players, player: updatedPlayerHand });
      }, 600);
    } else {
      // 特殊カードじゃない場合（数字カード等）
      if (nextPlayedCount >= 2) {
        // 2枚プレイし終えたらターン終了
        setTimeout(() => {
          proceedToNextTurn({ ...players, player: updatedPlayerHand });
        }, 600);
      }
    }
  };

  // --- カード複数選択用のトグル関数 ---
  const toggleSelectCard = (card: Card) => {
    if (isDiscardSelectMode) {
      handleDeleteCardSelection(card);
      return;
    }
    
    setSelectedCards(prev => {
      const exists = prev.some(c => c.id === card.id);
      if (exists) {
        // すでに選択されている場合：1枚のみ選択されている（そして出せる）なら、クリックで直接1枚プレイする
        if (prev.length === 1 && canPlay(card)) {
          setTimeout(() => {
            handlePlayCard(card);
          }, 30);
          return [];
        }
        return prev.filter(c => c.id !== card.id);
      } else {
        if (prev.length >= 2) {
          // すでに2枚選択済みのときは、古い方を削除し新しいものを追加
          return [prev[1], card];
        } else {
          return [...prev, card];
        }
      }
    });
  };

  // 異なる2枚が連続でプレイ可能か確認（1ターン中2枚出し用）
  const canPlayConsecutive = (c1: Card, c2: Card): { possible: boolean; order: [Card, Card] | null } => {
    // c1 が最初に出せて、それを出した後に c2 が出せるか確認
    const checkOrder = (first: Card, second: Card): boolean => {
      if (!canPlay(first)) return false;
      
      // 1枚目を出した時点で場札は first になる
      if (second.color === first.color) return true;
      if (second.isEffectRemoved || first.isEffectRemoved) return false;
      if (second.number !== undefined && first.number !== undefined && second.number === first.number) return true;
      if (second.effect !== undefined && first.effect !== undefined && second.effect === first.effect) return true;
      return false;
    };

    if (checkOrder(c1, c2)) return { possible: true, order: [c1, c2] };
    if (checkOrder(c2, c1)) return { possible: true, order: [c2, c1] };
    return { possible: false, order: null };
  };

  // 異なる2枚を連続出し（1ターン中に2枚プレイする）
  const handlePlayConsecutiveCards = (first: Card, second: Card) => {
    if (turnIndex !== 0 || isCpuThinking || winner) return;

    // 1枚目プレイ
    let remains: Card[] = [];
    setPlayers(prev => {
      const r = prev.player.filter(c => c.id !== first.id && c.id !== second.id);
      remains = r;
      return { ...prev, player: r };
    });

    setDiscardPile(prev => [...prev, first]);
    addLog(`📤 あなたが「${getCardName(first)}」を出しました。(1/2枚消費)`, 'player');

    // 1枚目に効果がある場合
    if (first.effect) {
      // 効果がある場合、即座に効果適用しターン移行（2枚目は手札に戻す）
      setPlayers(prev => ({
        ...prev,
        player: [...prev.player, second]
      }));
      setSelectedCards([]);
      setPlayedThisTurn(1);
      setTimeout(() => {
        triggerSpecialEffect(first.effect!, false, { ...players, player: [...remains, second] });
      }, 600);
      return;
    }

    // 1枚目に効果がないので、2枚目を連続して出す
    setTimeout(() => {
      setDiscardPile(prev => [...prev, second]);
      addLog(`📤 連続で「${getCardName(second)}」を出しました。(2/2枚消費)`, 'player');
      setSelectedCards([]);
      setPlayedThisTurn(2);

      // 手札0なら即勝利
      if (remains.length === 0) {
        setWinner('player');
        addLog('🎉 おめでとうございます！すべての手札を使い切り、勝利しました！', 'win');
        return;
      }

      // 2枚目に効果がある場合
      if (second.effect) {
        setTimeout(() => {
          triggerSpecialEffect(second.effect!, false, { ...players, player: remains });
        }, 600);
      } else {
        setTimeout(() => {
          proceedToNextTurn({ ...players, player: remains });
        }, 600);
      }
    }, 800);
  };

  // --- プレイヤー：2枚重ね出し操作 (1枚選択からの重ね出し、または2枚手動選択からの重ね出し両対応) ---
  const handlePlayDoubleCard = (card1: Card, card2?: Card) => {
    if (turnIndex !== 0 || isCpuThinking || winner) return;

    const actualCard2 = card2 || findMatchingPairCard(players.player, card1);
    if (!actualCard2) {
      alert('このカードと全く同じカードが手札にありません。重ね出しはできません。');
      return;
    }

    if (!canPlay(card1) && !canPlay(actualCard2)) {
      alert('このカードは場に出せません！ (どちらか一方が場に出せる必要があります)');
      return;
    }

    const cardToRepresent = canPlay(card1) ? card1 : actualCard2;
    const cardPair = cardToRepresent.id === card1.id ? actualCard2 : card1;

    // 重ね出し対象の退避
    setDoubleChoiceCard(cardToRepresent);

    // 2枚の手札削除
    let updatedPlayerHand: Card[] = [];
    setPlayers(prev => {
      const filtered = prev.player.filter(c => c.id !== card1.id && c.id !== actualCard2.id);
      updatedPlayerHand = filtered;
      return { ...prev, player: filtered };
    });

    // 両方を捨札に追加
    setDiscardPile(prev => [...prev, cardPair, cardToRepresent]);

    addLog(`📤 重ね出し！あなたが「${getCardName(cardToRepresent)}」を2枚同時に重ねて場に出しました。`, 'player');
    setSelectedCards([]);

    // 「重ね出しは2枚カードを使用したものとして判定」
    setPlayedThisTurn(2);

    // 手札が0枚になったら勝利
    if (updatedPlayerHand.length === 0) {
      setTimeout(() => {
        setWinner('player');
        addLog('🎉 おめでとうございます！あなたが重ね出しですべての手札を使い切り、勝利しました！', 'win');
      }, 500);
      return;
    }

    // 重ね出し時の選択肢ウィンドウを開く
    setTimeout(() => {
      setIsDoubleChoiceOpen(true);
    }, 500);
  };

  // --- 重ね出し効果選択完了（3倍強化 or 削除） ---
  const handleDoubleChoiceResolve = (choice: 'triple' | 'delete') => {
    setIsDoubleChoiceOpen(false);
    const actorId = getPlayerIdByIndex(turnIndex);
    const actorName = actorId === 'player' ? 'あなた' : actorId.toUpperCase();

    if (choice === 'triple') {
      addLog(`⚡ ${actorName}は「効果の３倍強化（2回分＋おまけ1回）」を選択！`, 'player');
      if (doubleChoiceCard && doubleChoiceCard.effect) {
        triggerSpecialEffect(doubleChoiceCard.effect, true);
        setDoubleChoiceCard(null);
      } else {
        proceedToNextTurn();
      }
    } else {
      // 1枚削除モードを活性化
      addLog(`🗑️ ${actorName}は「カード削除（不要な手札1枚の廃棄）」を選択しました。削除するカードを手札から選択してください。`, 'player');
      setIsDiscardSelectMode(true);
    }
  };

  // --- プレイヤー「パス」操作 ---
  // 場に出せるカードがない、または出したくない場合に山札から1枚引いて強制ターン終了
  const handlePass = () => {
    if (turnIndex !== 0 || isCpuThinking || winner) return;

    addLog('⌛ あなたは出せるカードがない、または出したくないためパス（パスによる強制ドロー）を選択しました。', 'player');

    setPlayers(prev => {
      const freshPlayers = { ...prev };
      const freshDeck = [...deck];
      let card: Card | undefined;

      if (freshDeck.length === 0) {
        const reshuffled = reshuffleDiscardPile();
        card = reshuffled.pop();
        setDeck(reshuffled);
      } else {
        card = freshDeck.pop();
        setDeck(freshDeck);
      }

      if (card) {
        freshPlayers.player = [...freshPlayers.player, card];
        addLog(`【パス】ペナルティとして山札から「${getCardName(card)}」を引き、ターンを強制終了します。`, 'player');
      }
      return freshPlayers;
    });

    setTimeout(() => {
      proceedToNextTurn();
    }, 600);
  };

  // --- CPUのターン思考＆行動ロジックの実装 ---
  useEffect(() => {
    if (!isCpuThinking || winner || turnIndex === 0) return;

    const cpuId = getPlayerIdByIndex(turnIndex);
    const cpuName = cpuId.toUpperCase();
    
    addLog(`🤖 ${cpuName} のターンです。思考中...`, 'cpu');

    // ターン開始時にCPUも自動で1枚引く
    let currentHandOfCpu = players[cpuId];
    let freshDeck = [...deck];
    let topDrawnCard: Card | undefined;
    
    if (freshDeck.length === 0) {
      const reshuffled = reshuffleDiscardPile();
      topDrawnCard = reshuffled.pop();
      setDeck(reshuffled);
    } else {
      topDrawnCard = freshDeck.pop();
      setDeck(freshDeck);
    }

    if (topDrawnCard) {
      currentHandOfCpu = [...currentHandOfCpu, topDrawnCard];
      addLog(`🤖 ${cpuName}は山札から1枚自動でカードを引きました。`, 'cpu');
      setPlayers(prev => ({
        ...prev,
        [cpuId]: currentHandOfCpu
      }));
    }

    // 1秒の猶予をおいて行動を起こす
    const cpuActionTimer = setTimeout(() => {
      // 1. 重ね出し（2枚ペアちょうど）ができるカードがあるか？
      // 色、効果、数字がすべて一致する2枚のペアを探索
      let doublePlayCard: Card | null = null;
      let matchingPairCard: Card | null = null;

      for (const card of currentHandOfCpu) {
        if (canPlay(card)) {
          const match = findMatchingPairCard(currentHandOfCpu, card);
          if (match) {
            doublePlayCard = card;
            matchingPairCard = match;
            break;
          }
        }
      }

      if (doublePlayCard && matchingPairCard) {
        // 重ね出し可能！AIは高確率でこれを選択する
        const playedCard = doublePlayCard;
        const secondCard = matchingPairCard;

        // 手札から取り除く
        const remains = currentHandOfCpu.filter(c => c.id !== playedCard.id && c.id !== secondCard.id);
        const updatedPlayersHand = {
          ...players,
          [cpuId]: remains
        };
        setPlayers(updatedPlayersHand);

        // 捨札に2枚追加
        setDiscardPile(prev => [...prev, playedCard, secondCard]);
        addLog(`🤖 ${cpuName}が「${getCardName(playedCard)}」を [2枚重ね出し] しました！`, 'cpu');

        // 手札0枚なら勝利
        if (remains.length === 0) {
          setWinner(cpuId);
          addLog(`🎉 ${cpuName}が重ね出しですべての手札を使い切り、勝利しました！`, 'win');
          setIsCpuThinking(false);
          return;
        }

        // 重ね出し効果の選択 (3倍 vs 削除)
        // 手札が4枚以下の場合は「カード削除」を選んで手札をもっと減らす
        // 手札が5枚以上の場合は「3倍強化」を選んで盤面をかき乱す
        const aiChoice = remains.length <= 4 ? 'delete' : 'triple';

        setTimeout(() => {
          if (aiChoice === 'delete') {
            // CPUが自分の手札から1枚不要なカードを削除
            // 例として、最も使いにくい(ペアでなく、かつ数字カードで最も大きめ)ものを適当に1枚廃棄
            const trashable = remains.length > 0 ? remains[Math.floor(Math.random() * remains.length)] : null;
            if (trashable) {
              const afterTrash = remains.filter(c => c.id !== trashable.id);
              const playersPostTrash = {
                ...players,
                [cpuId]: afterTrash
              };
              setPlayers(playersPostTrash);
              addLog(`🤖 ${cpuName}は「カード削除」を選択。手札から1枚廃棄しました。(手札残り ${afterTrash.length}枚)`, 'cpu');
              
              if (afterTrash.length === 0) {
                setWinner(cpuId);
                addLog(`🎉 ${cpuName}が手札廃棄によって勝利を勝ち取りました！`, 'win');
                setIsCpuThinking(false);
                return;
              }

              // 重ね出し自体の本来の適用(通常効果として)
              if (playedCard.effect) {
                setTimeout(() => {
                  triggerSpecialEffect(playedCard.effect!, false, playersPostTrash);
                  setIsCpuThinking(false);
                }, 600);
              } else {
                proceedToNextTurn(playersPostTrash);
                setIsCpuThinking(false);
              }
            } else {
              proceedToNextTurn(updatedPlayersHand);
              setIsCpuThinking(false);
            }
          } else {
            // 3倍強化
            addLog(`🤖 ${cpuName}は「３倍強化」を選択！`, 'cpu');
            if (playedCard.effect) {
              triggerSpecialEffect(playedCard.effect, true, updatedPlayersHand);
            } else {
              proceedToNextTurn(updatedPlayersHand);
            }
            setIsCpuThinking(false);
          }
        }, 800);

      } else {
        // 2. 重ね出しがない場合、単発出しを試みる (最大2枚)
        const playableCardsInHand = currentHandOfCpu.filter(c => canPlay(c));

        if (playableCardsInHand.length > 0) {
          // 1枚カードをプレイ
          // AI: 特殊効果カードか数字カードで、なるべく効果があるものを好む
          const chosen1 = playableCardsInHand.sort((a, b) => {
            if (a.effect && !b.effect) return -1;
            if (!a.effect && b.effect) return 1;
            return 0;
          })[0];

          let remains1 = currentHandOfCpu.filter(c => c.id !== chosen1.id);
          let updatedPlayers = {
            ...players,
            [cpuId]: remains1
          };
          setPlayers(updatedPlayers);
          setDiscardPile(prev => [...prev, chosen1]);
          addLog(`🤖 ${cpuName}が「${getCardName(chosen1)}」を場に出しました。 (1/2枚消費)`, 'cpu');

          // 手札0枚なら勝利
          if (remains1.length === 0) {
            setWinner(cpuId);
            addLog(`🎉 ${cpuName}がすべての手札を使い切り、勝利しました！`, 'win');
            setIsCpuThinking(false);
            return;
          }

          // 出したカードに効果があるか
          if (chosen1.effect) {
            // スキップ、ドロー2等があるので即ターン移行処理へ
            setTimeout(() => {
              triggerSpecialEffect(chosen1.effect!, false, updatedPlayers);
              setIsCpuThinking(false);
            }, 800);
          } else {
            // 効果はない（数字カード等）、なので2枚目のプレイを試みる
            setTimeout(() => {
              // 2枚目の出せるカードを探す (場のカードがchosen1に変わっている)
              const updatedActiveCard = chosen1;
              const playableCardsInHand2 = remains1.filter(c => {
                if (c.color === updatedActiveCard.color) return true;
                if (c.isEffectRemoved || updatedActiveCard.isEffectRemoved) return false;
                if (c.number !== undefined && updatedActiveCard.number !== undefined && c.number === updatedActiveCard.number) return true;
                return false;
              });

              if (playableCardsInHand2.length > 0) {
                // 2枚目もプレイ
                const chosen2 = playableCardsInHand2[0];
                const remains2 = remains1.filter(c => c.id !== chosen2.id);
                const finalPlayers = {
                  ...players,
                  [cpuId]: remains2
                };
                setPlayers(finalPlayers);
                setDiscardPile(prev => [...prev, chosen2]);
                addLog(`🤖 ${cpuName}が連続して「${getCardName(chosen2)}」を場に出しました。 (2/2枚消費)`, 'cpu');

                // 手札0枚なら勝利
                if (remains2.length === 0) {
                  setWinner(cpuId);
                  addLog(`🎉 ${cpuName}がすべての手札を使い切り、勝利しました！`, 'win');
                  setIsCpuThinking(false);
                  return;
                }

                // 2枚目に効果がある場合
                if (chosen2.effect) {
                  setTimeout(() => {
                    triggerSpecialEffect(chosen2.effect!, false, finalPlayers);
                    setIsCpuThinking(false);
                  }, 800);
                } else {
                  setTimeout(() => {
                    proceedToNextTurn(finalPlayers);
                    setIsCpuThinking(false);
                  }, 800);
                }
              } else {
                // 2枚目を出せないため、「パス」を選択
                // 場に出したため、それ以上のドローペナルティはなく、単にターン終了
                addLog(`🤖 ${cpuName}は2枚目を出せないため、カードプレイを終了しました。`, 'cpu');
                proceedToNextTurn(updatedPlayers);
                setIsCpuThinking(false);
              }
            }, 800);
          }

        } else {
          // 手札に何も出せるカードがない場合、パスを選択
          addLog(`🤖 ${cpuName}は出すことができるカードが手札にないため、パスしました。`, 'cpu');
          
          let remainsPostPass = [...currentHandOfCpu];
          let extraCard: Card | undefined;
          
          if (freshDeck.length === 0) {
            const reshuffled = reshuffleDiscardPile();
            extraCard = reshuffled.pop();
            setDeck(reshuffled);
          } else {
            extraCard = freshDeck.pop();
            setDeck(freshDeck);
          }

          if (extraCard) {
            remainsPostPass.push(extraCard);
            addLog(`🤖 ${cpuName}はパスのペナルティとして山札から1枚カードを引きました。`, 'cpu');
          }

          const playersPostPass = {
            ...players,
            [cpuId]: remainsPostPass
          };
          setPlayers(playersPostPass);

          setTimeout(() => {
            proceedToNextTurn(playersPostPass);
            setIsCpuThinking(false);
          }, 800);
        }
      }
    }, 1200);

    return () => clearTimeout(cpuActionTimer);
  }, [isCpuThinking, turnIndex]);

  // --- カードホバー(またはタップ)したときの詳細取得関数 ---
  const handleCardInteraction = (card: Card | null) => {
    setHoveredCard(card);
  };

  // --- タブなどのクラス管理 ---
  const activeTabClasses = "px-4 py-2 font-medium bg-[#8B5CF6] text-white rounded-lg transition shadow-md";
  const inactiveTabClasses = "px-4 py-2 font-medium text-gray-400 hover:text-white rounded-lg transition hover:bg-white/5";

  return (
    <div id="game-root" className="min-h-screen bg-[#0F172A] text-gray-100 flex flex-col font-sans antialiased overflow-x-hidden">
      
      {/* ナビゲーションバー */}
      <header id="game-header" className="border-b border-[#334155] bg-[#1E293B]/80 backdrop-blur px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <Layers className="w-8 h-8 text-[#8B5CF6]" />
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              5色のカード対戦ゲーム
            </h1>
            <p className="text-xs text-gray-400">仕様書シミュレーター：1人 + CPU3人対戦</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            id="tab-game"
            onClick={() => setActiveTab('game')} 
            className={activeTab === 'game' ? activeTabClasses : inactiveTabClasses}
          >
            対戦シミュレーター
          </button>
          <button 
            id="tab-rules"
            onClick={() => setActiveTab('rules')} 
            className={activeTab === 'rules' ? activeTabClasses : inactiveTabClasses}
          >
            現在の仕様・ルール
          </button>
          <button 
            id="btn-restart"
            onClick={initGame} 
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-lg transition"
          >
            <RotateCcw className="w-4 h-4" />
            最初から
          </button>
        </div>
      </header>

      {activeTab === 'rules' ? (
        /* 仕様確認画面 */
        <main id="rules-view" className="flex-1 max-w-4xl w-full mx-auto p-6 md:p-8 space-y-8 animate-fade-in">
          <div className="bg-[#1E293B] border border-[#334155] rounded-2xl p-6 md:p-8 space-y-6">
            <h2 className="text-2xl font-bold border-b border-[#334155] pb-4 flex items-center gap-2">
              <Info className="text-[#8B5CF6]" /> ゲーム仕様一覧
            </h2>
            
            <div className="space-y-4">
              <section>
                <h3 className="text-lg font-semibold text-violet-400 mb-2">対戦の基本ルール</h3>
                <ul className="list-disc pl-5 text-gray-300 space-y-1">
                  <li>**プレイヤー1人＋CPU3人**の対戦形式です。</li>
                  <li>各プレイヤーはゲーム開始時に**手札10枚**からスタート。</li>
                  <li>自分の手札を最も早く0枚にしたプレイヤーが**勝利（ゲーム終了）**となります。</li>
                </ul>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-violet-400 mb-2">ターンの流れと出し方</h3>
                <ul className="list-disc pl-5 text-gray-300 space-y-2">
                  <li>**自動ドロー**: ターンが回ってくると、**自動的に山札から1枚**カードを引きターンを開始します。</li>
                  <li>**2枚消費判定**: 自分の持ちターン中に合計**2枚のカードを使用するまで、次の人へターンが変わりません。**</li>
                  <li>**出し方の条件 (UNOベース)**: 場札の最上部にあるカードに対して、同じ**「色」**、または同じ**「数字」**、あるいは同じ**「効果」**のいずれかが一致していればカードをプレイできます。</li>
                  <li>**パス**: カードを出せない、または出したくない場合は山札から1枚を引き、ペナルティとして**ターンを強制終了**し、次の人に移行します。</li>
                  <li>山札(ドローデッキ)のカードは**無限**に引けます。山札が切れた場合は捨て札が綺麗にリシャッフルされて山札に戻ります。</li>
                </ul>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-violet-400 mb-2">重ねての使用（同時出し）</h3>
                <ul className="list-disc pl-5 text-gray-300 space-y-2">
                  <li>「色・数字・効果」が**全く同じカード2枚ちょうど**が手札にある場合、重ねて同時に出すことができます（3枚以上は不可）。</li>
                  <li>重ねて同時に出した時点で、このターンに「2枚のカードを使用した」ものとみなされ、効果発動後にターンが終了します。</li>
                  <li>重ね出しした時は、本来のカード効果解決に加えて、次の2つの強力な効果から**1つを選択して発動**できます：
                    <ol className="list-decimal pl-5 mt-1 text-gray-400 space-y-1">
                      <li><strong className="text-gray-200">効果の３倍（2回分＋おまけ1回）</strong>: 特殊カードの効果を3倍強力にして発動します。</li>
                      <li><strong className="text-gray-200">手札からカードの削除(廃棄)</strong>: 手札から不要なカードを1枚選んで完全に削除（廃棄）できます。</li>
                    </ol>
                  </li>
                </ul>
              </section>

              <section>
                <h3 className="text-lg font-semibold text-violet-400 mb-2">特殊効果一覧（5色設定：赤、黄、緑、青、紫）</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                  <div className="p-3 bg-[#0F172A] rounded-lg border border-[#334155]">
                    <h4 className="font-bold text-red-400">相手のターンスキップ</h4>
                    <p className="text-sm text-gray-400">通常: 次のプレイヤーを1回休みにする。</p>
                    <p className="text-xs text-[#8B5CF6]">3倍時: 自分以外の全員をスキップ（再び自分の連続ターン）。</p>
                  </div>
                  <div className="p-3 bg-[#0F172A] rounded-lg border border-[#334155]">
                    <h4 className="font-bold text-amber-400">相手に手札追加</h4>
                    <p className="text-sm text-gray-400">通常: 次のプレイヤーに山札から2枚引かせる。</p>
                    <p className="text-xs text-[#8B5CF6]">3倍時: 次のプレイヤーに6枚引かせる。</p>
                  </div>
                  <div className="p-3 bg-[#0F172A] rounded-lg border border-[#334155]">
                    <h4 className="font-bold text-emerald-400">効果削除</h4>
                    <p className="text-sm text-gray-400">通常: ランダムな相手1人の特殊カード1枚を効果無効の色カードにする。</p>
                    <p className="text-xs text-[#8B5CF6]">3倍時: 自分以外の3人全員から1枚ずつ、ランダムな特殊カードを無力化する。</p>
                  </div>
                  <div className="p-3 bg-[#0F172A] rounded-lg border border-[#334155]">
                    <h4 className="font-bold text-indigo-400">手札シャッフル（ランダム変更）</h4>
                    <p className="text-sm text-gray-400">通常: ランダムな相手1人の手札すべての内容をランダムに変化させる。</p>
                    <p className="text-xs text-[#8B5CF6]">3倍時: 自分以外の3人全員の手札をすべてランダムに変化させる。</p>
                  </div>
                  <div className="p-3 bg-[#0F172A] rounded-lg border border-[#334155]">
                    <h4 className="font-bold text-purple-400">手札入れ替え / リバース</h4>
                    <p className="text-sm text-gray-400">通常: 全員手札を右回りに総スライドする。/ ゲームの順方向を反転させる。</p>
                    <p className="text-xs text-[#EF4444]">※これらの効果は3倍適用を不可（強化非対応）とする。</p>
                  </div>
                </div>
              </section>
            </div>
            
            <div className="flex justify-center pt-4">
              <button 
                id="btn-rules-back-to-game"
                onClick={() => setActiveTab('game')} 
                className="flex items-center gap-2 px-6 py-3 font-bold bg-[#8B5CF6] hover:bg-[#7C3AED] transition text-white rounded-xl shadow-lg"
              >
                ゲーム対戦を始める
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* メインゲーム画面 */
        <main id="game-view" className="flex-1 flex flex-col gap-6 p-4 max-w-[1600px] w-full mx-auto">
          
          {/* 上部エリア：ゲームボード (各プレイヤーの手札枚数表現・中央のデッキエリア) */}
          <div className="w-full flex flex-col gap-6 items-center justify-between p-4 bg-[#1E293B]/40 border border-[#334155]/60 rounded-3xl relative">
            
            {/* 進行方向インジケーター */}
            <div className="absolute top-4 left-6 flex items-center gap-2 bg-[#334155]/40 backdrop-blur rounded-xl px-3 py-1.5 border border-[#475569]/50 text-xs">
              <RefreshCw className={`w-3.5 h-3.5 text-violet-400 ${isReverse ? 'animate-spin-reverse' : 'animate-spin-slow'}`} />
              <span className="font-semibold">{isReverse ? '左回り進行 (逆転)' : '右回り進行 (順転)'}</span>
            </div>

            {/* 現在のアクティブプレイヤー名表示 (中央上部に整理配置) */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-[#334155]/60 backdrop-blur-md rounded-xl px-3 py-1.5 border border-[#475569]/50 text-xs flex items-center gap-1.5 z-10 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
              <span>現在番: <strong className="text-violet-400">{turnIndex === 0 ? 'あなた' : `CPU ${turnIndex}`}</strong></span>
              <span className="text-gray-400">({playedThisTurn}/2枚プレイ)</span>
            </div>

            {/* 開閉可能なアクションログ（右上フローティング仕様） */}
            <div className="absolute top-4 right-6 z-40">
              {isLogOpen ? (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="w-72 sm:w-80 h-52 bg-[#0F172A]/90 backdrop-blur-md border border-violet-500/50 rounded-2xl p-3 shadow-2xl flex flex-col pointer-events-auto"
                >
                  <div className="flex items-center justify-between border-b border-[#334155]/65 pb-1.5 mb-1.5">
                    <div className="flex items-center gap-1.5 text-xxs font-bold text-gray-400 uppercase tracking-wider">
                      <RefreshCw className="w-3 h-3 text-[#8B5CF6] animate-spin-slow" />
                      <span>対戦ログ</span>
                    </div>
                    <button 
                      onClick={() => setIsLogOpen(false)}
                      className="p-1 rounded-md hover:bg-slate-800 text-gray-400 hover:text-white transition duration-150"
                      title="ログを隠す"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11px] font-mono scrollbar-thin scrollbar-thumb-slate-700">
                    {logs.map((log) => (
                      <div 
                        key={log.id} 
                        className={`p-1.5 rounded-lg border leading-tight ${
                          log.type === 'win' ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300 font-bold' :
                          log.type === 'effect' ? 'bg-violet-950/30 border-violet-500/40 text-violet-300' :
                          log.type === 'player' ? 'bg-blue-950/20 border-blue-500/30 text-blue-200' :
                          log.type === 'cpu' ? 'bg-slate-900/40 border-slate-700/60 text-gray-300' :
                          'bg-slate-950/30 border-slate-900 text-gray-400'
                        }`}
                      >
                        <span className="text-[9px] opacity-40 mr-1">{log.timestamp}</span>
                        {log.message}
                      </div>
                    ))}
                    <div ref={logEndRef} />
                  </div>
                </motion.div>
              ) : (
                <button 
                  onClick={() => setIsLogOpen(true)}
                  className="flex items-center gap-1.5 bg-[#0F172A]/90 hover:bg-[#1E293B] border border-violet-500/40 rounded-xl px-2.5 py-1.5 cursor-pointer shadow-lg text-[10px] font-bold text-violet-300 hover:border-violet-400 transition animate-fade-in"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-violet-400" />
                  <span>対戦ログ表示</span>
                  {logs.length > 0 && (
                    <span className="inline-flex items-center justify-center bg-[#8B5CF6] text-white rounded-full h-4 min-w-[16px] px-1 text-[8px] font-mono">
                      {logs.length}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* -------------------- CPU 2 (上部) -------------------- */}
            <div id="player-cpu2" className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all duration-300 ${turnIndex === 2 ? 'bg-[#8B5CF6]/15 border border-[#8B5CF6]/50 shadow-lg scale-105' : 'border border-transparent'}`}>
              <div className="flex items-center gap-2">
                <div className="p-1 px-2.5 rounded-lg bg-[#334155] border border-[#475569] text-xs font-bold text-gray-300 flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5 text-[#F59E0B]" />
                  CPU B (対面)
                </div>
                <span className="text-xs font-bold bg-[#8B5CF6] text-white px-2 py-0.5 rounded-full shadow-inner">
                  手札: {players.cpu2.length}枚
                </span>
              </div>
              
              {/* カード視覚化 */}
              <div className="flex gap-0.5 max-w-[200px] justify-center scale-90">
                {Array.from({ length: Math.min(players.cpu2.length, 12) }).map((_, i) => (
                  <div key={i} className="w-5 h-8 bg-gradient-to-br from-[#334155] to-[#1E293B] rounded border border-gray-600/40 shadow-sm -mr-2 flex-shrink-0" />
                ))}
                {players.cpu2.length > 12 && <span className="text-xxs font-mono text-gray-500 self-end ml-3">+{players.cpu2.length - 12}</span>}
              </div>
            </div>

            {/* -------------------- 中部 (CPU1 ＆ 中央ボード ＆ CPU3) -------------------- */}
            <div className="w-full flex items-center justify-between gap-4 py-8">
              
              {/* CPU 1 (左) */}
              <div id="player-cpu1" className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all duration-300 w-[120px] ${turnIndex === 1 ? 'bg-[#8B5CF6]/15 border border-[#8B5CF6]/50 shadow-lg scale-105' : 'border border-transparent'}`}>
                <div className="p-1 px-2.5 rounded-lg bg-[#334155] border border-[#475569] text-xs font-bold text-gray-300 flex flex-col items-center gap-0.5">
                  <span className="flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-[#F59E0B]" /> CPU A (左)
                  </span>
                  <span className="text-xxs text-gray-400">手札 {players.cpu1.length}枚</span>
                </div>
                <div className="flex flex-wrap gap-0.5 max-w-[80px] justify-center scale-90 mt-1">
                  {Array.from({ length: Math.min(players.cpu1.length, 8) }).map((_, i) => (
                    <div key={i} className="w-4 h-6 bg-gradient-to-br from-[#334155] to-[#1E293B] rounded border border-gray-600/40 shadow-sm -mr-1" />
                  ))}
                </div>
              </div>

              {/* 中央：捨札と山札 */}
              <div id="deck-center-area" className="flex items-center gap-10">
                
                {/* 山札（無限） */}
                <div className="flex flex-col items-center gap-2">
                  <div className="relative group select-none">
                    <div className="absolute inset-0 bg-[#8B5CF6]/20 rounded-2xl blur-md" />
                    <div className="relative w-28 h-40 bg-gradient-to-br from-[#4C1D95] via-[#2E1065] to-[#0F052D] rounded-2xl border-2 border-violet-500/60 shadow-xl flex flex-col items-center justify-center p-3">
                      {/* ロゴ状の幾何学模様 */}
                      <div className="w-12 h-12 rounded-full border-2 border-dotted border-violet-400/40 flex items-center justify-center mb-1">
                        <Layers className="w-6 h-6 text-violet-400/80 animate-pulse" />
                      </div>
                      <span className="text-xxs font-mono tracking-widest text-violet-400/90 font-bold">DECK</span>
                      <span className="text-xxs text-violet-300 opacity-60">無限山札</span>
                    </div>
                  </div>
                  <span className="text-xs text-gray-400 font-medium">山札</span>
                </div>

                {/* 捨札 (現在場に出ているカード) */}
                <div className="flex flex-col items-center gap-2">
                  <AnimatePresence mode="popLayout">
                    {activeCard && (
                      <motion.div 
                        key={activeCard.id}
                        initial={{ scale: 0.8, rotate: -8, y: -20, opacity: 0 }}
                        animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }}
                        exit={{ scale: 0.9, y: 10, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                        className={`w-28 h-40 rounded-2xl border-2 shadow-2xl flex flex-col justify-between p-3 select-none relative overflow-hidden bg-slate-900 border-white/10 ${COLOR_MAP[activeCard.color].border}`}
                      >
                        {/* カード背景の色付きドットグラデーション */}
                        <div className={`absolute -right-6 -bottom-6 w-24 h-24 rounded-full opacity-20 blur-md ${COLOR_MAP[activeCard.color].bg}`} />
                        <div className={`absolute top-2 right-2 w-2 h-2 rounded-full ${COLOR_MAP[activeCard.color].bg} shadow-md`} />

                        {/* カード上部 */}
                        <div className="flex justify-between items-start">
                          <span className={`text-xs font-bold leading-none ${COLOR_MAP[activeCard.color].text}`}>
                            {COLOR_MAP[activeCard.color].name}
                          </span>
                        </div>

                        {/* カード中央 (数字または特殊エフェクト名) */}
                        <div className="flex flex-col items-center justify-center text-center py-2 z-10">
                          {activeCard.isEffectRemoved ? (
                            <div className="flex flex-col items-center">
                              <AlertCircle className="w-8 h-8 text-gray-500 mb-1" />
                              <span className="text-[11px] font-bold text-gray-400 tracking-tighter">無効化</span>
                            </div>
                          ) : activeCard.effect ? (
                            <div className="flex flex-col items-center">
                              <Sparkles className={`w-8 h-8 ${COLOR_MAP[activeCard.color].text} mb-1`} />
                              <span className="text-sm font-black leading-tight tracking-tighter text-white">
                                {EFFECT_MAP[activeCard.effect].name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-4xl font-extrabold tracking-tight text-white leading-none">
                              {activeCard.number}
                            </span>
                          )}
                        </div>

                        {/* カード下部 */}
                        <div className="flex justify-between items-end">
                          <span className="text-[9px] text-gray-500 font-mono">
                            {activeCard.isEffectRemoved ? 'STATUS: NULL' : activeCard.effect ? 'TYPE: ACTION' : 'TYPE: NUMBER'}
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <span className="text-xs text-gray-400 font-medium">場札</span>
                </div>

              </div>

              {/* CPU 3 (右) */}
              <div id="player-cpu3" className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl transition-all duration-300 w-[120px] ${turnIndex === 3 ? 'bg-[#8B5CF6]/15 border border-[#8B5CF6]/50 shadow-lg scale-105' : 'border border-transparent'}`}>
                <div className="p-1 px-2.5 rounded-lg bg-[#334155] border border-[#475569] text-xs font-bold text-gray-300 flex flex-col items-center gap-0.5">
                  <span className="flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-[#F59E0B]" /> CPU C (右)
                  </span>
                  <span className="text-xxs text-gray-400">手札 {players.cpu3.length}枚</span>
                </div>
                <div className="flex flex-wrap gap-0.5 max-w-[80px] justify-center scale-90 mt-1">
                  {Array.from({ length: Math.min(players.cpu3.length, 8) }).map((_, i) => (
                    <div key={i} className="w-4 h-6 bg-gradient-to-br from-[#334155] to-[#1E293B] rounded border border-gray-600/40 shadow-sm -mr-1" />
                  ))}
                </div>
              </div>

            </div>
          </div>

          {/* -------------------- プレイヤー情報（下部） -------------------- */}
            <div id="player-info-strip" className="w-full flex justify-between items-center bg-[#1E293B]/60 backdrop-blur-md rounded-2xl p-4 border border-[#334155] mt-4 shadow-inner">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white border-2 border-violet-400 font-bold shadow">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="player-name-label" className="text-sm font-bold text-violet-300">あなた（プレイヤー）</h3>
                  <p className="text-xs text-gray-400">手札: {players.player.length}枚</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-xs font-semibold text-gray-300">現在のターン状態</div>
                  <div className="text-xs font-mono text-gray-400">
                    カード消費: <span className="text-violet-400 font-bold">{playedThisTurn}/2</span> 枚
                  </div>
                </div>

                {/* 自動ドローしている状態かつプレイヤーのターンの際、「パス」ボタンが有効 */}
                {turnIndex === 0 && !isCpuThinking && !winner && (
                  <button 
                    id="btn-pass"
                    onClick={handlePass}
                    className="px-4 py-2 bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 active:from-amber-700 text-white text-xs font-bold rounded-lg transition shadow flex items-center gap-1.5"
                  >
                    パス (山札から引く)
                  </button>
                )}
              </div>
            </div>

            {/* -------------------- プレイヤー手札（対戦画面内・ホバー＆インタラクション対応） -------------------- */}
            <div id="hand-section" className="w-full border-t border-[#334155]/60 pt-4 mt-2">
              <div className="max-w-[1400px] w-full mx-auto flex flex-col gap-3">
                <div className="flex justify-between items-center text-xs px-1">
                  <span className="text-gray-400 font-semibold uppercase tracking-wider">あなたの手札カード (計 {players.player.length}枚)</span>
                  <span className="text-gray-400">出せる条件: <strong className="text-[#8B5CF6]">同色</strong> or <strong className="text-[#8B5CF6]">同数</strong> or <strong className="text-[#8B5CF6]">同効果</strong></span>
                </div>

                {/* 手札カードアライン */}
                <div id="player-and-cards-shelf" className="flex flex-wrap justify-center gap-2 py-2 px-1 select-none max-h-[220px] overflow-y-auto">
                  {players.player.map((card) => {
                    const canBePlayed = canPlay(card);
                    const hasMatch = !!findMatchingPairCard(players.player, card);

                    return (
                      <div 
                        key={card.id}
                        onMouseEnter={() => handleCardInteraction(card)}
                        onMouseLeave={() => handleCardInteraction(null)}
                        onClick={() => toggleSelectCard(card)}
                        className={`group relative w-20 h-28 rounded-xl border-2 shadow-lg flex flex-col justify-between p-2 transition-all duration-300 cursor-pointer ${
                          card.isEffectRemoved ? 'bg-[#1E293B]/70 border-gray-600 text-gray-400' : 'bg-[#0F172A]'
                        } ${
                          selectedCards.some(c => c.id === card.id)
                            ? 'border-violet-400 -translate-y-4 ring-4 ring-violet-500/30 font-bold bg-[#1E293B]/80' 
                            : COLOR_MAP[card.color].border
                        } ${
                          !canBePlayed && !isDiscardSelectMode
                            ? 'opacity-40 hover:opacity-100 filter grayscale-[40%]'
                            : 'hover:-translate-y-2'
                        }`}
                      >
                        {/* カードの色ドット背景 */}
                        <div className={`absolute -right-4 -bottom-4 w-10 h-10 rounded-full opacity-10 blur-sm ${COLOR_MAP[card.color].bg}`} />

                        {/* カード上部 */}
                        <div className="flex justify-between items-start">
                          <span className={`text-[9px] font-bold ${COLOR_MAP[card.color].text}`}>
                            {COLOR_MAP[card.color].name}
                          </span>
                        </div>

                        {/* カードメイン記号 */}
                        <div className="flex flex-col items-center justify-center text-center">
                          {card.isEffectRemoved ? (
                            <div className="flex flex-col items-center">
                              <AlertCircle className="w-5 h-5 text-gray-500" />
                              <span className="text-[8px] font-extrabold text-gray-500 tracking-tight leading-none mt-1">無効</span>
                            </div>
                          ) : card.effect ? (
                            <div className="flex flex-col items-center">
                              <Sparkles className={`w-5 h-5 ${COLOR_MAP[card.color].text} mb-0.5`} />
                              <span className="text-[10px] font-black text-white leading-tight whitespace-nowrap">
                                {EFFECT_MAP[card.effect].name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-2xl font-extrabold tracking-tight text-white leading-none">
                              {card.number}
                            </span>
                          )}
                        </div>

                        {/* カード最下部(重ね出しインジケータなど) */}
                        <div className="flex justify-between items-center mt-1">
                          <span className="text-[7px] text-gray-500 font-mono">
                            {card.isEffectRemoved ? 'NULL' : card.effect ? 'ACTION' : 'NUM'}
                          </span>

                          {/* 重ね出しできるペアが存在することを視角的に通知 */}
                          {hasMatch && !card.isEffectRemoved && (
                            <div className="w-3 h-3 rounded-full bg-violet-600 border border-violet-400 flex items-center justify-center animate-bounce shadow">
                              <span className="text-[7px] text-white font-bold font-mono">2</span>
                            </div>
                          )}
                        </div>

                        {/* 出せるマーク */}
                        {canBePlayed && !isDiscardSelectMode && (
                          <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* --- アクションダイアログ（カード選択時に表示） --- */}
                <AnimatePresence>
                  {selectedCards.length > 0 && !isDiscardSelectMode && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="bg-[#1E293B] border border-[#334155] rounded-xl p-3.5 flex flex-col gap-3 shadow-2xl relative z-30 w-full"
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-[#334155] pb-2 gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-400">選択中 ({selectedCards.length}/2枚):</span>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedCards.map(c => (
                              <span key={c.id} className="text-xs font-bold text-violet-300 bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 px-2 py-0.5 rounded">
                                {getCardName(c)}
                              </span>
                            ))}
                          </div>
                        </div>
                        {selectedCards.length === 1 && findMatchingPairCard(players.player, selectedCards[0]) && !selectedCards[0].isEffectRemoved && (
                          <span className="text-xxs text-violet-400 animate-pulse font-medium">重ね出し可能なペアが手札にあります！</span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 justify-end">
                        {/* --- 1枚のみ選択している際 --- */}
                        {selectedCards.length === 1 && (
                          <>
                            <button 
                              id="btn-play-single"
                              onClick={() => handlePlayCard(selectedCards[0])}
                              disabled={!canPlay(selectedCards[0]) || turnIndex !== 0}
                              className="px-4 py-2 text-xs font-bold bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition shadow-md flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> 1枚出す
                            </button>

                            {findMatchingPairCard(players.player, selectedCards[0]) && !selectedCards[0].isEffectRemoved && (
                              <button 
                                id="btn-play-double"
                                onClick={() => handlePlayDoubleCard(selectedCards[0])}
                                disabled={!canPlay(selectedCards[0]) || turnIndex !== 0}
                                className="px-4 py-2 text-xs font-bold bg-violet-800 hover:bg-violet-700 disabled:bg-gray-700 disabled:opacity-50 text-white rounded-lg transition shadow-md flex items-center gap-1.5"
                              >
                                <Layers className="w-3.5 h-3.5" /> 本カード2枚重ねて出す (追加効果選択へ)
                              </button>
                            )}
                          </>
                        )}

                    {/* --- 2枚選択している際 --- */}
                    {selectedCards.length === 2 && (
                      <>
                        {/* 重ね出し（同じペア）の場合 */}
                        {selectedCards[0].color === selectedCards[1].color &&
                         selectedCards[0].number === selectedCards[1].number &&
                         selectedCards[0].effect === selectedCards[1].effect &&
                         !selectedCards[0].isEffectRemoved ? (
                          <button 
                            id="btn-play-double-direct"
                            onClick={() => handlePlayDoubleCard(selectedCards[0], selectedCards[1])}
                            disabled={turnIndex !== 0}
                            className="px-4 py-2 text-xs font-bold bg-violet-800 hover:bg-violet-700 text-white rounded-lg transition shadow-md flex items-center gap-1.5"
                          >
                            <Layers className="w-3.5 h-3.5" /> 2枚重ねて出す (強力追加効果へ)
                          </button>
                        ) : (
                          /* 異なるカード、かつ連続プレイ可能か？ */
                          canPlayConsecutive(selectedCards[0], selectedCards[1]).possible ? (
                            <button
                              id="btn-play-consecutive"
                              onClick={() => {
                                const order = canPlayConsecutive(selectedCards[0], selectedCards[1]).order;
                                if (order) handlePlayConsecutiveCards(order[0], order[1]);
                              }}
                              disabled={turnIndex !== 0}
                              className="px-4 py-2 text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg transition shadow-md flex items-center gap-1.5"
                            >
                              <ArrowRight className="w-3.5 h-3.5" /> 2枚連続で順番に出す
                            </button>
                          ) : (
                            <span className="text-xxs text-amber-500 self-center mr-auto">※選択した2枚は順番でも出せません</span>
                          )
                        )}

                        {/* 個別に出す選択肢 */}
                        {canPlay(selectedCards[0]) && (
                          <button
                            onClick={() => handlePlayCard(selectedCards[0])}
                            disabled={turnIndex !== 0}
                            className="px-2.5 py-1.5 text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition"
                          >
                            {getCardName(selectedCards[0])} を出す
                          </button>
                        )}
                        {canPlay(selectedCards[1]) && (
                          <button
                            onClick={() => handlePlayCard(selectedCards[1])}
                            disabled={turnIndex !== 0}
                            className="px-2.5 py-1.5 text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition"
                          >
                            {getCardName(selectedCards[1])} を出す
                          </button>
                        )}
                      </>
                    )}

                    {/* 選択解除 */}
                    <button 
                      id="btn-cancel-cardsel"
                      onClick={() => setSelectedCards([])}
                      className="px-3 py-2 text-xs font-semibold bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg transition"
                    >
                      選択解除
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    )}

      {/* --- ポップアップ：2枚重ね出し効果選択ダイアログ --- */}
      <AnimatePresence>
        {isDoubleChoiceOpen && doubleChoiceCard && (
          <div className="fixed inset-0 bg-[#000000]/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#1E293B] border-2 border-[#8B5CF6]/80 rounded-3xl p-6 max-w-lg w-full shadow-2xl relative space-y-6"
            >
              <div className="text-center space-y-2">
                <div className="mx-auto w-12 h-12 rounded-full bg-[#8B5CF6]/10 flex items-center justify-center border border-[#8B5CF6]">
                  <Sparkles className="w-6 h-6 text-[#8B5CF6]" />
                </div>
                <h3 className="text-xl font-extrabold text-white">重ね出し時の特殊効果選択</h3>
                <p className="text-xs text-gray-400">
                  「<strong>{getCardName(doubleChoiceCard)}</strong>」の2枚重ね出しトリガーに成功しました！<br/>
                  どちらの強力な追加効果を適用しますか？
                </p>
              </div>

              {/* 選択肢カード */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* 選択肢A: 効果を3倍にする */}
                <button 
                  id="btn-resolve-triple"
                  onClick={() => handleDoubleChoiceResolve('triple')}
                  disabled={doubleChoiceCard.effect === 'reverse' || doubleChoiceCard.effect === 'swap_hands'}
                  className="p-4 rounded-2xl border-2 border-[#334155] hover:border-[#8B5CF6] disabled:border-gray-800 disabled:opacity-40 bg-[#0F172A] hover:bg-violet-950/20 text-left transition group space-y-2 disabled:cursor-not-allowed"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-violet-400">選択肢 A</span>
                    <Sparkles className="w-4 h-4 text-violet-400 group-hover:animate-bounce" />
                  </div>
                  <h4 className="font-extrabold text-sm text-white">特殊効果を３倍にする</h4>
                  <p className="text-xxs text-gray-400 leading-relaxed">
                    本カードのエフェクトを3倍強く発動します。<br/>
                    {doubleChoiceCard.effect === 'skip' && '全体をスキップし自分の連続番にします。'}
                    {doubleChoiceCard.effect === 'draw2' && '次の対戦者に山札から6枚カードを追加します。'}
                    {doubleChoiceCard.effect === 'randomize_hand' && '自分以外の対戦者全員の手札をすべてランダム変化させます。'}
                    {doubleChoiceCard.effect === 'remove_effect' && '自分以外の対戦者全員が持つ特殊カードを1枚ずつ無力化させます。'}
                    {(doubleChoiceCard.effect === 'reverse' || doubleChoiceCard.effect === 'swap_hands') && 'この効果は3倍適用に対応していません（選択不可）。'}
                  </p>
                </button>

                {/* 選択肢B: 不要なカードを1枚削除 */}
                <button 
                  id="btn-resolve-delete"
                  onClick={() => handleDoubleChoiceResolve('delete')}
                  className="p-4 rounded-2xl border-2 border-[#334155] hover:border-[#8B5CF6] bg-[#0F172A] hover:bg-violet-950/20 text-left transition group space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-violet-400">選択肢 B</span>
                    <Trash2 className="w-4 h-4 text-violet-400 group-hover:animate-bounce" />
                  </div>
                  <h4 className="font-extrabold text-sm text-white">手札から1枚廃棄</h4>
                  <p className="text-xxs text-gray-400 leading-relaxed">
                    同時出し後に残っている自分の手札から、不要なものを1枚完全に削除（廃棄）して全体の枚数を減らせます。
                  </p>
                </button>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- ポップアップ：勝者確定・リザルト --- */}
      <AnimatePresence>
        {winner && (
          <div className="fixed inset-0 bg-[#000000]/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="bg-[#1E293B] border-2 border-emerald-500/80 rounded-3xl p-8 max-w-md w-full text-center space-y-6 shadow-2xl"
            >
              <div className="w-20 h-20 rounded-full bg-emerald-500/10 border-2 border-emerald-400 flex items-center justify-center mx-auto animate-bounce">
                <Sparkles className="w-10 h-10 text-emerald-400" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white">ゲーム終了</h2>
                <p className="text-lg text-emerald-300 font-bold">
                  {winner === 'player' ? '🎉 見事な勝利です！' : `🤖 CPU ${winner.toUpperCase()} の勝利です。`}
                </p>
                <p className="text-xs text-gray-400 leading-relaxed">
                  手札が0枚になったため、ゲームが終了しました。<br />
                  再度プレイする場合は、最初からボタンを押してください。
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button 
                  id="btn-win-restart"
                  onClick={initGame}
                  className="px-6 py-3 font-bold bg-emerald-600 hover:bg-emerald-500 transition text-white rounded-xl shadow-lg"
                >
                  新しく対戦を始める
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
    </div>
  );
}
