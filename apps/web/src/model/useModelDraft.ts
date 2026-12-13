import { useDeferredValue, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  addFloorLines,
  interpretDrawing,
  PROJECTED_LAYER_MAP,
} from '@fassad/core';
import { FILE_TOO_LARGE_OBJ, MAX_OBJ_BYTES, type ObjUnit, type UpAxis } from '@fassad/modelo3d';
import { readChosenBytes } from '../ui/file';
import { parseDecimal } from '../ui/format';
import type { Role, Roles } from '../routes/ModelPanels';
import type { ModelData } from './modelTypes';
import { useModelImport } from './useModelImport';

const NO_ROLES: Roles = new Map();

/** Cotas de piso digitadas (mm, separadas por `;`). `null` se alguma não for número. */
export function parseFloors(text: string): number[] | null {
  if (text.trim() === '') return [];
  const out: number[] = [];
  for (const part of text.split(';')) {
    const n = parseDecimal(part);
    if (n === null) return null;
    out.push(n);
  }
  return out;
}

/** Estado do assistente de OBJ: arquivo, unidade, papéis das superfícies, pisos e a elevação que resulta. */
export function useModelDraft() {
  const { status, projection: proj, start, project, cancel } = useModelImport();
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileError, setFileError] = useState('');
  const [unit, setUnit] = useState<ObjUnit | ''>('');
  const [upAxis, setUpAxis] = useState<UpAxis | ''>('');
  const [picked, setPicked] = useState<{ of: ModelData | null; map: Roles }>({
    of: null,
    map: NO_ROLES,
  });
  const [floors, setFloors] = useState('');
  const [invert, setInvert] = useState(false);

  const data = status.state === 'done' ? status.data : null;
  // Os papéis valem para a leitura atual: ao ler de novo (outra unidade ou arquivo), recomeçam.
  const roles = picked.of === data ? picked.map : NO_ROLES;
  useEffect(() => {
    if (bytes && unit && upAxis) start(bytes, unit, upAxis);
  }, [bytes, unit, upAxis, start]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const read = await readChosenBytes(file, MAX_OBJ_BYTES, FILE_TOO_LARGE_OBJ);
    if ('error' in read) return setFileError(read.error);
    setFileError('');
    setBytes(read.bytes);
  };
  /** Pede a geometria ao worker (contorno e vãos); sem contorno, limpa. */
  const requestGeometry = (map: Roles, flip: boolean) => {
    const ids = (role: Role) => [...map].filter(([, r]) => r === role).map(([id]) => id);
    const contorno = ids('contorno');
    project(
      contorno.length === 0 ? null : { contorno, vaos: ids('vao'), pisosMm: [], invert: flip },
    );
  };
  const setRole = (id: number, role: Role) => {
    const next = new Map(roles);
    if (role) next.set(id, role);
    else next.delete(id);
    setPicked({ of: data, map: next });
    requestGeometry(next, invert);
  };
  const flip = (value: boolean) => {
    setInvert(value);
    requestGeometry(roles, value);
  };

  // A projeção acompanha a digitação das cotas sem travar a tela a cada tecla.
  const deferredFloors = useDeferredValue(floors);
  const pisos = useMemo(() => parseFloors(deferredFloors), [deferredFloors]);
  // A geometria vem do worker (uma por mudança de papel ou lado); as cotas de piso entram aqui, baratas.
  const geometry = proj.state === 'done' ? proj.result : null;
  const projection = useMemo(() => {
    if (!geometry?.ok || pisos === null) return geometry;
    const drawing = addFloorLines(geometry.value.drawing, pisos);
    return drawing.ok
      ? { ok: true as const, value: { ...geometry.value, drawing: drawing.value } }
      : drawing;
  }, [geometry, pisos]);
  const layout = useMemo(
    () =>
      projection?.ok
        ? interpretDrawing(projection.value.drawing, PROJECTED_LAYER_MAP, {
            unit: 'mm',
            originX: null,
            originY: null,
          })
        : null,
    [projection],
  );
  const error = fileError || (status.state === 'error' ? status.error : '');
  return {
    status,
    bytes,
    data,
    error,
    unit,
    upAxis,
    roles,
    floors,
    invert,
    pisos,
    projection,
    layout,
    cancel,
    onFile,
    setUnit,
    setUpAxis,
    setRole,
    setFloors,
    setInvert: flip,
    calculating: proj.state === 'running',
  };
}
