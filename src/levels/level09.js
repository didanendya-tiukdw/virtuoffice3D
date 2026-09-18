export const meta = {
  id: 9,
  category: 'Enterprising',
  title: '09 · Menengahi & Mengarahkan',
  text: 'Koordinasikan Senior dan Junior hingga tiga keputusan tim dikonfirmasi.',
  room: 'COORDINATION ROOM'
};

export function build(ctx) {
  const {
    npc, setNpcBehavior, desk, attachLabel, makeInteractable,
    state, toast, logEvent, logError, completeLevel
  } = ctx;

  const senior = npc('Senior', -2.4, -1.7, 0xc79a2e, .3);
  const junior = npc('Junior', 2.4, -1.7, 0x2b8a8a, -.3);
  setNpcBehavior(senior, { type: 'idle' });
  setNpcBehavior(junior, { type: 'idle' });

  state.decisions = 0;
  state.lastPerson = null;

  const talk = (person, id) => {
    if (state.lastPerson === person) {
      toast(`${person}: “Dengarkan pihak lain juga sebelum memutuskan.”`);
      logError('repeated_same_party', id);
      return;
    }
    state.lastPerson = person;
    state.decisions++;
    logEvent('task_substep', { step: 'coordination_decision', target_id: id, count: state.decisions });
    toast(`Keputusan koordinasi ${state.decisions}/3 dikonfirmasi bersama ${person}.`);
    if (state.decisions >= 3) completeLevel(12, 'balanced_coordination');
  };

  makeInteractable(senior, 'senior', 'Koordinasi dengan Senior', () => talk('Senior', 'senior'));
  makeInteractable(junior, 'junior', 'Koordinasi dengan Junior', () => talk('Junior', 'junior'));
  const table = desk(0, .3);
  attachLabel(table, 'MEJA KOORDINASI', 1.75, '#e6c66a');
}
