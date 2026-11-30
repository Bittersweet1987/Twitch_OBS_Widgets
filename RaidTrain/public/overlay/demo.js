// Erzeugt einen Demo-Raid direkt im Browser (für overlay.html?demo=N, ohne Server).
import { assignAvatars, leaderAvatar } from '../shared/avatar-catalog.js';

const NAMES = ['MangoSticky', 'TukTukTina', 'PadThaiPeter', 'SomTamSam', 'ElefantEmil', 'KokosKalle', 'DurianDani', 'NoodleNora', 'BangkokBen', 'LotusLena', 'MuayThaiMax', 'SiamSophie'];
const COLORS = ['#FF4500', '#1E90FF', '#9ACD32', '#FF69B4', '#DAA520', '#00FF7F', '#8A2BE2'];

export function demoRaid(n) {
  const users = Array.from({ length: n }, (_, i) => ({
    id: `demo-${i}`,
    name: i < NAMES.length ? NAMES[i] : `${NAMES[i % NAMES.length]}${Math.floor(i / NAMES.length) + 1}`,
    color: COLORS[i % COLORS.length],
  }));
  return {
    id: `demo_${Date.now()}`,
    test: true,
    viewers: n * 3,
    leader: { id: 'demo-leader', login: 'demoraider', name: 'DemoRaider', avatar: leaderAvatar('demo-leader') },
    participants: assignAvatars(users),
  };
}
