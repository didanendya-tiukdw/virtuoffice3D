import * as THREE from 'three';

export const meta = {
  id: 13,
  category: 'Conventional',
  title: '13 · Laporan RIASEC',
  text: 'Tinjau grafik RIASEC dan pilih tindakan setelah sesi selesai.',
  room: 'RIASEC REPORT OFFICE'
};

function makeReportCanvas(scores) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  const labels = Object.keys(scores);
  const values = labels.map(label => scores[label]);
  const centerX = 600;
  const centerY = 285;
  const radius = 145;
  const max = Math.max(100, ...values) * 1.12;
  const colors = ['#c2603d', '#2b8a8a', '#9b4a8f', '#4c8b4a', '#c79a2e', '#3e63a8'];

  ctx.fillStyle = '#102d36';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#9de8dd';
  ctx.font = '900 28px Inter, Arial';
  ctx.textAlign = 'center';
  ctx.fillText('LAPORAN HASIL RIASEC', centerX, 45);
  ctx.fillStyle = '#e8fffb';
  ctx.font = '600 16px Inter, Arial';
  ctx.fillText('Profil kecenderungan berdasarkan perjalanan di VirtuOffice', centerX, 72);

  ctx.strokeStyle = 'rgba(255,255,255,.24)';
  ctx.lineWidth = 2;
  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    labels.forEach((_, index) => {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / labels.length;
      const distance = radius * ring / 4;
      const x = centerX + Math.cos(angle) * distance;
      const y = centerY + Math.sin(angle) * distance;
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  labels.forEach((label, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / labels.length;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = colors[index];
    ctx.font = '900 16px Inter, Arial';
    ctx.fillText(label, centerX + Math.cos(angle) * (radius + 34), centerY + Math.sin(angle) * (radius + 34));
  });

  ctx.beginPath();
  values.forEach((value, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / labels.length;
    const distance = radius * value / max;
    const x = centerX + Math.cos(angle) * distance;
    const y = centerY + Math.sin(angle) * distance;
    index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(167,139,250,.38)';
  ctx.fill();
  ctx.strokeStyle = '#c4b5fd';
  ctx.lineWidth = 5;
  ctx.stroke();

  const dominant = labels[values.indexOf(Math.max(...values))];
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px Inter, Arial';
  ctx.fillText(`Kecenderungan tertinggi: ${dominant}`, centerX, 492);
  return canvas;
}

export function build(ctx) {
  const {
    THREE: Three,
    MAT,
    scores,
    levelRoot,
    box,
    desk,
    monitor,
    officeChair,
    storageCabinet,
    makeInteractable,
    labelSprite,
    returnToMainMenu,
    downloadBehaviorLog,
    logEvent
  } = ctx;

  const canvas = makeReportCanvas(scores);
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  const panel = new Three.Mesh(
    new Three.PlaneGeometry(8.8, 3.3),
    new Three.MeshBasicMaterial({ map: texture, side: Three.DoubleSide })
  );
  panel.position.set(0, 2.15, -5.72);
  panel.renderOrder = 10;
  levelRoot.add(panel);

  const frame = new Three.Mesh(
    new Three.BoxGeometry(9.05, 3.55, .1),
    new Three.MeshStandardMaterial({ color: 0x263d48, roughness: .45, metalness: .25 })
  );
  frame.position.set(0, 2.15, -5.79);
  levelRoot.add(frame);

  const reportDesk = desk(0, 1.55);
  monitor(reportDesk);
  officeChair(0, 0, 2.45, Math.PI);
  storageCabinet(-4.6, 0, 1.8);
  storageCabinet(4.6, 0, 1.8);

  const menuButton = (x, label, color, id, onInteract) => {
    const group = new Three.Group();
    group.position.set(x, .2, -4.65);
    levelRoot.add(group);
    const background = new Three.Mesh(
      new Three.BoxGeometry(2.7, .48, .12),
      new Three.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .18, roughness: .55 })
    );
    group.add(background);
    const text = labelSprite(label, '#ffffff', 'rgba(8,14,28,.9)', .34);
    text.position.set(0, 0, .08);
    text.scale.set(2.35, .3, 1);
    group.add(text);
    makeInteractable(group, id, label, onInteract);
  };

  menuButton(-1.55, 'DOWNLOAD BEHAVIOR LOG', 0x2b8a8a, 'download_behavior_log', () => {
    logEvent('result_menu_action', { target_id: 'download_behavior_log' });
    downloadBehaviorLog();
  });
  menuButton(1.55, 'KELUAR KE MENU UTAMA', 0xc2603d, 'return_to_main_menu', () => {
    logEvent('result_menu_action', { target_id: 'return_to_main_menu' });
    returnToMainMenu();
  });
}
