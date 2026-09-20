import * as THREE from 'three';

export const meta = {
  id: 8,
  category: 'Social',
  title: '08 · Dukungan untuk Tim',
  text: 'Bantu tim memindahkan minimal tiga bundle dokumen dari meja arsip ke meja penyimpanan.',
  room: 'RUANG ARSIP KANTOR'
};

export function build(ctx) {
  const {
    npc, setNpcBehavior, desk, storageCabinet, box, labelSprite, makeInteractable,
    levelRoot, state, toast, logEvent, completeLevel
  } = ctx;

  const archiveDesk = desk(-2.35, -1.35, Math.PI);
  const storageDesk = desk(2.55, -1.35);
  const archiveLabel = labelSprite('MEJA ARSIP', '#f4e1bd', 'rgba(8,14,28,.82)', .54);
  archiveLabel.position.set(-2.35, 1.72, -1.35);
  levelRoot.add(archiveLabel);
  const storageLabel = labelSprite('MEJA PENYIMPANAN', '#8ee08c', 'rgba(8,14,28,.82)', .54);
  storageLabel.position.set(2.55, 1.72, -1.35);
  levelRoot.add(storageLabel);

  // Keep the archive furniture against the walls so the central route remains clear.
  storageCabinet(-4.65, 0, -3.85);
  storageCabinet(4.65, 0, -3.85);
  storageCabinet(-4.65, 0, 2.8);

  const bundle = (x, z, index) => {
    const group = new THREE.Group();
    const paper = new THREE.MeshStandardMaterial({ color: 0xf3e7c6, roughness: .92 });
    const band = new THREE.MeshStandardMaterial({ color: 0xc2603d, roughness: .8 });
    const pages = new THREE.Mesh(new THREE.BoxGeometry(.58, .16, .42), paper);
    pages.castShadow = true;
    group.add(pages);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.1, .18, .44), band);
    strap.position.y = .01;
    group.add(strap);
    const label = labelSprite(`DOKUMEN ${index}`, '#ffffff', 'rgba(24,34,52,.86)', .28);
    label.position.set(0, .18, 0);
    group.add(label);
    group.position.set(x, .96, z);
    levelRoot.add(group);
    return group;
  };

  const helper = npc('Mira', -4.55, -2.45, 0x9b4a8f, .5);
  setNpcBehavior(helper, {
    type: 'patrol',
    speed: .36,
    points: [[-4.55, -2.45], [-4.55, -.35], [-4.05, .35], [-3.75, -.35]]
  });
  makeInteractable(helper, 'mira', 'Tanya kebutuhan tim', () => {
    state.greeted = true;
    toast('Mira: “Tolong pindahkan bundle dokumen ke meja penyimpanan.”');
    logEvent('task_substep', { step: 'archive_task_explained', target_id: 'mira' });
  });

  const zoneMat = new THREE.MeshStandardMaterial({ color: 0x4c8b4a, roughness: 1, transparent: true, opacity: .35 });
  box(2.2, .03, .95, zoneMat, 2.55, .89, -1.35, false);
  const zoneLabel = labelSprite('ZONA PENYIMPANAN', '#8ee08c', 'rgba(8,14,28,.78)', .48);
  zoneLabel.position.set(2.55, 1.03, -1.35);
  levelRoot.add(zoneLabel);

  state.moved = 0;
  state.greeted = false;
  for (let i = 0; i < 4; i++) {
    const documentBundle = bundle(-2.85 + (i % 2) * .95, -1.55 + Math.floor(i / 2) * .45, i + 1);
    makeInteractable(documentBundle, `document_bundle_${i + 1}`, 'Pindahkan bundle dokumen', () => {
      if (!state.greeted) {
        toast('Bicaralah dengan Mira terlebih dahulu.');
        return;
      }
      if (documentBundle.userData.moved) return;
      documentBundle.userData.moved = true;
      documentBundle.position.set(2.05 + (state.moved % 2) * .95, .96, -1.55 + Math.floor(state.moved / 2) * .45);
      state.moved++;
      logEvent('task_substep', { step: 'document_bundle_moved', target_id: `document_bundle_${i + 1}`, count: state.moved });
      toast(`Bundle dokumen dipindah (${state.moved}/3)`);
      if (state.moved >= 3) completeLevel(10, 'three_document_bundles_moved');
    });
  }
}
