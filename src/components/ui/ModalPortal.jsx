import { createPortal } from 'react-dom';
import useBodyScrollLock from '../../hooks/useBodyScrollLock';

/**
 * Renders a dialog on document.body, so no page container or navigation can cover it,
 * and keeps the page from scrolling while it is mounted.
 */
export default function ModalPortal({ children }) {
  useBodyScrollLock();
  return typeof document === 'undefined' ? children : createPortal(children, document.body);
}
