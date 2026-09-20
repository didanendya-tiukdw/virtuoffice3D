export const meta = {
  id: 2,
  category: 'Realistic',
  title: '02 · Layar yang Membandel',
  text: 'Monitor tetap gelap. Periksa sumber masalah dan pulihkan layar.',
  room: 'TECH SUPPORT'
};

export function build(ctx) {
  const {
    desk, monitor, box, cablePort, attachLabel, makeInteractable,
    MAT, state, toast, logEvent, completeLevel
  } = ctx;

  const d = desk(0, -4.1);
  const screen = monitor(d);

  // CPU has a distinct tower silhouette and visible front-panel status.
  const cpu = box(.64, 1.0, .72, MAT.black, 1.55, .5, -4.1);
  attachLabel(cpu, 'CPU · ON', 1.08, '#7de28a');
  const vent = box(.42, .38, .015, MAT.metal, 1.55, .46, -3.732, false);
  vent.rotation.z = Math.PI / 4;

  const power = cablePort('POWER', -2.3, 1.1, -5.72, MAT.gold, 'power');
  const hdmi = cablePort('HDMI', 2.3, 1.1, -5.72, MAT.teal, 'hdmi');
  state.attempts = 0;

  makeInteractable(screen, 'dark_monitor', 'Periksa monitor', () => {
    state.attempts++;
    toast('Monitor gelap, tetapi CPU terlihat menyala.');
    logEvent('task_substep', { step: 'monitor_observed', target_id: 'dark_monitor' });
  });

  makeInteractable(power, 'power_panel', 'Periksa sumber listrik', () => {
    state.attempts++;
    toast('Sumber listrik normal. Cari penyebab lain.');
    logEvent('task_substep', { step: 'power_checked', target_id: 'power_panel' });
  });

  makeInteractable(hdmi, 'hdmi_cable', 'Periksa kabel HDMI', () => {
    state.attempts++;
    screen.material = MAT.screenOn;
    toast('Kabel HDMI longgar ditemukan. Layar kembali aktif.');
    completeLevel(state.attempts <= 2 ? 12 : 6, 'hdmi_fault_resolved');
  });
}
