export const meta = {
  id: 4,
  category: 'Investigative',
  title: '04 · Cetak yang Tepat',
  text: 'Temukan file REPORT dari lima dokumen, lalu cetak menggunakan printer warna.',
  room: 'DOCUMENT LAB'
};

export function build(ctx) {
  const {
    desk, placeOnDesk, monitor, fileFolder, printer, attachLabel, makeInteractable,
    MAT, state, toast, logEvent, logError, completeLevel
  } = ctx;

  const table = desk(0, -1.25);
  // Folders occupy the front of the desk, so no keyboard/mouse here.
  monitor(table, 0, 0, { peripherals: false });
  const names = ['File', 'Doc', 'Lap', 'Arsip', 'REPORT'];
  const slots = [
    [-.86, -.27], [0, -.27], [.86, -.27], [-.43, .3], [.43, .3]
  ];
  state.correctFile = false;

  names.forEach((name, i) => {
    const f = fileFolder(name, 0, 0, 0, name === 'REPORT' ? MAT.teal : MAT.blue);
    placeOnDesk(f, table, slots[i][0], slots[i][1], .028);
    attachLabel(f, name, .48, name === 'REPORT' ? '#7ee0dc' : '#ffffff');
    makeInteractable(f, `file_${name}`, `Periksa ${name}`, () => {
      if (name === 'REPORT') {
        state.correctFile = true;
        toast('REPORT ditemukan. Sekarang pilih printer yang sesuai.');
        logEvent('task_substep', { step: 'correct_file_found', target_id: `file_${name}` });
      } else {
        toast(`${name} bukan laporan yang diminta.`);
        logError('wrong_file_opened', `file_${name}`);
      }
    });
  });

  // Each desktop printer now has its own workstation instead of resting on the floor.
  const colorDesk = desk(-2.1, 2.45);
  const bwDesk = desk(2.1, 2.45);
  const color = printer(0, 0, true);
  placeOnDesk(color, colorDesk, 0, 0, -.20);
  attachLabel(color, 'PRINTER WARNA', 1.35, '#7ee0dc');
  const bw = printer(0, 0, false);
  placeOnDesk(bw, bwDesk, 0, 0, -.20);
  attachLabel(bw, 'PRINTER B/W', 1.35);

  makeInteractable(color, 'printer_color', 'Cetak dengan printer warna', () => {
    if (!state.correctFile) {
      toast('Temukan file REPORT terlebih dahulu.');
      logError('print_before_file', 'printer_color');
      return;
    }
    completeLevel(14, 'correct_file_and_color_printer');
  });

  makeInteractable(bw, 'printer_bw', 'Cetak dengan printer B/W', () => {
    toast('Printer salah. Instruksi meminta hasil berwarna.');
    logError('wrong_printer', 'printer_bw');
  });
}
