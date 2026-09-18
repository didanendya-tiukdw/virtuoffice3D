import * as THREE from 'three';

export const meta = {
  id: 5,
  category: 'Artistic',
  title: '05 · Beberes Ruang Kerja',
  text: 'Tata minimal tiga objek untuk membentuk layout ruang kerja yang lebih teratur.',
  room: 'LAYOUT STUDIO'
};

export function build(ctx) {
  const {
    box, officeChair, pottedPlant, storageCabinet, wasteBin, floorLamp,
    attachLabel, makeInteractable, state, toast, logEvent, completeLevel
  } = ctx;

  const targetMat = new THREE.MeshStandardMaterial({ color: 0x2c3648, roughness: 1, transparent: true, opacity: .35 });
  const targetPositions = [
    [-2.4, -2.0], [0, -2.0], [2.4, -2.0], [-1.2, .15], [1.2, .15]
  ];

  targetPositions.forEach(([tx, tz], i) => {
    const target = box(.9, .018, .9, targetMat, tx, .015, tz, false);
    attachLabel(target, `Zona ${i + 1}`, .42, '#c987bd');
  });

  state.moved = 0;
  const objects = [
    { name: 'Kursi kantor', obj: officeChair(-3.5, 0, 2.4, .35) },
    { name: 'Tanaman', obj: pottedPlant(-1.8, 0, 2.8, 1.15) },
    { name: 'Kabinet', obj: storageCabinet(0, 0, 2.35) },
    { name: 'Tempat sampah', obj: wasteBin(1.8, 0, 2.8) },
    { name: 'Lampu berdiri', obj: floorLamp(3.5, 0, 2.4) }
  ];

  objects.forEach(({ name, obj }, i) => {
    attachLabel(obj, name, 1.6);
    makeInteractable(obj, `layout_${i + 1}`, `Tata ${name}`, () => {
      if (obj.userData.moved) {
        toast(`${name} sudah ditata.`);
        return;
      }
      obj.userData.moved = true;
      const [tx, tz] = targetPositions[state.moved];
      obj.position.x = tx;
      obj.position.z = tz;
      state.moved++;
      logEvent('task_substep', { step: 'object_repositioned', target_id: `layout_${i + 1}`, count: state.moved });
      toast(`${name} ditata (${state.moved}/3)`);
      if (state.moved >= 3) completeLevel(10, 'three_objects_rearranged');
    });
  });
}
