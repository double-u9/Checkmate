'use client';
/** The wire: small signed notes passed through public Nostr relays (open protocol, no account, no cost).
 *  Kinds 20000 to 29999 are "ephemeral": relays hand them on and do not keep them. Several relays carry every
 *  note, so one that is down is not missed. Players never connect to each other, so neither sees the other's address. */
import { schnorr, secp256k1 } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://offchain.pub', 'wss://nostr.mom'];
/** Notes that relays keep: only the latest from each player for each game. */
export const STORED = 30078;
const KIND = 27642, KEY = 'checkmate.online.key';
export interface Note { id: string; pubkey: string; created_at: number; kind: number; tags: string[][]; content: string; sig: string }
export const hex = (s: string) => bytesToHex(sha256(utf8ToBytes(s)));

let secret: Uint8Array | null = null;
function key(): Uint8Array {
  if (secret) return secret;
  let k: string | null = null;
  try { k = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  secret = k && /^[0-9a-f]{64}$/.test(k) ? hexToBytes(k) : schnorr.utils.randomSecretKey();
  try { localStorage.setItem(KEY, bytesToHex(secret)); } catch { /* a new name next time */ }
  return secret;
}
export const myId = () => bytesToHex(schnorr.getPublicKey(key()));
/** A secret that only these two players can work out. */
export const shared = (them: string) => bytesToHex(secp256k1.getSharedSecret(key(), hexToBytes(`02${them}`)).slice(1));

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)), un64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export class Lock {
  private readonly k: Promise<CryptoKey>;
  constructor(phrase: string) { this.k = crypto.subtle.importKey('raw', sha256(utf8ToBytes(`checkmate key ${phrase}`)) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async shut(v: unknown) { const iv = crypto.getRandomValues(new Uint8Array(12)); return `${b64(iv)}.${b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.k, utf8ToBytes(JSON.stringify(v)) as BufferSource)))}`; }
  async open<T>(s: string): Promise<T | null> { try { const [iv, d] = s.split('.').map(un64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await this.k, d as BufferSource))) as T; } catch { return null; } }
}

type Filter = Record<string, unknown>;
interface Line { url: string; ws: WebSocket | null; tries: number; heard: number; /** Turned our notes away. */ shut?: boolean; /** Handed one of our own notes back: it carries both ways. */ round?: boolean; timer?: ReturnType<typeof setTimeout> }
class Wire {
  private lines: Line[] = [];
  private subs = new Map<string, { filter: Filter; on: (n: Note) => void }>();
  private known = new Set<string>();
  private waiting: string[] = [];
  private kept = new Map<string, () => void>();
  private later = new Map<string, string>();
  private watchers = new Set<() => void>();

  start() {
    if (this.lines.length) return;
    let urls = RELAYS;
    try { const own = localStorage.getItem('checkmate.relays'); if (own) urls = own.split(','); } catch { /* the usual ones */ }
    this.lines = urls.map((url) => ({ url, ws: null, tries: 0, heard: 0 }));
    this.lines.forEach((l) => this.dial(l));
    const wake = () => { if (document.visibilityState === 'visible') this.lines.forEach((l) => { if (!l.ws || l.ws.readyState > 1 || Date.now() - l.heard > 25_000) this.dial(l); }); };
    document.addEventListener('visibilitychange', wake); addEventListener('online', () => this.lines.forEach((l) => this.dial(l)));
    addEventListener('offline', () => this.lines.forEach((l) => l.ws?.close()));
  }
  get up() { return this.lines.filter((l) => l.ws?.readyState === 1 && !l.shut).length; }
  get round() { return this.lines.filter((l) => l.round && l.ws?.readyState === 1).length; }
  watch(f: () => void) { this.watchers.add(f); return () => this.watchers.delete(f); }
  stop() { this.lines.forEach((l) => { clearTimeout(l.timer); if (l.ws) { l.ws.onclose = l.ws.onmessage = l.ws.onopen = null; l.ws.close(); } }); this.lines = []; this.subs.clear(); this.watchers.clear(); }
  private tell() { this.watchers.forEach((f) => f()); }

  private dial(l: Line) {
    if (!this.lines.includes(l)) return;
    clearTimeout(l.timer);
    if (l.ws) { l.ws.onclose = l.ws.onmessage = l.ws.onopen = null; try { l.ws.close(); } catch { /* gone */ } }
    let ws: WebSocket;
    try { ws = new WebSocket(l.url); } catch { return; }
    l.ws = ws; l.heard = Date.now();
    ws.onopen = () => { l.tries = 0; l.shut = l.round = false; l.heard = Date.now(); this.subs.forEach((s, id) => ws.send(JSON.stringify(['REQ', id, s.filter]))); this.waiting.forEach((m) => ws.send(m)); this.waiting = []; this.later.forEach((m) => ws.send(m)); this.tell(); };
    ws.onmessage = (e) => { l.heard = Date.now(); this.read(String(e.data), l); };
    ws.onclose = () => { this.tell(); l.timer = setTimeout(() => this.dial(l), Math.min(15_000, 700 * 2 ** l.tries++)); };
  }
  private read(text: string, l: Line) {
    let m: unknown[]; try { m = JSON.parse(text); } catch { return; }
    if (m[0] === 'OK' && this.later.has(String(m[1]))) { if (m[2]) { this.kept.get(String(m[1]))?.(); this.kept.delete(String(m[1])); } return; }
    if ((m[0] === 'OK' && m[2] === false && !/^(rate-limited|duplicate)/.test(String(m[3]))) || (m[0] === 'CLOSED' && m[1] !== 'daily')) { l.shut = true; this.tell(); return; }
    if (m[0] !== 'EVENT') return;
    if (!l.round && (m[2] as Note)?.pubkey === myId()) { l.round = true; l.shut = false; this.tell(); }
    const n = m[2] as Note, sub = this.subs.get(String(m[1]));
    if (!sub || !n || this.known.has(n.id + m[1])) return;
    if (n.kind !== (sub.filter.kinds as number[])[0] || n.content.length > 20_000 || n.created_at - Date.now() / 1000 > 900 || (n.kind === KIND && Date.now() / 1000 - n.created_at > 900)) return;
    const id = hex(JSON.stringify([0, n.pubkey, n.created_at, n.kind, n.tags, n.content]));
    try { if (id !== n.id || !schnorr.verify(hexToBytes(n.sig), hexToBytes(id), hexToBytes(n.pubkey))) return; } catch { return; }
    this.known.add(n.id + m[1]); if (this.known.size > 4000) this.known = new Set([...this.known].slice(2000));
    sub.on(n);
  }
  private sign(kind: number, tags: string[][], content: string, created_at = Math.floor(Date.now() / 1000)) {
    const pubkey = myId(), id = hex(JSON.stringify([0, pubkey, created_at, kind, tags, content]));
    return { id, text: JSON.stringify(['EVENT', { id, pubkey, created_at, kind, tags, content, sig: bytesToHex(schnorr.sign(hexToBytes(id), key())) }]) };
  }
  private lastStore = 0;
  /** Leaves a note with every relay until it is replaced. `ok` is called when the first relay says it has it. */
  store(d: string, content: string, ok: () => void) {
    // Of two notes in the same second a relay may keep either, so each is dated after the one before.
    this.lastStore = Math.max(Math.floor(Date.now() / 1000), this.lastStore + 1);
    const { id, text } = this.sign(STORED, [['d', d], ['expiration', String(this.lastStore + 30 * 86_400)]], content, this.lastStore);
    this.kept.set(id, ok); this.later.set(id, text); if (this.later.size > 30) this.later.delete(this.later.keys().next().value!);
    this.lines.forEach((l) => l.ws?.readyState === 1 && l.ws.send(text));
  }
  send(tags: string[][], content: string) {
    const m = this.sign(KIND, [...tags, ['x', Math.random().toString(36).slice(2)]], content).text;
    const open = this.lines.filter((l) => l.ws?.readyState === 1);
    if (open.length) open.forEach((l) => l.ws!.send(m)); else this.waiting = [...this.waiting.slice(-3), m];
  }
  listen(id: string, filter: Filter, on: (n: Note) => void) {
    const f = { kinds: [KIND], since: Math.floor(Date.now() / 1000) - 20, ...filter };
    this.subs.set(id, { filter: f, on });
    this.lines.forEach((l) => l.ws?.readyState === 1 && l.ws.send(JSON.stringify(['REQ', id, f])));
    return () => { this.subs.delete(id); this.lines.forEach((l) => l.ws?.readyState === 1 && l.ws.send(JSON.stringify(['CLOSE', id]))); };
  }
}
export const wire = new Wire();
