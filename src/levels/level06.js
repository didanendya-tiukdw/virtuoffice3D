export const meta = {
  id: 6,
  category: 'Artistic',
  title: '06 · Sentuhan Pribadi',
  text: 'Pasang tiga aksesori ke meja untuk membangun komposisi visual personal.',
  room: 'CREATIVE DESK'
};

export function build(ctx) {
  const {
    desk, placeOnDesk, pottedPlant, pictureFrame, figurine, attachLabel, makeInteractable,
    state, toast, logEvent, completeLevel
  } = ctx;

  const targetDesk = desk(0, -1.65);
  const sourceDesk = desk(0, 2.05);
  state.used = 0;

  const plant = pottedPlant(0, 0, 0, .8);
  const frame = pictureFrame(0, 0, 0, 0);
  const figure = figurine(0, 0, 0);
  placeOnDesk(plant, sourceDesk, -.82, 0, .01);
  placeOnDesk(frame, sourceDesk, 0, 0, .23);
  placeOnDesk(figure, sourceDesk, .82, 0, .01);

  const accessories = [
    { name: 'Tanaman', obj: plant, lift: .01 },
    { name: 'Bingkai', obj: frame, lift: .23 },
    { name: 'Figur', obj: figure, lift: .01 }
  ];

  accessories.forEach(({ name, obj, lift }, i) => {
    const label = attachLabel(obj, name, .95);
    makeInteractable(obj, `accessory_${i + 1}`, `Pasang ${name}`, () => {
      if (obj.userData.used) {
        toast(`${name} sudah dipasang.`);
        return;
      }
      obj.userData.used = true;
      const targetX = -.75 + state.used * .75;
      placeOnDesk(obj, targetDesk, targetX, 0, lift);
      label.visible = false;
      state.used++;
      logEvent('task_substep', { step: 'accessory_placed_on_desk', target_id: `accessory_${i + 1}`, count: state.used });
      toast(`${name} diletakkan di atas meja (${state.used}/3)`);
      if (state.used >= 3) completeLevel(12, 'three_accessories_placed_on_desk');
    });
  });

  attachLabel(targetDesk, 'MEJA PERSONAL', 1.75, '#c987bd');
  attachLabel(sourceDesk, 'AKSESORI', 1.75, '#d7b0d0');
}
