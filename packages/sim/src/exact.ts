// Trigonometry built only from + - * / and square root, which every browser rounds the same way. Math.sin and friends
// may differ in the last digit from one browser to the next, and in a network match that is enough to drift apart.
const PI = 3.141592653589793;
const TAU = 6.283185307179586;
const H = 1.5707963267948966;
export const sq = (x: number): number => x * x;
export const hypot = (a: number, b: number): number => Math.sqrt(a * a + b * b);

export function sin(x: number): number {
  x -= Math.round(x / TAU) * TAU;
  if (x > H) {
    x = PI - x;
  } else if (x < -H) {
    x = -PI - x;
  }
  const y = x * x;
  return (
    x *
    (1 -
      (y / 6) *
        (1 -
          (y / 20) *
            (1 -
              (y / 42) *
                (1 -
                  (y / 72) *
                    (1 -
                      (y / 110) *
                        (1 - (y / 156) * (1 - (y / 210) * (1 - (y / 272) * (1 - y / 342)))))))))
  );
}

export const cos = (x: number): number => sin(x + H);

function atan(x: number): number {
  // 0 to 1
  let k = 0;
  if (x > 0.2679491924311227) {
    x = (x * 1.7320508075688772 - 1) / (1.7320508075688772 + x);
    k = 0.5235987755982989;
  }
  const y = x * x;
  const s =
    1 -
    y *
      (1 / 3 -
        y *
          (1 / 5 -
            y *
              (1 / 7 -
                y *
                  (1 / 9 -
                    y *
                      (1 / 11 -
                        y *
                          (1 / 13 - y * (1 / 15 - y * (1 / 17 - y * (1 / 19 - y * (1 / 21))))))))));
  return k + x * s;
}

export function atan2(y: number, x: number): number {
  const a = Math.abs(x);
  const b = Math.abs(y);
  if (!a && !b) {
    return 0;
  }
  let t = b > a ? H - atan(a / b) : atan(b / a);
  if (x < 0) {
    t = PI - t;
  }
  return y < 0 ? -t : t;
}
