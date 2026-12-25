// Panel derecho del simulador: propiedades del gabinete o del equipo
// seleccionado, avisos de la revisión y lista de materiales.

import { useEffect, useState } from 'react';
import type { Pieza, Sheet, Tablero } from '../model/types';
import { avisar, getState, select, useStore } from '../model/store';
import { Campo, PanelHoja } from '../editor/Properties';
import { exportarCSV } from '../io/exportar';
import { dimsPieza, getItem } from './catalogo';
import { GABINETES, LIMITES, caraDims, estorbos, rielDe, vaEnRiel } from './geometria';
import { capacidadCanaleta, circuitosDe, revisar, type Aviso } from './avisos';
import { cantidadTexto, listaMateriales } from './materiales';
import {
  armarEstructura,
  despejar,
  duplicar,
  eliminar,
  estirar,
  girar,
  juntarRiel,
  moverDesde,
  setDato,
  setMedidas,
  setPropPieza,
} from './acciones';

type Pestana = 'props' | 'avisos' | 'materiales';

/** Campo numérico que aplica el valor al salir o con Enter, para poder escribirlo completo. */
function CampoNumero({ label, value, unidad, onCommit }: { label: string; value: number; unidad?: string; onCommit: (v: number) => void }) {
  const [texto, setTexto] = useState(String(value));
  useEffect(() => setTexto(String(value)), [value]);
  const aplicar = () => {
    const n = parseFloat(texto.replace(',', '.'));
    if (Number.isFinite(n) && n !== value) onCommit(n);
    else setTexto(String(value));
  };
  return (
    <label className="campo">
      <span>
        {label}
        {unidad && <em> ({unidad})</em>}
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={aplicar}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}

function PanelGabinete({ t, sheet }: { t: Tablero; sheet: Sheet }) {
  const g = t.gabinete;
  const d = g.datos;
  const habitual = GABINETES.findIndex((x) => x.ancho === g.ancho && x.alto === g.alto && x.fondo === g.fondo);
  const equipos = t.piezas.filter((p) => p.item !== 'riel' && p.item !== 'canaleta').length;
  const dato = (key: string, label: string, extra: Partial<Parameters<typeof Campo>[0]> = {}) => (
    <Campo label={label} value={d[key] ?? ''} onChange={(v) => setDato(key, v)} {...extra} />
  );
  return (
    <>
      <h3>Gabinete</h3>
      <p className="nota">
        {equipos === 0
          ? 'Elige un equipo del catálogo y toca el lugar donde va. Los equipos de riel se enganchan solos.'
          : `${equipos} ${equipos === 1 ? 'equipo' : 'equipos'} y ${circuitosDe(t).length} ${circuitosDe(t).length === 1 ? 'circuito' : 'circuitos'}.`}
      </p>
      <label className="campo">
        <span>Medidas habituales</span>
        <select
          value={habitual}
          onChange={(e) => {
            const x = GABINETES[Number(e.target.value)];
            if (x) setMedidas({ ancho: x.ancho, alto: x.alto, fondo: x.fondo }, { montaje: x.montaje });
          }}
        >
          {habitual < 0 && <option value={-1}>A medida</option>}
          {GABINETES.map((x, i) => (
            <option key={i} value={i}>
              {x.ancho} x {x.alto} x {x.fondo} mm, {x.montaje.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <div className="fila-campos">
        <CampoNumero label="Ancho" unidad="mm" value={g.ancho} onCommit={(v) => setMedidas({ ancho: v })} />
        <CampoNumero label="Alto" unidad="mm" value={g.alto} onCommit={(v) => setMedidas({ alto: v })} />
        <CampoNumero label="Fondo" unidad="mm" value={g.fondo} onCommit={(v) => setMedidas({ fondo: v })} />
      </div>
      <p className="nota">
        Medidas interiores, entre {LIMITES.ancho[0]} y {LIMITES.ancho[1]} mm. La placa de montaje mide {caraDims(g, 'placa').w} x{' '}
        {caraDims(g, 'placa').h} mm.
      </p>
      <div className="acciones">
        <button
          onClick={() => armarEstructura()}
          title="Reemplaza los rieles y canaletas por los que propone la app para este gabinete. Los equipos se quedan."
        >
          Armar rieles y canaletas
        </button>
      </div>

      <h3>Placa de características</h3>
      <p className="nota">Datos que pide el RIC N°02 en el punto 5.3.5.</p>
      {dato('nombre', 'Nombre del tablero', { ayuda: 'TDA 1' })}
      {dato('marca', 'Marca de fabricación')}
      {dato('tension', 'Tensión de servicio', { sugerencias: ['380/220 V', '220 V', '400/230 V', '690 V', '24 Vcc', '48 Vcc', '1000 Vcc'] })}
      {dato('corriente', 'Corriente nominal', { unidad: 'A' })}
      {dato('fases', 'Número de fases', { opciones: ['1', '2', '3'] })}

      <h3>Instalación</h3>
      {dato('montaje', 'Tipo de gabinete', { opciones: ['Mural', 'Autosoportado'] })}
      {dato('material', 'Material', { opciones: ['Metálico', 'Poliéster', 'Policarbonato'] })}
      {dato('ubicacion', 'Lugar de instalación', { opciones: ['Interior', 'Exterior bajo techo', 'Intemperie', 'Lugar mojado'] })}
      {dato('ip', 'Grado de protección', { sugerencias: ['IP41', 'IP44', 'IP54', 'IP55', 'IP65', 'IP66'] })}
      {dato('cubierta', 'Cubierta cubre equipos', { opciones: ['Sí', 'No'] })}
      {d.montaje !== 'Autosoportado' && dato('alturaBase', 'Altura de la base sobre el piso', { unidad: 'mm' })}

      <PanelHoja sheet={sheet} />
    </>
  );
}

const MONTAJE = { placa: 'Se fija a la placa de montaje.', puerta: 'Va calado en la puerta.', base: 'Va en la pared inferior.' } as const;

function PanelPieza({ t, p }: { t: Tablero; p: Pieza }) {
  const item = getItem(p.item);
  const d = dimsPieza(p);
  const riel = p.item === 'riel' ? p : rielDe(p, t.piezas);
  const capacidad = p.item === 'canaleta' ? capacidadCanaleta(p) : null;
  const debajo = estorbos(p, t.piezas).length;
  const mover = (x: number, y: number) => moverDesde(t, [p.id], p.id, x, y);
  return (
    <>
      <h3>{item.nombre}</h3>
      <p className="nota">
        {d.w} x {d.h} x {d.d + d.frente} mm (ancho x alto x fondo). {vaEnRiel(p) ? 'Va en riel DIN.' : MONTAJE[item.cara]}
      </p>
      {item.props.map((def) => (
        <Campo
          key={def.key}
          label={def.label}
          unidad={def.unidad}
          opciones={def.libre ? undefined : def.opciones}
          sugerencias={def.libre ? def.opciones : undefined}
          value={p.props[def.key] ?? def.def}
          onChange={(v) => setPropPieza(p.id, def.key, v)}
        />
      ))}
      <div className="fila-campos">
        <CampoNumero label={item.cara === 'base' ? 'Desde la izquierda' : 'X'} unidad="mm" value={p.x} onCommit={(v) => mover(v, p.y)} />
        <CampoNumero label={item.cara === 'base' ? 'Desde el fondo' : 'Y'} unidad="mm" value={p.y} onCommit={(v) => mover(p.x, v)} />
      </div>
      {capacidad && (
        <p className="nota">
          Al 50 % de su sección (RIC N°02, 6.1.16.1) quedan {Math.round(capacidad.util)} mm² útiles: cerca de{' '}
          {capacidad.conductores.map((c) => `${c.cantidad} conductores de ${c.seccion} mm²`).join(', o ')}. Es una estimación para
          conductores flexibles de aislación simple.
        </p>
      )}
      <div className="acciones apiladas">
        {debajo > 0 && (
          <button
            className="destacado"
            onClick={() => despejar(p.id)}
            title="Corta los rieles y las canaletas que pasan por debajo de este equipo"
          >
            Hacer lugar: cortar {debajo === 1 ? 'lo que queda' : `las ${debajo} piezas`} debajo
          </button>
        )}
        {item.lineal && <button onClick={() => estirar(p.id)}>Estirar a todo el {p.rot === 90 ? 'alto' : 'ancho'}</button>}
        {riel && <button onClick={() => juntarRiel(riel.id)}>Juntar los equipos de este riel</button>}
      </div>
      <Acciones ids={[p.id]} />
    </>
  );
}

function Acciones({ ids }: { ids: string[] }) {
  return (
    <div className="acciones">
      <button onClick={() => girar(ids)} title="Girar 90° (R)">
        Girar
      </button>
      <button onClick={() => duplicar(ids)} title="Duplicar (Ctrl+D)">
        Duplicar
      </button>
      <button className="peligro" onClick={() => eliminar(ids)} title="Eliminar (Supr)">
        Eliminar
      </button>
    </div>
  );
}

function ListaAvisos({ avisos, onVer }: { avisos: Aviso[]; onVer: (a: Aviso) => void }) {
  return (
    <ul className="avisos">
      {avisos.map((a) => (
        <li key={a.clave}>
          <button onClick={() => onVer(a)} disabled={a.piezas.length === 0} title={a.piezas.length ? 'Seleccionar los equipos del aviso' : undefined}>
            <span>{a.texto}</span>
            {a.ref && <em>{a.ref}</em>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function PanelAvisos({ avisos, onVer }: { avisos: Aviso[]; onVer: (a: Aviso) => void }) {
  const montaje = avisos.filter((a) => a.tipo === 'montaje');
  const norma = avisos.filter((a) => a.tipo === 'norma');
  return (
    <>
      <p className="nota primera">Son ayudas para revisar el tablero. No impiden guardar ni exportar.</p>
      {avisos.length === 0 && <p className="vacio">Sin avisos.</p>}
      {montaje.length > 0 && (
        <>
          <h3>Montaje</h3>
          <ListaAvisos avisos={montaje} onVer={onVer} />
        </>
      )}
      {norma.length > 0 && (
        <>
          <h3>RIC N°02, tableros eléctricos</h3>
          <ListaAvisos avisos={norma} onVer={onVer} />
        </>
      )}
    </>
  );
}

function PanelMateriales({ t, sheet }: { t: Tablero; sheet: Sheet }) {
  const filas = listaMateriales(t);
  const exportar = () => {
    exportarCSV(t, getState().fileName, sheet.name).catch((e) => avisar(`No se pudo exportar. ${e instanceof Error ? e.message : String(e)}`));
  };
  return (
    <>
      <div className="acciones primera">
        <button onClick={exportar}>Exportar la lista (CSV)</button>
      </div>
      <table className="materiales">
        <thead>
          <tr>
            <th>Cant.</th>
            <th>Descripción</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              <td>{cantidadTexto(f)}</td>
              <td>
                {f.descripcion}
                {(f.designacion || f.marca) && <em>{[f.designacion, f.marca].filter(Boolean).join(' · ')}</em>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function PanelTablero({ tablero, sheet, onVerAviso }: { tablero: Tablero; sheet: Sheet; onVerAviso?: (a: Aviso) => void }) {
  const selection = useStore((s) => s.selection);
  const [pestana, setPestana] = useState<Pestana>('props');
  const avisos = revisar(tablero);
  const seleccionadas = tablero.piezas.filter((p) => selection.includes(p.id));

  // Al seleccionar un equipo se muestran sus propiedades.
  const primera = selection[0];
  useEffect(() => {
    if (primera) setPestana('props');
  }, [primera]);

  const ver = (a: Aviso) => {
    select(a.piezas);
    onVerAviso?.(a);
  };

  return (
    <div className="panel-tablero">
      <div className="pestanas" role="tablist">
        <button role="tab" aria-selected={pestana === 'props'} className={pestana === 'props' ? 'activo' : ''} onClick={() => setPestana('props')}>
          Propiedades
        </button>
        <button role="tab" aria-selected={pestana === 'avisos'} className={pestana === 'avisos' ? 'activo' : ''} onClick={() => setPestana('avisos')}>
          Avisos{avisos.length > 0 && <b>{avisos.length}</b>}
        </button>
        <button
          role="tab"
          aria-selected={pestana === 'materiales'}
          className={pestana === 'materiales' ? 'activo' : ''}
          onClick={() => setPestana('materiales')}
        >
          Materiales
        </button>
      </div>
      <div className="propiedades">
        {pestana === 'avisos' && <PanelAvisos avisos={avisos} onVer={ver} />}
        {pestana === 'materiales' && <PanelMateriales t={tablero} sheet={sheet} />}
        {pestana === 'props' &&
          (seleccionadas.length === 0 ? (
            <PanelGabinete t={tablero} sheet={sheet} />
          ) : seleccionadas.length === 1 ? (
            <PanelPieza t={tablero} p={seleccionadas[0]} />
          ) : (
            <>
              <h3>{seleccionadas.length} equipos seleccionados</h3>
              <Acciones ids={seleccionadas.map((p) => p.id)} />
            </>
          ))}
      </div>
    </div>
  );
}
