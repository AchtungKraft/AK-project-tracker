// Shared Option B geometry, in physical millimeters.
export const DOT_DIAMETER_MM = 1;
export const DOT_PITCH_MM = 1.5;
export const DOT_COVERAGE = Math.PI * (DOT_DIAMETER_MM / 2) ** 2 / DOT_PITCH_MM ** 2;
export const dotBackground = (color) => ({
  backgroundColor: '#fff',
  backgroundImage: `radial-gradient(circle, ${color} 0 ${DOT_DIAMETER_MM / 2}mm, transparent ${DOT_DIAMETER_MM / 2}mm)`,
  backgroundSize: `${DOT_PITCH_MM}mm ${DOT_PITCH_MM}mm`,
});
