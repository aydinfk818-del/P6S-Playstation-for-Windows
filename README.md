# P6S - Playstation for Windows

A full-screen, console-style game launcher for Windows that you can run entirely from a controller. Works with PlayStation,
Xbox and Nintendo controllers, and with a keyboard.

> P6S is an independent fan project. It is not made by, connected to or endorsed by Sony Interactive Entertainment.
> PlayStation is a trademark of Sony Interactive Entertainment. Other names belong to their owners.

## Install

Download `P6S-Setup.exe` from the [latest release](../../releases/latest) and run it. It adds a desktop and Start menu shortcut and opens P6S.
To update, run the new one over the old one. Your users, games and settings are kept.
To remove it, use Windows Settings > Apps.

The installer is not code-signed, so Windows may warn you the first time you run it. P6S is for 64-bit Windows 10 and 11.

## Controls

| Action | PlayStation | Xbox | Nintendo | Keyboard |
| --- | --- | --- | --- | --- |
| Move | D-pad / left stick | D-pad / left stick | D-pad / left stick | Arrows |
| Select | ✕ | A | A | Enter |
| Back | ○ | B | B | Esc |
| Game options | Options | Menu | + | Tab |
| Search | △ | Y | X | F |
| Add a game (home) | □ | X | Y | X |
| Switch tab or filter | L1 / R1 | LB / RB | L / R | Q / E |
| Control center | PS or Create | View | Home or − | F1 |
| Return from a game | Hold PS, or Create + Options | Hold View + Menu | Hold Home, or − and + | |

Holding is for one second. F11 switches between full screen and a window.

If buttons on an unusual controller are mixed up: Settings > Controllers > Set up buttons.

## Where games come from

P6S finds games installed through Steam, Epic, the Xbox app, GOG, Ubisoft Connect, EA, Battle.net,
Riot and Roblox.

## Adding your own

Press □ / X / Y on the home screen, or use the + tile. Then either:

- **pick from the list** of programs and shortcuts on this PC (choose as many as you like, choose again to undo),
- **browse for a file**, then pick the matching game so it gets the right name and pictures, or
- **look up a Steam game**, even one you have not installed. It opens that game's page in Steam, and becomes playable
  in P6S once it is installed.

To fix a game's pictures: Options > Change name or pictures > Find pictures on Steam, or choose your own tile picture,
title logo and background. Logos with a see-through background shrink to fit the tile, other pictures fill it. "Show
title as text" swaps the title logo for the game's name.

Games you added can be started with launch arguments, such as `--play`: Options > Launch arguments.

To take a game you added off the list: Options > Remove from P6S.

Artwork comes from your own Steam and Epic files first. Missing pieces are looked up by game name on the public
Steam and Microsoft Store pages. Turn that off in Settings > Library.

Your users, favorites and play time are stored in `%APPDATA%\P6S\p6s.json` on this PC.

## Working on the code

```
npm install
npm start        # run it
npm test         # unit tests
npm run build    # makes the installer in dist/
```

- `src/main` - finds, starts and watches games; artwork; storage
- `src/ui` - everything on screen, plain HTML, CSS and JavaScript
- `src/ui/js/input.js` - controllers
- `src/ui/js/motion.js`, `spring.js` - movement, the highlight ring, scrolling
- `src/ui/js/sound.js` - every sound, drawn in code
