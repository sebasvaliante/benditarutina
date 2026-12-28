import { useState } from 'react';
import MandalaView from './MandalaView.jsx';
import { useCloudMandalas } from './useCloudMandalas.js';

const ESTADO = {
  saved: 'Guardado en la nube',
  pending: 'Guardado acá, subiendo…',
  error: 'Guardado sólo en este dispositivo: no se pudo subir. Se reintenta al volver a abrir.',
};

export default function MandalaTab({ familyCode, adults, activeUser }) {
  const { data, loaded, status, write } = useCloudMandalas(familyCode);
  const [picked, setPicked] = useState(null);
  const who = adults.find((a) => a.id === (picked || activeUser)) || adults[0];

  if (!loaded && !data[who.id]) return <div className="card">Cargando mandala…</div>;
  return (
    <MandalaView
      key={who.id}
      mandala={data[who.id]}
      name={who.name}
      readOnly={who.id !== activeUser}
      status={ESTADO[status]}
      statusBad={status === 'error'}
      onWrite={(path, value) => write(path ? `${who.id}/${path}` : who.id, value)}
      people={adults.map((a) => ({ id: a.id, name: a.id === activeUser ? `${a.name} (yo)` : a.name }))}
      personId={who.id}
      onPerson={setPicked}
    />
  );
}
