import { colors, type Decor } from './decor'

export function Ornament({ item, color }: Decor) {
  const tone = colors[color][1]
  if (item === 'none') return null
  return (
    <g>
      <ellipse cy="0" rx="38" ry="11" fill="#3d2814" opacity=".18" />
      <path d="M-24 -14h48L27 0Q0 11-27 0Z" fill="#97674f" />
      <ellipse cy="-15" rx="30" ry="9" fill="#dab38e" />
      {item === 'bunny' ? (
        <g fill="#fff8ed">
          <ellipse cy="-34" rx="19" ry="20" />
          {[-1, 1].map((side) => (
            <g key={side} transform={'translate(' + side * 11 + ' -84) rotate(' + side * 9 + ')'}>
              <ellipse rx="7.5" ry="20" />
              <ellipse rx="4" ry="15" fill={tone} />
            </g>
          ))}
          <ellipse cy="-57" rx="25" ry="22" />
          {[-10, 10].map((cx) => (
            <circle key={cx} cx={cx} cy="-57" r="2.7" fill="#41332c" />
          ))}
          <circle cy="-52" r="2.5" fill="#a46d5c" />
          <path d="M0 -17Q-26-37-10-39Q-4-40 0-35Q4-40 10-39Q26-37 0-17" fill={tone} />
        </g>
      ) : item === 'star' ? (
        <g>
          <path d="M0-62V-21" stroke="#cd8659" strokeWidth="6" />
          <ellipse rx="23" ry="7" cy="-23" fill={tone} />
          <path
            d="M0-100L10-80L33-76L18-60L21-38L0-49L-21-38L-18-60L-33-76L-10-80Z"
            stroke={tone}
            strokeWidth="7"
            strokeLinejoin="round"
            fill="#ffecb7"
          />
        </g>
      ) : item === 'cactus' ? (
        <g>
          <path
            d="M-20-71Q-20-52 0-52Q20-52 20-76"
            stroke="#64a378"
            strokeWidth="11"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="-10" y="-89" width="20" height="58" rx="10" fill="#43835e" />
          <circle cx="4" cy="-89" r="8" fill={tone} />
          <path d="M-20-42H20L15-17Q0-10-15-17Z" fill={tone} />
        </g>
      ) : (
        <g>
          {[-1, 0, 1].map((i) => {
            const y = i ? -71 + i * 3 : -94
            return (
              <g key={i}>
                <path d={'M0 -19L' + i * 17 + ' ' + y} stroke="#9e7257" fill="none" strokeWidth="2" />
                <ellipse cx={i * 17} cy={y} rx="15" ry="20" fill={i === 1 ? '#fdf4e7' : tone} />
                <ellipse cx={i * 17 - 6} cy={y - 6} rx="3.3" ry="6" fill="#fff" opacity=".75" />
              </g>
            )
          })}
          <circle cy="-20" r="8" fill={tone} />
        </g>
      )}
    </g>
  )
}
