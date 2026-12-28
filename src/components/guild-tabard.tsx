import { useId } from "react";

const cloth = "M0 0H100V132L50 166L0 132Z";

const stripes = [
  { color: "#12131c", width: 29, x: 0 },
  { color: "#f2f1ec", width: 5, x: 29 },
  { color: "#c8171f", width: 32, x: 34 },
  { color: "#f2f1ec", width: 5, x: 66 },
  { color: "#0f7a3a", width: 29, x: 71 },
];

const starRadius = 17;

/** A five-pointed star around 50,30, turned a little like on the flag. */
const star = Array.from({ length: 10 }, (_, index) => {
  const angle = (index * Math.PI) / 5 - Math.PI / 2 + 0.3;
  const radius = index % 2 === 0 ? starRadius : starRadius * 0.4;
  const x = 50 + Math.cos(angle) * radius;
  const y = 30 + Math.sin(angle) * radius;
  return `${x.toFixed(1)},${y.toFixed(1)}`;
}).join(" ");

/** The guild's crest: the flag of South Sudan, hung like a tabard. */
export const GuildTabard = ({ className }: { className?: string }) => {
  const id = useId();
  return (
    <svg aria-hidden className={className} viewBox="-3 0 106 171">
      <defs>
        <clipPath id={`${id}-cloth`}>
          <path d={cloth} />
        </clipPath>
        <linearGradient id={`${id}-folds`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.4" />
          <stop offset="0.16" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.34" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.52" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.86" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={`${id}-light`} x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="0.2" stopColor="#000" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}-cloth)`}>
        {stripes.map(({ color, width, x }) => (
          <rect fill={color} height="170" key={x} width={width} x={x} />
        ))}
        <path d="M0 0H100L50 88Z" fill="#1749a8" />
        <polygon fill="#ffd100" points={star} />
        <rect fill={`url(#${id}-folds)`} height="170" width="100" />
        <rect fill={`url(#${id}-light)`} height="170" width="100" />
      </g>
      <path
        d={cloth}
        fill="none"
        stroke="#d8a21c"
        strokeLinejoin="round"
        strokeWidth="4"
      />
    </svg>
  );
};
