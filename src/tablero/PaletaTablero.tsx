import { useMemo, useState } from 'react';
import type { Pieza } from '../model/types';
import { setTool, useStore } from '../model/store';
import { CATEGORIAS_3D, ITEMS, propsIniciales, type Item3D } from './catalogo';
import { MiniaturaItem } from './dibujo';

/** Minúsculas y sin tildes, para que "senalizacion" encuentre "Señalización". */
const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const LUGAR = { placa: 'Placa de montaje', puerta: 'Puerta', base: 'Pared inferior' } as const;

function Boton({ item, activo, onElegir }: { item: Item3D; activo: boolean; onElegir: () => void }) {
  const muestra = useMemo<Pieza>(() => ({ id: item.id, item: item.id, x: 0, y: 0, rot: 0, props: propsIniciales(item) }), [item]);
  return (
    <button
      className={`simbolo ${activo ? 'activo' : ''}`}
      title={`${item.nombre}\n${item.enRiel ? 'Riel DIN' : LUGAR[item.cara]}`}
      onClick={onElegir}
    >
      <MiniaturaItem pieza={muestra} />
      <span>{item.nombre}</span>
    </button>
  );
}

/** Catálogo de equipos del simulador, con buscador. */
export function PaletaTablero({ onElegir }: { onElegir?: () => void }) {
  const tool = useStore((s) => s.tool);
  const [filtro, setFiltro] = useState('');
  const f = plano(filtro.trim());
  const visibles = ITEMS.filter(
    (i) => !f || plano(i.nombre).includes(f) || plano(i.categoria).includes(f) || (i.alias ?? []).some((a) => plano(a).includes(f)),
  );
  return (
    <div className="paleta">
      <input
        className="buscar"
        type="search"
        placeholder="Buscar equipo o sigla"
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        aria-label="Buscar equipo"
      />
      <div className="paleta-lista">
        {CATEGORIAS_3D.map((cat) => {
          const items = visibles.filter((i) => i.categoria === cat);
          if (items.length === 0) return null;
          return (
            <section key={cat}>
              <h3>{cat}</h3>
              <div className="paleta-grupo">
                {items.map((i) => (
                  <Boton
                    key={i.id}
                    item={i}
                    activo={tool === `colocar:${i.id}`}
                    onElegir={() => {
                      setTool(tool === `colocar:${i.id}` ? 'seleccionar' : `colocar:${i.id}`);
                      onElegir?.();
                    }}
                  />
                ))}
              </div>
            </section>
          );
        })}
        {visibles.length === 0 && <p className="vacio">Ningún equipo coincide con la búsqueda.</p>}
      </div>
    </div>
  );
}
