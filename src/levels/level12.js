export const meta = {
  id: 12,
  category: 'Conventional',
  title: '12 · Cek Ulang',
  text: 'Periksa seluruh item checklist sebelum menyelesaikan hari kerja.',
  room: 'FINAL CHECK'
};

export function build(ctx) {
  const {
    box, attachLabel, makeInteractable, MAT, state,
    toast, logEvent, completeLevel
  } = ctx;

  // Clipboard-like board gives the final checklist a distinct silhouette.
  const board = box(4.8, 2.9, .12, MAT.wallDark, 0, 1.7, -3.7);
  box(1.05, .22, .16, MAT.metal, 0, 3.05, -3.58);
  attachLabel(board, 'CHECKLIST AKHIR HARI', 1.85, '#a7c0f7');
  state.checked = 0;
  const labels = ['PC & login', 'Dokumen & printer', 'Dukungan tim', 'Shutdown aman'];

  labels.forEach((name, i) => {
    const item = box(3.5, .42, .16, MAT.paper, 0, 2.5 - i * .58, -3.58);
    attachLabel(item, name, .15);
    makeInteractable(item, `check_${i + 1}`, `Periksa: ${name}`, () => {
      if (item.userData.checked) {
        toast(`${name} sudah diperiksa.`);
        return;
      }
      item.userData.checked = true;
      item.material = MAT.green;
      state.checked++;
      logEvent('task_substep', { step: 'checklist_item_verified', target_id: `check_${i + 1}`, count: state.checked });
      toast(`Checklist ${state.checked}/4 selesai.`);
      if (state.checked >= 4) completeLevel(12, 'all_checklist_items_verified');
    });
  });
}
