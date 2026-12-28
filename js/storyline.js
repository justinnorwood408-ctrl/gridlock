// THE STORY, in plain words. Everything anybody says, every goal and every chapter is in this one file.
//
// A line is ['who', 'what they say'] or ['who', 'what they say', seconds].
// A chapter: map = where it plays, at = where you start [left/right, up/down on the map], face = which way you look (180 is north,
//   270 is west), opening = the scene in front of it, goals = one after the other, next = what happens when you leave through the light.
// A goal has text = what you read on the screen, before = lines when it starts, after = lines when it is done, and one of these:
//   go: [x, y]               walk there. light: true puts the light there that takes you on. near: how close is close enough
//   talk: [x, y], lines      somebody stands there; go up to him and he talks. look: 'hero' is Bob as everybody knows him
//   take: [x, y]             a key floats there; key: which one it is
//   kill: 5, people          beat that many. people: kind, n, from [nearest, furthest]; heavy: how many of them wear armour
//   hold: 60, at, r, people  stay within r metres of a place for so many seconds while they keep coming. says: [[seconds left, line], ...]
//   choose                   more than one way to go; each has its own scene at the end
export const LINES = {
  // at home, and the landing on The Grid
  match: ['You', 'One more round of CS2. Then I’m really going to bed.', 3.8],
  case: ['You', 'Oh, a case! Come on, something good.', 2.8],
  what: ['You', 'Gold! Wait. That’s not a knife.', 2.6],
  ow: ['You', 'Ow. What just happened?', 2.6],
  hands: ['You', 'These aren’t my hands.', 2.6],
  inside: ['You', 'No way. I’m inside the game.', 3],
  hello: ['Radio', 'New one! Can you hear me? Turn your camera on. Quick.', 3.6],
  // arriving in each world
  street1: ['You', 'Wait. I know this street.', 2.8],
  street2: ['You', 'I live here.', 2.4],
  market1: ['You', 'Okay. Not home. But better weather.', 2.8],
  market2: ['Radio', 'The second key is in the town hall, behind the fountain.', 3.6],
  woods1: ['You', 'Trees. I can even smell them.', 2.6],
  woods2: ['Radio', 'There’s a cabin past the brook. The third key is inside.', 3.6],
  war1: ['You', 'Oh no. Not this one.', 2.6],
  war2: ['Radio', 'You ask too many questions. Let’s see how you like it here.', 3.8],
  back1: ['You', 'Back where it all started.', 2.6],
  back2: ['Bob', 'There’s the door. I turn the keys, you keep them off me.', 3.6],
  // Winter Square
  call: ['Radio', 'Still here? Give me the keys, all four of them, and I let you go.', 4.2],
  here: ['You', 'Where is he? Where’s the real Bob?', 3],
  gone: ['Radio', 'There is no real Bob. There is nobody out there. Only snow.', 4],
  lamp: ['You', 'Then who’s that by the lamp?', 2.8],
  nobody: ['Radio', 'Don’t look at him. Don’t LOOK at him!', 3.2],
  there: ['You', 'He was right there.', 2.4],
  camera: ['You', 'I’m coming, Bob.', 2.4],
  // home again
  wake: ['You', 'Huh? Did I fall asleep?', 2.8],
  wave: ['Bob', 'Hey. Say hi to the real world for me.', 3.4],
  never: ['You', 'Yeah. I will. And no more cases.', 3],
  // the other way it can end
  bob1: ['Bob', 'It smells like pizza. I forgot about pizza.', 3.4],
  bob2: ['You', 'Go on. Open a window. Fourteen years is enough.', 3.6],
  bob3: ['Bob', 'Thank you.', 2.2],
  bob4: ['You', 'New one! Can you hear me? Turn your camera on. Quick.', 4],
};
const FIGHT = (n, heavy = 0, from = [20, 40]) => ({ kind: 'fight', n, heavy, from });
export const CHAPTERS = [
  { id: 'case', name: 'The case', note: 'One more round, one more case', map: 'grid', at: [0, 57], face: 180, opening: 'home', goals: [
    { text: 'Talk to the man in the middle', talk: [0.6, 16], look: 'hero', before: [['Radio', 'Good, I can see you. Walk to the middle. There’s somebody who won’t shoot you.', 4.4]], lines: [
      ['Bob', 'Oh! A new one! Let me guess. Black case, gold light?', 3.4], ['You', 'Yeah. Where am I?', 2], ['Bob', 'The Grid. Everybody who opens that case ends up here.', 3.4], ['You', 'Everybody? How many people are in here?', 2.8], ['Bob', 'Well, there’s me. And me. And about two hundred more of me.', 3.8], ['Bob', 'I’m the nice one. Watch out, here come the others!', 3]] },
    { text: 'Stop the angry ones', kill: 4, people: FIGHT(4), after: [['You', 'They all look the same!', 2.2], ['Radio', 'They are the same. Copies. Now go north, to the tall houses. There’s a door.', 4.6]] },
    { text: 'Find the black door', go: [0, -65], near: 4.5, door: [0, -70], after: [['You', 'Five locks.', 2], ['Radio', 'And five keys, one in every world. Find them, close the case from the inside, and you are back in your chair.', 5.6], ['You', 'And who are you?', 2], ['Radio', 'A friend. Step into the light.', 2.8]] },
    { text: 'Step into the light', go: [9, -65], light: true },
  ] },
  { id: 'street', name: 'Your street', note: 'It looks like home, but nobody is home', map: 'city', at: [0.8, 42], face: 180, opening: 'street', goals: [
    { text: 'Walk down your street', go: [0, 16], near: 5, after: [['Radio', 'The case looks into your head. It builds what you know.', 3.8], ['You', 'That’s my house. First one after the corner, on the right.', 3.4]] },
    { text: 'Go into your house', go: [13.6, 5.4], near: 2.6, after: [['You', 'Same kitchen. Even the dent in the table.', 3], ['Phone', 'Don’t trust the voice on your radio.', 3.2], ['You', 'What? Who is this?', 2.2], ['Radio', 'Nobody. Take the key and get out of there.', 3.2]] },
    { text: 'Take the key', take: [16.8, 4.6], key: 1, after: [['You', 'Key number one.', 2], ['Radio', 'Your neighbours are here. They don’t look happy.', 3.2]] },
    { text: 'Get rid of the neighbours', kill: 6, people: FIGHT(6, 0, [14, 34]), after: [['You', 'I never liked number twelve anyway.', 3]] },
    { text: 'Get to the light at the playground', go: [46, 2], light: true },
  ] },
  { id: 'market', name: 'Market day', note: 'A town with a bell, a baker and a bad feeling', map: 'town', at: [0.4, 34], face: 180, opening: 'market', goals: [
    { text: 'Go to the fountain', go: [0, 5.5], near: 4, after: [['Bob', 'Psst! You! Over here, by the tables.', 2.8]] },
    { text: 'Hear what the baker wants', talk: [-8.5, 4.4], look: { top: '#d8d4c8', plain: 0.95, leg: '#4a4038', hat: ['flat', '#e8e4d8'] }, lines: [
      ['Bob', 'You talk to it, don’t you? The voice.', 2.8], ['You', 'It’s helping me get home.', 2.2], ['Bob', 'That’s what it told me. I had three keys! Then I asked what the door really does.', 4.4], ['You', 'And?', 1.4], ['Bob', 'And now I sell bread.', 2.4], ['Radio', 'Don’t listen to the baker. Get the key.', 2.8]] },
    { text: 'Take the key from the town hall', take: [4, -17], key: 2, after: [['You', 'That’s two.', 1.8], ['Radio', 'They know you have it. Stay alive until the bell rings.', 3.4]] },
    { text: 'Hold the square until the bell rings', hold: 55, at: [0, -3], r: 21, people: FIGHT(4, 1, [18, 34]), bell: true, after: [['You', 'What a town.', 2]] },
    { text: 'Leave through the light in the north street', go: [-7, -26], light: true },
  ] },
  { id: 'woods', name: 'Deep woods', note: 'A cabin, a note and a fire by the tents', map: 'forest', at: [0, 34], face: 180, opening: 'woods', goals: [
    { text: 'Cross the brook', go: [4, 2], near: 4, after: [['Radio', 'Straight on. And don’t talk to anybody.', 3]] },
    { text: 'Take the key from the cabin', take: [20.5, -20.6], key: 3, after: [['You', 'Three. And there’s a note: “Fire by the tents. Come alone. B.”', 4.2], ['Radio', 'Ignore it.', 1.8], ['You', 'No. I don’t think I will.', 2.4]] },
    { text: 'Find the fire by the tents', talk: [-26, 29], look: { top: '#5a4a30', plain: 0.85, leg: '#45422f', hat: ['fur', '#9a7450'] }, lines: [
      ['Bob', 'Come here. It’s the only warm place in this game.', 3], ['You', 'Did you write the note?', 2], ['Bob', 'No, the first one did. The real Bob. We’re only copies of him.', 3.8], ['You', 'Where is he?', 1.6], ['Bob', 'Where it’s coldest. He hides from the voice. He knows what the door does.', 4.2], ['Radio', 'That’s enough stories.', 2.2], ['Bob', 'Oh no. It heard us. RUN!', 2.4]] },
    { text: 'Fight your way out', kill: 7, people: FIGHT(7, 1, [18, 38]), after: [['You', 'Hold on, Bob. I’m coming.', 2.6]] },
    { text: 'Get to the light at the lookout tower', go: [3, -35.5], light: true },
  ] },
  { id: 'war', name: 'No man’s land', note: 'The voice is not being nice any more', map: 'trench', at: [3, 25.4], face: 270, opening: 'war', goals: [
    { text: 'Go through the trench to the front', go: [-1, -9.5], near: 4, after: [['You', 'What do you want from me?', 2.4], ['Radio', 'I want you to PLAY. When they stop playing, they leave. I don’t like it when they leave.', 5]] },
    { text: 'Cross to the other side', go: [22.5, -36], near: 4, people: FIGHT(4, 0, [22, 44]), after: [['You', 'Made it. Now where’s that key?', 2.6]] },
    { text: 'Take the key from the dugout', take: [7.5, -39.6], key: 4, after: [['You', 'Four.', 1.6], ['Radio', 'Give it BACK.', 2]] },
    { text: 'Hold out', hold: 50, at: [7.5, -42], r: 26, people: FIGHT(5, 1, [18, 40]), says: [[30, ['Radio', 'Come on, this is fun! Isn’t this fun?', 3]]], after: [['You', 'Where it’s coldest. I know where he is.', 3]] },
    { text: 'Get to the light', go: [22.5, -33], light: true },
  ] },
  { id: 'first', name: 'The first one', note: 'Somebody has been out in the cold for a very long time', map: 'soviet', at: [-0.4, 17.5], face: 180, opening: 'waking', goals: [
    { text: 'Go to the lamp where he stood', go: [-6.6, 10.6], near: 2.8, after: [['You', 'Footprints. They go west, to the shop.', 3]] },
    { text: 'Follow him to the shop', go: [-34.6, -14], near: 3.4, after: [['You', 'The lights are on. Somebody lives here.', 3]] },
    { text: 'Talk to the real Bob', talk: [-40.5, -14], look: { hat: ['fur', '#a27a52'], scarf: '#b0382c' }, lines: [
      ['Bob', 'Fourteen years. And you’re the first one who didn’t shoot.', 3.6], ['You', 'What does the door really do?', 2.4], ['Bob', 'It lets one out. ONE. And then the case finds somebody new.', 3.8], ['You', 'So when somebody left…', 2], ['Bob', 'It got you. Yeah.', 2.2], ['You', 'And the voice?', 1.6], ['Bob', 'The voice IS the case. It’s lonely, it’s bored, and it never turns off.', 4.2], ['Bob', 'Here. The last key. I’ve been hiding it since 2012.', 3.4], ['You', 'Come with me.', 1.8], ['Bob', 'You know what? Yes. I’m so tired of the cold.', 3], ['Radio', 'NOBODY LEAVES!', 2.2]], gives: 5 },
    { text: 'Get Bob out of here', kill: 8, people: FIGHT(8, 2, [18, 38]), after: [['Bob', 'You’re pretty good at this!', 2.4], ['You', 'I play a lot.', 2]] },
    { text: 'Get to the light at the monument', go: [0, 11], light: true },
  ] },
  { id: 'close', name: 'One more round', note: 'Five keys, one door, and it only lets one through', map: 'grid', at: [0, 57], face: 180, opening: 'back', goals: [
    { text: 'Go back to the black door', go: [0, -62], near: 6, door: [0, -70], keys: 5, helper: [2.0, -69], after: [['Bob', 'Five locks. Give me a minute. And please don’t let them shoot me!', 3.8]] },
    { text: 'Keep them off Bob while he turns the keys', hold: 75, at: [0, -66], r: 24, locks: true, people: FIGHT(5, 1, [20, 40]), says: [[66, ['Radio', 'Why are you doing this? You were having FUN!', 3.4]], [46, ['Radio', 'Everybody plays, and then they forget me.', 3.2]], [26, ['Radio', 'I can give you anything. Skins! Do you want skins?', 3.4]], [8, ['Radio', 'Please. Just one more round.', 3.4]]], after: [['Bob', 'It’s open. You know how this works. It only takes one.', 3.6], ['Bob', 'You go. I know this place.', 2.6]] },
    { text: 'Go through the door, or let Bob go', choose: [{ go: [-0.4, -69.2], near: 1.1, text: 'Go home', scene: 'endhome' }, { go: [2.3, -68], near: 1.3, text: 'Let Bob go home', scene: 'endbob' }], door: [0, -70], keys: 5 },
  ] },
];
