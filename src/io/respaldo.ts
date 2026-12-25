// Respaldo automático del trabajo sin guardar.
//
// Los navegadores de teléfono descartan las pestañas que quedan en segundo
// plano y una página publicada se recarga cuando llega una versión nueva: sin
// esto, lo que no se alcanzó a guardar se perdería.
//
// El respaldo vive en el almacenamiento local del navegador y no sale del
// equipo. Usa dos casillas: la del trabajo en curso y la que quedó pendiente
// de una sesión anterior, que se ofrece en la pantalla de inicio hasta que se
// recupera o se descarta. Así una sesión nueva nunca pisa lo que falta recuperar.

import { useSyncExternalStore } from 'react';
import type { Project } from '../model/types';
import { proyectoDesdeDatos } from '../model/project';
import { cargarProyecto, getState, setSheet, subscribe } from '../model/store';

/** Lo que se usa de localStorage, para poder probarlo sin navegador. */
export interface Almacen {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

export interface Respaldo {
  nombre: string;
  /** Momento del último cambio respaldado, en milisegundos. */
  cuando: number;
  proyecto: Project;
  /** Carga de la página que lo escribió: sirve para reconocer un respaldo que el visor ya devolvió al recargar. */
  sesion: string;
}

export const CLAVE_ACTUAL = 'electrodesign.respaldo';
export const CLAVE_ANTERIOR = 'electrodesign.respaldo.anterior';
/** Espera entre un cambio y su respaldo, para no escribir en cada movimiento. */
export const ESPERA_RESPALDO = 1500;

let almacen: Almacen | null = null;
let pendiente: Respaldo | null = null;
/** Identifica esta carga de la página. */
let sesion = '';
let respaldarAhora: () => void = () => {};
const oyentes = new Set<() => void>();

function publicar(r: Respaldo | null) {
  pendiente = r;
  oyentes.forEach((l) => l());
}

function leer(clave: string): Respaldo | null {
  try {
    const crudo = almacen?.getItem(clave);
    if (!crudo) return null;
    const d = JSON.parse(crudo) as { nombre?: unknown; cuando?: unknown; proyecto?: unknown; sesion?: unknown };
    return {
      nombre: typeof d.nombre === 'string' && d.nombre ? d.nombre : 'Sin título.edz',
      cuando: typeof d.cuando === 'number' ? d.cuando : 0,
      proyecto: proyectoDesdeDatos(d.proyecto),
      sesion: typeof d.sesion === 'string' ? d.sesion : '',
    };
  } catch {
    return null;
  }
}

function escribir(clave: string, r: Respaldo): boolean {
  if (!almacen) return false;
  try {
    almacen.setItem(clave, JSON.stringify(r));
    return true;
  } catch {
    // Almacenamiento lleno o bloqueado: la app sigue, solo que sin respaldo.
    return false;
  }
}

function borrar(clave: string) {
  try {
    almacen?.removeItem(clave);
  } catch {
    /* sin almacenamiento no hay nada que borrar */
  }
}

/** El almacenamiento local del navegador, o null si no existe o está bloqueado. */
export function almacenDelNavegador(): Almacen | null {
  try {
    const a = window.localStorage;
    const prueba = 'electrodesign.prueba';
    a.setItem(prueba, '1');
    a.removeItem(prueba);
    return a;
  } catch {
    return null;
  }
}

/**
 * Empieza a respaldar los cambios sin guardar y deja listo, si lo hay, el
 * trabajo pendiente de la sesión anterior. Devuelve cómo detenerlo.
 */
export function iniciarRespaldo(a: Almacen | null): () => void {
  almacen = a;
  sesion = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  // Lo que dejó la sesión anterior pasa a la casilla de pendientes.
  const previo = leer(CLAVE_ACTUAL);
  if (previo && escribir(CLAVE_ANTERIOR, previo)) borrar(CLAVE_ACTUAL);
  publicar(previo ?? leer(CLAVE_ANTERIOR));

  let temporizador: ReturnType<typeof setTimeout> | null = null;
  let escrito: Project | null = null;
  let sucioAntes = getState().dirty;
  const cancelar = () => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = null;
  };
  const guardar = () => {
    cancelar();
    const s = getState();
    if (!s.dirty || s.project === escrito) return;
    if (escribir(CLAVE_ACTUAL, { nombre: s.fileName, cuando: Date.now(), proyecto: s.project, sesion })) escrito = s.project;
  };
  respaldarAhora = guardar;
  const soltar = subscribe(() => {
    const s = getState();
    if (s.dirty) {
      if (s.project !== escrito && !temporizador) temporizador = setTimeout(guardar, ESPERA_RESPALDO);
    } else if (sucioAntes) {
      // Se guardó en un archivo o se decidió perder los cambios: el respaldo ya no hace falta.
      cancelar();
      borrar(CLAVE_ACTUAL);
      escrito = null;
    }
    sucioAntes = s.dirty;
  });
  return () => {
    soltar();
    cancelar();
    respaldarAhora = () => {};
  };
}

/** Escribe de inmediato lo que esté pendiente: al ocultarse o cerrarse la página. */
export function vaciarRespaldo() {
  respaldarAhora();
}

/** Trabajo sin guardar de una sesión anterior, o null. */
export function useRespaldoPendiente(): Respaldo | null {
  return useSyncExternalStore(
    (l) => {
      oyentes.add(l);
      return () => oyentes.delete(l);
    },
    () => pendiente,
  );
}

export const respaldoPendiente = () => pendiente;

/** Abre el trabajo pendiente, que queda marcado como sin guardar. */
export function recuperarRespaldo(): boolean {
  const r = pendiente;
  if (!r) return false;
  cargarProyecto(r.proyecto, r.nombre, null, true);
  // Pasa a ser el trabajo en curso antes de soltar la casilla de pendientes.
  respaldarAhora();
  borrar(CLAVE_ANTERIOR);
  publicar(null);
  return true;
}

export function descartarRespaldo() {
  borrar(CLAVE_ANTERIOR);
  publicar(null);
}

/** Fecha y hora cortas para mostrar de cuándo es un respaldo. */
export function fechaRespaldo(cuando: number): string {
  if (!cuando) return '';
  const f = new Date(cuando);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getDate())}-${dos(f.getMonth() + 1)}-${f.getFullYear()} a las ${dos(f.getHours())}:${dos(f.getMinutes())}`;
}

// ---------- recarga de la página publicada ----------

/** Lo que ofrece el visor de una página publicada para conservar el estado al recargarla. */
export interface Recarga {
  snapshot?: (estado: () => unknown) => void;
  ready?: (alVolver: (datos: unknown) => void) => void;
  data?: unknown;
}

/**
 * Cuando la app corre como página publicada, el visor la recarga al llegar una
 * versión nueva. Se le entrega el proyecto abierto para volver al mismo punto.
 */
export function conectarRecarga(recarga: Recarga | undefined) {
  if (!recarga) return;
  const volver = (datos: unknown) => {
    try {
      const e = (datos as { electrodesign?: { nombre?: unknown; sucio?: unknown; hoja?: unknown; sesion?: unknown; proyecto?: unknown } } | null)
        ?.electrodesign;
      // Si la persona ya abrió algo, no se le cambia por lo que había antes.
      if (!e?.proyecto || getState().pantalla === 'editor') return;
      const proyecto = proyectoDesdeDatos(e.proyecto);
      cargarProyecto(proyecto, typeof e.nombre === 'string' && e.nombre ? e.nombre : 'Sin título.edz', null, e.sucio === true);
      if (proyecto.sheets.some((h) => h.id === e.hoja)) setSheet(e.hoja as string);
      // El respaldo que dejó esa misma carga de la página es una copia más vieja de lo que
      // acaba de volver: ofrecerlo en el inicio sería ofrecer dos veces el mismo trabajo.
      if (pendiente?.sesion && pendiente.sesion === e.sesion) descartarRespaldo();
      respaldarAhora();
    } catch {
      /* un estado ilegible no impide abrir la app */
    }
  };
  try {
    recarga.snapshot?.(() => {
      const s = getState();
      return s.pantalla === 'editor' ? { electrodesign: { nombre: s.fileName, sucio: s.dirty, hoja: s.sheetId, sesion, proyecto: s.project } } : {};
    });
    if (recarga.ready) recarga.ready(volver);
    else volver(recarga.data);
  } catch {
    /* sin visor no hay nada que conservar */
  }
}
