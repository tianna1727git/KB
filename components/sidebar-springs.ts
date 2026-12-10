// Sample the reference's mass-one spring at 60 Hz with four integration substeps.
// CSS interpolates these samples between frames without a continuous JS render loop.
export function spring(stiffness: number, damping: number) {
  let position = 0;
  let velocity = 0;
  const samples = ['0'];
  do {
    for (let step = 0; step < 4; step++) {
      velocity += (stiffness * (1 - position) - damping * velocity) / 240;
      position += velocity / 240;
    }
    samples.push(position.toFixed(5));
  } while (Math.abs(1 - position) > 0.0001 || Math.abs(velocity) > 0.001);
  samples[samples.length - 1] = '1';
  return ((samples.length - 1) / 60) + 's linear(' + samples.join(',') + ')';
}

export const sidebarMotion = {
  '--side-width-motion': spring(260, 24),
  '--side-label-motion': spring(300, 26),
  '--side-arrow-motion': spring(300, 22),
  '--side-selection-motion': spring(380, 28),
};
