import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import './styles.css';
import { App } from './app';

registerSW({ immediate: true });
// Ask the browser not to evict our data (progress lives only on this device).
void navigator.storage?.persist?.();

render(<App />, document.getElementById('app')!);
