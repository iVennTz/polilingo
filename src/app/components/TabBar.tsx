import { routeHref, type Route } from '../router';
import { Icon } from './Icon';

const TABS = [
  { name: 'home', label: 'Casa', icon: 'home' },
  { name: 'learn', label: 'Aprender', icon: 'book' },
  { name: 'games', label: 'Juegos', icon: 'games' },
  { name: 'me', label: 'Yo', icon: 'person' },
] as const;

export function TabBar({ current }: { current: Route['name'] }) {
  return (
    <nav className="tab-bar">
      {TABS.map(({ name, label, icon }) => (
        <a key={name} href={routeHref({ name })} aria-current={name === current ? 'page' : undefined}>
          <Icon name={icon} />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
