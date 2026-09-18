export const meta = {
  id: 7,
  category: 'Social',
  title: '07 · Rekan Butuh Bantuan',
  text: 'Perhatikan kebutuhan Raka, ambil air dari area pantry, lalu bantu ia.',
  room: 'OFFICE + PANTRY'
};

export function build(ctx) {
  const {
    npc, setNpcBehavior, waterBottle, pantryArea, desk, monitor, officeChair,
    attachLabel, makeInteractable, state, toast, logEvent, completeLevel
  } = ctx;

  // The left/back side is a pantry. All pantry furniture is decorative except the bottle.
  const pantry = pantryArea(-3.25, -4.55);
  const water = waterBottle(0, 0, 0);
  water.position.copy(pantry.bottlePoint);
  attachLabel(water, 'Botol Air', .92);

  // The NPC remains in a clearly office-like zone with a workstation and chair.
  const workDesk = desk(2.75, -2.65);
  monitor(workDesk);
  officeChair(2.75, 0, -1.72, Math.PI);

  const raka = npc('Raka', 1.45, -.45, 0x4c8b4a, -0.3);
  setNpcBehavior(raka, {
    type: 'patrol',
    speed: .38,
    points: [[1.45, -.45], [3.7, -.45], [3.7, 1.45], [1.45, 1.45]]
  });

  state.hasWater = false;

  makeInteractable(water, 'water_bottle', 'Ambil botol air dari pantry', () => {
    if (state.hasWater) return;
    state.hasWater = true;
    water.visible = false;
    toast('Botol air diambil dari pantry. Cari Raka di area kantor.');
    logEvent('task_substep', { step: 'water_collected_from_pantry', target_id: 'water_bottle' });
  });

  makeInteractable(raka, 'raka', 'Bicara dengan Raka', () => {
    if (!state.hasWater) {
      toast('Raka: “Aku cukup haus, tapi masih harus menyelesaikan pekerjaan.”');
      logEvent('task_substep', { step: 'need_observed', target_id: 'raka' });
      return;
    }
    toast('Raka: “Terima kasih sudah mengambilkan air.”');
    completeLevel(15, 'proactive_help_with_water_from_pantry');
  });
}
