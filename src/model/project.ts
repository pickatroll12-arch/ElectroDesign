import { strToU8, strFromU8, zipSync, unzipSync } from 'fflate';
import type { Modo, Pieza, Project, ProjectInfo, Sheet, Tablero } from './types';
import { esWireTipo } from './conductores';
import { DATOS_GABINETE, medidasValidas, tableroNuevo } from '../tablero/geometria';

let contador = 0;
/** Identificador corto y único dentro del proyecto. */
export function newId(prefijo: string): string {
  contador++;
  return `${prefijo}${Date.now().toString(36)}${contador.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export const INFO_VACIA: ProjectInfo = {
  titulo: '',
  comuna: '',
  calle: '',
  escala: 'S/E',
  fecha: '',
  otros: '',
  propietario: '',
  rutPropietario: '',
  instalador: '',
  licencia: '',
  domicilio: '',
  telefono: '',
};

export const NOMBRE_MODO: Record<Modo, string> = {
  unifilar: 'Unifilar',
  multifilar: 'Multifilar',
  tablero3d: 'Tablero 3D',
};

export function newSheet(modo: Modo, numero: number): Sheet {
  const hoja: Sheet = {
    id: newId('h'),
    name: `${NOMBRE_MODO[modo]} ${numero}`,
    modo,
    format: 'A3',
    landscape: true,
    instances: [],
    wires: [],
  };
  if (modo === 'tablero3d') hoja.tablero = tableroNuevo(() => newId('p'));
  return hoja;
}

export function newProject(modo: Modo = 'unifilar'): Project {
  return {
    app: 'ElectroDesign',
    formato: 1,
    norma: 'SEC-RIC',
    info: { ...INFO_VACIA, fecha: hoy() },
    sheets: [newSheet(modo, 1)],
  };
}

function hoy(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${d.getFullYear()}`;
}

// ---------- archivo .edz ----------
// Un .edz es un zip con "proyecto.json". Más adelante llevará también imágenes,
// sin cambiar la extensión.

const ENTRADA = 'proyecto.json';

/** Última versión del formato de archivo que esta app sabe leer. */
export const FORMATO_ACTUAL = 2;

export function serializeProject(p: Project): Uint8Array {
  // Un proyecto sin tableros 3D se guarda con el formato 1, que también abren
  // las versiones anteriores de la app.
  const formato = p.sheets.some((h) => h.tablero) ? 2 : 1;
  return zipSync({ [ENTRADA]: strToU8(JSON.stringify({ ...p, formato })) }, { level: 6 });
}

export class ArchivoInvalido extends Error {}

export function parseProject(bytes: Uint8Array): Project {
  let json: string;
  try {
    const files = unzipSync(bytes);
    if (!files[ENTRADA]) throw new Error('sin proyecto.json');
    json = strFromU8(files[ENTRADA]);
  } catch {
    throw new ArchivoInvalido('El archivo no es un proyecto de ElectroDesign.');
  }
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new ArchivoInvalido('El proyecto está dañado y no se puede leer.');
  }
  return normalizar(data);
}

/** Valida un proyecto que ya viene como objeto, como el del respaldo automático. */
export const proyectoDesdeDatos = (data: unknown): Project => normalizar(data);

/** Valida y completa un proyecto leído, para que un archivo incompleto no rompa la app. */
function normalizar(data: unknown): Project {
  const d = data as Partial<Project> | null;
  if (!d || d.app !== 'ElectroDesign' || !Array.isArray(d.sheets)) {
    throw new ArchivoInvalido('El archivo no es un proyecto de ElectroDesign.');
  }
  if (typeof d.formato === 'number' && d.formato > FORMATO_ACTUAL) {
    throw new ArchivoInvalido('El proyecto fue creado con una versión más nueva de ElectroDesign.');
  }
  const sheets: Sheet[] = d.sheets.map((s, i) => ({
    id: typeof s.id === 'string' ? s.id : newId('h'),
    name: typeof s.name === 'string' ? s.name : `Hoja ${i + 1}`,
    modo: s.modo === 'multifilar' || s.modo === 'tablero3d' ? s.modo : 'unifilar',
    ...(s.modo === 'tablero3d' ? { tablero: normalizarTablero(s.tablero) } : {}),
    format: s.format ?? 'A3',
    landscape: s.landscape !== false,
    instances: Array.isArray(s.instances)
      ? s.instances
          .filter((x) => x && typeof x.id === 'string' && typeof x.sym === 'string')
          .map((x) => ({
            id: x.id,
            sym: x.sym,
            x: Number(x.x) || 0,
            y: Number(x.y) || 0,
            rot: ([0, 90, 180, 270] as const).includes(x.rot) ? x.rot : 0,
            props: x.props && typeof x.props === 'object' ? { ...x.props } : {},
          }))
      : [],
    wires: Array.isArray(s.wires)
      ? s.wires
          .filter((w) => w && typeof w.id === 'string' && w.a && w.b)
          .map((w) => ({
            id: w.id,
            a: w.a,
            b: w.b,
            via: Array.isArray(w.via) ? w.via : [],
            label: w.label ?? '',
            ...(esWireTipo(w.tipo) && w.tipo !== 'fase' ? { tipo: w.tipo } : {}),
          }))
      : [],
  }));
  if (sheets.length === 0) sheets.push(newSheet('unifilar', 1));
  return {
    app: 'ElectroDesign',
    formato: sheets.some((h) => h.tablero) ? 2 : 1,
    norma: d.norma === 'NFPA' ? 'NFPA' : 'SEC-RIC',
    info: { ...INFO_VACIA, ...(d.info ?? {}) },
    sheets,
  };
}

/** Valida el tablero 3D de una hoja. Lo que falte se completa con un gabinete nuevo. */
function normalizarTablero(data: unknown): Tablero {
  const t = data as Partial<Tablero> | null | undefined;
  if (!t || typeof t !== 'object' || !t.gabinete || !Array.isArray(t.piezas)) return tableroNuevo(() => newId('p'));
  const textos = (o: unknown): Record<string, string> => {
    const r: Record<string, string> = {};
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string') r[k] = v;
    return r;
  };
  const medida = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const piezas: Pieza[] = t.piezas
    .filter((p) => p && typeof p.id === 'string' && typeof p.item === 'string')
    .map((p) => ({
      id: p.id,
      item: p.item,
      x: medida(p.x),
      y: medida(p.y),
      rot: p.rot === 90 ? 90 : 0,
      props: textos(p.props),
    }));
  return {
    gabinete: { ...medidasValidas(t.gabinete), datos: { ...DATOS_GABINETE, ...textos(t.gabinete.datos) } },
    piezas,
  };
}
