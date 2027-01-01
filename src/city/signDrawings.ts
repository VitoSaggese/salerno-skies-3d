// Traffic signs drawn here, with the shapes and colours of the Italian highway code

type Context = CanvasRenderingContext2D;
type Points = [number, number][];

export const SIZE = 128; // pixels for each sign

const [BLUE, RED, WHITE, BLACK, ORANGE] = ['#0b4ea2', '#c4161c', '#ffffff', '#111111', '#d98a12'];

function square(c: Context, color: string): void {
  c.fillStyle = WHITE;
  c.fillRect(4, 4, 120, 120);
  c.fillStyle = color;
  c.fillRect(8, 8, 112, 112);
}

function polygon(c: Context, color: string, points: Points): void {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.fill();
}

function stroke(c: Context, points: Points): void {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.stroke();
}

function disc(c: Context, color: string, r: number, x = 64, y = 64): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}

function text(c: Context, words: string, color: string, size: number): void {
  c.fillStyle = color;
  c.font = `bold ${size}px Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(words, 64, 68);
}

const octagon = (r: number) => Array.from({ length: 8 }, (_, i): [number, number] => {
  const angle = (i + 0.5) * (Math.PI / 4);
  return [64 + r * Math.cos(angle), 64 + r * Math.sin(angle)];
});

const speed = (limit: string) => (c: Context) => {
  disc(c, RED, 60);
  disc(c, WHITE, 45);
  text(c, limit, BLACK, 58);
};

const DRAWINGS = {
  crossing(c: Context) {
    square(c, BLUE);
    polygon(c, WHITE, [[64, 18], [112, 106], [16, 106]]);
    disc(c, BLACK, 6, 65, 46);
    c.strokeStyle = BLACK;
    c.lineWidth = 7;
    c.lineCap = 'round';
    stroke(c, [[64, 56], [62, 74], [72, 84], [75, 95]]);
    stroke(c, [[62, 74], [56, 86], [48, 95]]);
    stroke(c, [[50, 70], [63, 59], [76, 69]]);
    c.fillRect(30, 98, 68, 4);
  },
  oneWay(c: Context) {
    square(c, BLUE);
    polygon(c, WHITE, [[64, 16], [98, 54], [77, 54], [77, 112], [51, 112], [51, 54], [30, 54]]);
  },
  noEntry(c: Context) {
    disc(c, RED, 60);
    c.fillStyle = WHITE;
    c.fillRect(20, 52, 88, 24);
  },
  giveWay(c: Context) {
    polygon(c, RED, [[4, 12], [124, 12], [64, 116]]);
    polygon(c, WHITE, [[27, 25], [101, 25], [64, 90]]);
  },
  stop(c: Context) {
    polygon(c, WHITE, octagon(62));
    polygon(c, RED, octagon(56));
    text(c, 'STOP', WHITE, 38);
  },
  busStop(c: Context) {
    square(c, ORANGE);
    c.fillStyle = WHITE;
    c.fillRect(26, 34, 76, 52);
    c.fillStyle = ORANGE;
    for (const x of [32, 56, 80]) c.fillRect(x, 42, 17, 18);
    for (const x of [44, 84]) disc(c, WHITE, 9, x, 90);
  },
  speed20: speed('20'),
  speed30: speed('30'),
  speed40: speed('40'),
  speed50: speed('50'),
};

export type SignKind = keyof typeof DRAWINGS;
export const SIGNS = Object.keys(DRAWINGS) as SignKind[];
export const drawSign = (c: Context, kind: SignKind) => DRAWINGS[kind](c);
