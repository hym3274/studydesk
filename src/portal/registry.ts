import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import BoardThumbnail from '../games/shogi/components/BoardThumbnail';
import DiscThumbnail from '../games/reversi/Board';
import ChessThumbnail from '../games/chess/Board';
import YachtThumbnail from '../games/yacht/Thumbnail';

export interface GameRegistration {
  id: string;
  name: string;
  description: string;
  genre: string;
  players: string;
  hasAudio?: boolean;
  thumbnail: string | ComponentType<{ label: string }>;
  thumbnailAlt: string;
  component: LazyExoticComponent<ComponentType>;
}

export const games: readonly GameRegistration[] = [{
  id: '01', name: '将棋', description: '相手を追い詰めると勝ちのボードゲーム',
  genre: 'ボードゲーム', players: '1〜2人', thumbnail: BoardThumbnail,
  thumbnailAlt: '先手陣の左下4×4マスを拡大した矢倉囲い',
  component: lazy(() => import('../games/shogi/ShogiHome')),
}, {
  id: '02', name: 'オセロ', description: '石をはさんで裏返す、黒と白の陣取り',
  genre: 'ボードゲーム', players: '1〜2人', thumbnail: DiscThumbnail,
  thumbnailAlt: '中央に白黒の石を置いた8×8のオセロ盤',
  component: lazy(() => import('../games/reversi/Reversi')),
}, {
  id: '03', name: 'RE:TRACE', hasAudio: true, description: '敵の編隊を突破して3つの時代を飛ぶ',
  genre: 'フライトシューティング', players: '1人・キーボード', thumbnail: new URL('../games/retrace/cover.svg', import.meta.url).href,
  thumbnailAlt: '海上のゲートへ向かう白と朱色の機体',
  component: lazy(() => import('../games/retrace/Retrace')),
}, {
  id: '04', name: 'Chess', description: '駒を動かして王を詰める、白と黒の頭脳戦',
  genre: 'ボードゲーム', players: '2人', thumbnail: ChessThumbnail,
  thumbnailAlt: '白と黒の木製駒を初期配置に並べた8×8のチェス盤',
  component: lazy(() => import('../games/chess/Chess')),
}, {
  id: '05', name: 'ヨット', hasAudio: true, description: '5つのサイコロを振り、12の役で得点を競う',
  genre: 'ダイスゲーム', players: '1〜2人', thumbnail: YachtThumbnail,
  thumbnailAlt: '革のカップから深緑のフェルトトレイへ5個のサイコロが転がり出る場面',
  component: lazy(() => import('../games/yacht/Yacht')),
}];
