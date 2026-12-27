import { useId, useLayoutEffect, useRef } from 'react'

// Hold the path where the call reaches the cat. The nested group walks to
// the front of the rug and back, then the original patrol can resume.
export function FlatCat({ call = 0, night }: { call?: number; night: boolean }) {
  const root = useRef<SVGGElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    if (!call) {
      node.removeAttribute('data-calling')
      return
    }
    const path = node.querySelector<SVGGElement>('.hncat-path')!
    const response = node.querySelector<SVGGElement>('.hncat-response')!
    // getScreenCTM would include the focus zoom and the phone's pixel scale.
    const matrix = getComputedStyle(path).transform
    const position = new DOMMatrixReadOnly(matrix === 'none' ? undefined : matrix)
    path.style.setProperty('--hncat-in', position.e >= 0 ? '-1' : '1')
    path.style.setProperty('--hncat-tilt', call % 2 ? '-8deg' : '8deg')
    const left = getComputedStyle(response).transform
    const offset = new DOMMatrixReadOnly(left === 'none' ? undefined : left)
    path.style.setProperty('--to-cat', 'translate(' + -position.e + 'px,' + -position.f + 'px)')
    path.style.setProperty('--from-cat', 'translate(' + offset.e + 'px,' + offset.f + 'px)')
    node.removeAttribute('data-calling')
    void getComputedStyle(response).animationName
    node.setAttribute('data-calling', '')
  }, [call])
  return (
    <g
      className="hnroom-cast"
      transform="translate(197 327)"
      ref={root}
      data-flat-cat=""
      style={{ filter: night ? 'brightness(.8) saturate(.78)' : undefined }}
    >
      <style>{`
 @keyframes hncat-path {
  0% {transform:translate(35px,-9px)}
  14%,26% {transform:translate(87px,-27px)}
  38% {transform:translate(42px,-11px)}
  54%,66% {transform:translate(-23px,-10px)}
  80%,100% {transform:translate(35px,-9px)}
 }
 @keyframes hncat-here {
  0%{transform:var(--from-cat)}
  28%,68%{transform:var(--to-cat)}
  100%{transform:translate(0)}
 }
 /* All four paws, the torso and the gaze share one patrol clock.
    Resting sets stride to zero without losing the gait's current phase. */
 @keyframes hncat-patrol {
  0%,66%{--hncat-direction:1;--hncat-stride:1}
  14%,58%,80%,100%{--hncat-direction:1;--hncat-stride:0}
  22%,54%{--hncat-direction:-1;--hncat-stride:0}
  26%{--hncat-direction:-1;--hncat-stride:1}
 }
 @keyframes hncat-pace {
  0%,100%{transform:translateX(calc(-1.8px * var(--hncat-stride)))}
  50%{transform:translate(calc(1.6px * var(--hncat-stride)),calc(-1.55px * var(--hncat-stride)))}
 }
 @keyframes hncat-tail{50%{transform:rotate(20deg)}}
 @keyframes hncat-look{0%,100%{transform:rotate(0)}45%{transform:rotate(7deg) translateY(1px)}70%{transform:rotate(-5deg)}}
 @keyframes hncat-nap{0%,79%,98%,100%{transform:translateY(0)}82%,95%{transform:translateY(4px) scaleY(.75)}}
 @keyframes hncat-round{0%,79%,98%,100%{transform:scaleY(1)}82%,95%{transform:scaleY(.15)}}
 @keyframes hncat-stretch{35%,60%{transform:translateY(3px) rotate(7deg)}}
 @keyframes hncat-approach{
  0%{--hncat-direction:var(--hncat-in);--hncat-stride:1}
  28%{--hncat-direction:var(--hncat-in);--hncat-stride:0}
  68%,100%{--hncat-direction:calc(-1 * var(--hncat-in));--hncat-stride:1}
 }
 @media(prefers-reduced-motion:no-preference){
  .hncat-path{animation:hncat-path 24s linear infinite,hncat-patrol 24s steps(1) infinite}
  .hncat-turn{transform:scaleX(var(--hncat-direction,1))}
  .hncat-pace{animation:hncat-pace .63s ease-in-out infinite}
  .hncat-swish{animation:hncat-tail 2.1s ease-in-out infinite}
  .hncat-look{animation:hncat-look 4.4s ease-in-out infinite}
  .hncat-nap{animation:hncat-nap 24s ease-in-out infinite}
  .hncat-round{animation:hncat-round 24s ease-in-out infinite}
  [data-calling] :is(.hncat-path,.hncat-round,.hncat-nap){animation-play-state:paused}
  [data-calling] .hncat-response{animation:hncat-here 6.6s ease-in-out,hncat-approach 6.6s steps(1)}
  [data-calling] .hncat-greet{animation:hncat-stretch 6.6s ease}
  [data-calling] :is(.hncat-nap,.hncat-round){transform:none!important}
 }
 @media(prefers-reduced-motion:reduce){
  .hncat-path{transform:translate(35px,-9px)}
  [data-calling] .hncat-path{transform:translate(0)}
  [data-calling] .hncat-look{transform:rotate(var(--hncat-tilt))}
 }
 `}</style>
      <defs>
        <radialGradient id={id} cx="65%" cy="30%" r="70%">
          <stop stopColor="#fbd498" />
          <stop offset=".65" stopColor="#e4a357" />
          <stop offset="1" stopColor="#a76034" />
        </radialGradient>
      </defs>
      <g className="hncat-path">
        <g
          className="hncat-response"
          onAnimationEnd={(e) => {
            if (e.animationName === 'hncat-here') root.current?.removeAttribute('data-calling')
          }}
        >
          <ellipse rx="15" ry="4.2" cy="1" opacity=".39" fill="#120e0d" />
          <g className="hncat-turn">
            <g transform="translate(-8 -8)">
              <g className="hncat-swish" strokeWidth="4.55" strokeLinecap="round" fill="none">
                <path d="M0 0C-8 1-4-12-10-11" stroke="#da9553" />
                <path d="M-6-4L-6-5M-7-9L-7-9.7" stroke="#a55d39" />
                <path d="M-9-11L-10.5-11" stroke="#fff1db" />
              </g>
            </g>
            {[-7, -3, 5, 8].map((x, i) => (
              <g key={x} transform={'translate(' + x + ' ' + (i % 2 ? 0.6 : -0.7) + ')'}>
                <g className="hncat-pace" style={{ animationDelay: [-0.3, 0, -0.11, -0.44][i] + 's' }}>
                  <path
                    d="M0-6V0"
                    stroke={i % 2 ? '#dfa464' : '#a76432'}
                    strokeWidth="3.7"
                    strokeLinecap="round"
                  />
                  <ellipse rx="2.3" ry="1.5" fill="#fff1d9" />
                </g>
              </g>
            ))}
            <g className="hncat-greet">
              <g className="hncat-nap">
                <ellipse cx="-.5" cy="-8" rx="11.7" ry="6.7" fill={'url(#' + id + ')'} />
                <path
                  d="M-6-13l1 4M-2-13l1 3"
                  fill="none"
                  stroke="#ad633d"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
                <ellipse cx="7" cy="-8" rx="4.8" ry="4.5" fill="#ffeed2" />
                <path d="M1-9Q6-6 12-9" stroke="#bf473b" strokeWidth="1.9" fill="none" />
                <circle cx="8" cy="-6" r="1.53" fill="#f6cf75" />
                <g transform="translate(6 -14)">
                  <g className="hncat-look">
                    <path
                      d="M-8-1L-7-10L-2-5Q0-6 2-5L7-10L8-1C9 9-9 9-8-1Z"
                      fill={'url(#' + id + ')'}
                      stroke="#d08e55"
                      strokeWidth=".54"
                      strokeLinejoin="round"
                    />
                    <path d="M-6-4V-8L-3-5M6-4V-8L3-5" fill="#cb8473" />
                    <path
                      d="M-2-5L-1-2M1-5L1-2M4-4L3-2"
                      stroke="#af6538"
                      strokeWidth="1"
                      strokeLinecap="round"
                    />
                    <g className="hncat-round">
                      <g className="hnr-blink">
                        {[-2.5, 4.5].map((x) => (
                          <g key={x}>
                            <ellipse cx={x} rx="1.23" ry="1.53" fill="#281f1d" />
                            <circle cx={x + 0.25} cy="-.48" r=".44" fill="white" />
                          </g>
                        ))}
                      </g>
                    </g>
                    <ellipse cx="1.2" cy="3.6" rx="4" ry="2.28" fill="#fff1d6" />
                    <path d="M0 1.5H2.55L1.2 2.9Z" fill="#884838" />
                    <path d="M-3 2.5L-9 2M-3 4L-8 5M5 2L10 1M5 3L10 4" stroke="#ffefdc" strokeWidth=".47" />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
  )
}
