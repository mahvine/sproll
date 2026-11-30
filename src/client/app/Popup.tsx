import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Dimmed full-screen popup rendered at <body>, so no ancestor transform or overflow can clip it. */
export const Popup = ({
  onClose,
  label,
  className = '',
  children,
}: {
  onClose: () => void;
  label: string;
  className?: string;
  children: ReactNode;
}) =>
  createPortal(
    <div className="overlay popup" onClick={onClose}>
      <div
        className={`sheet ${className}`}
        role="dialog"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
