import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Storage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}

const root = () => process.env.UPLOAD_DIR || path.join(process.cwd(), ".data", "uploads");

/** Local disk. Keys are built from database ids, never from user input. */
export const storage: Storage = {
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
