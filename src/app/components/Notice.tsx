import { Icon } from './Icon';

/** Un aviso que no interrumpe. */
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="notice" role="status">
      <Icon name="info" />
      <span>{children}</span>
    </p>
  );
}
