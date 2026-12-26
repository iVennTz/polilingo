// En la Casa y en Aprender, sin conexión: los audios de la etapa del curso en que está no alcanzaron a bajarse.
import { useEffect, useState } from 'react';
import { stageAudioStatus } from '../../speech/audio-cache';
import { getAudioIndex } from '../../speech/tts';
import { stagesToDownload, useOnline } from '../stage-audio';
import { useApp } from '../store';
import { Notice } from './Notice';

export function AudioNotice() {
  const { state, content } = useApp();
  const online = useOnline();
  const [stage] = stagesToDownload(content.course, content.units, state.progress);
  const [missing, setMissing] = useState(false);

  // Se vuelve a mirar cada vez que se queda sin conexión: mientras la tuvo pudieron bajarse.
  useEffect(() => {
    const index = getAudioIndex();
    if (online || !index || stage === undefined) return undefined;
    let here = true;
    void stageAudioStatus(stage, index).then((status) => {
      if (here) setMissing(status !== 'ready');
    });
    return () => {
      here = false;
      setMissing(false); // lo leído deja de valer
    };
  }, [online, stage]);

  return missing ? <Notice>Faltan los audios de esta etapa. Se bajan cuando tengas internet.</Notice> : null;
}
