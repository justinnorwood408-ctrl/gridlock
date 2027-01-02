# Gridlock

A first-person sandbox shooter that runs in the browser, on a computer, on a phone and in VR.
Not for small children: there is shooting, blood and swearing in it.

## What you can do

- **Story**: seven chapters through six maps, with scenes and two endings. All the words and goals are in `js/storyline.js`.
- **Raw mode**: the picture and the feel of a real body camera. A switch on the start page turns it on and off; its numbers are in `js/raw.js`.
- **Raids** (U): a house with gunmen and hostages in it, different every time (`js/raid.js`).
- **Night**: a switch on the start page builds any map after dark. Moon and stars, street lamps and lit windows, gunmen with lights on their guns, flares over the trenches. The dark hides you, and every lamp can be shot out (`js/night.js`).
- **VR**: the story, the raids and everything else work in a headset, with your own hands. Scenes play on a cinema screen (`js/vrfilm.js`), so nothing moves your view for you. Only raw mode stays outside.
- Waves of angry Bobs (P), timed parkour runs (O), or do what you like: build, spawn things, fly a drone, drive the physics gun.

## What is in here

| Folder | What it is |
|---|---|
| `js/` | the game itself, plain JavaScript modules |
| `css/`, `index.html` | the menus and what you see on the screen |
| `assets/` | people, eleven of the guns, skies, sounds, voices, fonts and map pictures |
| `vendor/` | [three.js](https://threejs.org) (drawing) and [Rapier](https://rapier.rs) (physics) |

The maps are built by code: `js/trench.js`, `js/winter.js`, `js/oldtown.js`, `js/suburbs.js`, `js/forest.js` and `js/grid.js`.

## What is not in here

This repository is public, so what belongs to other people is left out: the music, and the models that were downloaded
(some guns, the hands, the phone, the speaker, the knife and one character).
The game needs those files, so it does not start from this repository alone.

## Who made what

The licences of the libraries, the font, the people and the sounds are next to the files (`LICENSE-*.txt`, `CREDITS.txt`).
