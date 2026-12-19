// Grafika jest deterministyczna: rytm określa gęstość, tonacja kolor, próbki układ.
export function cover(pack) {
  let seed = 0;
  for (const ch of pack.title + pack.samples) seed = (31 * seed + ch.charCodeAt(0)) >>> 0;
  const hue = ([...'CDEFGAB'].indexOf(pack.key?.[0]) * 47 + (pack.key?.includes('#') ? 21 : 0) + 360) % 360;
  const count = Math.min(28, Math.max(9, Math.round(pack.bpm / 8)));
  const ink = '#191721';
  let art = '<rect width="100" height="100" fill="hsl(' + hue + ' 90% 71%)"/>';
  for (let i = 0; i < count; i++) {
    const angle = (180 * i) / count;
    const ry = 10 + (seed % 25);
    const shape =
      seed % 2
        ? '<ellipse cx="50" cy="50" rx="60" ry="' + ry + '"/>'
        : '<rect x="-7" y="' + (50 - ry) + '" width="114" height="' + 2 * ry + '" rx="7"/>';
    art +=
      '<g transform="rotate(' +
      angle +
      ' 50 50)" stroke="' +
      ink +
      '" stroke-width="2.6" fill="none">' +
      shape +
      '</g>';
  }
  return (
    '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    art +
    '<circle cx="50" cy="50" r="18" fill="hsl(' +
    (hue + 130) +
    ' 94% 73%)"/><circle cx="50" cy="50" r="5" fill="' +
    ink +
    '"/></svg>'
  );
}
