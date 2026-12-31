import { ENGINE } from '@/lib/engine';

/** How a rating is made, and what leaves the device, in the app itself and not only in the README. */
export function Method() {
  return (
    <section className="shelf method" id="method">
      <h2>How it works</h2>
      <details><summary>How a move gets its rating</summary>
        <ol>
          <li>{`${ENGINE} looks at the position before your move and after it.`}</li>
          <li>Its score becomes a chance of winning, from 0 to 100, with the curve that Lichess publishes.</li>
          <li>The points your move gives away set the rating: 2 or fewer is Excellent, 5 is Good, 10 is Inaccuracy, 20 is Mistake, more is Blunder.</li>
          <li>Then the move itself is looked at. A sound sacrifice can be Brilliant. The only good move can be Great. A trap can be Tricky. With one real choice, it is Forced.</li>
        </ol>
        <p>Accuracy also follows the formula Lichess publishes for a move. chess.com publishes only part of its method, so some moves will be rated differently there. A deeper review can change a rating too.</p>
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
