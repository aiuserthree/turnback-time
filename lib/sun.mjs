// 해 뜨는 시각, 해 지는 시각, 해의 높이. 미국 해양대기청(NOAA)이 공개한 계산식을 옮겼습니다.
// 시각은 그날 0시부터 센 분(한국 표준시)입니다. 해의 윗부분이 지평선에 닿는 때(-0.833도)를 씁니다.
const R = Math.PI / 180;

function position(jd) {
  const T = (jd - 2451545) / 36525;
  const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * R);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R);
  const dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R));
  const v = Math.tan((eps * R) / 2) ** 2;
  const eqTime = (4 / R) * (v * Math.sin(2 * L * R) - 2 * e * Math.sin(M * R) + 4 * e * v * Math.sin(M * R) * Math.cos(2 * L * R)
    - 0.5 * v * v * Math.sin(4 * L * R) - 1.25 * e * e * Math.sin(2 * M * R));
  return { dec, eqTime };
}

const julian = (date, minutes, tz) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 864e5 + 2440587.5 + (minutes / 60 - tz) / 24;
};

export function sunTimes(date, lat, lon, tz = 9) {
  const solve = (sign) => {
    let t = sign < 0 ? 360 : 1080;
    for (let i = 0; i < 4; i += 1) {
      const { dec, eqTime } = position(julian(date, t, tz));
      const cos = Math.cos(90.833 * R) / (Math.cos(lat * R) * Math.cos(dec)) - Math.tan(lat * R) * Math.tan(dec);
      t = 720 - 4 * lon - eqTime + tz * 60 + sign * 4 * (Math.acos(cos) / R);
    }
    return t;
  };
  return { sunrise: solve(-1), sunset: solve(1) };
}

export function sunAltitude(date, minutes, lat, lon, tz = 9) {
  const { dec, eqTime } = position(julian(date, minutes, tz));
  const hour = (minutes + eqTime + 4 * lon - tz * 60) / 4 - 180;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(hour * R)) / R;
}
