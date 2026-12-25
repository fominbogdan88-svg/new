import { useEffect, useRef } from 'react';

export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let animationId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Меньше хлопьев на телефонах, чтобы не тратить батарею.
    const count = window.innerWidth < 640 ? 50 : 120;
    const flakes = Array.from({ length: count }, (_, i) => {
      const near = i % 8 === 0;
      const r = near ? Math.random() * 2 + 2.5 : Math.random() * 1.8 + 0.6;
      return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r,
        d: Math.random() * 80,
        speed: r * 0.22 + 0.2,
        opacity: near ? 0.35 : Math.random() * 0.45 + 0.2,
      };
    });

    let angle = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      angle += 0.006;
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 250, 240, ${f.opacity})`;
        ctx.fill();
        f.y += f.speed;
        f.x += Math.sin(angle + f.d) * 0.4;
        if (f.y > canvas.height + 5) {
          f.y = -5;
          f.x = Math.random() * canvas.width;
        }
      }
      animationId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[1]" aria-hidden="true" />;
}
