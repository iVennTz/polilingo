import type { useNextStep } from '../next-lesson';
import { useRoute } from '../router';
import { Button } from './Button';

/** El botón principal de la Casa y de Aprender: lo que dice `useNextStep`. */
export function ContinueButton({ step }: { step: NonNullable<ReturnType<typeof useNextStep>> }) {
  const [, navigate] = useRoute();
  return (
    <Button primary onClick={() => navigate(step.route)}>
      {step.label}
    </Button>
  );
}
