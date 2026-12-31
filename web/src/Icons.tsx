const CHEVRONS = {
  up: "M2 8l6-6 6 6",
  down: "M2 2l6 6 6-6",
  left: "M8 2l-6 6 6 6",
  right: "M2 2l6 6-6 6",
};

export function Chevron({ to }: { to: keyof typeof CHEVRONS }) {
  const flat = to === "up" || to === "down";
  return (
    <svg
      className="chevron"
      viewBox={flat ? "0 0 16 10" : "0 0 10 16"}
      aria-hidden="true"
    >
      <path d={CHEVRONS[to]} />
    </svg>
  );
}

export function Cross() {
  return (
    <svg className="cross" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 2l12 12M14 2L2 14" />
    </svg>
  );
}
