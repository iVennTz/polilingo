import { Notice } from './components/Notice';
import { TabBar } from './components/TabBar';
import { useRoute } from './router';
import { Learn } from './screens/Learn';
import { useApp } from './store';

export function App() {
  const [route] = useRoute();
  const { saveFailed, hadCorruptState, hadNewerState } = useApp();

  return (
    <>
      {hadNewerState && <Notice>Actualiza Polilingo para ver tu avance.</Notice>}
      {hadCorruptState && <Notice>No se pudo leer tu avance. Si tienes un respaldo, recupéralo en Yo.</Notice>}
      {saveFailed && <Notice>No se pudo guardar tu avance en este teléfono</Notice>}
      {/* Las rutas que todavía no tienen pantalla muestran Aprender. */}
      <Learn />
      <TabBar current={route.name} />
    </>
  );
}
