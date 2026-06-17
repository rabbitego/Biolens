/**
 * Global type augmentations for BioLens.
 * Declares the `window.electronAPI` bridge exposed by electron/preload.js,
 * so every component gets correct types without importing a helper module.
 */

export {};

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export interface ElectronFile {
  path: string;
  name: string;
  content: string;
}

export interface ElectronAPI {
  // ── File I/O ────────────────────────────────────────────────────────────
  openFile: (
    filters?: Array<{ name: string; extensions: string[] }>
  ) => Promise<ElectronFile[] | null>;

  saveFile: (
    defaultName: string,
    filters?: Array<{ name: string; extensions: string[] }>
  ) => Promise<string | null>;

  readFile: (filePath: string) => Promise<string | null>;

  writeFile: (filePath: string, content: string) => Promise<boolean>;

  // ── Shell ────────────────────────────────────────────────────────────────
  openExternal: (url: string) => Promise<void>;

  // ── App metadata ─────────────────────────────────────────────────────────
  getVersion: () => Promise<string>;
  getPath: (name: string) => Promise<string>;

  // ── Window controls ───────────────────────────────────────────────────────
  minimize: () => void;
  maximize: () => void;
  close: () => void;
}
