import { routeHref, type Route } from '../router';

const TABS = [
  { name: 'learn', label: 'Aprender' },
  { name: 'me', label: 'Yo' },
] as const;

export function TabBar({ current }: { current: Route['name'] }) {
  return (
    <nav className="tab-bar">
      {TABS.map(({ name, label }) => (
        <a key={name} href={routeHref({ name })} aria-current={name === current ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}
