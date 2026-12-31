import winter from '../assets/winter.jpg';
import night from '../assets/night.jpg';
import Snowfall from './Snowfall';
import Garland from './Garland';

interface Props {
  /** Активное оформление: «Лес» добавляет сияние и сугроб, «Ночь» меняет фон. */
  theme?: string;
}

/** Сугроб по нижнему краю экрана — только в оформлении «Лес». */
function Snowdrift() {
  return (
    <svg
      className="absolute inset-x-0 bottom-0 h-16 w-full sm:h-24"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="drift" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f8ff" stopOpacity=".95" />
          <stop offset="1" stopColor="#b9cbe0" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id="drift-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfdcee" stopOpacity=".45" />
          <stop offset="1" stopColor="#8fa6c2" stopOpacity=".5" />
        </linearGradient>
      </defs>
      <path d="M0 70 C120 30 240 40 360 62 S600 90 720 60 S960 20 1080 50 S1320 80 1440 46 V120 H0Z" fill="url(#drift-back)" />
      <path d="M0 96 C140 70 260 70 400 88 S660 112 800 90 S1060 62 1200 84 S1380 104 1440 90 V120 H0Z" fill="url(#drift)" />
    </svg>
  );
}

/** Общий новогодний фон всех экранов: лес, гирлянда и снег. */
export default function Scenery({ theme = 'night' }: Props) {
  const backdrop = theme === 'night' ? night : winter;
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className={`absolute inset-0 bg-cover ${theme === 'night' ? 'bg-bottom' : 'bg-center'}`}
          style={{ backgroundImage: `url(${backdrop})` }}
        />
        <div className="scenery-shade absolute inset-0" />
        {theme === 'forest' && (
          <>
            <div className="aurora" />
            <Snowdrift />
          </>
        )}
      </div>
      <Snowfall />
      <Garland />
    </>
  );
}
