import { useId } from 'react';
import type { Guild } from '../lib/domain';

function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy="21" rx="19" ry="7" fill="#173a36" opacity=".2" />
    <path d="M-4-8h8v32h-8z" fill="#9b7950" />
    <path d="m0 12-10-12M1 6l9-13" stroke="#9b7950" strokeWidth="4" />
    <circle cx="-13" cy="-15" r="21" fill="#6ca768" /><circle cx="14" cy="-17" r="22" fill="#69a363" />
    <circle cy="-31" r="24" fill="#83b96b" /><ellipse cx="-7" cy="-39" rx="12" ry="7" fill="#a0cd7d" opacity=".75" />
    <circle cx="-18" cy="-16" r="5" fill="#f2c877" /><circle cx="11" cy="-31" r="5" fill="#f6d38d" /><circle cx="18" cy="-9" r="5" fill="#edc06f" />
  </g>;
}
function House({ x, y, roof, scale = 1 }: { x: number; y: number; roof: string; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy="26" rx="47" ry="12" fill="#1d433d" opacity=".18" />
    <path d="M-34-12 8-24 38-8v36L-2 40-34 22Z" fill="#dfcaa0" />
    <path d="M-2 3 38-8v36L-2 40Z" fill="#b19e7d" />
    <path d="m-44-13 40-36 52 35L-1 3Z" fill={roof} />
    <path d="m-4-49 52 35L-1 3Z" fill="#173b40" opacity=".22" />
    <path d="m-20 14 12 7v14l-12-7z" fill="#725d4b" />
    <path d="m12 9 13-4v12l-13 4z" fill="#ffdca0" />
    <path d="m-31 0 10 5v10l-10-5z" fill="#fff0ba" />
    <path d="M16-37v-23h9v29" fill="#c2ad86" />
  </g>;
}

export default function VillageArt({ guild }: { guild: Guild }) {
  const id = useId().replaceAll(':', '');
  const roof = guild === '지존' ? '#dd8c7c' : guild === '좀쓴' ? '#79b6c8' : '#e5bd65';
  return <svg className="village-art" viewBox="0 0 1000 780" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}land`} x2="0" y2="1"><stop stopColor="#b9d78b" /><stop offset="1" stopColor="#92bf7a" /></linearGradient>
      <linearGradient id={`${id}cliff`} x2="0" y2="1"><stop stopColor="#c7ba87" /><stop offset="1" stopColor="#a28f68" /></linearGradient>
    </defs>
    <ellipse cx="500" cy="446" rx="435" ry="262" fill="#4aa6a4" opacity=".09" />
    <ellipse cx="500" cy="440" rx="412" ry="243" fill="none" stroke="#9dd4ca" strokeWidth="2" opacity=".17" />
    <path d="M115 374Q70 490 208 588L424 691Q581 727 758 616L890 491 888 378Z" fill={`url(#${id}cliff)`} />
    <path d="m208 562 12 44 45 21-2-47m111 48 12 48 47 16-7-53m209-13-4 54 45-24 11-54m130-60-12 45 40-29 13-46" fill="#233f3b" opacity=".26" />
    <path d="M111 351Q116 243 263 201L405 131Q503 89 634 158L805 226Q927 292 896 403L830 495Q768 554 656 582L527 644Q443 664 349 612L200 549Q87 491 111 351Z" fill="#f2dfae" />
    <path d="M133 350Q135 258 271 222L416 153Q510 115 626 179L792 245Q900 305 875 399L808 481Q753 535 645 560L520 620Q443 640 359 590L212 528Q113 476 133 350Z" fill={`url(#${id}land)`} />
    <path d="M310 289Q495 229 697 302L767 485Q507 624 249 491Z" fill="#d1d8a2" opacity=".72" />
    <path d="M493 215 519 605M238 411Q497 373 792 425" fill="none" stroke="#d2c9a5" strokeWidth="22" opacity=".8" />
    <path d="M493 215 519 605M238 411Q497 373 792 425" fill="none" stroke="#e1d4b1" strokeWidth="3" strokeDasharray="6 18" opacity=".7" />
    {[ [240,282,1.3],[193,359,1],[795,354,1.25],[798,454,1],[302,525,.85],[720,505,1.15],[679,246,1],[339,211,.8],[229,458,.9] ].map(([x,y,scale],i)=><Tree key={i} x={x} y={y} scale={scale} />)}
    <House x={335} y={268} roof={roof} scale={1.2} />
    <House x={694} y={322} roof={roof} scale={1.1} />
    <House x={735} y={416} roof={roof} scale={.85} />
    <House x={279} y={431} roof={roof} scale={.8} />
    <House x={641} y={546} roof={roof} scale={.75} />
    <g transform="translate(502 205)">
      {guild === '지존' ? <>
        <path d="M-65-32 0-50 65-29v64L0 57-65 36Z" fill="#fff0ca" />
        <path d="M0-8 65-29v64L0 57Z" fill="#dec69a" />
        <path d="M-80-29-19-72 80-28 0-6Z" fill={roof} />
        <path d="M-19-72 80-28 0-6Z" fill="#b96f65" opacity=".35" />
        <path d="M-23-38h37v46h-37Z" fill="#fff0ca" />
        <path d="m-31-38 27-31 27 31Z" fill={roof} />
        <circle cx="-4" cy="-20" r="10" fill="#fff9e5" stroke="#bc9c69" strokeWidth="3" />
        <path d="M-4-27v7l5 3" fill="none" stroke="#69806a" strokeWidth="2" />
        <path d="M-12 51V27q11-18 22 0v24Z" fill="#99b6a0" />
        <path d="m-49-4 17 5v19l-17-5zm72 7 17-5v19l-17 5z" fill="#bad7c3" />
        <path d="M-30 39h52v6h-52Z" fill="#e8c58b" />
      </> : guild === '좀쓴' ? <>
        <path d="M-25 41-19-72h38l6 113Z" fill="#d8d9bd" />
        <path d="M-22-13h44l2 23h-48Z" fill={roof} />
        <path d="M-24-74h48v-23h-48Z" fill="#7eb9c1" stroke="#dfd5b4" strokeWidth="5" />
        <path d="m-32-100 32-25 32 25Z" fill={roof} />
        <path d="M-6 42V18h12v24Z" fill="#54717a" />
        <path d="m-70 52 115-5 31 12-125 9Z" fill="#b49d73" />
      </> : <>
        <path d="M-35 38-23-47h46l12 85Z" fill="#e4d6ad" />
        <path d="m-35-47 35-33 35 33Z" fill={roof} />
        <g className="village-windmill" style={{transformOrigin:'0px -34px'}}>
          {[0,90,180,270].map(a=><path key={a} transform={`rotate(${a} 0 -34)`} d="M-4-36v-54h14v42L1-34Z" fill="#efe3be" stroke="#aa926b" strokeWidth="2" />)}
        </g>
        <circle cy="-34" r="7" fill="#876f4a" />
        <path d="M-7 39V13h14v26Z" fill="#8c784d" />
      </>}
    </g>
    <g transform="translate(522 613)"><path d="m-24-3 46-11 4 107-46 11Z" fill="#ad956f" /><path d="m-24 5 46-11m-45 24 46-11m-45 25 46-11m-45 25 46-11m-45 25 46-11m-45 25 46-11" stroke="#756e53" strokeWidth="3" /><path d="M-23-4v27M22-15v27M-21 90v26M26 78v26" stroke="#d1bc90" strokeWidth="6" /></g>
    <g transform="translate(604 690) rotate(-17)"><ellipse rx="43" ry="13" fill="#224f58" opacity=".4" /><path d="M-34-4h68q-6 27-34 24T-34-4Z" fill="#a78158" /><path d="M0-7v-70l36 61H3" fill="#eee4c5" stroke="#ccb58d" strokeWidth="2" /><path d="M-5-65-29-11h24Z" fill={roof} /></g>
    {[[376,552],[661,224],[177,411],[754,502]].map(([x,y],i)=><g key={i} transform={`translate(${x} ${y})`}><ellipse rx="13" ry="6" fill="#657b61" /><circle cx="-4" cy="-6" r="7" fill="#9bb78a" /><circle cx="4" cy="-8" r="9" fill="#acc596" /></g>)}
  </svg>;
}
