import winter from '../assets/winter.jpg';
import Snowfall from './Snowfall';
import Garland from './Garland';

/** Общий новогодний фон всех экранов: лес, гирлянда и снег. */
export default function Scenery() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${winter})` }} />
        <div className="scenery-shade absolute inset-0" />
      </div>
      <Snowfall />
      <Garland />
    </>
  );
}
