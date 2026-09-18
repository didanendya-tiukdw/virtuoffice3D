export const meta = {
  id: 11,
  category: 'Conventional',
  title: '11 · Laporan Akhir Hari',
  text: 'Akhiri penggunaan PC dengan prosedur shutdown yang benar.',
  room: 'CLOSING STATION'
};

export function build(ctx) {
  const {
    desk, placeOnDesk, monitor, actionConsole, cablePort, makeInteractable,
    MAT, toast, logError, completeLevel
  } = ctx;

  const d = desk(0, -1.3);
  const screen = monitor(d);
  screen.material = MAT.screenOn;

  // Shutdown control is physically on the workstation; the unsafe cable remains on the wall/power area.
  const shutdown = actionConsole('SHUTDOWN', 0, 0, 0, MAT.blue);
  placeOnDesk(shutdown, d, -.8, .1, .01);
  const cable = cablePort('CABUT KABEL', 1.2, 1.15, -5.72, MAT.red);

  makeInteractable(cable, 'power_cable', 'Cabut kabel listrik', () => {
    toast('Prosedur salah: jangan mematikan PC dengan mencabut kabel.');
    logError('unsafe_shutdown_attempt', 'power_cable');
  });

  makeInteractable(shutdown, 'shutdown_button', 'Shutdown PC dengan benar', () => {
    screen.material = MAT.screen;
    completeLevel(15, 'correct_shutdown_procedure');
  });
}
