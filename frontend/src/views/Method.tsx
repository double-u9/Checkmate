import { ENGINE } from '@/lib/engine';

/** How a rating is made, and what leaves the device, in the app itself and not only in the README. */
export function Method() {
  return (
    <section className="shelf method" id="method">
      
      <details><summary>How a move gets its rating</summary>
        <ol>
          <li>{`${ENGINE} looks at the position before your move and after it. Where the two looks do not agree, or a rating is close to a limit, it searches the leading moves and yours again, for longer.`}</li>
          <li>The engine is a small one and reads a clear lead about a sixth too low, so such a score is raised a little first.</li>
          <li>Its score becomes a chance of winning, from 0 to 100, with the curve that Lichess publishes.</li>
          <li>The points your move gives away set the rating: less than half a point is Best, 2 or fewer is Excellent, 5 is Good, 10 is Inaccuracy, 20 is Mistake, more is Blunder.</li>
          <li>Then the move itself is looked at, and five ratings come from there:</li>
        </ol>
        <ul>
          <li>Brilliant: a sound sacrifice of a piece, best or nearly best, while the game is still open.</li>
          <li>Great: the only good move, and not an obvious one such as taking back.</li>
          <li>Forced: the only legal move, or a plain recapture or way out of check when nothing else holds.</li>
          <li>Tricky: not the best move, but it sets a trap, and the tempting reply is wrong.</li>
          <li>Miss: the other side slipped and you had a winning position, but the move lets it go.</li>
          <li>A known opening move is Book, unless it gives away 20 points or more. Missing a mate in three or fewer, or walking into one, is never better than Inaccuracy.</li>
        </ul>
        <p>Checkmate and the only legal move are certain. Every other rating rests on how deep the engine looks, so a move close to a limit can change its rating in a deeper review.</p>
        <p>Accuracy also follows the formula Lichess publishes for a move. chess.com publishes only part of its method, so some moves will be rated differently there.</p>
        <p>In a game against the engine your moves get a quick look. The review afterwards looks deeper, and its rating is the one that counts.</p>
      </details>
      <details><summary>What stays here and what does not</summary>
        <ul>
          <li><b>Stays on this device:</b> <span>your games, your reviews, your pictures and your settings. The engine runs here too.</span></li>
          <li><b>Goes to chess.com or Lichess:</b> <span>the username you look up, and only when you press the button.</span></li>
          <li><b>Inside a link you share:</b> <span>the moves, the names and the result. Anyone with the link can read them.</span></li>
          <li><b>In online play:</b> <span>your name and clock are public in the hall. The moves travel locked, through public relays.</span></li>
          <li><b>To delete it all:</b> <span>remove a game with its button, or clear this site’s data in your browser.</span></li>
        </ul>
      </details>
    </section>
  );
}
