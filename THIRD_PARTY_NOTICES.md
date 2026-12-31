# What Checkmate uses from others

Checkmate itself is under the GNU AGPL v3.0, see [LICENSE](LICENSE). This page lists what it ships or was made with. It is a record, not legal advice.

## In the web app

| Part | Where | Licence | From |
| --- | --- | --- | --- |
| Stockfish 19 lite, built as stockfish.js | `frontend/public/engine/` | GPL v3, text in `COPYING.txt` beside it | https://github.com/nmrugg/stockfish.js, https://github.com/official-stockfish/Stockfish |
| Opening names and moves | `frontend/public/data/openings.json`, made by `frontend/scripts/build-openings.mjs` | Public domain (CC0) | https://github.com/lichess-org/chess-openings |
| Archivo typeface | `frontend/src/fonts/archivo.woff2` | SIL Open Font License 1.1 | https://github.com/Omnibus-Type/Archivo |
| React, React DOM, Next.js | npm | MIT | https://react.dev, https://nextjs.org |
| chess.js | npm | BSD 2-Clause | https://github.com/jhlywa/chess.js |
| Lucide icons | npm | ISC | https://lucide.dev |
| @noble/curves, @noble/hashes | npm | MIT | https://paulmillr.com/noble/ |

Exact versions are in `frontend/package-lock.json`.

## Made for this project

- Pieces, badges, animations and sounds.
- `squares.bin`, the board reader's weights. They were trained by `backend/ml/training/train_squares.py` on boards drawn by that script from existing piece sets. Those sets are not in this repository, and their licences have not been reviewed for commercial use of the weights.
- `example.jpg`, a drawn picture of a board.

## In the optional API

FastAPI, Uvicorn, Pydantic, SQLAlchemy, Loguru and aiosqlite (MIT or BSD), NumPy (BSD), OpenCV (Apache 2.0), python-multipart (Apache 2.0), python-chess (GPL v3). Versions are in `backend/requirements.txt`. Stockfish is installed separately under GPL v3.
