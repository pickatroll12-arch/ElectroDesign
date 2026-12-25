import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../model/types';
import { __reset, addSheet, getState, irA, marcarGuardado, proyectoNuevo } from '../model/store';
import { colocarEnLibre } from '../tablero/acciones';
import {
  CLAVE_ACTUAL,
  CLAVE_ANTERIOR,
  ESPERA_RESPALDO,
  conectarRecarga,
  descartarRespaldo,
  fechaRespaldo,
  iniciarRespaldo,
  recuperarRespaldo,
  respaldoPendiente,
  vaciarRespaldo,
  type Almacen,
} from './respaldo';

/** Almacenamiento en memoria, como el del navegador. */
function memoria(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  const almacen: Almacen = {
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
  return { datos, almacen };
}

const piezasDe = (p: Project) => p.sheets[0].tablero?.piezas.filter((q) => q.item === 'mcb').length ?? 0;
const guardado = (datos: Map<string, string>, clave: string) => {
  const crudo = datos.get(clave);
  return crudo ? (JSON.parse(crudo) as { nombre: string; cuando: number; proyecto: Project }) : null;
};

describe('respaldo automático', () => {
  let detener = () => {};

  beforeEach(() => {
    vi.useFakeTimers();
    __reset();
  });

  afterEach(() => {
    detener();
    vi.useRealTimers();
  });

  it('respalda los cambios sin guardar después de una pausa', () => {
    const { datos, almacen } = memoria();
    detener = iniciarRespaldo(almacen);
    proyectoNuevo('tablero3d');
    vi.advanceTimersByTime(ESPERA_RESPALDO * 2);
    expect(datos.has(CLAVE_ACTUAL)).toBe(false);

    colocarEnLibre('mcb');
    expect(datos.has(CLAVE_ACTUAL)).toBe(false);
    colocarEnLibre('mcb');
    vi.advanceTimersByTime(ESPERA_RESPALDO);
    const r = guardado(datos, CLAVE_ACTUAL);
    expect(r?.nombre).toBe('Sin título.edz');
    expect(r && piezasDe(r.proyecto)).toBe(2);
    expect(respaldoPendiente()).toBeNull();
  });

  it('lo borra cuando el proyecto se guarda en un archivo', () => {
    const { datos, almacen } = memoria();
    detener = iniciarRespaldo(almacen);
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vi.advanceTimersByTime(ESPERA_RESPALDO);
    expect(datos.has(CLAVE_ACTUAL)).toBe(true);
    marcarGuardado('tablero.edz', null);
    expect(datos.has(CLAVE_ACTUAL)).toBe(false);
    // Un cambio posterior vuelve a respaldarse, ya con el nombre del archivo.
    colocarEnLibre('mcb');
    vi.advanceTimersByTime(ESPERA_RESPALDO);
    expect(guardado(datos, CLAVE_ACTUAL)?.nombre).toBe('tablero.edz');
  });

  it('escribe de inmediato cuando la página se oculta', () => {
    const { datos, almacen } = memoria();
    detener = iniciarRespaldo(almacen);
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vaciarRespaldo();
    expect(piezasDe(guardado(datos, CLAVE_ACTUAL)!.proyecto)).toBe(1);
  });

  it('ofrece el trabajo de la sesión anterior y la sesión nueva no lo pisa', () => {
    // Sesión anterior: quedó un tablero con tres disyuntores sin guardar.
    const { datos, almacen } = memoria();
    detener = iniciarRespaldo(almacen);
    proyectoNuevo('tablero3d');
    for (let i = 0; i < 3; i++) colocarEnLibre('mcb');
    marcarGuardado('bombas.edz', null);
    colocarEnLibre('mcb');
    vaciarRespaldo();
    detener();

    // La página se vuelve a abrir.
    __reset();
    detener = iniciarRespaldo(almacen);
    expect(respaldoPendiente()?.nombre).toBe('bombas.edz');
    expect(datos.has(CLAVE_ACTUAL)).toBe(false);
    expect(datos.has(CLAVE_ANTERIOR)).toBe(true);

    // Se empieza otro proyecto sin recuperar: el pendiente sigue ahí.
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vi.advanceTimersByTime(ESPERA_RESPALDO);
    expect(piezasDe(guardado(datos, CLAVE_ACTUAL)!.proyecto)).toBe(1);
    expect(piezasDe(guardado(datos, CLAVE_ANTERIOR)!.proyecto)).toBe(4);

    // Al recuperarlo queda abierto, marcado como sin guardar, y pasa a ser el trabajo en curso.
    expect(recuperarRespaldo()).toBe(true);
    expect(getState()).toMatchObject({ pantalla: 'editor', fileName: 'bombas.edz', dirty: true, filePath: null });
    expect(piezasDe(getState().project)).toBe(4);
    expect(respaldoPendiente()).toBeNull();
    expect(datos.has(CLAVE_ANTERIOR)).toBe(false);
    expect(piezasDe(guardado(datos, CLAVE_ACTUAL)!.proyecto)).toBe(4);
    expect(recuperarRespaldo()).toBe(false);
  });

  it('descartar quita el trabajo pendiente', () => {
    const { datos, almacen } = memoria();
    detener = iniciarRespaldo(almacen);
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vaciarRespaldo();
    detener();
    __reset();
    detener = iniciarRespaldo(almacen);
    expect(respaldoPendiente()).not.toBeNull();
    descartarRespaldo();
    expect(respaldoPendiente()).toBeNull();
    expect(datos.size).toBe(0);
  });

  it('sin almacenamiento, o con uno que falla, la app sigue funcionando', () => {
    detener = iniciarRespaldo(null);
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vi.advanceTimersByTime(ESPERA_RESPALDO);
    vaciarRespaldo();
    expect(respaldoPendiente()).toBeNull();
    detener();

    const roto: Almacen = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('lleno');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    };
    __reset();
    detener = iniciarRespaldo(roto);
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    expect(() => vi.advanceTimersByTime(ESPERA_RESPALDO)).not.toThrow();
    expect(() => marcarGuardado('a.edz', null)).not.toThrow();
    expect(piezasDe(getState().project)).toBe(1);
  });

  it('ignora un respaldo dañado', () => {
    const { almacen } = memoria({ [CLAVE_ACTUAL]: '{"nombre":"x.edz","proyecto":{"app":"otra cosa"}}', [CLAVE_ANTERIOR]: 'no es json' });
    detener = iniciarRespaldo(almacen);
    expect(respaldoPendiente()).toBeNull();
  });

  it('escribe la fecha del respaldo de forma corta', () => {
    expect(fechaRespaldo(new Date(2026, 11, 24, 9, 5).getTime())).toBe('24-12-2026 a las 09:05');
    expect(fechaRespaldo(0)).toBe('');
  });
});

describe('recarga de la página publicada', () => {
  beforeEach(() => __reset());

  it('entrega el proyecto abierto y vuelve al mismo punto', () => {
    let foto: (() => unknown) | null = null;
    conectarRecarga({ snapshot: (f) => (foto = f), ready: () => {} });
    expect((foto as unknown as () => unknown)()).toEqual({});

    proyectoNuevo('unifilar');
    addSheet('tablero3d');
    colocarEnLibre('mcb');
    const hoja = getState().sheetId;
    const datos = JSON.parse(JSON.stringify((foto as unknown as () => unknown)()));

    // La página se recarga y el visor devuelve lo que se le entregó.
    __reset();
    conectarRecarga({ snapshot: () => {}, ready: (alVolver) => alVolver(datos) });
    expect(getState()).toMatchObject({ pantalla: 'editor', dirty: true, fileName: 'Sin título.edz', sheetId: hoja });
    expect(getState().project.sheets).toHaveLength(2);
    expect(getState().project.sheets[1].tablero?.piezas.some((p) => p.item === 'mcb')).toBe(true);
  });

  it('al volver de una recarga no ofrece dos veces el mismo trabajo, pero sí uno de antes', () => {
    const { datos, almacen } = memoria();
    const cargar = (alVolver?: unknown) => {
      let foto: () => unknown = () => ({});
      const detener = iniciarRespaldo(almacen);
      conectarRecarga({ snapshot: (f) => (foto = f), ready: (cb) => alVolver !== undefined && cb(alVolver) });
      return { detener, foto: () => JSON.parse(JSON.stringify(foto())) as unknown };
    };

    // Primera carga: queda un tablero sin guardar y la página se descarta (no hay visor que lo devuelva).
    let pagina = cargar();
    proyectoNuevo('tablero3d');
    colocarEnLibre('mcb');
    vaciarRespaldo();
    pagina.detener();
    __reset();

    // Segunda carga: se ofrece el de antes; se empieza otro tablero y llega una versión nueva de la página.
    pagina = cargar();
    expect(piezasDe(respaldoPendiente()!.proyecto)).toBe(1);
    proyectoNuevo('tablero3d');
    for (let i = 0; i < 3; i++) colocarEnLibre('mcb');
    const devuelto = pagina.foto();
    pagina.detener();
    __reset();

    // Tercera carga: el visor devuelve el tablero de tres. No había alcanzado a respaldarse,
    // así que el pendiente sigue siendo el de la primera carga, que es otro trabajo: se conserva.
    pagina = cargar(devuelto);
    expect(piezasDe(getState().project)).toBe(3);
    expect(getState().dirty).toBe(true);
    expect(piezasDe(respaldoPendiente()!.proyecto)).toBe(1);
    expect(piezasDe(guardado(datos, CLAVE_ACTUAL)!.proyecto)).toBe(3);
    colocarEnLibre('mcb');
    vaciarRespaldo();
    const otraVez = pagina.foto();
    pagina.detener();
    __reset();

    // Cuarta carga: ahora el respaldo pendiente es el mismo trabajo que el visor devuelve. No se ofrece.
    pagina = cargar(otraVez);
    expect(piezasDe(getState().project)).toBe(4);
    expect(respaldoPendiente()).toBeNull();
    expect(datos.has(CLAVE_ANTERIOR)).toBe(false);
    expect(piezasDe(guardado(datos, CLAVE_ACTUAL)!.proyecto)).toBe(4);
    pagina.detener();
  });

  it('no cambia lo que la persona ya abrió, ni falla con datos ilegibles', () => {
    proyectoNuevo('tablero3d');
    const actual = getState().project;
    conectarRecarga({ data: { electrodesign: { proyecto: { app: 'ElectroDesign', sheets: [] } } } });
    expect(getState().project).toBe(actual);

    irA('inicio');
    expect(() => conectarRecarga({ ready: (alVolver) => alVolver({ electrodesign: { proyecto: 'roto' } }) })).not.toThrow();
    expect(() => conectarRecarga({ data: null })).not.toThrow();
    expect(() => conectarRecarga(undefined)).not.toThrow();
    expect(getState().pantalla).toBe('inicio');
  });
});
