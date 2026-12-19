import { Icon } from './common';
import { useGame } from './hooks';

const STEPS = [
  {
    title: 'Create a divergence',
    text: 'Open the CREATE tab and pick a milestone. Each outcome becomes a new timeline with its own income, load and stability. Bigger timelines unlock as your lifetime CE grows.',
  },
  {
    title: 'Watch load',
    text: 'Every timeline adds to Continuum Load. Above 65% income falls. Above 100% is a Breach. Terminate or isolate a timeline to free load.',
  },
  {
    title: 'Stabilise',
    text: 'Select a timeline and press STABILISE. It works on any timeline, restores stability and clears one anomaly level. Quick repeated use costs more and restores less until the fatigue fades.',
  },
  {
    title: 'Handle anomalies',
    text: 'Anomalies lower income and stability, and worsen if ignored. Stabilise them or ISOLATE the timeline. Use NEXT ANOMALY (A) to jump to trouble.',
  },
  {
    title: 'Grow like a tree',
    text: 'Branches take root after 20 seconds and strengthen the Prime timeline. Each new branch adds growth strain. Too many branches too fast lowers income and stability and drains young timelines. Terminating a timeline relieves strain.',
  },
];

export function HowToScreen() {
  const game = useGame();
  return (
    <div className="simple-screen">
      <header className="simple-top">
        <button className="btn btn-secondary btn-sm" onClick={() => game.goTo('menu')}>
          <Icon name="arrowLeft" size={15} /> Main menu
        </button>
        <div className="kicker">HOW TO PLAY</div>
      </header>
      <main className="simple-page">
        <h1 className="simple-title">Five steps to hold the Continuum</h1>
        <p className="simple-lede">
          HELIOS:TIMELINES is a small management game. Grow timelines for energy, keep the tree steady, and do not let stability reach zero. Pick a game mode on the main menu or when you start a new run: Simple, Basic, Normal, Hard or Complex change your starting supplies, income, costs, anomaly risk and growth strain.
        </p>
        <ol className="howto-list">
          {STEPS.map((step, i) => (
            <li key={step.title} className="howto-card">
              <span className="howto-num mono">{i + 1}</span>
              <div>
                <h2>{step.title}</h2>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="howto-controls">
          <div className="section-label">CONTROLS</div>
          <div className="howto-keys mono">
            <span>SPACE pause</span>
            <span>1–4 speed</span>
            <span>A next anomaly</span>
            <span>R return to Prime</span>
            <span>ESC clear selection</span>
            <span>/ menu</span>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => game.goTo('menu')}>
          Back to menu <Icon name="arrowRight" size={15} />
        </button>
      </main>
    </div>
  );
}
