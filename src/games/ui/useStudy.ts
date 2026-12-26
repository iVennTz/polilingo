// «Hacer una lección»: lo que se ofrece cuando faltan movimientos o giros.
import { nextStudyRoute, useRoute } from '../../app/router';
import { useApp, useToday } from '../../app/store';

export function useStudy(): () => void {
  const { state, content } = useApp();
  const today = useToday();
  const [, navigate] = useRoute();
  return () => navigate(nextStudyRoute(state, content, today));
}
