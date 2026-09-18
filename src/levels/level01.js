export const meta = {
  id: 1,
  category: 'Realistic',
  title: '01 · Selamat Datang',
  text: 'Temui Pak Saka, lalu nyalakan PC untuk memulai hari kerja.',
  room: 'ORIENTASI KERJA'
};

export function build(ctx) {
  const {
    desk, monitor, npc, setNpcBehavior, pottedPlant, pictureFrame,
    makeInteractable, MAT, state, toast, logEvent, logError, completeLevel
  } = ctx;

  const d = desk(0, -1.1);
  const screen = monitor(d);
  const boss = npc('Pak Saka', -2.6, .8, 0x3e63a8, .6);

  // Supervisor intentionally stays near the same spot. Only subtle breathing,
  // head movement, and small arm gestures are animated.
  setNpcBehavior(boss, { type: 'boss' });

  // Decorative, non-interactable desk accents.
  pottedPlant(2.65, 0, -4.95, .85);
  pictureFrame(3.65, 1.65, -5.68, 0);

  state.greeted = false;

  makeInteractable(boss, 'boss', 'Bicara dengan Pak Saka', () => {
    if (!state.greeted) {
      state.greeted = true;
      logEvent('task_substep', { step: 'greeting_received', target_id: 'boss' });
      toast('Pak Saka: “Selamat datang. Silakan nyalakan PC dan mulai bekerja.”');
    } else {
      toast('Pak Saka: “Silakan lanjutkan pekerjaanmu.”');
    }
  });

  makeInteractable(screen, 'main_pc', 'Nyalakan PC', () => {
    if (!state.greeted) {
      toast('Sebaiknya temui Pak Saka terlebih dahulu.');
      logError('pc_before_greeting', 'main_pc');
      return;
    }
    screen.material = MAT.screenOn;
    logEvent('task_substep', { step: 'pc_started', target_id: 'main_pc' });
    completeLevel(8, 'greeted_then_started_pc');
  });
}
