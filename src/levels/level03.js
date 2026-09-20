export const meta = {
  id: 3,
  category: 'Investigative',
  title: '03 · Jangan Asal Pencet',
  text: 'Uji strategi troubleshooting. Jika satu cara gagal, evaluasi dan ganti pendekatan.',
  room: 'DIAGNOSTIC LAB'
};

export function build(ctx) {
  const {
    desk, placeOnDesk, monitor, actionConsole, attachLabel, makeInteractable,
    MAT, state, toast, logEvent, logError, completeLevel
  } = ctx;

  const terminalDesk = desk(0, -1.45);
  terminalDesk.scale.x = 1.6;
  const screen = monitor(terminalDesk);
  attachLabel(screen, 'TERMINAL DIAGNOSTIK', 1.15, '#7ee0dc');

  // Split the controls across two workbenches on the left and right.
  const leftControlDesk = desk(-2.25, 1.65, Math.PI / 2);
  const rightControlDesk = desk(2.25, 1.65, -Math.PI / 2);
  const reset = actionConsole('RESET', 0, 0, 0, MAT.red);
  const source = actionConsole('INPUT', 0, 0, 0, MAT.teal);
  const safe = actionConsole('SAFE MODE', 0, 0, 0, MAT.gold);
  const inputGoal = actionConsole('DIAGNOSTIK BUTTON', 0, 0, 0, MAT.teal);
  placeOnDesk(reset, leftControlDesk, -.62, 0, .01);
  placeOnDesk(source, leftControlDesk, .62, 0, .01);
  placeOnDesk(safe, rightControlDesk, -.62, 0, .01);
  placeOnDesk(inputGoal, rightControlDesk, .62, 0, .01);

  state.resetCount = 0;
  state.triedDifferent = false;

  const activateInputSource = () => {
    screen.material = MAT.screenOn;
    const bonus = state.resetCount === 1 || state.triedDifferent ? 14 : 6;
    completeLevel(bonus, 'strategy_switched_to_input_source');
  };

  makeInteractable(reset, 'strategy_reset', 'Coba RESET', () => {
    state.resetCount++;
    if (state.resetCount === 1) {
      toast('RESET gagal. Evaluasi sebelum mengulang cara yang sama.');
      logEvent('task_substep', { step: 'failed_strategy', target_id: 'strategy_reset' });
    } else {
      toast('Warning: strategi yang sama diulang tanpa hasil.');
      logError('repeated_failed_strategy', 'strategy_reset');
    }
  });

  makeInteractable(safe, 'strategy_safe', 'Coba SAFE MODE', () => {
    state.triedDifferent = true;
    toast('Safe mode berjalan, tetapi sumber sinyal masih salah.');
    logEvent('task_substep', { step: 'alternative_strategy', target_id: 'strategy_safe' });
  });

  makeInteractable(source, 'strategy_input', 'Periksa INPUT / sumber sinyal', activateInputSource);
  makeInteractable(inputGoal, 'strategy_input_goal', 'Periksa DIAGNOSTIK BUTTON', activateInputSource);
}
