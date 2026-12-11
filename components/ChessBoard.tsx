/**
 * Echiquier decoratif en perspective (CSS pur, aucune image).
 * Lumiere unique venant d'en haut a gauche : degrades des cases et ombres des pieces orientes pareil.
 * Le cavalier blanc glisse g1 -> f3 en boucle (desactive avec prefers-reduced-motion).
 */
const FILES = 'abcdefgh';

type Piece = { square: string; glyph: string; side: 'white' | 'black'; moving?: boolean };

const PIECES: Piece[] = [
  { square: 'e8', glyph: '♚', side: 'black' },
  { square: 'd8', glyph: '♛', side: 'black' },
  { square: 'h8', glyph: '♜', side: 'black' },
  { square: 'c6', glyph: '♞', side: 'black' },
  { square: 'c5', glyph: '♝', side: 'black' },
  { square: 'e5', glyph: '♟', side: 'black' },
  { square: 'e4', glyph: '♙', side: 'white' },
  { square: 'd3', glyph: '♙', side: 'white' },
  { square: 'g1', glyph: '♞', side: 'white', moving: true },
  { square: 'e1', glyph: '♚', side: 'white' },
  { square: 'd1', glyph: '♛', side: 'white' },
  { square: 'a1', glyph: '♜', side: 'white' }
];

function position(square: string) {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return { left: `${file * 12.5}%`, top: `${(8 - rank) * 12.5}%` };
}

export function ChessBoard() {
  return (
    <div className="chessboard-scene" aria-hidden>
      <div className="chessboard-shadow" />
      <div className="chessboard">
        <div className="chessboard-grid">
          {Array.from({ length: 64 }, (_, i) => {
            const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1;
            return <span key={i} className={dark ? 'square-dark' : 'square-light'} />;
          })}
        </div>
        <div className="chessboard-pieces">
        {PIECES.map((piece) => (
          <span
            key={piece.square}
            className={`chess-piece ${piece.side === 'white' ? 'piece-white' : 'piece-black'} ${piece.moving ? 'piece-moving' : ''}`}
            style={position(piece.square)}
          >
            <span className="chess-piece-glyph">{piece.glyph}&#xFE0E;</span>
          </span>
        ))}
        </div>
      </div>
    </div>
  );
}
