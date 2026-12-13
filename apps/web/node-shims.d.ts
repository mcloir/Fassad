// Tipos mínimos do que o plugin de build usa do Node (sem puxar @types/node para o app).
declare module 'node:crypto' {
  export function createHash(algorithm: 'sha256'): {
    update(data: string | Uint8Array): ReturnType<typeof createHash>;
    digest(encoding: 'hex'): string;
  };
}
declare module 'node:fs' {
  export function readFileSync(path: URL, encoding: 'utf8'): string;
  export function readFileSync(path: URL): Uint8Array;
  export function readdirSync(path: URL): string[];
}
