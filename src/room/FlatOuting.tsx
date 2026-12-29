import { venueArt, type Venue } from '../lib/memory'
import { memo, useId } from 'react'

// Both sets are drawn in the same 400 × 332 stage as the characters.
// Keep the middle of the floor clear for the cast and the cat's patrol.
type Light = { night: boolean }

function Palm() {
  return (
    <g transform="translate(324 204)">
      <path d="M4 0Q-34 0-70 21Q-43 18-38 28Q-25 20-29 13Z" fill="#8b6842" opacity=".28" />
      <ellipse rx="16" ry="6" fill="#805233" opacity=".24" />
      <path d="M-8 0Q8-51-10-112L-5-112Q19-56 6 0Q2 4-8 0Z" fill="#965f3e" />
      <path d="M-7 0Q9-52-10-112Q10-62-2 0Z" fill="#d8a462" />
      <path
        d="M-4-12l12 2M-2-27l11 2M0-41l10 2M0-55l9 1M-1-71h8M-4-85h8"
        stroke="#694730"
        strokeWidth="2"
        opacity=".6"
      />
      <g transform="translate(-8 -106)">
        {[-29, 12, 48, 1, 33, 72].map((angle, i) => (
          <g key={angle} transform={'scale(' + (i < 3 ? 1 : -1) + ' 1) rotate(' + angle + ')'}>
            <path
              d="M0 0Q24-33 71-6L50-9L46-14L46-9L30-8L23-12L27-6Z"
              fill={i % 2 ? '#568365' : '#84a267'}
            />
            <path d="M0 0Q35-16 71-6L49-3L42-7L46-2L31 0L25-5L28 1Z" fill="#315b4d" />
          </g>
        ))}
        <circle cx="4" cy="7" r="6" fill="#6c4d35" />
        <circle cx="-5" cy="5" r="6" fill="#967246" />
      </g>
    </g>
  )
}

function Parasol() {
  return (
    <g transform="translate(97 221)">
      <ellipse cx="-13" cy="5" rx="43" ry="13" opacity=".23" fill="#95623f" />
      <g transform="rotate(-9)">
        <path d="M0 0V-94" stroke="#8c6043" strokeLinecap="round" strokeWidth="4" />
        <path d="M-1 0V-94" stroke="#fff0bb" strokeWidth="1.3" />
        <ellipse cy="-64" rx="62" ry="12" fill="#b04b40" />
        <path d="M-63-64Q-44-93 0-91Q45-91 63-64Q10-57-63-64Z" fill="#eb7c63" />
        <path d="M-44-59Q-32-86 0-91Q-20-81-21-57ZM0-91Q28-82 30-58L51-61Q37-88 0-91Z" fill="#fff0d1" />
        <path
          d="M-63-64Q-58-53-43-51L-44-60ZM-21-57Q3-44 30-50V-59ZM51-62L51-55Q62-56 63-64Z"
          fill="#cc5441"
        />
        <path d="M-44-60Q-36-48-21-50V-58ZM30-58Q43-48 51-54V-62Z" fill="#f5dbb4" />
      </g>
      {/* Canvas chair with crossed wooden legs. */}
      <g transform="translate(-12 3) rotate(-9)" strokeLinejoin="round">
        <path d="M-17 10L22-8M18 11L-18-28M25 8L-10-30" fill="none" stroke="#855530" strokeWidth="3" />
        <path d="M-19-28L4-32L16-11L26-8L5-2L-8-4Z" fill="#fcf6df" />
        <path d="M-11-29L0-6L12-4M-3-31L9-9L20-6" fill="none" stroke="#72a59a" strokeWidth="4" />
        <path d="M-21-28L4-32M-6-3L4-1L27-7" fill="none" stroke="#cca670" strokeWidth="2" />
      </g>
    </g>
  )
}

function Beach({ night }: Light) {
  const id = useId()
  const paint = (part: string) => 'url(#' + id + part + ')'
  return (
    <>
      <defs>
        <linearGradient id={id + 'sea'} x2="0" y2="1">
          <stop stopColor={night ? '#254363' : '#4f98b4'} />
          <stop offset=".65" stopColor={night ? '#347686' : '#66c6c5'} />
          <stop offset="1" stopColor={night ? '#7e9e9a' : '#c1e8d1'} />
        </linearGradient>
        <linearGradient id={id + 'sand'} x1=".25" y1="1" x2=".8" y2="0">
          <stop stopColor={night ? '#927971' : '#edc28f'} />
          <stop offset=".65" stopColor={night ? '#c7a687' : '#ffebc2'} />
          <stop offset="1" stopColor={night ? '#896d68' : '#e0b681'} />
        </linearGradient>
        <radialGradient id={id + 'light'}>
          <stop stopColor={night ? '#f6ead5' : '#ffc576'} stopOpacity=".95" />
          <stop offset="1" stopColor={night ? '#8da0e5' : '#ffd190'} stopOpacity="0" />
        </radialGradient>
        <clipPath id={id + 'coast'}>
          <path d="M8 204L200 101L392 204L200 320Z" />
        </clipPath>
      </defs>
      <circle cx="178" cy="59" r="60" fill={paint('light')} />
      <circle cx="178" cy="59" r="24" fill={night ? '#fff3ca' : '#ffbc67'} />
      {night ? (
        <path
          d="M136 48l2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm-72 13l2 4 4 2-4 2-2 4-2-4-4-2 4-2Zm163-39l1 4 4 2-4 1-1 4-2-4-4-1 4-2Z"
          fill="#ffebbc"
        />
      ) : (
        <g stroke="#647878" fill="none" strokeWidth="2" strokeLinecap="round">
          <path d="M118 65q9-1 14 5q3-9 13-10M98 81q7 0 11 5q3-7 10-8" />
        </g>
      )}
      <g fill={night ? '#4c5976' : '#d3e5e7'}>
        <path d="M58 109Q59 101 72 102Q77 87 92 99Q111 95 119 109Z" />
        <path d="M195 84Q202 72 220 76Q228 63 242 67Q250 68 252 75Q265 73 274 84Z" />
      </g>
      <path d="M8 204L200 320L392 204V215L200 331L8 215Z" fill={night ? '#60575a' : '#b58b63'} />
      <path d="M200 320L392 204V215L200 331Z" fill={night ? '#8c7765' : '#d7a974'} />
      <g clipPath={paint('coast')}>
        <rect x="8" y="101" width="384" height="220" fill={paint('sand')} />
        <path d="M0 90H400V170Q359 201 332 192T234 204T130 198T0 235Z" fill={paint('sea')} />
        <path
          className="hn-coast-wave"
          d="M5 235Q87 174 130 198T234 204T332 192Q359 201 400 170"
          stroke={night ? '#cae9da' : '#fffdf0'}
          strokeWidth="5"
          opacity=".84"
          fill="none"
        />
        <path
          d="M50 204Q99 171 133 188T239 191T330 181T394 161"
          stroke="#e9fff2"
          opacity=".72"
          strokeWidth="1.2"
          fill="none"
        />
        <path
          d="M81 168h46m-11-19h36m-48 26h22m51-38h28m4 0h5m-14 23h42m-12 5h20m36 10h32m-49-15h16m-104 24h32m40 3h7"
          stroke="#e9fff6"
          strokeLinecap="round"
          strokeWidth="2"
          opacity=".6"
        />
        <path
          className="hn-coast-glint"
          d="M168 154h20m-37-4h26m-15 12h49m-64 5h23m48-38h20m-20 38h8m-87 13h9m113 1h33m-35-3h9"
          stroke="#fffbea"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M58 248l12 1m6-6h7m31 19h7m54 38l16-2m24 5h4m-71-54h5m147-15h6m41-14h5m-97 46h16m-32-16h7"
          stroke="#a57053"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity=".38"
        />
        <path
          d="M60 245l11 1m48 14h4m51 36l12-1m26 5h6m59-62l7-1m-32 26h16m-32-16h6"
          stroke="#fff7d6"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
      <g style={night ? { filter: 'brightness(.82) saturate(.74)' } : undefined}>
        <g transform="translate(226 128) scale(.68)">
          <ellipse rx="26" ry="4" fill="#184757" opacity=".4" />
          <g className="hn-sail">
            <path d="M-28-8H25L16 0H-19Z" fill="#fff4dd" />
            <path d="M-24-5H21L16 0H-19Z" fill="#b55740" />
            <path d="M0-8V-62" stroke="#584638" strokeWidth="2" />
            <path d="M-3-57L-25-12H-3ZM3-53Q24-32 24-13L3-16Z" fill="#fff5db" />
            <path d="M3-53L5-17L17-16Z" fill="#e6caa3" />
            <path d="M1-62l12 4-12 4Z" fill="#e06447" />
          </g>
        </g>
        <Palm />
        <Parasol />
        <g transform="translate(302 230) rotate(-14)">
          <ellipse cy="6" rx="10" ry="3" fill="#956647" opacity=".44" />
          <path d="M-10-2Q-10-9-4-8Q0-12 4-8Q11-10 11-2L3 6H-3Z" fill="#ffceb0" stroke="#bd7964" />
          <path d="M-6-5L-1 3M0-6V3M6-6L2 3" stroke="#cf8a6a" fill="none" strokeWidth="1.6" />
        </g>
      </g>
    </>
  )
}

function Storefront({ night }: Light) {
  return (
    <g transform="matrix(1 -.42 0 1 10 86)">
      <rect width="190" height="160" fill={night ? '#6b6856' : '#e8dbc0'} />
      <rect y="6" width="190" height="2" fill="#fff6cd" opacity=".65" />
      <rect x="10" y="17" width="170" height="143" fill="#23463c" />
      <path d="M13 49H177M13 55H177M13 150H177" stroke="#c59a60" strokeWidth="1.2" />
      <text
        x="95"
        y="40"
        fontSize="17"
        letterSpacing="3"
        fill="#f8d999"
        textAnchor="middle"
        fontFamily="Georgia,serif"
      >
        ATELIER
      </text>
      <rect x="18" y="61" width="97" height="82" fill="#d4ac7c" />
      <rect x="22" y="64" width="90" height="75" fill={night ? '#ac774a' : '#f1ddbd'} />
      <path d="M28 65H104L113 125H21Z" fill="#ffedab" opacity=".33" />
      <path d="M37 67h20m19 0h20" stroke="#fff5be" strokeWidth="3" strokeLinecap="round" />
      <path d="M50 73V131M41 131H59" stroke="#574b34" strokeWidth="3" />
      <path d="M47 81L43 100L32 124Q48 131 68 124L57 100L54 81Z" fill="#944e3d" />
      <path
        d="M49 76Q51 80 55 76L64 84L59 89L55 86L56 98L61 124Q55 126 42 125L48 99L44 86L39 90L35 84L45 76L49 78Z"
        fill="#d5815e"
      />
      <path d="M44 98H57M38 122Q50 126 62 122" fill="none" stroke="#ffcf87" strokeWidth="2" />
      <rect x="77" y="116" width="26" height="22" fill="#9e7047" />
      <rect x="77" y="116" width="22" height="22" fill="#ecc092" />
      <path d="M83 105Q89 87 95 105" stroke="#6c4432" fill="none" strokeWidth="2" />
      <path d="M80 104H97L100 116H78Z" fill="#804e30" />
      <path d="M79 106L89 112L98 106" fill="#d38a53" />
      <circle cx="89" cy="111" r="1.7" fill="#fdd885" />
      <path d="M22 122L72 64H93L30 139H22ZM67 139L112 82V92L75 139Z" fill="white" opacity=".23" />
      <rect x="126" y="62" width="47" height="98" fill="#19342c" stroke="#bd9962" />
      <rect x="131" y="67" width="37" height="66" fill="#465246" />
      <path d="M131 125L168 73V91L131 133Z" fill="#bed0b6" opacity=".27" />
      <path d="M137 104V122" stroke="#ebbf76" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M131 139H168V154H131Z" fill="#2e5349" />
    </g>
  )
}

function Cafe({ night }: Light) {
  const light = useId()
  return (
    <g transform="matrix(1 .42 0 1 200 6)">
      <defs>
        <radialGradient id={light}>
          <stop stopColor="#ffe6a3" />
          <stop offset="1" stopColor="#ffc266" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="190" height="160" fill={night ? '#64524e' : '#d7b89a'} />
      <rect y="6" width="190" height="2" fill="#ffefbd" opacity=".65" />
      <rect x="13" y="16" width="163" height="144" fill="#70402a" />
      <text
        x="95"
        y="39"
        fontSize="18"
        letterSpacing="3"
        fill="#ffe4a9"
        textAnchor="middle"
        fontFamily="Georgia,serif"
      >
        CAFÉ
      </text>
      <rect x="21" y="53" width="146" height="57" fill="#462d27" />
      <path d="M26 79H164M26 94H164" stroke="#ac7051" strokeWidth="3" />
      {[29, 38, 47, 70, 79, 135, 144, 153].map((x, i) => (
        <rect
          key={x}
          x={x}
          y={i % 3 === 0 ? 70 : 85}
          width="6"
          height="7"
          rx="1"
          fill={i % 2 ? '#cf7955' : '#eed2a2'}
        />
      ))}
      {[55, 131].map((x) => (
        <g key={x} transform={'translate(' + x + ' 73)'}>
          <path d="M0-24V0" stroke="#b1895b" strokeWidth="1.5" />
          <circle r="31" fill={'url(#' + light + ')'} opacity={night ? 1 : 0.5} />
          <circle r="5" fill="#ffefb6" />
          <path d="M-5-4H5L8 0H-8Z" fill="#cea26a" />
        </g>
      ))}
      <rect x="100" y="66" width="22" height="27" fill="#c59d70" />
      <path d="M104 70H118V89H104Z" fill="#283d35" />
      <path d="M107 74H115M107 78H112M107 82H114" stroke="#ebe7d2" />
      <rect x="31" y="99" width="25" height="10" rx="2" fill="#a2a399" />
      <path d="M36 103H50" stroke="#2a312d" strokeWidth="3" />
      <rect x="77" y="94" width="41" height="16" fill="#a7b9af" opacity=".5" stroke="#ffeac1" />
      {[85, 97, 109].map((x) => (
        <g key={x}>
          <rect x={x - 5} y="101" width="10" height="7" fill="#f4bb91" />
          <rect x={x - 5} y="100" width="10" height="3" fill="#ffedcc" />
          <circle cx={x} cy="98" r="2.5" fill="#c55242" />
        </g>
      ))}
      <rect x="16" y="110" width="153" height="45" fill={night ? '#6c4332' : '#be8558'} />
      <path d="M22 134H162" stroke="#643224" strokeWidth="31" strokeDasharray="2 7" opacity=".38" />
      <path d="M12 111H173" stroke="#ffdeac" strokeWidth="6" />
      <circle cx="92" cy="134" r="15" fill="#5a3624" />
      <path d="M86 130H98Q100 141 92 141Q85 140 86 130M98 131Q106 130 99 137" fill="#f4ddba" />
      <path d="M90 128q-2-2 0-4M94 128q-2-2 0-4" fill="none" stroke="#f4ddba" />
      <path d="M16 46H173V70H16Z" opacity=".18" />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={'translate(' + (14 + i * 13) + ' 45)'}>
          <path d="M0 0H13L5 20H-8Z" fill={i % 2 ? '#f9e2bc' : '#bf6443'} />
          <path d="M-8 20H5V24Q-1 32-8 24Z" fill={i % 2 ? '#e1bd95' : '#a44d36'} />
        </g>
      ))}
    </g>
  )
}

function Mall({ night }: Light) {
  const tiles = useId()
  const glow = useId()
  return (
    <>
      <defs>
        <radialGradient id={glow}>
          <stop stopColor="#ffdc94" stopOpacity=".66" />
          <stop offset="1" stopColor="#ffdc94" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={tiles} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor={night ? '#6d625f' : '#c5b9aa'} />
          <stop offset=".48" stopColor={night ? '#aa8e75' : '#eee4d3'} />
          <stop offset=".84" stopColor={night ? '#e1b585' : '#faf0dd'} />
          <stop offset="1" stopColor={night ? '#926757' : '#d4c2a9'} />
        </linearGradient>
      </defs>
      <path d="M10 246L200 326L390 246V253L200 333L10 253Z" fill={night ? '#514948' : '#9d8976'} />
      <path d="M200 326L390 246V253L200 333Z" fill={night ? '#716257' : '#c3b19a'} />
      <g transform="matrix(1 .421 -1 .421 200 166)">
        <rect width="190" height="190" fill={'url(#' + tiles + ')'} />
        {[38, 76, 114, 152].map((k) => (
          <path
            d={'M0 ' + k + 'h190M' + k + ' 0v190'}
            key={k}
            stroke="#8c7772"
            fill="none"
            strokeWidth="1"
            opacity=".42"
          />
        ))}
        <path d="M0 9H190 M9 0V190" stroke="#583a2d" strokeWidth="18" opacity=".18" />
      </g>
      {night &&
        [105, 295].map((x) => (
          <ellipse key={x} cx={x} cy="234" rx="79" ry="33" fill={'url(#' + glow + ')'} />
        ))}
      <Storefront night={night} />
      <Cafe night={night} />
      <path d="M5 82L200 0L395 82L390 86L200 6L10 86Z" fill={night ? '#938377' : '#fff1d6'} />
      <path d="M5 82L10 86V246L5 242ZM395 82L390 86V246L395 242Z" fill={night ? '#3b3936' : '#987c62'} />
      {[34, 366].map((x) => (
        <g key={x} transform={'translate(' + x + ' 247) scale(.89)'}>
          <ellipse rx="18" ry="6" cy="2" fill="#3e2c26" opacity=".3" />
          <path d="M-13-23H13L10 0Q0 6-10 0Z" fill={night ? '#ba9677' : '#fff4d7'} />
          <path d="M-11-21H-6L-3 1L-10 0Z" fill="#784d39" opacity=".19" />
          <ellipse rx="13" ry="4" cy="-23" fill="#6d4731" />
          <path d="M0-22V-55" stroke="#72452c" strokeWidth="4" />
          {[-64, 50, -36, 25, 0].map((angle, i) => (
            <path
              key={angle}
              transform={'translate(0 -' + (32 + i * 2) + ') rotate(' + angle + ')'}
              d="M0 0Q-16-9-1-31Q14-15 0 0"
              fill={['#346450', '#234a39', '#6c8c50', '#568055', '#89a064'][i]}
            />
          ))}
        </g>
      ))}
      <g transform="translate(105 267) rotate(5)">
        <ellipse rx="31" ry="7" fill="#5b4134" opacity=".36" />
        {[0, 1].map((i) => (
          <g key={i} transform={i ? 'translate(4 6) scale(.72)' : 'translate(-14 0)'}>
            <path d="M-8-29Q0-58 8-29" fill="none" stroke="#4f362e" strokeWidth="2.5" />
            <path d="M-16-32H15L17 0H-18Z" fill={i ? '#de8863' : '#e6b277'} />
            <path d="M12-32L19-29L22-3L16 0Z" fill={i ? '#9b483c' : '#b57940'} />
            <path d="M-4-18Q-1-21 1-18Q7-23 7-17Q6-13 1-10Q-7-16-4-18" fill="#fff1df" />
          </g>
        ))}
      </g>
    </>
  )
}

export const FlatOuting = memo(function FlatOuting({
  place,
  night,
}: Light & { place: Exclude<Venue, 'home'> }) {
  if (place !== 'beach' && place !== 'mall')
    return <image href={venueArt(place, night)} width={400} height={400} />
  return (
    <g transform="translate(0 34)">
      <style>{`
        @keyframes hn-sail{50%{transform:translate(-3px,-1.5px) rotate(-3deg)}}
        @keyframes hn-wave{50%{transform:translateY(4px);opacity:.26}}
        @keyframes hn-glint{50%{opacity:.12}}
        @media(prefers-reduced-motion:no-preference){
          .hn-sail{animation:hn-sail 4.5s ease-in-out infinite}
          .hn-coast-wave{animation:hn-wave 5.3s ease-in-out infinite}
          .hn-coast-glint{animation:hn-glint 2.4s ease-in-out infinite}
          [data-room-paused] :is(.hn-sail,.hn-coast-wave,.hn-coast-glint){animation-play-state:paused}
        }
      `}</style>
      {place === 'beach' ? <Beach night={night} /> : <Mall night={night} />}
    </g>
  )
})
