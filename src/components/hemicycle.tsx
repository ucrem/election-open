type Point = { x: number; y: number; angle: number };

function seatPositions(total: number) {
  const radii =
    total > 250
      ? [53, 63, 73, 83, 93, 103, 113, 123]
      : [57, 70, 83, 96, 109, 122];
  const weights = radii.reduce((sum, radius) => sum + radius, 0);
  const points: Point[] = [];
  let assigned = 0;
  for (const [row, radius] of radii.entries()) {
    const count =
      row === radii.length - 1
        ? total - assigned
        : Math.round((total * radius) / weights);
    assigned += count;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * (index + 0.5)) / count;
      points.push({
        x: 132 - radius * Math.cos(angle),
        y: 132 - radius * Math.sin(angle),
        angle,
      });
    }
  }
  return points.sort((a, b) => a.angle - b.angle);
}

export function Hemicycle({
  seats,
  total,
  colors,
}: {
  seats: number[];
  total: number;
  colors: string[];
}) {
  const seatColors = seats.flatMap((count, index) =>
    Array<string>(count).fill(colors[index]),
  );
  return (
    <svg viewBox="0 0 264 143" className="hemicycle" aria-hidden="true">
      {seatPositions(total).map(({ x, y }, index) => (
        <circle
          key={index}
          cx={x.toFixed(2)}
          cy={y.toFixed(2)}
          r={total > 250 ? 1.8 : 2.4}
          fill={seatColors[index] ?? "#32485a"}
        />
      ))}
    </svg>
  );
}
