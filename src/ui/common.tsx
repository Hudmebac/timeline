import React, { useEffect } from 'react';

export type IconName =
  | 'plus'
  | 'atom'
  | 'layers'
  | 'grid'
  | 'eye'
  | 'cpu'
  | 'book'
  | 'play'
  | 'pause'
  | 'save'
  | 'menu'
  | 'chevronLeft'
  | 'chevronRight'
  | 'close'
  | 'zoomIn'
  | 'zoomOut'
  | 'target'
  | 'settings'
  | 'speaker'
  | 'monitor'
  | 'info'
  | 'lock'
  | 'warning'
  | 'check'
  | 'arrowRight'
  | 'arrowLeft'
  | 'clock'
  | 'bolt'
  | 'flask'
  | 'merge'
  | 'shield'
  | 'trash'
  | 'search'
  | 'star'
  | 'trophy'
  | 'refresh'
  | 'sun'
  | 'orbit';

const PATHS: Record<IconName, React.ReactNode> = {
  plus: <><path d="M12 5v14M5 12h14" /></>,
  atom: <><circle cx="12" cy="12" r="2" /><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(30 12 12)" /><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(-30 12 12)" /></>,
  layers: <><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 12l9 5 9-5" /><path d="M3 16l9 5 9-5" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  cpu: <><rect x="7" y="7" width="10" height="10" rx="1.5" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15z" /><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5" /><path d="M8 7h8M8 11h6" /></>,
  play: <><path d="M7 4.5l12 7.5-12 7.5v-15z" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  save: <><path d="M5 4h11l4 4v12H5V4z" /><path d="M8 4v5h8V4M8 20v-6h8v6" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  chevronLeft: <><path d="M14.5 5l-7 7 7 7" /></>,
  chevronRight: <><path d="M9.5 5l7 7-7 7" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  zoomIn: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" /></>,
  zoomOut: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M7.5 10.5h6" /></>,
  target: <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8l1.4 2.3 2.7-.4.6 2.7 2.5 1.1-1.2 2.4 1.2 2.4-2.5 1.1-.6 2.7-2.7-.4L12 19.2l-1.4-2.3-2.7.4-.6-2.7-2.5-1.1L6 11.1 4.8 8.7l2.5-1.1.6-2.7 2.7.4L12 2.8z" /></>,
  speaker: <><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /></>,
  monitor: <><rect x="3" y="4" width="18" height="12.5" rx="1.5" /><path d="M8.5 20.5h7M12 16.5v4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.3" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="1.8" /><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" /></>,
  warning: <><path d="M12 3.5L22 20H2L12 3.5z" /><path d="M12 9.5v5M12 17.2v.3" /></>,
  check: <><path d="M4.5 12.5l5 5L19.5 6.5" /></>,
  arrowRight: <><path d="M4 12h15M13 6l6 6-6 6" /></>,
  arrowLeft: <><path d="M20 12H5M11 6l-6 6 6 6" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.3l3.3 2" /></>,
  bolt: <><path d="M13 2.5L5 13.5h5.5L9.5 21.5 19 10h-6l0-7.5z" /></>,
  flask: <><path d="M9 3h6M10 3v6l-5.2 9.2A1.8 1.8 0 0 0 6.3 21h11.4a1.8 1.8 0 0 0 1.5-2.8L14 9V3" /><path d="M7.8 15h8.4" /></>,
  merge: <><path d="M5 4v5a4 4 0 0 0 4 4h6a4 4 0 0 1 4 4v3" /><path d="M19 4v5a4 4 0 0 1-4 4H9a4 4 0 0 0-4 4v3" /><path d="M16.5 17.5L19 20l2.5-2.5" /></>,
  shield: <><path d="M12 3l8 3v6c0 4.5-3.3 7.7-8 9-4.7-1.3-8-4.5-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  trash: <><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /><path d="M10 11v5.5M14 11v5.5" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></>,
  star: <><path d="M12 3l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 17l-5.5 3 1.2-6.2L3.1 9.5l6.2-.8L12 3z" /></>,
  trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" /><path d="M7 6H3.5v2A3.5 3.5 0 0 0 7 11.5M17 6h3.5v2A3.5 3.5 0 0 1 17 11.5M12 14v4M8 20.5h8M9.5 18h5" /></>,
  refresh: <><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v5h-5" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" /></>,
  orbit: <><circle cx="12" cy="12" r="3" /><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-22 12 12)" /><circle cx="19.4" cy="7.8" r="1.4" fill="currentColor" stroke="none" /></>,
};

export function Icon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

export function Modal({
  title,
  kicker,
  onClose,
  children,
  size = 'md',
  dismissable = true,
  className = '',
  footer,
}: {
  title?: React.ReactNode;
  kicker?: React.ReactNode;
  onClose?: () => void;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  dismissable?: boolean;
  className?: string;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!dismissable || !onClose) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dismissable, onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (dismissable && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal modal-${size} ${className}`}>
        <span className="corner corner-tl" />
        <span className="corner corner-tr" />
        <span className="corner corner-bl" />
        <span className="corner corner-br" />
        {(title || kicker || (dismissable && onClose)) && (
          <header className="modal-head">
            <div>
              {kicker && <div className="kicker">{kicker}</div>}
              {title && <h2 className="modal-title">{title}</h2>}
            </div>
            {dismissable && onClose && (
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <Icon name="close" />
              </button>
            )}
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Bar({
  value,
  color = 'var(--gold)',
  height = 6,
  className = '',
  danger = false,
}: {
  value: number;
  color?: string;
  height?: number;
  className?: string;
  danger?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={`bar ${className}`} style={{ height }}>
      <div
        className={`bar-fill ${danger ? 'bar-danger' : ''}`}
        style={{ width: `${pct}%`, background: danger ? undefined : color }}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`toggle ${checked ? 'on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function Pill({
  children,
  color = 'var(--muted)',
  className = '',
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={`pill ${className}`}
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 38%, transparent)`,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
    >
      {children}
    </span>
  );
}

export function classifyDelta(n: number, suffix = ''): { text: string; tone: 'up' | 'down' | 'flat' } {
  if (n > 0.0001) return { text: `+${n.toFixed(Math.abs(n) < 10 ? 1 : 0)}${suffix}`, tone: 'up' };
  if (n < -0.0001) return { text: `${n.toFixed(Math.abs(n) < 10 ? 1 : 0)}${suffix}`, tone: 'down' };
  return { text: `0${suffix}`, tone: 'flat' };
}
