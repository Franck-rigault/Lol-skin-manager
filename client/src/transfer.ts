/** Transfert de la collection entre appareils : état local → code texte (compressé) → autre appareil. */
const KEY = 'lsm-static-v1';

export const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const w = stream.writable.getWriter();
  void w.write(data as BufferSource);
  void w.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

export async function makeCode(): Promise<string> {
  const raw = new TextEncoder().encode(localStorage.getItem(KEY) ?? '{}');
  if (typeof CompressionStream === 'undefined') return 'LSM0.' + b64(raw);
  return 'LSM1.' + b64(await pipe(raw, new CompressionStream('deflate-raw')));
}

/** Valide un code et le renvoie sous forme de texte JSON ; lève une erreur lisible sinon. */
export async function readCode(code: string): Promise<string> {
  const m = /(LSM[01])\.([\w-]+)/.exec(code.trim());
  if (!m) throw new Error("Ce texte n'est pas un code de collection.");
  try {
    let bytes: Uint8Array = unb64(m[2]);
    if (m[1] === 'LSM1') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    const text = new TextDecoder().decode(bytes);
    const j = JSON.parse(text);
    if (!j || !Array.isArray(j.accounts) || typeof j.owned !== 'object') throw new Error('format');
    return text;
  } catch {
    throw new Error('Code illisible ou incomplet : recopie-le en entier.');
  }
}

export async function applyCode(code: string): Promise<void> {
  localStorage.setItem(KEY, await readCode(code));
}

/** Lien « #restore=CODE » : ouvert sur un autre appareil, il propose de remplacer la collection locale. */
export async function handleRestoreHash(): Promise<boolean> {
  const m = /^#restore=(LSM[01]\.[\w-]+)$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    await readCode(m[1]);
  } catch (e) {
    alert((e as Error).message);
    return false;
  }
  if (!confirm("Ce lien contient une collection complète. Remplacer celle de ce navigateur par celle du lien ?")) return false;
  await applyCode(m[1]);
  location.reload();
  return true;
}

/* ───── Lien de consultation en lecture seule : « #view=VIEW1.… » ─────
   Il ne contient que la liste des skins possédés (et le pseudo si tu le coches) ; ouvert ailleurs, il n'écrit rien dans le navigateur. */
export interface ViewData { n?: string; s: number[] }

export async function makeViewCode(data: ViewData): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(data));
  return 'VIEW1.' + b64(await pipe(raw, new CompressionStream('deflate-raw')));
}

export async function readViewCode(code: string): Promise<ViewData> {
  const m = /^VIEW1\.([\w-]+)$/.exec(code.trim());
  if (!m) throw new Error('Lien de consultation invalide.');
  try {
    const j = JSON.parse(new TextDecoder().decode(await pipe(unb64(m[1]), new DecompressionStream('deflate-raw'))));
    if (!j || !Array.isArray(j.s)) throw new Error('format');
    return { n: typeof j.n === 'string' ? j.n.slice(0, 40) : undefined, s: j.s.filter((x: unknown): x is number => Number.isInteger(x)) };
  } catch {
    throw new Error('Lien de consultation illisible ou incomplet.');
  }
}

export const viewHash = (): string | null => /^#view=(VIEW1\.[\w-]+)$/.exec(location.hash)?.[1] ?? null;
