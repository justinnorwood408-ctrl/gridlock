// The story's scenes, shot by shot. Places are measured from the scene's own spot, in metres: [left, up, ahead] of somebody who
// stands there. A shot: t = how long, cam = where the camera goes, look = what it looks at (places, or a part of somebody:
// 'me.head'), fov = how wide it sees, focus = what is sharp, hand = how much it shakes, dark = [seconds to come up from black, seconds to go to black].
// do: what happens when, from the start of the shot. Lines come from storyline.js.
const LOW = (a, b, c) => [[0.4, 'low', a, 0.42], [6, 'low', b, 0.4], [11.6, 'low', c, 0.42]];
/** Stepping out of the light into a new world: the place from above, his face while he looks round, and what he sees. */
const arrive = ({ name, sub, sky, look, front = [[1.3, 1.5, 2.5], [0.9, 1.55, 1.95]], back = [[-0.75, 1.72, -1.9], [-0.5, 1.7, -1.45]], ahead = [0.5, 1.45, 9], lines, score, light = 1.25, extra = {}, more = [] }) => ({
  cast: { me: { kind: 'me', at: [0, 0], gun: 'fennec', play: 'looks', light }, ...extra }, score,
  shots: [
    { t: 5.2, cam: sky, look, fov: [50, 44], hand: 0.12, white: [1.9, 0], do: [[1.0, 'card', name, sub, 3.8]] },
    { t: 4.8, cam: front, look: ['me.head'], up: -0.07, fov: [36, 32], focus: 'me.head', hand: 0.4, do: [[0, 'me', 'play', 'looks', 0.5], [0.9, 'say', lines[0]]] },
    { t: 4.8, cam: back, look: [ahead, ahead], fov: [50, 46], focus: [2, 70], hand: 0.45, do: [[0, 'me', 'play', 'looks', 5.2], [0.5, 'say', lines[1]], ...more] },
  ],
});
export const SCENES = {
  // how it all starts: his room, two in the morning. The desk with the screens is ahead of him, the bed and the door behind.
  home: {
    set: 'room', next: 'landing', cast: { man: { kind: 'dummy', at: [0, 0], play: 'plays', light: 1.1, face: 'dull', headset: true, look: { top: '#46566e', plain: 0.9, leg: '#2a2d35', hat: null } } },
    score: [[0.5, 'low', -24, 0.34], [7.5, 'low', -20, 0.3], [15, 'low', -22, 0.34], [22, 'low', -19, 0.42], [26, 'low', -12, 0.5], [28.4, 'low', -10, 0.6], [3, 'key', 0, 0.24], [4.4, 'key', 7, 0.2], [9, 'key', 3, 0.22], [10.4, 'key', 5, 0.18], [24.6, 'key', 12, 0.4], [24.9, 'key', 15, 0.36], [25.2, 'key', 19, 0.36]],
    shots: [
      { t: 7.2, cam: [[-1.2, 1.7, -2.75], [-0.95, 1.55, -2.05]], look: [[0.1, 1.0, 0.8], [0.02, 1.05, 0.8]], fov: [52, 45], hand: 0.18, dark: [2.4, 0], do: [[0, 'room', 'play'], [2.2, 'card', 'HOME', '2:14 in the morning', 4], [1.0, 'sound', 'shotFar', 0.12], [1.6, 'sound', 'shotFar', 0.12], [3.1, 'sound', 'select', 0.12], [4.0, 'sound', 'shotFar', 0.12], [4.6, 'sound', 'shotFar', 0.12], [5.9, 'sound', 'select', 0.12]] },
      { t: 5.2, cam: [[0.62, 1.2, 0.98], [0.5, 1.2, 0.9]], look: ['man.head'], up: 0.02, fov: [36, 32], focus: 'man.head', hand: 0.25, do: [[0.5, 'say', 'match'], [1.4, 'sound', 'select', 0.12], [3.8, 'sound', 'shotFar', 0.12]] },
      { t: 5.0, cam: [[-0.5, 1.36, -0.5], [-0.38, 1.3, -0.3]], look: [[0.02, 1.1, 0.9], [0.0, 1.11, 0.9]], fov: [40, 34], focus: [1.4, 1.25], hand: 0.3, do: [[0.6, 'sound', 'shotFar', 0.14], [1.5, 'room', 'won'], [1.5, 'sound', 'chime', 0.3], [2.4, 'say', 'case'], [2.6, 'man', 'play', 'clicks', 0], [3.85, 'sound', 'select', 0.4], [3.95, 'room', 'spin'], [4.0, 'sound', 'rack', 0.25]] },
      { t: 4.6, cam: [[0.1, 1.1, 0.12], [0.0, 1.11, 0.34]], look: [[0.02, 1.115, 0.92], [0, 1.115, 0.92]], fov: [40, 36], focus: [0.7, 0.55], hand: 0.2 },
      { t: 3.2, cam: [[-0.44, 1.16, 0.86], [-0.34, 1.17, 0.78]], look: ['man.head'], up: 0.01, fov: [33, 27], focus: 'man.head', hand: 0.3, do: [[0, 'man', 'play', 'clicks', 2.6], [1.45, 'room', 'gold'], [1.5, 'sound', 'chime', 0.5], [1.6, 'man', 'face', 'shock'], [1.9, 'say', 'what']] },
      { t: 2.2, cam: [[0.02, 1.14, 0.38], [0, 1.12, 0.52]], look: [[0, 1.115, 0.92], [0, 1.115, 0.92]], fov: [38, 30], focus: [0.5, 0.4], hand: 0.5, do: [[1.1, 'room', 'burst'], [1.1, 'sound', 'whoosh', 0.6], [1.2, 'shake', 0.5]] },
      { t: 3.0, cam: [[1.35, 1.62, -2.3], [1.05, 1.55, -1.75]], look: [[-0.05, 1.0, 0.45], [-0.02, 1.05, 0.5]], fov: [56, 50], hand: 0.5, white: [0, 1.0], do: [[0, 'man', 'play', 'dazzled', 0.9], [0, 'man', 'face', 'fear'], [0, 'shake', 1.1], [0.1, 'sound', 'boom', 0.5], [0.9, 'sound', 'whoosh', 0.9], [1.7, 'sound', 'ringing', 0.12]] },
    ],
  },
  // white light, and then the floor of The Grid. Somebody else's gloves, somebody else's gun
  landing: {
    cast: { me: { kind: 'me', at: [0, 0], gun: 'fennec', play: 'landed', light: 1.1 } },
    score: [[0.4, 'low', -12, 0.4], [7, 'low', -8, 0.36], [14, 'low', -10, 0.4], [21, 'low', -12, 0.42], [2.2, 'key', 12, 0.3], [3.4, 'key', 15, 0.24], [4.6, 'key', 19, 0.26], [10.8, 'key', 7, 0.3], [12, 'key', 10, 0.24], [17.4, 'key', 3, 0.3], [18.6, 'key', 0, 0.3], [24, 'key', -5, 0.34]],
    shots: [
      { t: 6.0, cam: [[-0.05, 2.2, 0.5], [0, 7.5, 0.45]], look: [[-0.05, 0, 0.42], [0, 0, 0.42]], fov: [44, 44], hand: 0.1, white: [2.6, 0], do: [[0.2, 'sound', 'body', 0.5], [2.8, 'card', 'THE GRID', 'Somewhere else', 3.2]] },
      { t: 6.2, cam: [[2.5, 0.5, 1.7], [2.15, 0.95, 1.4]], look: ['me.chest'], up: 0.04, fov: [44, 40], focus: 'me.chest', hand: 0.4, do: [[0, 'me', 'play', 'comes', 0], [0.4, 'say', 'ow'], [1.2, 'sound', 'stepConcrete', 0.3], [3.4, 'sound', 'stepConcrete', 0.35], [5.0, 'sound', 'cloth', 0.6]] },
      { t: 4.2, cam: [[-0.44, 1.14, 0.66], [-0.34, 1.12, 0.56]], look: [[0, 0.77, 0.04], [0, 0.78, 0.04]], fov: [44, 38], focus: [0.78, 0.68], hand: 0.35, do: [[0, 'me', 'play', 'hands', 0.1], [0.9, 'say', 'hands'], [2.7, 'sound', 'cloth', 0.35]] },
      { t: 6.6, cam: [[-1.35, 0.75, -2.3], [-1.0, 1.75, -2.5]], look: [[0.1, 0.6, 1.2], [0.4, 2.6, 9]], fov: [52, 58], focus: [2.6, 75], hand: 0.4, do: [[0, 'me', 'play', 'rise', 0.2], [1.0, 'gun', 'release', 0.3], [2.5, 'sound', 'stepConcrete', 0.35], [4.2, 'sound', 'stepConcrete', 0.35], [3.5, 'say', 'inside']] },
      { t: 5.0, cam: [[0.66, 1.44, 1.3], [0.46, 1.4, 0.95]], look: ['me.chest'], up: 0.12, fov: [36, 30], focus: 'me.chest', hand: 0.3, do: [[0, 'me', 'stand'], [0.2, 'say', 'hello'], [2.8, 'me', 'play', 'record', 0], [3.95, 'sound', 'select', 0.5], [4.0, 'sound', 'beep', 0.35]] },
    ],
  },
  waking: {
    soft: true,      // deep snow: he sinks into it
    cast: { me: { kind: 'me', at: [0, 0], gun: 'fennec', play: 'lie' }, him: { kind: 'bob', at: [6.6, 9.1], turn: 218, show: false, play: 'stare', look: { hat: ['fur', '#a27a52'], scarf: '#b0382c' } } },
    score: [[0.6, 'low', -12, 0.5], [6.5, 'low', -16, 0.5], [13, 'low', -14, 0.45], [20, 'low', -12, 0.5], [27, 'low', -17, 0.5], [34, 'low', -12, 0.55], [41, 'low', -16, 0.5],
      [2.2, 'key', 0, 0.5], [3.4, 'key', 3, 0.36], [4.6, 'key', 7, 0.42], [7.2, 'key', 5, 0.4], [8.4, 'key', 3, 0.3], [11, 'key', -2, 0.4], [15.5, 'key', 0, 0.4], [16.7, 'key', 3, 0.3], [17.9, 'key', 10, 0.36], [21.5, 'key', 8, 0.36], [22.7, 'key', 7, 0.3], [26.5, 'key', 3, 0.36], [29, 'key', -1, 0.42], [31.4, 'key', 0, 0.36], [36, 'key', 12, 0.34], [37.2, 'key', 10, 0.26], [39.4, 'key', 7, 0.3], [43, 'key', 0, 0.4]],
    shots: [
      { t: 8.5, cam: [[0.6, 34, -36], [0.6, 24, -25], [0.4, 12, -13]], look: [[0, 6, 22], [0, 2.4, 13], [0, 0.4, 3]], fov: [46, 40], hand: 0.12, dark: [2.6, 0], do: [[2.4, 'card', 'WINTER SQUARE', 'Before sunrise', 4.6]] },
      { t: 5.4, cam: [[-0.55, 0.24, 2.3], [-0.42, 0.22, 2.05]], look: [[0.12, 0.17, 0.62], [0.1, 0.19, 0.6]], fov: [27, 25], focus: 'me.f21L', hand: 0.2, do: [[0, 'me', 'play', 'wake', 0], [0.3, 'say', 'call']] },
      { t: 6.6, cam: [[2.35, 0.55, 1.5], [2.05, 0.95, 1.25]], look: ['me.chest'], up: 0.05, fov: [44, 40], focus: 'me.chest', hand: 0.45, do: [[0, 'me', 'play', 'wake', 2.0], [2.2, 'sound', 'stepSnow', 0.4], [3.4, 'sound', 'stepSnow', 0.5], [5.0, 'sound', 'cloth', 0.6]] },
      { t: 7.6, cam: [[-0.95, 0.95, 1.35], [-0.75, 1.0, 1.1]], look: ['me.head'], up: -0.09, fov: [38, 33], focus: 'me.head', hand: 0.35, do: [[0, 'me', 'play', 'radio', 0.4], [0.7, 'sound', 'cloth', 0.35], [2.9, 'say', 'here'], [6.4, 'say', 'gone']] },
      { t: 7.4, cam: [[-1.25, 1.35, -2.7], [-0.95, 1.6, -2.35]], look: [[0.9, 0.75, 3], [1.6, 1.15, 6]], fov: [46, 42], focus: [2.8, 9], hand: 0.45, do: [[0, 'me', 'play', 'rise', 0], [0, 'him', 'show', true], [1.15, 'sound', 'rustle', 0.5], [1.2, 'gun', 'release', 0.3], [2.7, 'sound', 'stepSnow', 0.5], [4.4, 'sound', 'stepSnow', 0.5], [4.6, 'say', 'lamp']] },
      { t: 4.6, cam: [[3.6, 1.62, 4.6], [3.75, 1.62, 4.85]], look: ['him.head'], up: -0.14, fov: [22, 19], focus: 'him.head', hand: 0.5, do: [[0.4, 'say', 'nobody'], [2.6, 'him', 'play', 'tilt', 0]] },
      { t: 3.6, cam: [[-0.78, 1.66, -1.5], [-0.72, 1.68, -1.3]], look: [[4.4, 1.35, 6.4], [4.4, 1.35, 6.4]], fov: [40, 36], focus: [9, 9], hand: 0.5, do: [[0, 'him', 'show', false], [0, 'me', 'stand'], [0.8, 'say', 'there']] },
      { t: 4.4, cam: [[0.62, 1.42, 1.25], [0.46, 1.4, 0.95]], look: ['me.chest'], up: 0.12, fov: [36, 30], focus: 'me.chest', hand: 0.3, dark: [0, 0], do: [[0.1, 'say', 'camera'], [2.2, 'me', 'play', 'record', 0], [3.35, 'sound', 'select', 0.5], [3.4, 'sound', 'beep', 0.35], [4.15, 'snow', 0.3]] },
    ],
  },
  street: arrive({ name: 'YOUR STREET', sub: 'At least it looks like it', sky: [[8, 19, -15], [2.5, 9, -7]], look: [[0, 2, 28], [0, 1.3, 11]], lines: ['street1', 'street2'], score: [...LOW(-12, -8, -10), [2, 'key', 7, 0.3], [3.2, 'key', 12, 0.26], [7, 'key', 10, 0.3], [8.2, 'key', 7, 0.24], [12, 'key', 3, 0.3]] }),
  market: arrive({ name: 'OLD TOWN', sub: 'Market day', sky: [[6, 30, -9], [1.2, 15, -3]], look: [[0, 1, 36], [0, 1, 31]], back: [[-0.7, 1.72, -1.8], [-0.45, 1.7, -1.4]], lines: ['market1', 'market2'], score: [...LOW(-10, -5, -12), [2, 'key', 12, 0.3], [3, 'key', 14, 0.24], [4, 'key', 19, 0.26], [8, 'key', 17, 0.26], [12, 'key', 14, 0.26]] }),
  woods: arrive({ name: 'DEEP WOODS', sub: 'No houses, no roads', sky: [[-5, 15, -9], [-1.6, 6.5, -6]], look: [[1, 4, 26], [0, 1.6, 9]], lines: ['woods1', 'woods2'], score: [...LOW(-14, -9, -12), [2.4, 'key', 3, 0.3], [4, 'key', 2, 0.24], [7.4, 'key', -2, 0.3], [11, 'key', 0, 0.3]] }),
  war: arrive({ name: 'NO MAN’S LAND', sub: 'Keep your head down', sky: [[15, 13, -14], [6, 6, -8]], look: [[-20, 1, 18], [-7, 0.5, 7]], front: [[0.4, 1.5, 2.3], [0.25, 1.55, 1.75]], back: [[-0.2, 1.72, -1.7], [-0.1, 1.7, -1.35]], ahead: [0.2, 1.5, 9], lines: ['war1', 'war2'], score: [...LOW(-16, -15, -17), [3, 'key', -4, 0.34], [6, 'key', -5, 0.34], [10, 'key', -4, 0.34]] }),
  back: arrive({ name: 'THE GRID', sub: 'One more round', sky: [[7, 14, -12], [3, 6, -7]], look: [[0, 6, 60], [0, 2, 20]], front: [[0.35, 1.55, 3.1], [0.2, 1.56, 2.6]], lines: ['back1', 'back2'], light: 1.1, extra: { bob: { kind: 'bob', at: [1.25, 0.25], turn: -14, play: 'talks', face: 'wary', look: 'hero' } }, score: [...LOW(-12, -8, -10), [2, 'key', 0, 0.3], [3.2, 'key', 3, 0.26], [4.4, 'key', 7, 0.3], [8, 'key', 12, 0.3], [12, 'key', 10, 0.28]] }),
  // he went through the door himself: his chair, in the morning
  endhome: {
    set: 'room', cast: { man: { kind: 'dummy', at: [0, 0], play: 'dozes', light: 1.1, face: 'daze', headset: true, look: { top: '#46566e', plain: 0.9, leg: '#2a2d35', hat: null } }, bob: { kind: 'bob', world: [2.0, -67.2, 0], play: 'waves', face: 'happy', look: 'hero' } },
    score: [[0.6, 'low', -9, 0.4], [7, 'low', -5, 0.4], [13, 'low', -2, 0.4], [19, 'low', -12, 0.4], [2, 'key', 3, 0.32], [3.2, 'key', 7, 0.28], [4.4, 'key', 10, 0.3], [8, 'key', 12, 0.32], [9.2, 'key', 15, 0.28], [13, 'key', 10, 0.3], [17.6, 'key', 0, 0.3], [21, 'key', -5, 0.36]],
    shots: [
      { t: 7.0, cam: [[-1.25, 1.62, -1.9], [-0.85, 1.42, -1.25]], look: [[0, 1.0, 0.5], [0, 1.02, 0.45]], fov: [48, 42], hand: 0.18, white: [2.8, 0], do: [[0, 'room', 'see', [1.7, 1.5, -64.7], [1.3, 1.42, -67.4]], [0, 'room', 'morning'], [2.0, 'card', 'HOME', '7:02 in the morning', 3.6], [2.3, 'sound', 'cloth', 0.4], [3.2, 'say', 'wake'], [3.4, 'man', 'face', 'wary']] },
      { t: 5.4, cam: [[-0.5, 1.36, -0.5], [-0.36, 1.29, -0.26]], look: [[0.02, 1.1, 0.9], [0, 1.11, 0.9]], fov: [40, 33], focus: [1.4, 1.2], hand: 0.3, do: [[0.9, 'say', 'wave']] },
      { t: 4.6, cam: [[0.62, 1.2, 0.98], [0.48, 1.2, 0.88]], look: ['man.head'], up: 0.02, fov: [34, 30], focus: 'man.head', hand: 0.25, do: [[0, 'man', 'face', 'happy'], [0.8, 'say', 'never']] },
      { t: 5.2, cam: [[-0.42, 1.3, -0.3], [-0.3, 1.24, -0.12]], look: [[0, 1.11, 0.9], [0, 1.11, 0.9]], fov: [38, 34], focus: [1.2, 1.05], hand: 0.3, do: [[1.0, 'room', 'won'], [1.0, 'sound', 'chime', 0.4], [3.7, 'sound', 'select', 0.4], [3.75, 'room', 'off']] },
      { t: 5.0, cam: [[-1.0, 1.5, -1.7], [-1.15, 1.6, -2.2]], look: [[0.1, 1.05, 0.7], [0.1, 1.05, 0.7]], fov: [44, 46], hand: 0.15, dark: [0, 2.2], do: [[0.5, 'card', 'GRIDLOCK', 'The end. Or is it?', 4.4]] },
    ],
  },
  // he let Bob go: somebody else sits in the chair now, and somebody new needs a voice on the radio
  endbob: {
    set: 'room', next: 'endgrid', cast: { bob: { kind: 'bob', at: [0, 0], play: 'marvels', light: 1.1, face: 'shock', headset: true, look: 'hero' }, me: { kind: 'me', world: [1.6, -67.2, 0], gun: 'fennec', play: 'waves', light: 1.1 } },
    score: [[0.6, 'low', -9, 0.4], [7, 'low', -14, 0.4], [13, 'low', -12, 0.42], [2.2, 'key', 7, 0.3], [3.4, 'key', 10, 0.28], [4.6, 'key', 15, 0.3], [8, 'key', 12, 0.3], [12.4, 'key', 7, 0.3], [14, 'key', 3, 0.3]],
    shots: [
      { t: 6.4, cam: [[0.66, 1.22, 1.0], [0.5, 1.2, 0.9]], look: ['bob.head'], up: 0.0, fov: [38, 33], focus: 'bob.head', hand: 0.25, white: [2.6, 0], do: [[0, 'room', 'see', [1.3, 1.5, -64.6], [0.9, 1.45, -67.4]], [0, 'room', 'morning'], [2.6, 'say', 'bob1'], [2.8, 'bob', 'face', 'happy']] },
      { t: 5.6, cam: [[-0.5, 1.36, -0.5], [-0.36, 1.29, -0.26]], look: [[0.02, 1.1, 0.9], [0, 1.11, 0.9]], fov: [40, 33], focus: [1.4, 1.2], hand: 0.3, do: [[0.7, 'say', 'bob2']] },
      { t: 3.8, cam: [[-0.46, 1.18, 0.86], [-0.36, 1.18, 0.78]], look: ['bob.head'], up: 0.01, fov: [32, 28], focus: 'bob.head', hand: 0.25, dark: [0, 0.8], do: [[0.5, 'say', 'bob3']] },
    ],
  },
  endgrid: {
    cast: { you: { kind: 'me', at: [0.9, -7.5], gun: 'fennec', play: 'calls', light: 1.1 }, who: { kind: 'dummy', at: [0, 1.6], turn: 14, play: 'lie', light: 1.1, face: 'daze', look: { top: '#6e3a28', hat: null } } }, score: [[0.4, 'low', -12, 0.45], [6, 'low', -8, 0.42], [2, 'key', 12, 0.3], [3.2, 'key', 15, 0.24], [4.4, 'key', 19, 0.26], [8, 'key', 0, 0.36]],
    shots: [
      { t: 4.4, cam: [[-0.05, 3.4, 2.1], [0, 6.6, 2.0]], look: [[0, 0, 2.0], [0, 0, 2.0]], fov: [44, 44], hand: 0.1, white: [2.0, 0], do: [[0.1, 'sound', 'body', 0.5]] },
      { t: 6.6, cam: [[1.75, 1.75, -9.2], [1.5, 1.72, -8.75]], look: [[0.2, 0.9, 1.6], [0.3, 0.95, 1.6]], fov: [44, 38], focus: [1.7, 1.5], hand: 0.35, dark: [0, 1.4], do: [[0.8, 'say', 'bob4'], [3.2, 'card', 'GRIDLOCK', 'The voice on the radio', 3.6]] },
    ],
  },
};
