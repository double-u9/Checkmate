/** One line of a score sheet: its number, which the style counts, a plain name, what it is, and sometimes how far you are. */
export function Row({ name, what, tag, href, onClick }: { name: string; what: string; tag?: string; href?: string; onClick?: () => void }) {
  const inner = <><b>{name}</b><small>{what}</small>{tag && <em>{tag}</em>}</>;
  return <li>{href ? <a className="entry" href={href}>{inner}</a> : <button type="button" className="entry" onClick={onClick}>{inner}</button>}</li>;
}
