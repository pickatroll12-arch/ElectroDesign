// Catálogo de equipos del modo simulador 3D.
//
// Cada equipo es genérico: las medidas son las habituales de su tipo y tamaño,
// no las de una marca. Todos los modelos son propios y se dibujan por código.
// Las medidas van en milímetros reales:
//   w  ancho sobre la cara donde se monta
//   h  alto sobre la cara
//   d  fondo: lo que sobresale de la placa (o del riel) hacia la puerta;
//      en la puerta y en la pared inferior, lo que entra al gabinete
//   frente  solo en puerta y pared inferior: lo que sobresale hacia afuera

import type { Cara, Pieza } from '../model/types';
import type { PropDef, Props } from '../symbols';

export interface Dims {
  w: number;
  h: number;
  d: number;
  frente: number;
}

export type Modelo =
  | 'riel'
  | 'canaleta'
  | 'barra'
  | 'regleta'
  | 'repartidor'
  | 'modular'
  | 'mccb'
  | 'contactor'
  | 'rele'
  | 'bornes'
  | 'fuente'
  | 'transformador'
  | 'vdf'
  | 'plc'
  | 'tc'
  | 'base_nh'
  | 'ats'
  | 'ats_motor'
  | 'bateria'
  | 'regulador'
  | 'bloque'
  | 'piloto'
  | 'pulsador'
  | 'selector'
  | 'parada'
  | 'instrumento'
  | 'pantalla'
  | 'ventilador'
  | 'enchufe'
  | 'prensaestopa'
  | 'mc4'
  | 'xt60';

/** Papel del equipo para los avisos de la norma. */
export type Rol = 'riel' | 'canaleta' | 'barra' | 'tierra' | 'neutro' | 'bornes' | 'piloto' | 'instrumento' | 'comando';

export interface Aspecto {
  /** Color del cuerpo. */
  cuerpo?: string;
  /** Color del mando, la lente o la franja que distingue al equipo. */
  acento?: string;
  mando?: 'palanca' | 'boton' | 'ventana' | 'rotativo' | 'dial' | 'ninguno';
  /** Cantidad de polos o módulos que se marcan en el frente. */
  polos?: number;
}

export interface Item3D {
  id: string;
  nombre: string;
  categoria: string;
  /** Otras palabras con las que se encuentra en el buscador. */
  alias?: string[];
  cara: Cara;
  /** Se engancha al riel DIN más cercano. */
  enRiel?: boolean | ((p: Props) => boolean);
  /** Su largo es libre (propiedad `largo`) y se cuenta en metros. */
  lineal?: boolean;
  props: PropDef[];
  dims: (p: Props) => Dims;
  modelo: Modelo;
  aspecto?: (p: Props) => Aspecto;
  /** Texto corto que va escrito en el frente del equipo. */
  rotulo?: (p: Props) => string[];
  /** Texto para la lista de materiales. */
  descripcion: (p: Props) => string;
  /** Prefijo para numerar automáticamente (Q1, Q2, ...). */
  prefijo?: string;
  rol?: Rol;
}

// ---------- utilidades ----------

/** Lee un número escrito con coma o con punto decimal. */
export const num = (v: string | undefined, def = 0): number => {
  const n = parseFloat((v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : def;
};

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const D = (w: number, h: number, d: number, frente = 0): Dims => ({ w, h, d, frente });

const TAG: PropDef = { key: 'tag', label: 'Designación', def: '' };
const MARCA: PropDef = { key: 'marca', label: 'Marca y modelo', def: '' };
const USO = (def: string): PropDef => ({
  key: 'uso',
  label: 'Función en el tablero',
  def,
  opciones: ['Circuito', 'General', 'Auxiliar'],
});
const LARGO = (def: string): PropDef => ({ key: 'largo', label: 'Largo', def, unidad: 'mm' });
const largo = (p: Props, min = 20) => entre(Math.round(num(p.largo, 300)), min, 4000);

const CORRIENTES_RIEL = ['2', '4', '6', '10', '16', '20', '25', '32', '40', '50', '63', '80', '100', '125'];

/** Ancho de un polo de aparato modular: 18 mm hasta 63 A y 27 mm sobre eso. */
const paso = (p: Props) => (num(p.in, 16) > 63 ? 27 : 18);

/** Medidas de una tabla escalonada: toma la primera fila cuyo tope alcanza. */
function porTramo<T>(valor: number, tramos: [number, T][]): T {
  for (const [tope, r] of tramos) if (valor <= tope) return r;
  return tramos[tramos.length - 1][1];
}

/** Ancho por borne según la sección nominal del conductor. */
const PASO_BORNE: Record<string, number> = { '2,5': 5.2, '4': 6.2, '6': 8.2, '10': 10.2, '16': 12, '35': 16, '50': 20 };

const COLOR_LUZ: Record<string, string> = {
  Rojo: '#d92b21',
  Verde: '#1f9d45',
  Ámbar: '#f0a202',
  Amarillo: '#f2c200',
  Blanco: '#f4f4ef',
  Azul: '#1e63c9',
  Negro: '#23272b',
};

/** Color del enchufe industrial según su tensión, como en la norma IEC 60309. */
const colorEnchufe = (tipo: string | undefined) =>
  (tipo ?? '').includes('110') ? '#f2c200' : (tipo ?? '').includes('220') ? '#1e63c9' : '#d92b21';

/**
 * Enchufe industrial hembra para embutir, con tapa. El mismo equipo se ofrece para
 * la puerta y para la pared inferior, que son las dos caras donde se instala.
 */
function enchufeIndustrial(id: string, nombre: string, cara: Cara): Item3D {
  return {
    id,
    nombre,
    categoria: 'Entradas y salidas',
    alias: ['toma industrial', 'tomacorriente', 'enchufe hembra', 'embutido', 'cee', 'iec 60309', '60309', '3p+t', '2p+t'],
    cara,
    props: [
      TAG,
      { key: 'tipo', label: 'Polos y tensión', def: '3P+T 380 V', opciones: ['2P+T 220 V', '3P+T 380 V', '3P+N+T 380 V', '2P+T 110 V'] },
      { key: 'in', label: 'Corriente nominal', def: '32', unidad: 'A', opciones: ['16', '32', '63', '125'] },
      { key: 'ip', label: 'Grado de protección', def: 'IP44', opciones: ['IP44', 'IP67'] },
      MARCA,
    ],
    dims: (p) => {
      // Lado de la brida, lo que entra al gabinete y lo que sobresale con la tapa cerrada.
      const [lado, adentro, afuera] = porTramo(num(p.in, 32), [
        [16, [70, 40, 45]],
        [32, [85, 50, 55]],
        [63, [110, 65, 75]],
        [9999, [130, 80, 90]],
      ]);
      return D(lado, lado, adentro, afuera);
    },
    modelo: 'enchufe',
    aspecto: (p) => ({ acento: colorEnchufe(p.tipo) }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '32'} A`],
    descripcion: (p) =>
      `Enchufe industrial hembra de panel ${p.tipo || '3P+T 380 V'}, ${p.in || '32'} A, ${p.ip || 'IP44'}, con tapa (IEC 60309)`,
    prefijo: 'X',
  };
}

/** Colores de fase del RIC N°02, punto 6.2.9: azul, negro y rojo; neutro blanco y tierra verde. */
export const COLOR_FASE: Record<string, string> = {
  R: '#1e63c9',
  S: '#1d1f21',
  T: '#d92b21',
  N: '#f4f4ef',
  'T.P.': '#1f9d45',
};

// ---------- catálogo ----------

const LISTA: Item3D[] = [
  // ===== Estructura y canalización =====
  {
    id: 'riel',
    nombre: 'Riel DIN 35 mm',
    categoria: 'Estructura y canalización',
    alias: ['din', 'omega', 'perfil', 'ts35'],
    cara: 'placa',
    lineal: true,
    props: [LARGO('300'), { key: 'perfil', label: 'Perfil', def: '35 x 7,5', opciones: ['35 x 7,5', '35 x 15'] }],
    dims: (p) => D(largo(p), 35, p.perfil === '35 x 15' ? 15 : 7.5),
    modelo: 'riel',
    descripcion: (p) => `Riel DIN simétrico ${p.perfil || '35 x 7,5'} mm, perforado`,
    rol: 'riel',
  },
  {
    id: 'canaleta',
    nombre: 'Canaleta ranurada',
    categoria: 'Estructura y canalización',
    alias: ['bandeja', 'portaconductores', 'ducto', 'legrand', 'dexson'],
    cara: 'placa',
    lineal: true,
    props: [
      LARGO('300'),
      {
        key: 'seccion',
        label: 'Sección (ancho x alto)',
        def: '40x60',
        unidad: 'mm',
        opciones: ['25x40', '25x60', '40x40', '40x60', '60x60', '60x80', '80x80', '100x80'],
      },
    ],
    dims: (p) => {
      const [a, b] = (p.seccion || '40x60').split('x').map((v) => num(v, 40));
      return D(largo(p), a, b);
    },
    modelo: 'canaleta',
    descripcion: (p) => `Canaleta ranurada con tapa ${p.seccion || '40x60'} mm, libre de halógenos`,
    rol: 'canaleta',
  },
  {
    id: 'barra',
    nombre: 'Barra de cobre',
    categoria: 'Estructura y canalización',
    alias: ['busbar', 'pletina', 'barra de fase', 'juego de barras'],
    cara: 'placa',
    lineal: true,
    props: [
      LARGO('300'),
      { key: 'seccion', label: 'Sección', def: '20x5', unidad: 'mm', opciones: ['15x3', '20x5', '30x5', '40x5', '40x10', '60x10'] },
      { key: 'fase', label: 'Fase', def: 'R', opciones: ['R', 'S', 'T', 'N', 'T.P.'] },
      { key: 'barrera', label: 'Barrera contra contacto directo', def: 'No', opciones: ['No', 'Sí'] },
    ],
    dims: (p) => {
      const [a, b] = (p.seccion || '20x5').split('x').map((v) => num(v, 20));
      return D(largo(p), Math.max(a, 16), 30 + b);
    },
    modelo: 'barra',
    aspecto: (p) => ({ acento: COLOR_FASE[p.fase ?? 'R'] ?? COLOR_FASE.R }),
    rotulo: (p) => [p.fase || 'R'],
    descripcion: (p) => `Barra de cobre ${p.seccion || '20x5'} mm, fase ${p.fase || 'R'}, sobre aisladores`,
    rol: 'barra',
  },
  {
    id: 'barra_tierra',
    nombre: 'Barra de tierra',
    categoria: 'Estructura y canalización',
    alias: ['tp', 'puesta a tierra', 'regleta de tierra', 'verde'],
    cara: 'placa',
    props: [TAG, { key: 'bornes', label: 'Cantidad de bornes', def: '12', opciones: ['6', '8', '12', '16', '24'] }],
    dims: (p) => D(24 + num(p.bornes, 12) * 8, 16, 22),
    modelo: 'regleta',
    aspecto: () => ({ acento: COLOR_FASE['T.P.'] }),
    rotulo: () => ['T.P.'],
    descripcion: (p) => `Barra de tierra de protección de ${p.bornes || '12'} bornes`,
    rol: 'tierra',
  },
  {
    id: 'barra_neutro',
    nombre: 'Barra de neutro',
    categoria: 'Estructura y canalización',
    alias: ['regleta de neutro', 'azul'],
    cara: 'placa',
    props: [TAG, { key: 'bornes', label: 'Cantidad de bornes', def: '12', opciones: ['6', '8', '12', '16', '24'] }],
    dims: (p) => D(24 + num(p.bornes, 12) * 8, 16, 22),
    modelo: 'regleta',
    aspecto: () => ({ acento: '#1e63c9' }),
    rotulo: () => ['N'],
    descripcion: (p) => `Barra de neutro aislada de ${p.bornes || '12'} bornes`,
    rol: 'neutro',
  },
  {
    id: 'repartidor',
    nombre: 'Repartidor modular',
    categoria: 'Estructura y canalización',
    alias: ['bloque de distribucion', 'distribuidor', 'peine'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '4', opciones: ['1', '2', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '100', unidad: 'A', opciones: ['80', '100', '125', '160'] },
      MARCA,
    ],
    dims: (p) => D(({ '1': 27, '2': 45, '4': 72 } as Record<string, number>)[p.polos ?? '4'] ?? 72, 90, 50),
    modelo: 'repartidor',
    rotulo: (p) => [p.tag ?? '', `${p.in || '100'} A`],
    descripcion: (p) => `Repartidor modular ${p.polos || '4'}P ${p.in || '100'} A`,
  },

  // ===== Protección =====
  {
    id: 'mcb',
    nombre: 'Disyuntor termomagnético',
    categoria: 'Protección',
    alias: ['breaker', 'automatico', 'mcb', 'termomagnetico', 'riel'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '1', opciones: ['1', '2', '3', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '16', unidad: 'A', opciones: CORRIENTES_RIEL, libre: true },
      { key: 'curva', label: 'Curva', def: 'C', opciones: ['B', 'C', 'D', 'K', 'Z'] },
      { key: 'icu', label: 'Corriente de ruptura', def: '6', unidad: 'kA', opciones: ['4,5', '6', '10', '15', '25'], libre: true },
      USO('Circuito'),
      MARCA,
    ],
    dims: (p) => D(paso(p) * num(p.polos, 1), 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'palanca', acento: '#23272b', polos: num(p.polos, 1) }),
    rotulo: (p) => [p.tag ?? '', `${p.curva || 'C'}${p.in || ''}`],
    descripcion: (p) => `Disyuntor termomagnético ${p.polos || '1'}P ${p.in || '16'} A, curva ${p.curva || 'C'}, ${p.icu || '6'} kA`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'diferencial',
    nombre: 'Protector diferencial',
    categoria: 'Protección',
    alias: ['rcd', 'id', 'rccb', 'interruptor diferencial'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '2', opciones: ['2', '4'] },
      { key: 'in', label: 'Capacidad nominal', def: '25', unidad: 'A', opciones: ['25', '40', '63', '80', '100'] },
      { key: 'sens', label: 'Corriente diferencial', def: '30', unidad: 'mA', opciones: ['10', '30', '100', '300'] },
      { key: 'tipo', label: 'Tipo', def: 'A', opciones: ['AC', 'A', 'F', 'B'] },
      MARCA,
    ],
    dims: (p) => D(18 * num(p.polos, 2), 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'palanca', acento: '#1e63c9', polos: num(p.polos, 2) }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '25'}A ${p.sens || '30'}mA`],
    descripcion: (p) => `Protector diferencial ${p.polos || '2'}P ${p.in || '25'} A, ${p.sens || '30'} mA, tipo ${p.tipo || 'A'}`,
    prefijo: 'ID',
    rol: 'comando',
  },
  {
    id: 'rcbo',
    nombre: 'Disyuntor diferencial combinado',
    categoria: 'Protección',
    alias: ['rcbo', 'superinmunizado', 'magnetotermico diferencial'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '1P+N', opciones: ['1P+N', '2', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '16', unidad: 'A', opciones: ['6', '10', '16', '20', '25', '32', '40'] },
      { key: 'curva', label: 'Curva', def: 'C', opciones: ['B', 'C'] },
      { key: 'sens', label: 'Corriente diferencial', def: '30', unidad: 'mA', opciones: ['10', '30', '300'] },
      USO('Circuito'),
      MARCA,
    ],
    dims: (p) => D(p.polos === '4' ? 72 : 36, 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'palanca', acento: '#1e63c9', polos: p.polos === '4' ? 4 : 2 }),
    rotulo: (p) => [p.tag ?? '', `${p.curva || 'C'}${p.in || '16'} ${p.sens || '30'}mA`],
    descripcion: (p) =>
      `Disyuntor diferencial combinado ${p.polos || '1P+N'} ${p.in || '16'} A, curva ${p.curva || 'C'}, ${p.sens || '30'} mA`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'portafusible',
    nombre: 'Base portafusible seccionable',
    categoria: 'Protección',
    alias: ['fusilera', 'fusible', 'cartucho', 'gpv', 'fotovoltaico', 'fuse'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '1', opciones: ['1', '2', '3', '4'] },
      { key: 'tamano', label: 'Tamaño del fusible', def: '10x38', opciones: ['10x38', '14x51', '22x58'] },
      { key: 'in', label: 'Fusible', def: '6', unidad: 'A', opciones: ['2', '4', '6', '10', '16', '20', '25', '32', '50', '63', '100'], libre: true },
      { key: 'tipo', label: 'Tipo', def: 'gG', opciones: ['gG', 'aM', 'gPV', 'gR'] },
      USO('Auxiliar'),
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = ({ '10x38': [18, 81, 68], '14x51': [27, 95, 76], '22x58': [36, 117, 80] } as Record<string, number[]>)[
        p.tamano ?? '10x38'
      ] ?? [18, 81, 68];
      return D(w * num(p.polos, 1), h, d);
    },
    modelo: 'modular',
    aspecto: (p) => ({ cuerpo: '#e9e6dc', mando: 'ventana', acento: '#5a6067', polos: num(p.polos, 1) }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '6'}A ${p.tipo || 'gG'}`],
    descripcion: (p) =>
      `Base portafusible seccionable ${p.polos || '1'}P para fusible ${p.tamano || '10x38'}, con fusible ${p.in || '6'} A ${p.tipo || 'gG'}`,
    prefijo: 'F',
    rol: 'comando',
  },
  {
    id: 'spd',
    nombre: 'Protector de sobretensión',
    categoria: 'Protección',
    alias: ['spd', 'dps', 'supresor', 'descargador', 'pararrayos'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '3+N', opciones: ['1', '1+N', '3', '3+N'] },
      { key: 'clase', label: 'Tipo', def: '2', opciones: ['1', '1+2', '2', '3'] },
      { key: 'uc', label: 'Tensión máxima', def: '275', unidad: 'V', opciones: ['275', '320', '385', '440'] },
      { key: 'imax', label: 'Corriente de descarga', def: '40', unidad: 'kA' },
      MARCA,
    ],
    dims: (p) => D(18 * (({ '1': 1, '1+N': 2, '3': 3, '3+N': 4 } as Record<string, number>)[p.polos ?? '3+N'] ?? 4), 90, 68),
    modelo: 'modular',
    aspecto: (p) => ({
      mando: 'ventana',
      acento: '#1f9d45',
      polos: ({ '1': 1, '1+N': 2, '3': 3, '3+N': 4 } as Record<string, number>)[p.polos ?? '3+N'] ?? 4,
    }),
    rotulo: (p) => [p.tag ?? '', `SPD T${p.clase || '2'}`],
    descripcion: (p) => `Protector de sobretensión tipo ${p.clase || '2'}, ${p.polos || '3+N'}, Uc ${p.uc || '275'} V, ${p.imax || '40'} kA`,
    prefijo: 'F',
  },
  {
    id: 'guardamotor',
    nombre: 'Guardamotor',
    categoria: 'Protección',
    alias: ['disyuntor motor', 'gv2', 'mpcb', 'salvamotor'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      {
        key: 'rango',
        label: 'Rango de ajuste',
        def: '4-6,3',
        unidad: 'A',
        opciones: ['0,63-1', '1-1,6', '1,6-2,5', '2,5-4', '4-6,3', '6-10', '9-14', '13-18', '17-23', '20-25', '24-32'],
      },
      USO('Circuito'),
      MARCA,
    ],
    dims: () => D(45, 90, 80),
    modelo: 'modular',
    aspecto: () => ({ mando: 'rotativo', acento: '#23272b', polos: 1 }),
    rotulo: (p) => [p.tag ?? '', `${p.rango || '4-6,3'} A`],
    descripcion: (p) => `Guardamotor magnetotérmico, rango ${p.rango || '4-6,3'} A`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'seccionador',
    nombre: 'Interruptor seccionador de riel',
    categoria: 'Protección',
    alias: ['desconectador', 'interruptor general', 'corte en carga', 'switch'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '3', opciones: ['1', '2', '3', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '63', unidad: 'A', opciones: ['32', '40', '63', '80', '100', '125'] },
      USO('General'),
      MARCA,
    ],
    dims: (p) => D(paso(p) * num(p.polos, 3), 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'palanca', acento: '#d92b21', polos: num(p.polos, 3) }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '63'} A`],
    descripcion: (p) => `Interruptor seccionador ${p.polos || '3'}P ${p.in || '63'} A, corte en carga`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'mccb',
    nombre: 'Interruptor de caja moldeada',
    categoria: 'Protección',
    alias: ['mccb', 'breaker', 'compacto', 'general', 'caja moldeada'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '3', opciones: ['3', '4'] },
      { key: 'marco', label: 'Tamaño del marco', def: '160', unidad: 'A', opciones: ['100', '160', '250', '400', '630', '800'] },
      { key: 'in', label: 'Corriente nominal', def: '125', unidad: 'A' },
      { key: 'icu', label: 'Corriente de ruptura', def: '25', unidad: 'kA' },
      { key: 'regulacion', label: 'Regulación', def: '' },
      { key: 'disparo', label: 'Disparo a distancia', def: 'No', opciones: ['No', 'Bobina de disparo', 'Bobina de mínima tensión'] },
      USO('General'),
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.marco, 160), [
        [100, [75, 130, 62]],
        [160, [90, 155, 70]],
        [250, [105, 165, 72]],
        [400, [140, 257, 105]],
        [630, [182, 270, 110]],
        [800, [210, 280, 110]],
      ]);
      return D(p.polos === '4' ? Math.round((w * 4) / 3) : w, h, d);
    },
    modelo: 'mccb',
    aspecto: (p) => ({ polos: num(p.polos, 3) }),
    rotulo: (p) => [p.tag ?? '', `${p.polos || '3'}x${p.in || '125'} A`],
    descripcion: (p) =>
      [
        `Interruptor de caja moldeada ${p.polos || '3'}P, marco ${p.marco || '160'} A, In ${p.in || '125'} A, ${p.icu || '25'} kA`,
        p.regulacion && `regulación ${p.regulacion}`,
        p.disparo && p.disparo !== 'No' && `con ${p.disparo.toLowerCase()}`,
      ]
        .filter(Boolean)
        .join(', '),
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'base_nh',
    nombre: 'Base portafusible NH',
    categoria: 'Protección',
    alias: ['nh', 'cuchilla', 'fusible de potencia'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'tamano', label: 'Tamaño', def: 'NH00', opciones: ['NH00', 'NH1', 'NH2'] },
      { key: 'polos', label: 'Polos', def: '3', opciones: ['1', '3'] },
      { key: 'in', label: 'Fusible', def: '100', unidad: 'A' },
      USO('General'),
      MARCA,
    ],
    dims: (p) => {
      const [w1, h, d] = ({ NH00: [35, 135, 62], NH1: [60, 200, 85], NH2: [70, 225, 95] } as Record<string, number[]>)[p.tamano ?? 'NH00'] ?? [
        35, 135, 62,
      ];
      return D(w1 * num(p.polos, 3), h, d);
    },
    modelo: 'base_nh',
    aspecto: (p) => ({ polos: num(p.polos, 3) }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '100'} A`],
    descripcion: (p) => `Base portafusible ${p.tamano || 'NH00'} ${p.polos || '3'}P con fusibles de ${p.in || '100'} A`,
    prefijo: 'F',
    rol: 'comando',
  },
  {
    id: 'rele_termico',
    nombre: 'Relé térmico de sobrecarga',
    categoria: 'Protección',
    alias: ['termico', 'sobrecarga', 'lrd'],
    cara: 'placa',
    enRiel: true,
    props: [TAG, { key: 'rango', label: 'Rango de ajuste', def: '4-6', unidad: 'A' }, MARCA],
    dims: () => D(45, 70, 85),
    modelo: 'modular',
    aspecto: () => ({ cuerpo: '#dfe3e6', mando: 'dial', acento: '#1e63c9', polos: 1 }),
    rotulo: (p) => [p.tag ?? '', `${p.rango || '4-6'} A`],
    descripcion: (p) => `Relé térmico de sobrecarga, rango ${p.rango || '4-6'} A, con base para riel`,
    prefijo: 'F',
  },

  // ===== Maniobra y control =====
  {
    id: 'contactor',
    nombre: 'Contactor',
    categoria: 'Maniobra y control',
    alias: ['km', 'contactor tripolar', 'lc1'],
    cara: 'placa',
    enRiel: (p) => num(p.in, 18) <= 65,
    props: [
      TAG,
      {
        key: 'in',
        label: 'Corriente (AC-3)',
        def: '18',
        unidad: 'A',
        opciones: ['9', '12', '18', '25', '32', '40', '50', '65', '80', '95', '115', '150'],
      },
      { key: 'bobina', label: 'Tensión de bobina', def: '220 Vca', opciones: ['24 Vcc', '24 Vca', '110 Vca', '220 Vca', '380 Vca'] },
      { key: 'aux', label: 'Contactos auxiliares', def: '1 NA + 1 NC' },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.in, 18), [
        [18, [45, 74, 84]],
        [38, [45, 85, 92]],
        [65, [55, 106, 116]],
        [95, [70, 127, 125]],
        [999, [120, 158, 136]],
      ]);
      return D(w, h, d);
    },
    modelo: 'contactor',
    rotulo: (p) => [p.tag ?? '', `${p.in || '18'} A`],
    descripcion: (p) => `Contactor tripolar ${p.in || '18'} A (AC-3), bobina ${p.bobina || '220 Vca'}, auxiliares ${p.aux || '1 NA + 1 NC'}`,
    prefijo: 'KM',
  },
  {
    id: 'contactor_modular',
    nombre: 'Contactor modular',
    categoria: 'Maniobra y control',
    alias: ['telerruptor', 'contactor de riel', 'iluminacion'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '2', opciones: ['2', '4'] },
      { key: 'in', label: 'Corriente', def: '25', unidad: 'A', opciones: ['20', '25', '40', '63'] },
      { key: 'bobina', label: 'Tensión de bobina', def: '220 Vca', opciones: ['24 Vca', '220 Vca'] },
      MARCA,
    ],
    dims: (p) => D(num(p.in, 25) >= 40 ? 54 : p.polos === '4' ? 36 : 18, 85, 66),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'ventana', acento: '#f0a202', polos: num(p.in, 25) >= 40 ? 3 : p.polos === '4' ? 2 : 1 }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '25'} A`],
    descripcion: (p) => `Contactor modular ${p.polos || '2'}P ${p.in || '25'} A, bobina ${p.bobina || '220 Vca'}`,
    prefijo: 'KM',
  },
  {
    id: 'rele',
    nombre: 'Relé de interfaz con base',
    categoria: 'Maniobra y control',
    alias: ['rele', 'relay', 'ka', 'enchufable'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'contactos', label: 'Contactos', def: '2 inversores', opciones: ['1 inversor', '2 inversores', '4 inversores'] },
      { key: 'bobina', label: 'Tensión de bobina', def: '24 Vcc', opciones: ['12 Vcc', '24 Vcc', '24 Vca', '110 Vca', '220 Vca'] },
      MARCA,
    ],
    dims: (p) => D(p.contactos === '1 inversor' ? 16 : p.contactos === '4 inversores' ? 38 : 27, 78, 75),
    modelo: 'rele',
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Relé enchufable con base para riel, ${p.contactos || '2 inversores'}, bobina ${p.bobina || '24 Vcc'}`,
    prefijo: 'KA',
  },
  {
    id: 'temporizador',
    nombre: 'Temporizador',
    categoria: 'Maniobra y control',
    alias: ['rele de tiempo', 'timer', 'kt', 'horario'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      {
        key: 'funcion',
        label: 'Función',
        def: 'Retardo a la conexión',
        opciones: ['Retardo a la conexión', 'Retardo a la desconexión', 'Estrella-triángulo', 'Multifunción', 'Horario digital'],
      },
      { key: 'rango', label: 'Rango', def: '0,1 s a 10 h' },
      MARCA,
    ],
    dims: (p) => D(p.funcion === 'Horario digital' ? 36 : 18, 85, 66),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'dial', acento: '#f0a202', polos: p.funcion === 'Horario digital' ? 2 : 1 }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Temporizador modular, ${(p.funcion || 'Retardo a la conexión').toLowerCase()}, ${p.rango || '0,1 s a 10 h'}`,
    prefijo: 'KT',
  },
  {
    id: 'supervisor',
    nombre: 'Supervisor de tensión y fases',
    categoria: 'Maniobra y control',
    alias: ['falta de fase', 'secuencia', 'asimetria', 'rele de fases', 'monitor'],
    cara: 'placa',
    enRiel: true,
    props: [TAG, { key: 'red', label: 'Red', def: '3 x 380 V', opciones: ['1 x 220 V', '3 x 380 V', '3 x 380 V + N'] }, MARCA],
    dims: () => D(36, 85, 66),
    modelo: 'modular',
    aspecto: () => ({ mando: 'dial', acento: '#1f9d45', polos: 2 }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Supervisor de tensión, secuencia y falta de fase, ${p.red || '3 x 380 V'}`,
    prefijo: 'KA',
  },
  {
    id: 'fuente',
    nombre: 'Fuente de poder',
    categoria: 'Maniobra y control',
    alias: ['fuente conmutada', 'power supply', '24v', 'meanwell'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'salida', label: 'Tensión de salida', def: '24 Vcc', opciones: ['5 Vcc', '12 Vcc', '24 Vcc', '48 Vcc'] },
      { key: 'potencia', label: 'Potencia', def: '120', unidad: 'W', opciones: ['30', '60', '120', '240', '480'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.potencia, 120), [
        [30, [36, 90, 58]],
        [60, [40, 90, 100]],
        [120, [65, 125, 100]],
        [240, [63, 125, 114]],
        [9999, [86, 125, 129]],
      ]);
      return D(w, h, d);
    },
    modelo: 'fuente',
    rotulo: (p) => [p.tag ?? '', `${p.salida || '24 Vcc'}`, `${p.potencia || '120'} W`],
    descripcion: (p) => `Fuente de poder conmutada para riel, salida ${p.salida || '24 Vcc'}, ${p.potencia || '120'} W`,
    prefijo: 'G',
  },
  {
    id: 'transformador',
    nombre: 'Transformador de control',
    categoria: 'Maniobra y control',
    alias: ['trafo', 'transformador de mando', 'aislacion'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'potencia', label: 'Potencia', def: '160', unidad: 'VA', opciones: ['50', '100', '160', '250', '400', '630', '1000'] },
      { key: 'relacion', label: 'Relación', def: '380/220 V' },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.potencia, 160), [
        [50, [78, 85, 75]],
        [100, [85, 90, 85]],
        [160, [96, 100, 90]],
        [250, [108, 110, 100]],
        [400, [120, 120, 110]],
        [630, [135, 135, 125]],
        [99999, [150, 150, 140]],
      ]);
      return D(w, h, d);
    },
    modelo: 'transformador',
    rotulo: (p) => [p.tag ?? '', `${p.potencia || '160'} VA`],
    descripcion: (p) => `Transformador de control ${p.potencia || '160'} VA, ${p.relacion || '380/220 V'}`,
    prefijo: 'T',
  },
  {
    id: 'vdf',
    nombre: 'Variador de frecuencia (VDF)',
    categoria: 'Maniobra y control',
    alias: ['vdf', 'vfd', 'variador', 'convertidor', 'drive', 'inverter'],
    cara: 'placa',
    props: [
      TAG,
      {
        key: 'potencia',
        label: 'Potencia',
        def: '4',
        unidad: 'kW',
        opciones: ['0,75', '1,5', '2,2', '4', '5,5', '7,5', '11', '15', '18,5', '22', '30', '37', '45'],
      },
      { key: 'tension', label: 'Tensión', def: '3 x 380 V', opciones: ['1 x 220 V', '3 x 380 V'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.potencia, 4), [
        [1.5, [72, 143, 130]],
        [4, [100, 186, 152]],
        [7.5, [130, 250, 170]],
        [15, [155, 295, 205]],
        [22, [180, 330, 215]],
        [999, [240, 420, 236]],
      ]);
      return D(w, h, d);
    },
    modelo: 'vdf',
    rotulo: (p) => [p.tag ?? '', `${p.potencia || '4'} kW`],
    descripcion: (p) => `Variador de frecuencia ${p.potencia || '4'} kW, ${p.tension || '3 x 380 V'}`,
    prefijo: 'U',
  },
  {
    id: 'partidor_suave',
    nombre: 'Partidor suave',
    categoria: 'Maniobra y control',
    alias: ['soft starter', 'arrancador suave', 'arranque suave'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'in', label: 'Corriente nominal', def: '32', unidad: 'A', opciones: ['17', '32', '47', '63', '85', '110', '140', '170'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.in, 32), [
        [32, [55, 140, 150]],
        [85, [110, 200, 170]],
        [9999, [160, 280, 210]],
      ]);
      return D(w, h, d);
    },
    modelo: 'vdf',
    aspecto: () => ({ cuerpo: '#dfe3e6' }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '32'} A`],
    descripcion: (p) => `Partidor suave ${p.in || '32'} A`,
    prefijo: 'U',
  },
  {
    id: 'plc',
    nombre: 'PLC o relé programable',
    categoria: 'Maniobra y control',
    alias: ['plc', 'logo', 'zelio', 'automata', 'controlador'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'es', label: 'Entradas y salidas', def: '8E / 4S', opciones: ['8E / 4S', '14E / 10S', '24E / 16S'] },
      { key: 'alimentacion', label: 'Alimentación', def: '24 Vcc', opciones: ['24 Vcc', '220 Vca'] },
      MARCA,
    ],
    dims: (p) => D(p.es === '24E / 16S' ? 175 : p.es === '14E / 10S' ? 130 : 72, 90, p.es === '8E / 4S' ? 60 : 75),
    modelo: 'plc',
    rotulo: (p) => [p.tag ?? '', 'PLC'],
    descripcion: (p) => `PLC compacto ${p.es || '8E / 4S'}, alimentación ${p.alimentacion || '24 Vcc'}`,
    prefijo: 'A',
  },
  {
    id: 'bornes',
    nombre: 'Regleta de bornes',
    categoria: 'Maniobra y control',
    alias: ['bornera', 'borne', 'regleta', 'clema', 'terminal', 'conexiones'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'cantidad', label: 'Cantidad de bornes', def: '10' },
      { key: 'seccion', label: 'Sección', def: '2,5', unidad: 'mm²', opciones: Object.keys(PASO_BORNE) },
      { key: 'tipo', label: 'Tipo', def: 'Paso', opciones: ['Paso', 'Tierra', 'Neutro', 'Fusible', 'Doble piso'] },
      MARCA,
    ],
    dims: (p) => {
      const n = entre(Math.round(num(p.cantidad, 10)), 1, 200);
      const s = num(p.seccion, 2.5);
      return D(Math.round((n * (PASO_BORNE[p.seccion ?? '2,5'] ?? 5.2) + 3 + 16) * 10) / 10, s >= 35 ? 65 : s >= 10 ? 55 : 46, s >= 35 ? 62 : 47);
    },
    modelo: 'bornes',
    aspecto: (p) => ({
      cuerpo: p.tipo === 'Tierra' ? '#2e9f4d' : p.tipo === 'Neutro' ? '#2f6fd0' : p.tipo === 'Fusible' ? '#3a3f45' : '#aeb4ba',
      polos: entre(Math.round(num(p.cantidad, 10)), 1, 200),
    }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      `Borne ${(p.tipo || 'Paso').toLowerCase() === 'paso' ? 'de paso' : 'de ' + (p.tipo || '').toLowerCase()} ${p.seccion || '2,5'} mm² para riel, con topes y tapa final`,
    prefijo: 'X',
    rol: 'bornes',
  },
  {
    id: 'toma_riel',
    nombre: 'Enchufe de riel',
    categoria: 'Maniobra y control',
    alias: ['toma de servicio', 'tomacorriente', 'enchufe'],
    cara: 'placa',
    enRiel: true,
    props: [TAG, { key: 'tipo', label: 'Tipo', def: '2P+T 10/16 A', opciones: ['2P+T 10 A', '2P+T 10/16 A', 'Schuko 16 A'] }],
    dims: () => D(45, 90, 62),
    modelo: 'modular',
    aspecto: () => ({ mando: 'boton', acento: '#3a3f45', polos: 1 }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Enchufe de servicio para riel, ${p.tipo || '2P+T 10/16 A'}`,
    prefijo: 'X',
  },
  {
    id: 'termostato',
    nombre: 'Termostato de tablero',
    categoria: 'Maniobra y control',
    alias: ['temperatura', 'higrostato', 'ventilacion'],
    cara: 'placa',
    enRiel: true,
    props: [TAG, { key: 'contacto', label: 'Contacto', def: 'NA (ventilación)', opciones: ['NA (ventilación)', 'NC (calefacción)'] }],
    dims: () => D(33, 60, 43),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'dial', acento: p.contacto?.startsWith('NC') ? '#d92b21' : '#1e63c9', polos: 1 }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Termostato de tablero para riel, contacto ${p.contacto || 'NA (ventilación)'}`,
    prefijo: 'B',
  },

  // ===== Medida =====
  {
    id: 'medidor_riel',
    nombre: 'Medidor de energía de riel',
    categoria: 'Medida',
    alias: ['kwh', 'remarcador', 'contador', 'medidor'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'fases', label: 'Sistema', def: 'Trifásico', opciones: ['Monofásico', 'Trifásico'] },
      { key: 'conexion', label: 'Conexión', def: 'Directa 100 A', opciones: ['Directa 63 A', 'Directa 100 A', 'Con transformadores de corriente'] },
      MARCA,
    ],
    dims: (p) => D(p.fases === 'Monofásico' ? 36 : 72, 90, 65),
    modelo: 'modular',
    aspecto: (p) => ({ cuerpo: '#f1f2f0', mando: 'ventana', acento: '#2c3e50', polos: p.fases === 'Monofásico' ? 2 : 4 }),
    rotulo: (p) => [p.tag ?? '', 'kWh'],
    descripcion: (p) => `Medidor de energía ${(p.fases || 'Trifásico').toLowerCase()} para riel, conexión ${(p.conexion || 'Directa 100 A').toLowerCase()}`,
    prefijo: 'P',
  },
  {
    id: 'tc',
    nombre: 'Transformador de corriente',
    categoria: 'Medida',
    alias: ['tc', 'ti', 'ct', 'toroidal'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'relacion', label: 'Relación', def: '100/5', unidad: 'A', opciones: ['50/5', '100/5', '150/5', '200/5', '300/5', '400/5', '600/5', '800/5'] },
      { key: 'clase', label: 'Clase', def: '0,5' },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.relacion, 100), [
        [200, [62, 78, 32]],
        [400, [75, 100, 40]],
        [99999, [100, 125, 45]],
      ]);
      return D(w, h, d);
    },
    modelo: 'tc',
    rotulo: (p) => [p.tag ?? '', p.relacion || '100/5'],
    descripcion: (p) => `Transformador de corriente de ventana ${p.relacion || '100/5'} A, clase ${p.clase || '0,5'}`,
    prefijo: 'T',
  },
  {
    id: 'instrumento',
    nombre: 'Instrumento de panel',
    categoria: 'Medida',
    alias: ['voltimetro', 'amperimetro', 'frecuencimetro', 'analogo', 'reloj'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'magnitud', label: 'Magnitud', def: 'V', opciones: ['V', 'A', 'kW', 'Hz', 'FP'] },
      { key: 'tamano', label: 'Tamaño', def: '96', unidad: 'mm', opciones: ['72', '96'] },
      { key: 'escala', label: 'Escala', def: '0-500 V' },
      MARCA,
    ],
    dims: (p) => D(num(p.tamano, 96), num(p.tamano, 96), 55, 6),
    modelo: 'instrumento',
    rotulo: (p) => [p.magnitud || 'V'],
    descripcion: (p) =>
      `Instrumento de panel ${p.tamano || '96'} x ${p.tamano || '96'} mm, ${({ V: 'voltímetro', A: 'amperímetro', kW: 'vatímetro', Hz: 'frecuencímetro', FP: 'cosfímetro' } as Record<string, string>)[p.magnitud ?? 'V'] ?? 'voltímetro'}, escala ${p.escala || '0-500 V'}`,
    prefijo: 'P',
    rol: 'instrumento',
  },
  {
    id: 'analizador',
    nombre: 'Analizador de redes',
    categoria: 'Medida',
    alias: ['multimedidor', 'central de medida', 'power meter', 'multimetro'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'comunicacion', label: 'Comunicación', def: 'Modbus RTU', opciones: ['Sin comunicación', 'Modbus RTU', 'Modbus TCP'] },
      MARCA,
    ],
    dims: () => D(96, 96, 70, 8),
    modelo: 'pantalla',
    aspecto: () => ({ acento: '#9fd3a8' }),
    rotulo: () => ['V  A  kW'],
    descripcion: (p) => `Analizador de redes 96 x 96 mm, tensión y corriente por fase, ${(p.comunicacion || 'Modbus RTU').toLowerCase()}`,
    prefijo: 'P',
    rol: 'instrumento',
  },
  {
    id: 'conmutador',
    nombre: 'Conmutador de voltímetro o amperímetro',
    categoria: 'Medida',
    alias: ['selector de fases', 'conmutador voltimetrico', 'conmutador amperimetrico'],
    cara: 'puerta',
    props: [TAG, { key: 'tipo', label: 'Tipo', def: 'Voltimétrico', opciones: ['Voltimétrico', 'Amperimétrico'] }],
    dims: () => D(48, 48, 60, 25),
    modelo: 'selector',
    aspecto: () => ({ acento: '#23272b' }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Conmutador ${(p.tipo || 'Voltimétrico').toLowerCase()} de 4 posiciones, 48 x 48 mm`,
    prefijo: 'S',
  },

  // ===== Señalización y mando (puerta) =====
  {
    id: 'piloto',
    nombre: 'Luz piloto',
    categoria: 'Señalización y mando',
    alias: ['lampara', 'indicador', 'presencia de tension', 'led', 'ojo de buey'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'color', label: 'Color', def: 'Rojo', opciones: ['Rojo', 'Verde', 'Ámbar', 'Blanco', 'Azul'] },
      { key: 'fase', label: 'Fase que indica', def: '', opciones: ['', 'R', 'S', 'T'] },
      { key: 'tension', label: 'Tensión', def: '220 Vca', opciones: ['24 Vcc', '24 Vca', '110 Vca', '220 Vca', '380 Vca'] },
    ],
    dims: () => D(30, 30, 45, 12),
    modelo: 'piloto',
    aspecto: (p) => ({ acento: COLOR_LUZ[p.color ?? 'Rojo'] ?? COLOR_LUZ.Rojo }),
    rotulo: (p) => [p.fase || p.tag || ''],
    descripcion: (p) => `Luz piloto LED de 22 mm, ${(p.color || 'Rojo').toLowerCase()}, ${p.tension || '220 Vca'}`,
    prefijo: 'H',
    rol: 'piloto',
  },
  {
    id: 'pulsador',
    nombre: 'Pulsador',
    categoria: 'Señalización y mando',
    alias: ['boton', 'partir', 'parar', 'marcha', 'paro'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'color', label: 'Color', def: 'Verde', opciones: ['Verde', 'Rojo', 'Negro', 'Amarillo', 'Azul', 'Blanco'] },
      { key: 'contactos', label: 'Contactos', def: '1 NA', opciones: ['1 NA', '1 NC', '1 NA + 1 NC'] },
      { key: 'luminoso', label: 'Luminoso', def: 'No', opciones: ['No', 'Sí'] },
    ],
    dims: () => D(30, 30, 55, 12),
    modelo: 'pulsador',
    aspecto: (p) => ({ acento: COLOR_LUZ[p.color ?? 'Verde'] ?? COLOR_LUZ.Verde }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      `Pulsador de 22 mm ${(p.color || 'Verde').toLowerCase()}${p.luminoso === 'Sí' ? ' luminoso' : ''}, ${p.contactos || '1 NA'}`,
    prefijo: 'S',
    rol: 'comando',
  },
  {
    id: 'selector',
    nombre: 'Selector',
    categoria: 'Señalización y mando',
    alias: ['manual automatico', 'm-0-a', 'llave', 'conmutador'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'posiciones', label: 'Posiciones', def: '3', opciones: ['2', '3'] },
      { key: 'leyenda', label: 'Leyenda', def: 'MAN-0-AUT' },
      { key: 'mando', label: 'Mando', def: 'Maneta', opciones: ['Maneta', 'Llave'] },
    ],
    dims: () => D(30, 30, 55, 24),
    modelo: 'selector',
    aspecto: () => ({ acento: '#23272b' }),
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      `Selector de 22 mm de ${p.posiciones || '3'} posiciones, con ${(p.mando || 'Maneta').toLowerCase()}, leyenda ${p.leyenda || 'MAN-0-AUT'}`,
    prefijo: 'S',
    rol: 'comando',
  },
  {
    id: 'parada',
    nombre: 'Parada de emergencia',
    categoria: 'Señalización y mando',
    alias: ['pe', 'seta', 'hongo', 'emergencia', 'stop'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'desenclave', label: 'Desenclavamiento', def: 'Por giro', opciones: ['Por giro', 'Por tirón', 'Con llave'] },
      { key: 'contactos', label: 'Contactos', def: '1 NC', opciones: ['1 NC', '2 NC', '1 NA + 1 NC'] },
    ],
    dims: () => D(60, 60, 60, 34),
    modelo: 'parada',
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      `Parada de emergencia tipo seta de 40 mm, desenclavamiento ${(p.desenclave || 'Por giro').toLowerCase()}, ${p.contactos || '1 NC'}, con placa amarilla`,
    prefijo: 'S',
    rol: 'comando',
  },
  {
    id: 'hmi',
    nombre: 'Pantalla HMI',
    categoria: 'Señalización y mando',
    alias: ['hmi', 'panel tactil', 'touch', 'operador'],
    cara: 'puerta',
    props: [TAG, { key: 'tamano', label: 'Tamaño', def: '7"', opciones: ['4,3"', '7"', '10"'] }, MARCA],
    dims: (p) => {
      const [w, h] = ({ '4,3"': [128, 102], '7"': [200, 146], '10"': [272, 214] } as Record<string, number[]>)[p.tamano ?? '7"'] ?? [200, 146];
      return D(w, h, 42, 6);
    },
    modelo: 'pantalla',
    aspecto: () => ({ acento: '#7fb2e5' }),
    rotulo: () => ['HMI'],
    descripcion: (p) => `Pantalla táctil HMI de ${p.tamano || '7"'}`,
    prefijo: 'A',
  },
  {
    id: 'ventilador',
    nombre: 'Ventilador con filtro',
    categoria: 'Señalización y mando',
    alias: ['extractor', 'ventilacion', 'forzador', 'rejilla'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'tamano', label: 'Tamaño de la rejilla', def: '150', unidad: 'mm', opciones: ['116', '150', '204', '250', '325'] },
      { key: 'tipo', label: 'Tipo', def: 'Ventilador', opciones: ['Ventilador', 'Rejilla de salida'] },
    ],
    dims: (p) => {
      const t = num(p.tamano, 150);
      const fondo = p.tipo === 'Rejilla de salida' ? 20 : porTramo(t, [[116, 55], [150, 65], [204, 85], [250, 100], [9999, 130]]);
      return D(t, t, fondo, 14);
    },
    modelo: 'ventilador',
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      p.tipo === 'Rejilla de salida'
        ? `Rejilla de salida con filtro ${p.tamano || '150'} x ${p.tamano || '150'} mm`
        : `Ventilador con filtro ${p.tamano || '150'} x ${p.tamano || '150'} mm, 220 Vca`,
    prefijo: 'E',
  },

  // ===== Entradas y salidas =====
  {
    id: 'prensaestopa',
    nombre: 'Prensaestopa',
    categoria: 'Entradas y salidas',
    alias: ['prensacable', 'glandula', 'pg', 'entrada de cable', 'cable gland'],
    cara: 'base',
    props: [
      { key: 'rosca', label: 'Rosca', def: 'M20', opciones: ['M12', 'M16', 'M20', 'M25', 'M32', 'M40', 'M50', 'M63'] },
      { key: 'material', label: 'Material', def: 'Poliamida', opciones: ['Poliamida', 'Latón niquelado'] },
    ],
    dims: (p) => {
      const [lado, afuera] = ({
        M12: [18, 22],
        M16: [22, 25],
        M20: [27, 28],
        M25: [33, 31],
        M32: [42, 37],
        M40: [53, 42],
        M50: [60, 46],
        M63: [75, 50],
      } as Record<string, number[]>)[p.rosca ?? 'M20'] ?? [27, 28];
      return D(lado, lado, 12, afuera);
    },
    modelo: 'prensaestopa',
    aspecto: (p) => ({ cuerpo: p.material === 'Latón niquelado' ? '#c2c5c9' : '#d9dbdd' }),
    descripcion: (p) => `Prensaestopa ${p.rosca || 'M20'} de ${(p.material || 'Poliamida').toLowerCase()}, IP68, con contratuerca`,
  },
  enchufeIndustrial('enchufe_industrial', 'Enchufe industrial de panel', 'puerta'),
  enchufeIndustrial('enchufe_industrial_base', 'Enchufe industrial en la pared inferior', 'base'),

  // ===== Respaldo y fotovoltaica =====
  {
    id: 'ats_modular',
    nombre: 'Transferencia automática de riel (ATS)',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['ats', 'tta', 'atf', 'transferencia', 'conmutacion', 'doble alimentacion'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '2', opciones: ['2', '3', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '63', unidad: 'A', opciones: ['32', '40', '63', '100', '125'] },
      { key: 'clase', label: 'Clase', def: 'CB', opciones: ['CB', 'PC'] },
      USO('General'),
      MARCA,
    ],
    dims: (p) => D(({ '2': 90, '3': 126, '4': 144 } as Record<string, number>)[p.polos ?? '2'] ?? 90, 108, 78),
    modelo: 'ats',
    rotulo: (p) => [p.tag ?? 'ATS', `${p.polos || '2'}P ${p.in || '63'} A`],
    descripcion: (p) => `Transferencia automática (ATS) para riel, ${p.polos || '2'}P ${p.in || '63'} A, clase ${p.clase || 'CB'}`,
    prefijo: 'ATS',
    rol: 'comando',
  },
  {
    id: 'ats_motor',
    nombre: 'Transferencia automática motorizada',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['ats', 'tta', 'atf', 'conmutador motorizado', 'transferencia de potencia'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '4', opciones: ['3', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '160', unidad: 'A', opciones: ['100', '160', '250', '400', '630'] },
      { key: 'clase', label: 'Clase', def: 'PC', opciones: ['CB', 'PC'] },
      USO('General'),
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.in, 160), [
        [160, [290, 240, 150]],
        [250, [380, 270, 170]],
        [9999, [500, 340, 240]],
      ]);
      return D(w, h, d);
    },
    modelo: 'ats_motor',
    rotulo: (p) => [p.tag ?? 'ATS', `${p.polos || '4'}P ${p.in || '160'} A`],
    descripcion: (p) => `Transferencia automática motorizada ${p.polos || '4'}P ${p.in || '160'} A, clase ${p.clase || 'PC'}`,
    prefijo: 'ATS',
    rol: 'comando',
  },
  {
    id: 'controlador_ats',
    nombre: 'Controlador de transferencia',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['modulo de transferencia', 'control de grupo', 'ats', 'generador'],
    cara: 'puerta',
    props: [TAG, MARCA],
    dims: () => D(96, 96, 60, 8),
    modelo: 'pantalla',
    aspecto: () => ({ acento: '#f0a202' }),
    rotulo: () => ['ATS'],
    descripcion: () => 'Controlador de transferencia automática red y grupo, 96 x 96 mm',
    prefijo: 'A',
  },
  {
    id: 'ups_riel',
    nombre: 'UPS de riel',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['ups', 'sai', 'respaldo', 'no break', 'dc ups'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'tension', label: 'Tensión', def: '24 Vcc', opciones: ['12 Vcc', '24 Vcc', '48 Vcc'] },
      { key: 'corriente', label: 'Corriente', def: '10', unidad: 'A', opciones: ['5', '10', '20', '40'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.corriente, 10), [
        [10, [55, 125, 125]],
        [20, [72, 125, 125]],
        [9999, [100, 125, 135]],
      ]);
      return D(w, h, d);
    },
    modelo: 'fuente',
    aspecto: () => ({ cuerpo: '#3a3f45', acento: '#f0a202' }),
    rotulo: (p) => [p.tag ?? '', 'UPS', `${p.tension || '24 Vcc'}`],
    descripcion: (p) => `UPS para riel ${p.tension || '24 Vcc'}, ${p.corriente || '10'} A, con gestión de batería`,
    prefijo: 'G',
  },
  {
    id: 'bateria',
    nombre: 'Batería',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['acumulador', 'agm', 'litio', 'lifepo4', 'respaldo'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'tension', label: 'Tensión', def: '12', unidad: 'V', opciones: ['12', '24'] },
      { key: 'capacidad', label: 'Capacidad', def: '7', unidad: 'Ah', opciones: ['7', '9', '12', '18', '26', '40'] },
      { key: 'quimica', label: 'Tecnología', def: 'AGM', opciones: ['AGM', 'Gel', 'LiFePO4'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.capacidad, 7), [
        [9, [151, 100, 65]],
        [12, [151, 100, 98]],
        [18, [181, 167, 77]],
        [26, [166, 125, 175]],
        [9999, [197, 170, 165]],
      ]);
      return D(w, h, d);
    },
    modelo: 'bateria',
    rotulo: (p) => [p.tag ?? '', `${p.tension || '12'} V ${p.capacidad || '7'} Ah`],
    descripcion: (p) => `Batería ${p.quimica || 'AGM'} ${p.tension || '12'} V, ${p.capacidad || '7'} Ah`,
    prefijo: 'G',
  },
  {
    id: 'regulador',
    nombre: 'Regulador de carga solar',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['mppt', 'pwm', 'controlador de carga', 'solar'],
    cara: 'placa',
    props: [
      TAG,
      { key: 'tipo', label: 'Tipo', def: 'MPPT', opciones: ['MPPT', 'PWM'] },
      { key: 'corriente', label: 'Corriente', def: '30', unidad: 'A', opciones: ['10', '20', '30', '40', '60'] },
      { key: 'tension', label: 'Tensión del banco', def: '12/24 V', opciones: ['12/24 V', '12/24/48 V'] },
      MARCA,
    ],
    dims: (p) => {
      const [w, h, d] = porTramo(num(p.corriente, 30), [
        [20, [150, 105, 60]],
        [40, [240, 170, 70]],
        [9999, [285, 205, 93]],
      ]);
      return D(w, h, d);
    },
    modelo: 'regulador',
    rotulo: (p) => [p.tag ?? '', `${p.tipo || 'MPPT'} ${p.corriente || '30'} A`],
    descripcion: (p) => `Regulador de carga solar ${p.tipo || 'MPPT'} ${p.corriente || '30'} A, ${p.tension || '12/24 V'}`,
    prefijo: 'U',
  },
  {
    id: 'seccionador_cc',
    nombre: 'Seccionador CC fotovoltaico',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['dc switch', 'corte cc', 'aislador', 'fv', 'solar'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '2', opciones: ['2', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '32', unidad: 'A', opciones: ['16', '25', '32', '40', '63'] },
      { key: 'tension', label: 'Tensión máxima', def: '1000', unidad: 'Vcc', opciones: ['600', '1000', '1500'] },
      USO('General'),
      MARCA,
    ],
    dims: (p) => D(p.polos === '4' ? 72 : 36, 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ cuerpo: '#eceff1', mando: 'rotativo', acento: '#d92b21', polos: p.polos === '4' ? 2 : 1 }),
    rotulo: (p) => [p.tag ?? '', `${p.in || '32'}A ${p.tension || '1000'}Vcc`],
    descripcion: (p) => `Seccionador CC para fotovoltaica ${p.polos || '2'}P ${p.in || '32'} A, ${p.tension || '1000'} Vcc`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'mcb_cc',
    nombre: 'Disyuntor CC',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['breaker dc', 'corriente continua', 'fv', 'bateria', 'solar'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'polos', label: 'Polos', def: '2', opciones: ['1', '2', '4'] },
      { key: 'in', label: 'Corriente nominal', def: '16', unidad: 'A', opciones: CORRIENTES_RIEL, libre: true },
      { key: 'tension', label: 'Tensión máxima', def: '500', unidad: 'Vcc', opciones: ['250', '500', '800', '1000'] },
      USO('Circuito'),
      MARCA,
    ],
    dims: (p) => D(paso(p) * num(p.polos, 2), 85, 72),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'palanca', acento: '#8a3ffc', polos: num(p.polos, 2) }),
    rotulo: (p) => [p.tag ?? '', `C${p.in || '16'} CC`],
    descripcion: (p) => `Disyuntor para corriente continua ${p.polos || '2'}P ${p.in || '16'} A, ${p.tension || '500'} Vcc`,
    prefijo: 'Q',
    rol: 'comando',
  },
  {
    id: 'spd_cc',
    nombre: 'Protector de sobretensión CC',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['spd dc', 'dps fotovoltaico', 'supresor cc', 'fv', 'solar'],
    cara: 'placa',
    enRiel: true,
    props: [
      TAG,
      { key: 'tension', label: 'Tensión máxima', def: '1000', unidad: 'Vcc', opciones: ['600', '1000', '1500'] },
      { key: 'clase', label: 'Tipo', def: '2', opciones: ['1+2', '2'] },
      MARCA,
    ],
    dims: (p) => D(p.tension === '600' ? 36 : 54, 90, 68),
    modelo: 'modular',
    aspecto: (p) => ({ mando: 'ventana', acento: '#1f9d45', polos: p.tension === '600' ? 2 : 3 }),
    rotulo: (p) => [p.tag ?? '', `SPD ${p.tension || '1000'}Vcc`],
    descripcion: (p) => `Protector de sobretensión para fotovoltaica, tipo ${p.clase || '2'}, ${p.tension || '1000'} Vcc`,
    prefijo: 'F',
  },
  {
    id: 'mc4',
    nombre: 'Conector MC4 de panel',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['mc4', 'pasamuros', 'solar', 'fv', 'string'],
    cara: 'base',
    props: [
      TAG,
      { key: 'polaridad', label: 'Polaridad', def: 'Par (+ y −)', opciones: ['Positivo (+)', 'Negativo (−)', 'Par (+ y −)'] },
      { key: 'seccion', label: 'Sección', def: '4-6', unidad: 'mm²', opciones: ['2,5-4', '4-6', '10'] },
    ],
    dims: (p) => D(p.polaridad?.startsWith('Par') ? 52 : 24, 24, 22, 38),
    modelo: 'mc4',
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) =>
      p.polaridad?.startsWith('Par')
        ? `Par de conectores MC4 de panel (positivo y negativo), ${p.seccion || '4-6'} mm²`
        : `Conector MC4 de panel ${(p.polaridad || 'Positivo (+)').toLowerCase()}, ${p.seccion || '4-6'} mm²`,
    prefijo: 'X',
  },
  {
    id: 'xt60',
    nombre: 'Conector XT de panel',
    categoria: 'Respaldo y fotovoltaica',
    alias: ['xt60', 'xt90', 'xt30', 'amass', 'bateria', 'conector cc'],
    cara: 'base',
    props: [TAG, { key: 'tipo', label: 'Tipo', def: 'XT60', opciones: ['XT30', 'XT60', 'XT90'] }],
    dims: (p) => {
      const [w, h, d, f] = ({ XT30: [22, 12, 10, 12], XT60: [32, 18, 12, 16], XT90: [40, 22, 14, 20] } as Record<string, number[]>)[p.tipo ?? 'XT60'] ?? [
        32, 18, 12, 16,
      ];
      return D(w, h, d, f);
    },
    modelo: 'xt60',
    rotulo: (p) => [p.tag ?? ''],
    descripcion: (p) => `Conector ${p.tipo || 'XT60'} de panel con brida`,
    prefijo: 'X',
  },

  // ===== Equipo no catalogado =====
  {
    id: 'equipo',
    nombre: 'Equipo a medida',
    categoria: 'Equipo a medida',
    alias: ['generico', 'otro', 'caja', 'bloque', 'no estandarizado', 'inversor', 'router', 'modem'],
    cara: 'placa',
    enRiel: (p) => p.montaje === 'Riel DIN',
    props: [
      TAG,
      { key: 'nombre', label: 'Nombre', def: 'Equipo' },
      { key: 'ancho', label: 'Ancho', def: '100', unidad: 'mm' },
      { key: 'alto', label: 'Alto', def: '100', unidad: 'mm' },
      { key: 'fondo', label: 'Fondo', def: '80', unidad: 'mm' },
      { key: 'montaje', label: 'Montaje', def: 'Placa', opciones: ['Placa', 'Riel DIN'] },
      { key: 'color', label: 'Color', def: 'Gris', opciones: ['Gris', 'Negro', 'Blanco', 'Azul', 'Verde', 'Naranja'] },
      MARCA,
    ],
    dims: (p) => D(entre(num(p.ancho, 100), 5, 3000), entre(num(p.alto, 100), 5, 3000), entre(num(p.fondo, 80), 2, 1500)),
    modelo: 'bloque',
    aspecto: (p) => ({
      cuerpo: ({ Gris: '#b9bec4', Negro: '#2b2f33', Blanco: '#f1f2f0', Azul: '#2f6fd0', Verde: '#2e9f4d', Naranja: '#e8791a' } as Record<string, string>)[
        p.color ?? 'Gris'
      ],
    }),
    rotulo: (p) => [p.tag ?? '', p.nombre ?? ''],
    descripcion: (p) => `${p.nombre || 'Equipo'} (${p.ancho || '100'} x ${p.alto || '100'} x ${p.fondo || '80'} mm)`,
  },
  {
    id: 'equipo_puerta',
    nombre: 'Equipo a medida en puerta',
    categoria: 'Equipo a medida',
    alias: ['generico', 'otro', 'visor', 'pantalla', 'no estandarizado'],
    cara: 'puerta',
    props: [
      TAG,
      { key: 'nombre', label: 'Nombre', def: 'Equipo' },
      { key: 'ancho', label: 'Ancho', def: '96', unidad: 'mm' },
      { key: 'alto', label: 'Alto', def: '96', unidad: 'mm' },
      { key: 'fondo', label: 'Fondo hacia adentro', def: '60', unidad: 'mm' },
      MARCA,
    ],
    dims: (p) => D(entre(num(p.ancho, 96), 5, 2000), entre(num(p.alto, 96), 5, 2000), entre(num(p.fondo, 60), 0, 1000), 6),
    modelo: 'pantalla',
    aspecto: () => ({ acento: '#c9ced3' }),
    rotulo: (p) => [p.tag ?? '', p.nombre ?? ''],
    descripcion: (p) => `${p.nombre || 'Equipo'} para puerta (${p.ancho || '96'} x ${p.alto || '96'} mm)`,
  },
];

export const ITEMS: readonly Item3D[] = LISTA;

export const CATEGORIAS_3D: string[] = [...new Set(LISTA.map((i) => i.categoria))];

const POR_ID = new Map(LISTA.map((i) => [i.id, i]));

/** Devuelve el equipo del catálogo. Un identificador desconocido cae en el equipo a medida. */
export function getItem(id: string): Item3D {
  return POR_ID.get(id) ?? (POR_ID.get('equipo') as Item3D);
}

export const esItemConocido = (id: string) => POR_ID.has(id);

export function propsIniciales(item: Item3D): Props {
  const p: Props = {};
  for (const d of item.props) p[d.key] = d.def;
  return p;
}

export const esEnRiel = (item: Item3D, p: Props): boolean => (typeof item.enRiel === 'function' ? item.enRiel(p) : !!item.enRiel);

/** Medidas de una pieza colocada, ya giradas. */
export function dimsPieza(pieza: Pieza): Dims {
  const d = getItem(pieza.item).dims(pieza.props);
  return pieza.rot === 90 ? { ...d, w: d.h, h: d.w } : d;
}

/** Función del equipo dentro del tablero, si es una protección o un aparato de maniobra. */
export function usoDe(pieza: Pieza): 'Circuito' | 'General' | 'Auxiliar' | null {
  const item = getItem(pieza.item);
  if (!item.props.some((d) => d.key === 'uso')) return null;
  const u = pieza.props.uso;
  return u === 'General' || u === 'Auxiliar' ? u : 'Circuito';
}

/** Corriente nominal del equipo en amperes, o 0 si no tiene. */
export function corrienteDe(pieza: Pieza): number {
  const p = pieza.props;
  if (pieza.item === 'guardamotor') return num((p.rango ?? '').split('-').pop(), 0);
  return num(p.in, 0);
}
