import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Storage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}

const root = () => process.env.UPLOAD_DIR || path.join(process.cwd(), ".data", "uploads");

/** Local disk. Keys are built from database ids, never from user input. */
const disk: Storage = {
  async put(key, bytes) {
    const file = path.join(root(), key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  },
  async get(key) {
    return readFile(path.join(root(), key)).catch(() => null);
  },
  async remove(key) {
    await rm(path.join(root(), key), { force: true });
  },
};

/** A private Supabase Storage bucket. The service key stays on the server. */
function supabase(url: string, key: string): Storage {
  const bucket = process.env.SUPABASE_BUCKET || "uploads";
  const object = (path: string, init: RequestInit = {}) =>
    fetch(`${url.replace(/\/$/, "")}/storage/v1/object/${bucket}/${path}`, {
      ...init,
      headers: { authorization: `Bearer ${key}`, apikey: key, ...init.headers },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  return {
    async put(path, bytes) {
      const res = await object(path, { method: "POST", body: new Uint8Array(bytes), headers: { "content-type": "application/octet-stream", "x-upsert": "true" } });
      if (!res.ok) throw new Error(`Storage upload failed: HTTP ${res.status}`);
    },
    async get(path) {
      const res = await object(path);
      return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    },
    async remove(path) {
      const res = await object(path, { method: "DELETE" });
      // A file that is already gone is not an error; anything else must be seen,
      // because erasure requests depend on it.
      if (!res.ok && res.status !== 404 && !(await res.text()).includes("not_found")) throw new Error(`Storage delete failed: HTTP ${res.status}`);
    },
  };
}

function choose(): Storage {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  return url && key ? supabase(url, key) : disk;
}

export const storage: Storage = {
  put: (path, bytes) => choose().put(path, bytes),
  get: (path) => choose().get(path),
  remove: (path) => choose().remove(path),
};
