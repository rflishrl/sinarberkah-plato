export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xs border border-dashed border-line bg-surface px-6 py-16 text-center">
      <p className="text-base font-medium text-ink-muted">{message}</p>
    </div>
  );
}
