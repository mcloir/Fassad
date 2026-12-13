import { useCallback, useEffect, useRef, useState } from 'react';
import type { ObjUnit, UpAxis } from '@fassad/modelo3d';
import type { ModelData, ModelResponse } from './modelTypes';

export type ModelStatus =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'error'; error: string }
  | { state: 'done'; data: ModelData };

const WORKER_FAILED = 'Não foi possível ler o modelo. Tente de novo ou exporte um arquivo menor.';

/**
 * Lê o OBJ num worker, com cancelamento. O worker é encerrado ao cancelar, ao ler de novo e ao sair da
 * tela, e o resultado de uma leitura antiga nunca sobrescreve o da nova.
 */
export function useModelImport() {
  const [status, setStatus] = useState<ModelStatus>({ state: 'idle' });
  const worker = useRef<Worker | null>(null);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(
    (bytes: Uint8Array, unit: ObjUnit, upAxis: UpAxis) => {
      stop();
      setStatus({ state: 'running' });
      const w = new Worker(new URL('./modelWorker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (e: MessageEvent<ModelResponse>) => {
        if (worker.current !== w) return;
        stop();
        const r = e.data;
        setStatus(r.ok ? { state: 'done', data: r.data } : { state: 'error', error: r.error });
      };
      w.onerror = () => {
        if (worker.current !== w) return;
        stop();
        setStatus({ state: 'error', error: WORKER_FAILED });
      };
      // Cópia dos bytes: o arquivo lido na tela continua disponível para trocar a unidade.
      w.postMessage({ bytes, unit, upAxis });
    },
    [stop],
  );

  const cancel = useCallback(() => {
    stop();
    setStatus({ state: 'idle' });
  }, [stop]);

  return { status, start, cancel };
}
