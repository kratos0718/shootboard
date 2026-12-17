// Shows an ApiError: the main message, plus each detail the server sent
// (for example, every crew clash with the booking it clashes with).
export function ErrorBanner({ error }) {
  if (!error) return null;
  const details = (error.details ?? []).filter((d) => d.message);
  return (
    <div className="error-banner" role="alert">
      <strong>{error.message}</strong>
      {details.length > 0 && (
        <ul>
          {details.map((d, i) => (
            <li key={`${d.field}-${i}`}>{d.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
