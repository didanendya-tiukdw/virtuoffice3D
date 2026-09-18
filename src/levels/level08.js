import * as THREE from 'three';

export const meta = {
  id: 8,
  category: 'Social',
  title: '08 · Dukungan untuk Tim',
  text: 'Bantu tim memindahkan minimal tiga kardus ke zona penyimpanan.',
  room: 'STORAGE SUPPORT'
};

export function build(ctx) {
  const {
    npc, setNpcBehavior, cardboardBox, box, labelSprite, makeInteractable,
    levelRoot, state, toast, logEvent, completeLevel
  } = ctx;

  const helper = npc('Mira', -3.4, -2.2, 0x9b4a8f, .5);
  setNpcBehavior(helper, {
    type: 'patrol',
    speed: .36,
    points: [[-3.4, -2.2], [-2.2, -2.2], [-2.2, -1.1], [-3.4, -1.1]]
  });
  makeInteractable(helper, 'mira', 'Tanya kebutuhan tim', () => {
    toast('Mira: “Tolong bantu pindahkan beberapa kardus ke zona penyimpanan.”');
  });

  const zoneMat = new THREE.MeshStandardMaterial({ color: 0x4c8b4a, roughness: 1, transparent: true, opacity: .35 });
  box(3.2, .03, 2.0, zoneMat, 3.6, .02, -2.4, false);
  const zoneLabel = labelSprite('ZONA PENYIMPANAN', '#8ee08c', 'rgba(8,14,28,.78)', .62);
  zoneLabel.position.set(3.6, .45, -2.4);
  levelRoot.add(zoneLabel);

  state.moved = 0;
  for (let i = 0; i < 6; i++) {
    const b = cardboardBox(-3.2 + (i % 3) * 1.0, 0, 1.4 + Math.floor(i / 3) * .9, .95 + (i % 2) * .08);
    makeInteractable(b, `box_${i + 1}`, 'Pindahkan kardus', () => {
      if (b.userData.moved) return;
      b.userData.moved = true;
      b.position.set(2.6 + (state.moved % 3) * .85, 0, -2.2 - Math.floor(state.moved / 3) * .75);
      state.moved++;
      logEvent('task_substep', { step: 'box_moved', target_id: `box_${i + 1}`, count: state.moved });
      toast(`Kardus dipindah (${state.moved}/3)`);
      if (state.moved >= 3) completeLevel(10, 'three_boxes_moved');
    });
  }
}
