import ShellLoadingState from '../shell/LoadingState';
import ShellEmptyState from '../shell/EmptyState';
import ShellErrorState from '../shell/ErrorState';

export function LoadingState(props) {
  return <ShellLoadingState {...props} />;
}

export function EmptyState(props) {
  return <ShellEmptyState {...props} />;
}

export function ErrorState(props) {
  return <ShellErrorState {...props} />;
}

export default {
  LoadingState,
  EmptyState,
  ErrorState,
};
