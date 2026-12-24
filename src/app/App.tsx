import { Notice } from './components/Notice';
import { TabBar } from './components/TabBar';
import { useRoute, type Route } from './router';
import { Learn } from './screens/Learn';
import { Lesson } from './screens/Lesson';
import { LessonResult } from './screens/LessonResult';
import { Me } from './screens/Me';
import { Review } from './screens/Review';
import { useApp } from './store';

export function App() {
  const [route] = useRoute();
  const { saveFailed, hadCorruptState, hadNewerState } = useApp();

  return (
    <>
      {hadNewerState && <Notice>Actualiza Polilingo para ver tu avance.</Notice>}
      {hadCorruptState && <Notice>No se pudo leer tu avance. Si tienes un respaldo, recupéralo en Yo.</Notice>}
      {saveFailed && <Notice>No se pudo guardar tu avance en este teléfono</Notice>}
      <Screen route={route} />
    </>
  );
}

/** La pantalla de la ruta. La barra de abajo no va en las de una sesión ni en su resultado. */
function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'lesson':
      // Pasar de una lección a otra es entrar de nuevo.
      return <Lesson key={route.lessonId} lessonId={route.lessonId} />;
    case 'review':
      return <Review />;
    case 'result':
      return <LessonResult />;
    default:
      // Las rutas que todavía no tienen pantalla muestran Aprender.
      return (
        <>
          {route.name === 'me' ? <Me /> : <Learn />}
          <TabBar current={route.name} />
        </>
      );
  }
}
