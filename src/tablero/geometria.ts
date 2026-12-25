// Geometría del tablero 3D: caras del gabinete, cajas de las piezas, ajuste al
// riel DIN y armado automático de rieles y canaletas. No depende del motor 3D,
// así que se prueba sin navegador.

import type { Cara, Gabinete, Pieza, Tablero } from '../model/types';
import { dimsPieza, esEnRiel, getItem, propsIniciales } from './catalogo';

/** Espesor de la chapa del gabinete y de la puerta. */
export const ESPESOR = 2;
/** Distancia del fondo interior del gabinete al frente de la placa de montaje. */
export const Z_PLACA = 14;
/** Espacio que debe quedar entre el equipo más saliente y la puerta cerrada. */
export const HOLGURA_PUERTA = 5;
/** Paso del ajuste para lo que no va en riel. */
export const PASO = 5;
/** Del borde inferior del riel de 35 mm a su eje. */
export const EJE_RIEL = 17.5;

/** Distancia entre la pared del gabinete y el borde de la placa de montaje. */
export const margenPlaca = (g: Gabinete) => (Math.min(g.ancho, g.alto) < 400 ? 20 : 30);

/** Tamaño útil de cada cara, en las coordenadas en que se guardan las piezas. */
export function caraDims(g: Gabinete, cara: Cara): { w: number; h: number } {
  if (cara === 'placa') {
    const m = margenPlaca(g);
    return { w: g.ancho - 2 * m, h: g.alto - 2 * m };
  }
  if (cara === 'puerta') return { w: g.ancho, h: g.alto };
  return { w: g.ancho, h: g.fondo };
}

export interface Caja {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const caraDe = (p: Pieza): Cara => getItem(p.item).cara;

export function cajaDe(p: Pieza): Caja {
  const d = dimsPieza(p);
  return { x: p.x, y: p.y, w: d.w, h: d.h };
}

export function seSolapan(a: Caja, b: Caja, tol = 0.5): boolean {
  return a.x + a.w > b.x + tol && b.x + b.w > a.x + tol && a.y + a.h > b.y + tol && b.y + b.h > a.y + tol;
}

/** Distancia libre entre dos cajas; 0 si se tocan o se montan. */
export function separacion(a: Caja, b: Caja): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

const redondo = (v: number) => Math.round(v * 10) / 10;

// ---------- riel DIN ----------

export const esRielHorizontal = (p: Pieza) => p.item === 'riel' && p.rot === 0;

export const vaEnRiel = (p: Pieza) => p.rot === 0 && esEnRiel(getItem(p.item), p.props);

/** Riel sobre el que está enganchada la pieza, o null si quedó suelta. */
export function rielDe(pieza: Pieza, piezas: readonly Pieza[]): Pieza | null {
  if (!vaEnRiel(pieza)) return null;
  const c = cajaDe(pieza);
  const eje = c.y + c.h / 2;
  for (const r of piezas) {
    if (!esRielHorizontal(r) || r.id === pieza.id) continue;
    const cr = cajaDe(r);
    if (Math.abs(cr.y + EJE_RIEL - eje) <= 1 && c.x >= cr.x - 1 && c.x + c.w <= cr.x + cr.w + 1) return r;
  }
  return null;
}

/** Equipos enganchados a un riel. */
export function montadasEn(riel: Pieza, piezas: readonly Pieza[]): Pieza[] {
  return piezas.filter((p) => rielDe(p, piezas)?.id === riel.id);
}

/** Cuánto sobresale la pieza desde la placa de montaje, contando el riel si va en uno. */
export function saliente(pieza: Pieza, piezas: readonly Pieza[]): number {
  const d = dimsPieza(pieza).d;
  if (!vaEnRiel(pieza)) return d;
  const riel = rielDe(pieza, piezas);
  return d + (riel ? dimsPieza(riel).d : 7.5);
}

/**
 * Rieles y canaletas que quedan debajo de un equipo de la placa y le estorban.
 * Un equipo de riel puede ir sobre un riel, pero no sobre una canaleta.
 */
export function estorbos(pieza: Pieza, piezas: readonly Pieza[]): Pieza[] {
  if (caraDe(pieza) !== 'placa' || pieza.item === 'riel' || pieza.item === 'canaleta') return [];
  const c = cajaDe(pieza);
  const enRiel = vaEnRiel(pieza);
  return piezas.filter((o) => (o.item === 'canaleta' || (o.item === 'riel' && !enRiel)) && seSolapan(cajaDe(o), c));
}

/** Espacio entre la placa de montaje y la cara interior de la puerta. */
export const fondoLibre = (g: Gabinete) => g.fondo - Z_PLACA;

// ---------- ajuste al colocar y al mover ----------

/**
 * Lleva una posición deseada a una posición válida: los equipos de riel se
 * enganchan al riel más cercano y se pegan al equipo vecino; el resto se
 * ajusta a una grilla de 5 mm dentro de su cara.
 */
export function ajustar(
  t: Tablero,
  pieza: Pieza,
  x: number,
  y: number,
  ignorar: ReadonlySet<string> = new Set(),
): { x: number; y: number } {
  const item = getItem(pieza.item);
  const d = dimsPieza(pieza);
  const cara = caraDims(t.gabinete, item.cara);
  const dentro = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));

  if (vaEnRiel(pieza)) {
    const eje = y + d.h / 2;
    let riel: Caja | null = null;
    let menor = 70;
    for (const r of t.piezas) {
      if (!esRielHorizontal(r) || ignorar.has(r.id) || r.id === pieza.id) continue;
      const cr = cajaDe(r);
      if (x + d.w < cr.x - 20 || x > cr.x + cr.w + 20) continue;
      const dist = Math.abs(cr.y + EJE_RIEL - eje);
      if (dist <= menor) {
        menor = dist;
        riel = cr;
      }
    }
    if (riel) {
      const ejeRiel = riel.y + EJE_RIEL;
      let nx = Math.min(Math.max(x, riel.x), Math.max(riel.x, riel.x + riel.w - d.w));
      let cerca = 10;
      let pegado: number | null = null;
      for (const o of t.piezas) {
        if (o.id === pieza.id || ignorar.has(o.id) || !vaEnRiel(o)) continue;
        const co = cajaDe(o);
        if (Math.abs(co.y + co.h / 2 - ejeRiel) > 1) continue;
        for (const cand of [co.x + co.w, co.x - d.w]) {
          const dist = Math.abs(cand - nx);
          if (dist < cerca && cand >= riel.x - 0.05 && cand + d.w <= riel.x + riel.w + 0.05) {
            cerca = dist;
            pegado = cand;
          }
        }
      }
      nx = pegado ?? Math.round(nx);
      return { x: redondo(nx), y: redondo(ejeRiel - d.h / 2) };
    }
  }
  return {
    x: redondo(dentro(Math.round(x / PASO) * PASO, cara.w - d.w)),
    y: redondo(dentro(Math.round(y / PASO) * PASO, cara.h - d.h)),
  };
}

/** Primer hueco libre de un riel donde cabe un equipo del ancho pedido, de izquierda a derecha. */
export function huecoEnRiel(riel: Pieza, piezas: readonly Pieza[], ancho: number): number | null {
  const cr = cajaDe(riel);
  const ocupadas = montadasEn(riel, piezas)
    .map(cajaDe)
    .sort((a, b) => a.x - b.x);
  let x = cr.x;
  for (const o of ocupadas) {
    if (o.x - x >= ancho - 0.05) return redondo(x);
    x = Math.max(x, o.x + o.w);
  }
  return cr.x + cr.w - x >= ancho - 0.05 ? redondo(x) : null;
}

// ---------- armado automático ----------

const a5 = (v: number) => Math.round(v / PASO) * PASO;
const bajo5 = (v: number) => Math.floor(v / PASO) * PASO;

/** Alto que ocupa una fila de equipos modulares con su espacio para cablear. */
const FILA = 130;

/**
 * Propone rieles DIN y canaletas para un gabinete: un marco de canaletas en el
 * borde de la placa, filas de riel y una canaleta entre fila y fila.
 */
export function estructuraAutomatica(g: Gabinete, nuevoId: () => string): Pieza[] {
  const { w: W, h: H } = caraDims(g, 'placa');
  const piezas: Pieza[] = [];
  const seccion = W < 300 ? null : W < 460 ? '25x60' : W < 700 ? '40x60' : '60x80';
  const c = seccion ? Number(seccion.split('x')[0]) : 0;
  const pon = (item: string, x: number, y: number, rot: 0 | 90, props: Record<string, string>) => {
    piezas.push({ id: nuevoId(), item, x, y, rot, props: { ...propsIniciales(getItem(item)), ...props } });
  };

  if (seccion) {
    pon('canaleta', 0, H - c, 0, { largo: String(W), seccion });
    pon('canaleta', 0, 0, 0, { largo: String(W), seccion });
    pon('canaleta', 0, c, 90, { largo: String(H - 2 * c), seccion });
    pon('canaleta', W - c, c, 90, { largo: String(H - 2 * c), seccion });
  }

  const x0 = c + 10;
  const largoRiel = Math.max(40, bajo5(W - 2 * x0));
  const yMin = c;
  const yMax = H - c;
  const util = yMax - yMin;
  const sep = seccion ? c : 20;
  const filas = Math.max(1, Math.floor((util + sep) / (FILA + sep)));
  const holgura = Math.max(0, (util - (filas * FILA + (filas - 1) * sep)) / filas);

  let y = yMax;
  for (let i = 0; i < filas; i++) {
    y -= holgura / 2;
    pon('riel', x0, a5(y - FILA / 2 - EJE_RIEL), 0, { largo: String(largoRiel) });
    y -= FILA + holgura / 2;
    if (i < filas - 1) {
      if (seccion) pon('canaleta', c, a5(y - sep), 0, { largo: String(W - 2 * c), seccion });
      y -= sep;
    }
  }
  return piezas;
}

// ---------- gabinete ----------

/** Medidas interiores mínimas y máximas que acepta el editor, en mm. */
export const LIMITES = { ancho: [200, 2400], alto: [200, 2400], fondo: [100, 1000] } as const;

export interface Medidas {
  ancho: number;
  alto: number;
  fondo: number;
}

/** Gabinetes de medidas habituales (interior, en mm). */
export const GABINETES: (Medidas & { montaje: 'Mural' | 'Autosoportado' })[] = [
  { ancho: 300, alto: 400, fondo: 150, montaje: 'Mural' },
  { ancho: 400, alto: 500, fondo: 200, montaje: 'Mural' },
  { ancho: 400, alto: 600, fondo: 200, montaje: 'Mural' },
  { ancho: 500, alto: 700, fondo: 250, montaje: 'Mural' },
  { ancho: 600, alto: 800, fondo: 250, montaje: 'Mural' },
  { ancho: 600, alto: 1000, fondo: 300, montaje: 'Mural' },
  { ancho: 800, alto: 1000, fondo: 300, montaje: 'Mural' },
  { ancho: 800, alto: 1200, fondo: 300, montaje: 'Mural' },
  { ancho: 1000, alto: 1200, fondo: 300, montaje: 'Mural' },
  { ancho: 600, alto: 1800, fondo: 400, montaje: 'Autosoportado' },
  { ancho: 800, alto: 2000, fondo: 400, montaje: 'Autosoportado' },
  { ancho: 800, alto: 2000, fondo: 600, montaje: 'Autosoportado' },
  { ancho: 1000, alto: 2000, fondo: 600, montaje: 'Autosoportado' },
  { ancho: 1200, alto: 2000, fondo: 600, montaje: 'Autosoportado' },
];

/** Datos del gabinete con que parte un tablero nuevo. */
export const DATOS_GABINETE: Record<string, string> = {
  nombre: '',
  marca: '',
  tension: '380/220 V',
  corriente: '',
  fases: '3',
  ip: 'IP41',
  ubicacion: 'Interior',
  montaje: 'Mural',
  material: 'Metálico',
  cubierta: 'Sí',
  alturaBase: '1000',
};

const limitar = (v: number, [min, max]: readonly [number, number]) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

export function medidasValidas(m: Partial<Medidas>): Medidas {
  return {
    ancho: limitar(Number(m.ancho), LIMITES.ancho),
    alto: limitar(Number(m.alto), LIMITES.alto),
    fondo: limitar(Number(m.fondo), LIMITES.fondo),
  };
}

/** Tablero nuevo: gabinete mural con sus rieles y canaletas ya armados. */
export function tableroNuevo(nuevoId: () => string, medidas: Medidas = { ancho: 600, alto: 800, fondo: 250 }): Tablero {
  const gabinete: Gabinete = { ...medidasValidas(medidas), datos: { ...DATOS_GABINETE } };
  return { gabinete, piezas: estructuraAutomatica(gabinete, nuevoId) };
}

/** El tablero solo tiene rieles y canaletas: todavía no se ha montado ningún equipo. */
export const soloEstructura = (t: Tablero) => t.piezas.every((p) => p.item === 'riel' || p.item === 'canaleta');
