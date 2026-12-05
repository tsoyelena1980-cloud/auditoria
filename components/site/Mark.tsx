export function Mark({ label = "204" }: { label?: string }) {
  return (
    <span className="mark" aria-hidden="true">
      <b>А</b>
      <small>{label}</small>
    </span>
  );
}
