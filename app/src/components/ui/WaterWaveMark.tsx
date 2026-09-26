export function WaterWaveMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={Math.round(size * 0.75)}
      viewBox="0 0 32 24"
      fill="none"
      className="shrink-0"
    >
      <path
        d="M2 16.5c3.7 0 4.5-8.5 9.3-8.5 4.7 0 5.3 8.5 10.1 8.5 3.7 0 5.4-4.2 8.6-5.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2 20c4.6 0 6.3-3.7 10.1-3.7 4.4 0 5.5 3.7 9.4 3.7 3.4 0 5.5-1.7 8.5-3.3"
        stroke="currentColor"
        strokeOpacity="0.52"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M15.4 5.2c1.8-2.1 3.4-3 5.6-3.2"
        stroke="currentColor"
        strokeOpacity="0.72"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}
