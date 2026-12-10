/** The MoreCode mark: an open frame with `>_` inside and a dot in the open corner. */
export function Mark() {
  return (
    <svg className="mc-mark" viewBox="0 0 64 64" aria-hidden="true">
      <g transform="translate(7,-1)">
        <path
          d="M30 13H16A11 11 0 0 0 5 24V42A11 11 0 0 0 16 53H34A11 11 0 0 0 45 42V31M14 26L22 33L14 40M25 42H33"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="mc-mark-dot" cx="42" cy="17" r="6.5" />
      </g>
    </svg>
  );
}
