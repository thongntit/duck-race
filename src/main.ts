import './styles.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');

if (!canvas) {
  throw new Error('Missing #game-canvas element.');
}

const game = new Game(canvas);
game.start();

const bootScreen = document.querySelector<HTMLElement>('#boot-screen');
void game.ready.then(() => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.body.dataset.appReady = 'true';
      bootScreen?.classList.add('is-leaving');
      window.setTimeout(() => bootScreen?.remove(), 300);
    });
  });
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
  });
}
