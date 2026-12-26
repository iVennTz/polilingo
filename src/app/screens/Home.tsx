// La Casa: el inicio. La casa en 3D (o su plano, si el teléfono no da o ella lo prefiere), las cajas de cada lugar y "Continuar".
import { useEffect, useEffectEvent, useState } from 'react';
import type { Content } from '../../content/schema';
import { begin3d, crashedIn3d, forgetCrash } from '../../house/attempt';
import { detectCapability, nextHouseMode } from '../../house/capability';
import { HouseList, roomHeadingId } from '../../house/HouseList';
import type { HouseViewProps } from '../../house/HouseView';
import { PlanSvg } from '../../house/PlanSvg';
import { houseStatus, type HouseStatus } from '../../house/unlocks';
import type { AppState } from '../../storage/state';
import { AudioNotice } from '../components/AudioNotice';
import { BackupReminder } from '../components/BackupReminder';
import { ContinueButton } from '../components/ContinueButton';
import { Poli } from '../components/Poli';
import { useNextStep } from '../next-lesson';
import { useApp } from '../store';

/** Desde el plano: lleva la vista y el foco al título del lugar. */
function goToRoom(roomId: string) {
  const heading = document.getElementById(roomHeadingId(roomId));
  heading?.scrollIntoView();
  heading?.focus({ preventScroll: true });
}

/** Cómo se dibujó la casa en 3D desde que se abrió la app. `App` lo guarda: la Casa se desmonta al salir de ella. */
export type Verdict = 'slow' | 'steady' | null;

export function Home({ verdict, onVerdict }: { verdict: Verdict; onVerdict: (verdict: Verdict) => void }) {
  const { state, content, dispatch } = useApp();
  const [crashed] = useState(crashedIn3d);
  const [capable] = useState(() => !crashed && state.houseMode !== 'list' && detectCapability() === 'full');
  const [failed, setFailed] = useState(false);
  const step = useNextStep();
  const { plan, map } = content.house;
  const status = houseStatus(plan, map, content.course, state.events, state.house);

  // Recién caída al modo simple queda 'retry': el 3D se prueba otra vez al abrir la app de nuevo, no antes.
  const fell = state.houseMode === 'retry' && verdict === 'slow';
  const in3d = capable && !failed && !fell && state.houseMode !== 'list';

  // Una caída de la app no se reintenta sola, como sí el 3D lento: se repetiría. En Yo ella puede pedirlo de vuelta.
  useEffect(() => {
    if (!crashed) return;
    dispatch({ type: 'houseModeChanged', mode: 'list' });
    forgetCrash();
  }, [crashed, dispatch]);

  return (
    <main className="screen home">
      {/* Es el inicio: los avisos que ella tiene que ver al abrir van también aquí. */}
      <BackupReminder />
      <AudioNotice />
      {step && (
        // El pie: va primero en la lectura y el foco, y en pantalla queda abajo, bajo el pulgar.
        <div className="actions dock">
          <ContinueButton step={step} />
        </div>
      )}
      <h2>La casa de Poli</h2>
      {state.house.openedBoxes.length === 0 && (
        <div className="story">
          <Poli mood="alegre" size={96} title="" />
          <div>
            <p className="story-lead">Poli se mudó.</p>
            <p>La casa está llena de cajas: cada unidad que termines trae una.</p>
          </div>
        </div>
      )}
      {in3d ? (
        <LazyHouse
          data={content.house}
          status={status}
          house={state.house}
          measure={verdict !== 'steady'}
          onVerdict={(seen) => {
            onVerdict(seen);
            dispatch({ type: 'houseModeChanged', mode: nextHouseMode(state.houseMode, seen) });
          }}
          onFail={() => setFailed(true)}
        />
      ) : (
        <PlanSvg plan={plan} status={status} onRoom={goToRoom} />
      )}
      <HouseList status={status} highlight={newBox(state, content, status)} />
    </main>
  );
}

/** La casa en 3D, que se carga aparte. Mientras llega guarda su lugar, para que lo de abajo no se corra. */
function LazyHouse(props: HouseViewProps) {
  const [View, setView] = useState<React.ComponentType<HouseViewProps> | null>(null);
  const fail = useEffectEvent(props.onFail);

  // Antes de pedir el módulo: la escena se arma recién después.
  useEffect(() => begin3d(), []);

  useEffect(() => {
    let gone = false;
    import('../../house/HouseView').then(
      (module) => {
        if (!gone) setView(() => module.HouseView);
      },
      () => {
        if (!gone) fail();
      },
    );
    return () => {
      gone = true;
    };
  }, []);

  return View ? <View {...props} /> : <div className="house-3d" />;
}

/** La caja que trajo la unidad de la lección recién hecha, si sigue sin abrir. */
function newBox({ lastResult }: AppState, { units, house }: Content, status: HouseStatus): string | null {
  if (lastResult?.kind !== 'lesson') return null;
  const unit = units.find(({ lessons }) => lessons.some(({ id }) => id === lastResult.lessonId));
  const box = Object.entries(house.map.furniture).find(
    ([id, unitId]) => unitId === unit?.id && status.furniture[id] === 'ready',
  );
  return box?.[0] ?? null;
}
