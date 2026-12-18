export function contrastRatio(text: string, paper: string) {
  const luminance = (hex: string) => {
    const colors = [1, 3, 5].map(offset => {
      const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return colors[0]! * .2126 + colors[1]! * .7152 + colors[2]! * .0722;
  };
  const [high, low] = [luminance(text), luminance(paper)].sort((a, b) => b - a);
  return (high! + .05) / (low! + .05);
}
