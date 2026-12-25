// Plano de disposición de equipos: es lo que se imprime de una hoja de
// tablero. Vista interior, puerta y pared inferior a escala, datos del
// tablero y lista de materiales, dentro del marco y rotulado del RIC N°18.

import type { Cara, Sheet, Tablero } from '../model/types';
import { FONT } from '../symbols';
import { getItem } from './catalogo';
import { CaraDibujada } from './dibujo';
import { cantidadTexto, listaMateriales, type FilaMaterial } from './materiales';

/** Escalas normalizadas de reducción. */
const ESCALAS: [string, number][] = [
  ['1:1', 1],
  ['1:2', 1 / 2],
  ['1:2,5', 1 / 2.5],
  ['1:5', 1 / 5],
  ['1:10', 1 / 10],
  ['1:20', 1 / 20],
  ['1:50', 1 / 50],
];

/** Ancho de la columna de datos y materiales: el del rotulado más un margen. */
const COLUMNA = 112;
/** Espacio entre la vista interior y la puerta. */
const SEPARA = 10;
/** Espacio para la cota vertical, a la izquierda de las vistas. */
const COTA = 8;
/** Alto bajo cada vista para su cota y su título. */
const PIE = 13;

interface Marco {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Parte un texto en líneas de un largo máximo, cortando por palabras. */
export function partir(texto: string, max: number, lineas = 2): string[] {
  const salida: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/)) {
    if (!actual) actual = palabra;
    else if ((actual + ' ' + palabra).length <= max) actual += ' ' + palabra;
    else {
      salida.push(actual);
      actual = palabra;
    }
  }
  if (actual) salida.push(actual);
  if (salida.length > lineas) {
    const resto = salida.slice(0, lineas);
    resto[lineas - 1] = resto[lineas - 1].slice(0, Math.max(1, max - 1)).trimEnd() + '…';
    return resto;
  }
  return salida;
}

const T = (p: { x: number; y: number; s?: number; b?: boolean; a?: 'start' | 'middle' | 'end'; children: string; gris?: boolean }) => (
  <text
    x={p.x}
    y={p.y}
    fontFamily={FONT}
    fontSize={p.s ?? 2.2}
    fontWeight={p.b ? 'bold' : 'normal'}
    textAnchor={p.a ?? 'start'}
    fill={p.gris ? '#666' : '#000'}
    stroke="none"
  >
    {p.children}
  </text>
);

/** Cota horizontal o vertical con su medida en mm. */
function Cota({ x1, y1, x2, y2, texto }: { x1: number; y1: number; x2: number; y2: number; texto: string }) {
  const horizontal = y1 === y2;
  const t = 1.2;
  return (
    <g stroke="#000" strokeWidth={0.18} fill="none">
      <path d={`M${x1} ${y1}L${x2} ${y2}`} />
      {horizontal ? (
        <path d={`M${x1} ${y1 - t}v${2 * t}M${x2} ${y2 - t}v${2 * t}`} />
      ) : (
        <path d={`M${x1 - t} ${y1}h${2 * t}M${x2 - t} ${y2}h${2 * t}`} />
      )}
      {horizontal ? (
        <T x={(x1 + x2) / 2} y={y1 + 3.4} a="middle" s={2.4}>
          {texto}
        </T>
      ) : (
        <text
          x={x1 - 1.4}
          y={(y1 + y2) / 2}
          fontFamily={FONT}
          fontSize={2.4}
          textAnchor="middle"
          fill="#000"
          stroke="none"
          transform={`rotate(-90 ${x1 - 1.4} ${(y1 + y2) / 2})`}
        >
          {texto}
        </text>
      )}
    </g>
  );
}

function Materiales({ filas, x, y, w, alto }: { filas: FilaMaterial[]; x: number; y: number; w: number; alto: number }) {
  const cItem = 6;
  const cCant = 13;
  const cTag = 22;
  const cDesc = w - cItem - cCant - cTag;
  const porLinea = Math.floor(cDesc / 1.02);
  const cuerpo: { fila: FilaMaterial; n: number; lineas: string[]; tags: string[]; y: number; h: number }[] = [];
  let yy = y + 5;
  let omitidas = 0;
  filas.forEach((fila, i) => {
    const lineas = partir(fila.descripcion + (fila.marca ? ` (${fila.marca})` : ''), porLinea, 3);
    const tags = partir(fila.designacion, Math.floor(cTag / 1.05), 3);
    const h = Math.max(lineas.length, tags.length, 1) * 2.6 + 1.4;
    if (yy + h > y + alto - 4 || omitidas) {
      omitidas++;
      return;
    }
    cuerpo.push({ fila, n: i + 1, lineas, tags, y: yy, h });
    yy += h;
  });
  const xCant = x + cItem;
  const xDesc = xCant + cCant;
  const xTag = xDesc + cDesc;
  return (
    <g>
      <rect x={x} y={y} width={w} height={5} fill="#e8ebee" stroke="#000" strokeWidth={0.25} />
      <T x={x + cItem / 2} y={y + 3.4} a="middle" s={2} b>
        N°
      </T>
      <T x={xCant + cCant / 2} y={y + 3.4} a="middle" s={2} b>
        CANT.
      </T>
      <T x={xDesc + 1.2} y={y + 3.4} s={2} b>
        DESCRIPCIÓN
      </T>
      <T x={xTag + 1.2} y={y + 3.4} s={2} b>
        DESIGNACIÓN
      </T>
      {cuerpo.map((c) => (
        <g key={c.n}>
          <path d={`M${x} ${c.y + c.h}H${x + w}`} stroke="#000" strokeWidth={0.12} />
          <T x={x + cItem / 2} y={c.y + 2.9} a="middle" s={2}>
            {String(c.n)}
          </T>
          <T x={xCant + cCant / 2} y={c.y + 2.9} a="middle" s={2}>
            {cantidadTexto(c.fila)}
          </T>
          {c.lineas.map((l, i) => (
            <T key={i} x={xDesc + 1.2} y={c.y + 2.9 + i * 2.6} s={2}>
              {l}
            </T>
          ))}
          {c.tags.map((l, i) => (
            <T key={i} x={xTag + 1.2} y={c.y + 2.9 + i * 2.6} s={2}>
              {l}
            </T>
          ))}
        </g>
      ))}
      {omitidas > 0 && (
        <T x={x + 1.2} y={yy + 3} s={2} gris>
          {`… y ${omitidas} ${omitidas === 1 ? 'ítem' : 'ítems'} más: ver la lista de materiales exportada.`}
        </T>
      )}
      <rect x={x} y={y} width={w} height={Math.max(5, yy - y + (omitidas ? 4.4 : 0))} fill="none" stroke="#000" strokeWidth={0.25} />
      <path
        d={`M${xCant} ${y}V${yy}M${xDesc} ${y}V${yy}M${xTag} ${y}V${yy}`}
        stroke="#000"
        strokeWidth={0.12}
        fill="none"
      />
    </g>
  );
}

function Datos({ t, x, y, w }: { t: Tablero; x: number; y: number; w: number }) {
  const d = t.gabinete.datos;
  const g = t.gabinete;
  const filas: [string, string][] = [
    ['TABLERO', d.nombre ?? ''],
    ['MARCA', d.marca ?? ''],
    ['TENSIÓN DE SERVICIO', d.tension ?? ''],
    ['CORRIENTE NOMINAL', d.corriente ? `${d.corriente} A` : ''],
    ['N° DE FASES', d.fases ?? ''],
    ['GABINETE', `${g.ancho} x ${g.alto} x ${g.fondo} mm, ${(d.montaje ?? 'Mural').toLowerCase()}`],
    ['PROTECCIÓN', [d.ip, (d.ubicacion ?? '').toLowerCase()].filter(Boolean).join(', ')],
  ];
  const paso = 4.2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={filas.length * paso} fill="none" stroke="#000" strokeWidth={0.25} />
      <path d={`M${x + 40} ${y}v${filas.length * paso}`} stroke="#000" strokeWidth={0.12} />
      {filas.map(([k, v], i) => (
        <g key={k}>
          {i > 0 && <path d={`M${x} ${y + i * paso}H${x + w}`} stroke="#000" strokeWidth={0.12} />}
          <T x={x + 1.4} y={y + i * paso + 2.9} s={1.9} gris>
            {k}
          </T>
          <T x={x + 41.4} y={y + i * paso + 2.95} s={2.3} b={i === 0}>
            {partir(v, Math.floor((w - 42) / 1.15), 1)[0] ?? ''}
          </T>
        </g>
      ))}
    </g>
  );
}

const NOMBRE_VISTA: Record<Cara, string> = {
  placa: 'VISTA INTERIOR',
  puerta: 'PUERTA',
  base: 'PARED INFERIOR (DESDE ARRIBA)',
};

/** Espacio de la lámina para las vistas y la mayor escala normalizada con que caben. */
function encaje(t: Tablero, frame: Marco, primera: boolean) {
  const g = t.gabinete;
  // El rotulado ocupa la esquina inferior derecha; en formatos grandes, la
  // primera lámina lleva además el timbre y el croquis a su izquierda.
  const cabeTimbre = primera && frame.w >= 500;
  const hayBase = t.piezas.some((p) => getItem(p.item).cara === 'base');
  const libreW = frame.w - COLUMNA - 10 - COTA - SEPARA;
  const libreH = frame.h - 22 - PIE - 4 - (cabeTimbre ? 84 : 0);
  const cabe = (e: number) =>
    2 * g.ancho * e <= libreW + 0.01 && g.alto * e + (hayBase ? g.fondo * e + PIE + 6 : 0) <= libreH + 0.01;
  const [nombreEscala, k] = ESCALAS.find(([, e]) => cabe(e)) ?? ESCALAS[ESCALAS.length - 1];
  return { nombreEscala, k, hayBase, libreW };
}

/** Escala con que se dibuja el plano de una hoja de tablero, para anotarla en el rotulado. */
export function escalaPlano(sheet: Sheet, frame: Marco, primera: boolean): string | null {
  return sheet.tablero ? encaje(sheet.tablero, frame, primera).nombreEscala : null;
}

/** Dibuja el contenido de una hoja de tablero dentro del marco de la lámina. */
export function PlanoTablero({ sheet, frame, primera }: { sheet: Sheet; frame: Marco; primera: boolean }) {
  const t = sheet.tablero;
  if (!t) return null;
  const g = t.gabinete;
  const colX = frame.x + frame.w - COLUMNA + 2;
  const arriba = frame.y + 22;
  const { nombreEscala, k, hayBase, libreW } = encaje(t, frame, primera);
  const trazo = 0.22 / k;

  const x0 = frame.x + 4 + COTA + Math.max(0, (libreW - 2 * g.ancho * k) / 2);
  const vistas: { cara: Cara; x: number; y: number; w: number; h: number }[] = [
    { cara: 'placa', x: x0, y: arriba, w: g.ancho * k, h: g.alto * k },
    { cara: 'puerta', x: x0 + g.ancho * k + SEPARA, y: arriba, w: g.ancho * k, h: g.alto * k },
  ];
  // La pared inferior va bajo la vista interior, como planta de la entrada de cables.
  if (hayBase) vistas.push({ cara: 'base', x: x0, y: arriba + g.alto * k + PIE + 6, w: g.ancho * k, h: g.fondo * k });
  const filas = listaMateriales(t);
  const titulo = `DISPOSICIÓN DE EQUIPOS${g.datos.nombre?.trim() ? ` · ${g.datos.nombre.trim().toUpperCase()}` : ''}`;

  return (
    <g>
      <T x={frame.x + 4} y={frame.y + 8} s={4} b>
        {titulo}
      </T>
      <T x={frame.x + 4} y={frame.y + 12.5} s={2.2} gris>
        {`Medidas en milímetros. Escala ${nombreEscala}.`}
      </T>
      {vistas.map((v) => (
        <g key={v.cara}>
          <g transform={`translate(${+v.x.toFixed(3)} ${+v.y.toFixed(3)}) scale(${+k.toFixed(5)})`}>
            <CaraDibujada tablero={t} cara={v.cara} trazo={trazo} />
          </g>
          <T x={v.x + v.w / 2} y={v.y + v.h + PIE - 2} a="middle" s={2.6} b>
            {`${NOMBRE_VISTA[v.cara]} · ESC. ${nombreEscala}`}
          </T>
          {v.cara !== 'base' && <Cota x1={v.x} y1={v.y + v.h + 3.5} x2={v.x + v.w} y2={v.y + v.h + 3.5} texto={String(g.ancho)} />}
          {v.cara !== 'puerta' && (
            <Cota x1={v.x - 4} y1={v.y} x2={v.x - 4} y2={v.y + v.h} texto={String(v.cara === 'base' ? g.fondo : g.alto)} />
          )}
        </g>
      ))}

      <T x={colX} y={frame.y + 6} s={2.6} b>
        DATOS DEL TABLERO
      </T>
      <Datos t={t} x={colX} y={frame.y + 8} w={COLUMNA - 2} />
      <T x={colX} y={frame.y + 44} s={2.6} b>
        LISTA DE MATERIALES
      </T>
      <Materiales filas={filas} x={colX} y={frame.y + 46} w={COLUMNA - 2} alto={frame.h - 46 - 84} />
    </g>
  );
}
