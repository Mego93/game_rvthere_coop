import { CASINO_PEOPLE, CASINO_SOLIDS, casinoFloorAt, type CasinoRole } from '@lodgy/shared';
import type * as THREE from 'three';
import { CrowdExtras, Wardrobe, costumeLook, seatedAt, type Costume, type Figure, type FigureState } from './palaisFigures';
import { GUESTS, POSES, heldTray, seatUnder, trayGeometry, type RoomPeople } from './palaisPeople';

// The staff and the guests of the casino.
const waistcoat = (skin: string, face: number, facial: 'none' | 'moustache' | 'beard', hair: 'short' | 'swept' | 'wavy'): Costume => ({
  look: costumeLook({ skin, outfit: 'cardigan', top: '#17503f', trim: '#d9a441', under: '#f6f0e4', trousers: '#17161c', facial, hair: { style: hair, colour: '#1d1512' }, face }), bow: 0x9c1020,
});
const STAFF: Partial<Record<CasinoRole, Costume>> = {
  croupier: waistcoat('#c08a60', 1, 'moustache', 'swept'),
  barman: waistcoat('#8a5a38', 4, 'beard', 'short'),
  cashier: { look: costumeLook({ skin: '#d9a877', hair: { style: 'long', colour: '#2a1a12' }, face: 3, shoes: '#17161c' }), slight: true, bun: true, gown: { colour: 0x17503f, trim: 0xd9a441, sleeve: 1.2 } },
  doorman: { look: costumeLook({ skin: '#8a5a38', outfit: 'suit', top: '#7a1424', trim: '#d9a441', under: '#ffffff', trousers: '#17161c', hat: 'fez', facial: 'moustache', face: 2 }), bow: 0xd9a441 },
  waiter: { look: costumeLook({ skin: '#a56b43', outfit: 'suit', top: '#f2ece0', trim: '#17503f', under: '#ffffff', trousers: '#17161c', hair: { style: 'wavy', colour: '#1d1512' }, face: 5 }), bow: 0x16141a },
};
const LITE_GUESTS = 5;

export function createCasinoPeople(group: THREE.Group, material: THREE.Material, { lite }: { lite: boolean }): RoomPeople<unknown> {
  const wardrobe = new Wardrobe(material);
  const tray = trayGeometry();
  const members: { figure: Figure; person: (typeof CASINO_PEOPLE)[number]; nth: number; time: number; owed: number }[] = [];
  let guests = 0;
  for (const person of CASINO_PEOPLE) {
    const { role, id } = person;
    if (lite && (role === 'guest' || role === 'player') && ++guests > LITE_GUESTS) continue;
    const nth = Number(id.replace(/\D+/g, ''));
    const costume = STAFF[role] ?? GUESTS[(nth * 2 + (role === 'player' ? 3 : 0)) % GUESTS.length]!;
    const figure = wardrobe.figure(id, costume, person.seated, role === 'waiter' ? { held: heldTray(tray), material } : undefined);
    if (!figure) continue;
    group.add(figure.root);
    members.push({ figure, person, nth, time: nth * 2.3 + role.length, owed: 0 });
  }
  const extras = new CrowdExtras(group, members.length, 1);
  let frame = 0;
  const pose = (role: CasinoRole, nth: number, t: number, seated: boolean): FigureState['arms'] => {
    const mood = (t * 0.1 + nth * 0.37) % 1;
    const sip = POSES.toast(Math.sin(Math.min(1, mood / 0.3) * Math.PI) ** 2);
    switch (role) {
      // He leans over the cloth and sweeps it now and then.
      case 'croupier': return { left: [[0.35, -0.8, 0.45], [0.1 + 0.35 * Math.max(0, Math.sin(t * 0.8)), -0.32, 0.9]], right: [[0.35, -0.8, 0.45], [0.1, -0.32, 0.9]] };
      case 'barman': return { left: [[0.3, -0.8, 0.45], [-0.1 + 0.25 * Math.sin(t * 4), -0.18, 0.9]], right: [[0.3, -0.85, 0.35], [-0.2, 0.1, 0.9]] };
      case 'cashier': return { left: [[0.3, -0.85, 0.4], [-0.25, -0.05, 0.9]], right: [[0.3, -0.85, 0.4], [-0.25 + 0.15 * Math.sin(t * 2), -0.02, 0.9]] };
      case 'doorman': return POSES.folded();
      case 'waiter': return POSES.tray();
      // One hand on the buttons, the other pulls the lever.
      case 'player': return { left: [[0.3, -0.6, 0.7], [-0.1, 0.05 + (mood > 0.8 ? -0.12 : 0), 0.95]], ...(mood < 0.25 ? { right: [[0.5, -0.45, 0.7], [0.2, 0.35 - Math.sin((mood / 0.25) * Math.PI) * 0.6, 0.85]] as const } : {}) };
      default: return mood < 0.3 ? sip : mood > 0.55 || !seated ? POSES.talk(t) : undefined;
    }
  };
  return {
    update({ seconds, viewer }) {
      frame += 1;
      members.forEach((m, i) => {
        const { person, nth, figure } = m;
        m.time += seconds;
        m.owed += seconds;
        const far = Math.hypot(person.at.x - viewer.x, person.at.z - viewer.z);
        if (frame > 1 && far > (lite ? 7 : 12) && (frame + i) % (lite ? 4 : 2) !== 0) return;
        const { x, z, yaw } = person.at;
        const arms = pose(person.role, nth, m.time, person.seated);
        const at = person.seated ? seatedAt(person.at, seatUnder(CASINO_SOLIDS, x, z)) : { x, z, y: casinoFloorAt(x, z) ?? 0, yaw: yaw + Math.sin(m.time * 0.4) * 0.12 };
        figure.set({ ...at, clip: person.seated ? 'sit' : 'idle', ...(arms ? { arms } : {}) }, m.owed);
        m.owed = 0;
      });
      extras.update(members.filter((m) => !m.person.seated).map((m) => m.figure.root.position), [], seconds);
    },
    flames: () => [],
    dispose() {
      for (const m of members) m.figure.dispose();
      members.length = 0;
      wardrobe.dispose();
      tray.dispose();
      extras.dispose();
    },
  };
}
