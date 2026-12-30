'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="notice" role="alert">
      <h1>That move broke something</h1>
      <p>Your saved games are still here.</p>
      <div className="row"><button className="btn red" onClick={reset}>Try again</button><button className="btn" onClick={() => { location.hash = '#/'; reset(); }}>Back to start</button></div>
    </div>
  );
}
