import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectionInput } from '@fassad/core';
import type { ObjUnit, UpAxis } from '@fassad/modelo3d';
import type { ModelData, ModelResponse, ProjectionResult } from './modelTypes';

export type ModelStatus =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'error'; error: string }
  | { state: 'done'; data: ModelData };

export type ProjectionStatus =
  { state: 'idle' } | { state: 'running' } | { state: 'done'; result: ProjectionResult };

const WORKER_FAILED = 'Não foi possível ler o modelo. Tente de novo ou exporte um arquivo menor.';

/**
 * Lê o OBJ e projeta as superfícies num worker, com cancelamento. O worker é encerrado ao cancelar, ao
 * ler de novo e ao sair da tela; a resposta de uma leitura ou projeção antiga nunca sobrescreve a nova.
 */
export function useModelImport() {
  const [status, setStatus] = useState<ModelStatus>({ state: 'idle' });
  const [projection, setProjection] = useState<ProjectionStatus>({ state: 'idle' });
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(
    (bytes: Uint8Array, unit: ObjUnit, upAxis: UpAxis) => {
      stop();
      seq.current++;
      setStatus({ state: 'running' });
      setProjection({ state: 'idle' });
      const w = new Worker(new URL('./modelWorker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (e: MessageEvent<ModelResponse>) => {
        if (worker.current !== w) return;
        const r = e.data;
        if (r.kind === 'projected') {
          if (r.seq === seq.current) setProjection({ state: 'done', result: r.result });
          return;
        }
        if (r.ok) setStatus({ state: 'done', data: r.data });
        else {
          stop();
          setStatus({ state: 'error', error: r.error });
        }
      };
      w.onerror = () => {
        if (worker.current !== w) return;
        stop();
        setStatus({ state: 'error', error: WORKER_FAILED });
      };
      w.postMessage({ kind: 'load', bytes, unit, upAxis });
    },
    [stop],
  );

  /** Projeta as superfícies escolhidas; `null` limpa. Só vale a resposta da última chamada. */
  const project = useCallback((input: ProjectionInput | null) => {
    const n = ++seq.current;
    if (!input || !worker.current) return setProjection({ state: 'idle' });
    setProjection({ state: 'running' });
    worker.current.postMessage({ kind: 'project', seq: n, input });
  }, []);

  const cancel = useCallback(() => {
    stop();
    seq.current++;
    setStatus({ state: 'idle' });
    setProjection({ state: 'idle' });
  }, [stop]);

  return { status, projection, start, project, cancel };
}
