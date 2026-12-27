// Who made what: the page behind the Credits button in the settings, and the same on the board in VR.
// One line each: [what, who, a page about it]. Fill in a name here and it shows up everywhere.
const MORE = 'Found on the web. The name of the person who made it is still missing here';
const CC0 = 'free for everyone (CC0)', COD2 = 'From Call of Duty: Modern Warfare II. It belongs to Activision';
export const CREDITS = [
  { t: 'The game', list: [['Idea, decisions, and the voices of Bob and you', 'The maker of this game'], ['Code, most maps, most guns, pictures and animations', 'Made with Claude']] },
  { t: 'People', list: [['Jake and Bob', `MakeHuman: Data Collection AB, Joel Palmius, Jonas Hauquier, ${CC0}`, 'https://static.makehumancommunity.org'], ['Your character (Interceptor)', 'From Call of Duty. It belongs to Activision']] },
  { t: 'Guns and gear', list: [['Fennec and the first-person arms', 'From Call of Duty: Modern Warfare. They belong to Activision'], ['Steyr AUG', COD2], ['Remington XM2010', COD2], ['XM250', COD2], ['Negev NG7', COD2], ['Carl Gustaf 84 mm', COD2], ['Kamikaze drone', 'From War Thunder. It belongs to Gaijin'], ['Glock 34 Gen 6', MORE], ['Knife', MORE], ['All the other guns', 'Made for this game']] },
  { t: 'Things', list: [['Phone', MORE], ['Party speaker', MORE], ['Hands in VR', MORE]] },
  { t: 'Winter Square', list: [['Panel building', MORE], ['Electrical substation', MORE], ['Monument square', MORE], ['Russian roads', MORE], ['Shashlik shop', 'From RigModels.com, free for personal use. The maker’s name is still missing here', 'https://rigmodels.com'], ['Everything else, and all other maps', 'Made for this game']] },
  { t: 'Music on the speakers', list: [['Rotting', 'huvudsaka. The song belongs to its makers'], ['I Want Wings', 'The song belongs to its makers'], ['Decline', 'The song belongs to its makers'], ['Song 2', 'The song belongs to its makers']] },
  { t: 'Sounds', list: [['Hits, steps, wind, explosions and more', `Kenney, qubodup, rubberduck, EZduzziteh, Spring Spring, pauliuw, NenadSimic, thebardofblasphemy, Zane Little Music, HaelDB, Vehicle, artisticdude, Bashar3A, Luke.RUSTLTD, isaiah658, Kresiek The Furry, AntumDeluge, bart, all ${CC0}`, 'https://opengameart.org']] },
  { t: 'Tools', list: [['three.js, which draws everything', 'mrdoob and the three.js authors (MIT licence)', 'https://threejs.org'], ['Rapier, which makes things fall', 'Dimforge (Apache 2.0 licence)', 'https://rapier.rs'], ['Barlow, the letters', 'Jeremy Tribby (Open Font License)', 'https://github.com/jpt/barlow']] },
];
