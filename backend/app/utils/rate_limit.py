"""A sliding-window request limiter kept in memory."""

import time
from collections import deque


class RateLimiter:
    def __init__(self, limit: int, window: float, clock=time.monotonic):
        self.limit, self.window, self.clock = limit, window, clock
        self.hits: dict[str, deque[float]] = {}
        self._swept = clock()

    def retry_after(self, client: str) -> int:
        """0 when the request may go ahead, otherwise the seconds to wait."""
        now = self.clock()
        if now - self._swept > self.window:
            # Forget visitors who left, or the table grows for as long as the server runs.
            self.hits = {k: v for k, v in self.hits.items() if v and now - v[-1] < self.window}
            self._swept = now
        seen = self.hits.setdefault(client, deque())
        while seen and now - seen[0] >= self.window:
            seen.popleft()
        if len(seen) >= self.limit:
            return max(1, int(self.window - (now - seen[0])) + 1)
        seen.append(now)
        return 0
