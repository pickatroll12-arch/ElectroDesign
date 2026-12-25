// Modelo de datos del proyecto. Todas las medidas están en milímetros de papel.

import type { WireTipo } from './conductores';

export interface Pt {
  x: number;
  y: number;
}

export type Rot = 0 | 90 | 180 | 270;

/** Un símbolo colocado en una hoja. (x, y) es la esquina superior izquierda sin rotar. */
export interface Instance {
  id: string;
  sym: string;
  x: number;
  y: number;
  rot: Rot;
  props: Record<string, string>;
}

/** Extremo de un conductor: unido a un borne de un símbolo, o libre en un punto. */
export type End = { inst: string; port: string } | Pt;

export interface Wire {
  id: string;
  a: End;
  b: End;
  /** Puntos intermedios fijados por el usuario. */
  via: Pt[];
  /** Texto del tramo: sección, cantidad, canalización (RIC N°18, 6.3.15.2). */
  label: string;
  /** Fase si no se indica. */
  tipo?: WireTipo;
}

export type FormatId = '4A0' | '2A0' | 'A0' | 'A1' | 'A2' | 'A3' | 'A4';
export type Modo = 'unifilar' | 'multifilar' | 'tablero3d';

/** Cara del gabinete donde se monta una pieza: placa de montaje, puerta o pared inferior. */
export type Cara = 'placa' | 'puerta' | 'base';

/**
 * Un equipo o elemento de montaje del tablero 3D. (x, y) es su esquina inferior
 * izquierda sobre la cara donde va montado, en milímetros reales, con y hacia arriba
 * (en la pared inferior, y es la distancia desde el fondo del gabinete).
 */
export interface Pieza {
  id: string;
  /** Identificador en el catálogo de equipos. */
  item: string;
  x: number;
  y: number;
  rot: 0 | 90;
  props: Record<string, string>;
}

export interface Gabinete {
  /** Medidas interiores en milímetros. */
  ancho: number;
  alto: number;
  fondo: number;
  /** Datos de la placa de características y de la instalación. */
  datos: Record<string, string>;
}

/** Contenido de una hoja del modo simulador 3D. */
export interface Tablero {
  gabinete: Gabinete;
  piezas: Pieza[];
}

export interface Sheet {
  id: string;
  name: string;
  modo: Modo;
  format: FormatId;
  landscape: boolean;
  instances: Instance[];
  wires: Wire[];
  /** Solo en las hojas del modo simulador 3D. */
  tablero?: Tablero;
}

/** Datos del rotulado, figura 18.2.2 del RIC N°18. */
export interface ProjectInfo {
  titulo: string;
  comuna: string;
  calle: string;
  escala: string;
  fecha: string;
  otros: string;
  propietario: string;
  rutPropietario: string;
  instalador: string;
  licencia: string;
  domicilio: string;
  telefono: string;
}

export type Norma = 'SEC-RIC' | 'NFPA';

export interface Project {
  app: 'ElectroDesign';
  /** Versión del formato de archivo: 2 cuando el proyecto lleva un tablero 3D. */
  formato: 1 | 2;
  norma: Norma;
  info: ProjectInfo;
  sheets: Sheet[];
}

export const isPortEnd = (e: End): e is { inst: string; port: string } => 'inst' in e;
