import { useRoute, go } from './lib/store';
import { Today } from './screens/Today';
import { Tactics } from './screens/Tactics';
import { Mistakes } from './screens/Mistakes';
import { Openings } from './screens/Openings';
import { Play } from './screens/Play';
import { Games } from './screens/Games';
import { Settings } from './screens/Settings';

const TABS = [
  { id: 'today', label: 'Today', icon: '☀︎' },
  { id: 'tactics', label: 'Tactics', icon: '⚡︎' },
  { id: 'openings', label: 'Openings', icon: '♞' },
  { id: 'play', label: 'Play', icon: '♟︎' },
  { id: 'games', label: 'Games', icon: '📈' },
];

export function App() {
  const route = useRoute();
  const [top] = route;
  let screen;
  switch (top) {
    case 'tactics':
      screen = <Tactics key={route.join('/')} theme={route[1] === 'theme' ? route[2] : undefined} />;
      break;
    case 'mistakes':
      screen = <Mistakes />;
      break;
    case 'openings':
      screen = <Openings key={route.join('/')} route={route} />;
      break;
    case 'play':
      screen = <Play route={route} />;
      break;
    case 'games':
      screen = <Games key={route.join('/')} route={route} />;
      break;
    case 'settings':
      screen = <Settings />;
      break;
    default:
      screen = <Today />;
  }
  const active = top === 'mistakes' ? 'games' : top === 'settings' ? 'today' : top;
  return (
    <div class="app">
      <main>{screen}</main>
      <nav class="tabs">
        {TABS.map((t) => (
          <button class={active === t.id ? 'on' : ''} onClick={() => go(t.id)}>
            <span class="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
