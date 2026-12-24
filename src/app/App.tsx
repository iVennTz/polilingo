import { useEffect } from 'react';
import { Notice } from './components/Notice';
import { ReloadPrompt } from './components/ReloadPrompt';
import { TabBar } from './components/TabBar';
import { useRoute, type Route } from './router';
import { Learn } from './screens/Learn';
import { Lesson } from './screens/Lesson';
import { LessonResult } from './screens/LessonResult';
import { Me } from './screens/Me';
import { Review } from './screens/Review';
import { VoiceTest } from './screens/VoiceTest';
import { Welcome } from './screens/Welcome';
import { useApp } from './store';

export function App() {
  const [route, navigate] = useRoute();
  const { state, saveFailed, hadCorruptState, hadNewerState, unreadable, readFailed } = useApp();
  // Con un avance guardado que no se pudo leer no se sabe si ya hizo la bienvenida, y lo que respondiera ahí podría
  // quedar encima de lo suyo.
  const welcomePending = !state.settings.onboarded && !unreadable && !hadCorruptState;
  const redirect = redirectFrom(route.name, welcomePending);

  useEffect(() => {
    if (redirect) navigate({ name: redirect }, { replace: true });
  }, [redirect, navigate]);

  return (
    <>
      <ReloadPrompt />
      {readFailed && <Notice>No se pudo leer tu avance. La app no lo ha borrado: ciérrala y ábrela de nuevo.</Notice>}
      {hadNewerState && <Notice>Actualiza Polilingo para ver tu avance.</Notice>}
      {hadCorruptState && <Notice>No se pudo leer tu avance. Si tienes un respaldo, recupéralo en Yo.</Notice>}
      {saveFailed && <Notice>No se pudo guardar tu avance en este teléfono</Notice>}
      {/* Mientras cambia de ruta no se monta nada: una lección empezaría sola. */}
      {!redirect && <Screen route={route} />}
    </>
  );
}

/** A dónde hay que ir en vez de la ruta pedida: la bienvenida va antes que todo, salvo la prueba de voz. */
function redirectFrom(name: Route['name'], welcomePending: boolean): 'welcome' | 'learn' | null {
  if (name === 'voiceTest') return null;
  if (welcomePending) return name === 'welcome' ? null : 'welcome';
  return name === 'welcome' ? 'learn' : null;
}

/** La pantalla de la ruta. La barra de abajo va solo en Aprender y en Yo. */
function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'lesson':
      // Pasar de una lección a otra es entrar de nuevo.
      return <Lesson key={route.lessonId} lessonId={route.lessonId} />;
    case 'review':
      return <Review />;
    case 'result':
      return <LessonResult />;
    case 'welcome':
      return <Welcome />;
    case 'voiceTest':
      return <VoiceTest />;
    default:
      return (
        <>
          {route.name === 'me' ? <Me /> : <Learn />}
          <TabBar current={route.name} />
        </>
      );
  }
}
