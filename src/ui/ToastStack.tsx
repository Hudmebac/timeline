import { useGame } from './hooks';
import { Icon } from './common';
import type { IconName } from './common';

const TOAST_ICON: Record<string, IconName> = {
  success: 'check',
  warning: 'warning',
  danger: 'warning',
  discovery: 'eye',
  info: 'info',
};

export function ToastStack() {
  const game = useGame();
  if (game.toasts.length === 0) return null;
  const s = game.screen === 'game' ? game.state : null;
  const crisisOpen = Boolean(s && !s.collapsed && (s.collapseWarned || s.stability < 35));
  return (
    <div className={`toast-stack ${crisisOpen ? 'crisis-open' : ''}`} aria-live="polite">
      {game.toasts.map((toast) => (
        <button
          key={toast.id}
          className={`toast toast-${toast.kind}`}
          onClick={() => game.dismissToast(toast.id)}
          title="Dismiss"
        >
          <span className="toast-icon">
            <Icon name={TOAST_ICON[toast.kind] ?? 'info'} size={15} />
          </span>
          <span className="toast-text">{toast.text}</span>
          <Icon name="close" size={12} className="toast-x" />
        </button>
      ))}
    </div>
  );
}
