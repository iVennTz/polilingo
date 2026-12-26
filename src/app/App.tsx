import { useEffect, useLayoutEffect, useState } from 'react';
import { HiddenGame } from '../games/hidden/HiddenGame';
import { MatchGame } from '../games/match/MatchGame';
import { WheelGame } from '../games/wheel/WheelGame';
import { Notice } from './components/Notice';
import { ReloadPrompt } from './components/ReloadPrompt';
import { TabBar } from './components/TabBar';
import { routeHref, useRoute, type Route } from './router';
import { Games } from './screens/Games';
import { Home, type Verdict } from './screens/Home';
import { Learn } from './screens/Learn';
import { Lesson } from './screens/Lesson';
import { LessonResult } from './screens/LessonResult';
import { Me } from './screens/Me';
import { Review } from './screens/Review';
import { StageTest } from './screens/StageTest';
import { VoiceTest } from './screens/VoiceTest';
import { Welcome } from './screens/Welcome';
import { useStageDownloads } from './stage-audio';
import { useApp } from './store';

export function App() {
  const [route, navigate] = useRoute();
  const { state, saveFailed, hadCorruptState, hadNewerState, unreadable, readFailed } = useApp();
  // Con un avance guardado que no se pudo leer no se sabe si ya hizo la bienvenida, y lo que respondiera ahí podría
  // quedar encima de lo suyo.
  const welcomePending = !state.settings.onboarded && !unreadable && !hadCorruptState;
  const redirect = redirectFrom(route.name, welcomePending);
  const [houseVerdict, setHouseVerdict] = useState<Verdict>(null);
  useStageDownloads();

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
      <StartAtTop key={routeHref(route)} />
      {/* Mientras cambia de ruta no se monta nada: una lección empezaría sola. */}
      {!redirect && <Screen route={route} home={<Home verdict={houseVerdict} onVerdict={setHouseVerdict} />} />}
    </>
  );
}

/**
 * Cada pantalla empieza arriba. Va antes que la pantalla: así corre primero, y la Casa puede después llevar la vista a
 * la caja nueva.
 */
function StartAtTop() {
  useLayoutEffect(() => {
    // Entre llaves: Chrome devuelve una promesa, y React la tomaría por la limpieza del efecto.
    window.scrollTo(0, 0);
  }, []);
  return null;
}

/** A dónde hay que ir en vez de la ruta pedida: la bienvenida va antes que todo, salvo la prueba de voz. */
function redirectFrom(name: Route['name'], welcomePending: boolean): 'welcome' | 'home' | null {
  if (name === 'voiceTest') return null;
  if (welcomePending) return name === 'welcome' ? null : 'welcome';
  return name === 'welcome' ? 'home' : null;
}

/** La pantalla de la ruta. La barra de abajo va en las secciones: Casa, Aprender, Juegos y Yo. */
function Screen({ route, home }: { route: Route; home: React.ReactElement }) {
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
    case 'games':
      return (
        <>
          <Games />
          <TabBar current="games" />
        </>
      );
    case 'game':
      if (route.game === 'match') return <MatchGame />;
      return route.game === 'hidden' ? <HiddenGame /> : <WheelGame />;
    case 'stageTest':
      return <StageTest key={route.stage} mode="stageTest" stage={route.stage} />;
    case 'placement':
      return <StageTest key="placement" mode="placement" />;
    default:
      return (
        <>
          {route.name === 'home' && home}
          {route.name === 'learn' && <Learn />}
          {route.name === 'me' && <Me />}
          <TabBar current={route.name} />
        </>
      );
  }
}
