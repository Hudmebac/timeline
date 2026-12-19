import { GameScreen } from './ui/GameScreen';
import { useGame } from './ui/hooks';
import { HowToScreen } from './ui/HowToScreen';
import { MainMenu } from './ui/MainMenu';
import { ToastStack } from './ui/ToastStack';

export default function App() {
  const game = useGame();
  const reduceMotion = game.settings.reduceMotion;

  return (
    <div className={`app-root ${reduceMotion ? 'reduce-motion' : ''}`}>
      {game.screen === 'menu' && <MainMenu />}
      {game.screen === 'howto' && <HowToScreen />}
      {game.screen === 'game' && <GameScreen />}
      <ToastStack />
    </div>
  );
}
