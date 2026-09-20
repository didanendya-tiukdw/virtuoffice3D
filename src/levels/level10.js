import * as THREE from 'three';

export const meta = {
  id: 10,
  category: 'Enterprising',
  title: '10 · Ambil Inisiatif',
  text: 'Perhatikan situasi tim dan ambil tindakan tanpa menunggu instruksi eksplisit.',
  room: 'INITIATIVE HUB'
};

export function build(ctx) {
  const {
    npc, setNpcBehavior, desk, monitor, placeOnDesk, smartphone, attachLabel, makeInteractable,
    state, toast, logEvent, logError, completeLevel
  } = ctx;

  const hungry = npc('Dimas', 1.8, -1.4, 0x4c8b4a, -.2);
  setNpcBehavior(hungry, {
    type: 'patrol',
    speed: .3,
    points: [[1.8, -1.4], [2.8, -1.4], [2.8, -.25], [1.8, -.25]]
  });

  const workDesk = desk(-2.2, .3);
  const computer = monitor(workDesk, .4, -.12);
  computer.material = new THREE.MeshStandardMaterial({
    color: 0xffd84d,
    emissive: 0xffb300,
    emissiveIntensity: 1.8,
    roughness: .22
  });
  attachLabel(computer, 'Komputer', .72);
  const phone = smartphone(0, 0, 0, 0);
  placeOnDesk(phone, workDesk, -.45, 0, .035);
  phone.children[1].material = new THREE.MeshStandardMaterial({
    color: 0x54d66a,
    emissive: 0x18a83d,
    emissiveIntensity: 1.25,
    roughness: .18
  });
  attachLabel(phone, 'Smartphone', .72);
  state.needObserved = false;

  makeInteractable(hungry, 'hungry_npc', 'Perhatikan Dimas', () => {
    state.needObserved = true;
    toast('Dimas terlihat lapar. Tidak ada instruksi langsung untuk membantunya.');
    logEvent('task_substep', { step: 'latent_need_observed', target_id: 'hungry_npc' });
  });

  makeInteractable(phone, 'smartphone', 'Gunakan smartphone di meja', () => {
    if (!state.needObserved) {
      toast('Belum ada alasan yang jelas untuk membuka aplikasi pemesanan.');
      logError('tool_used_before_need_observed', 'smartphone');
      return;
    }
    toast('Makanan dipesan berdasarkan kebutuhan tim tanpa menunggu instruksi.');
    completeLevel(15, 'initiative_after_observing_need');
  });
}
