# Dark Fantasy

Your terminals hang in front of a wall of carved elven stone at night. Three arches in the wall open onto a painted landscape, and runes burn along their edges. At the bottom of the sidebar a painted character keeps watch in a metal frame, hair and light moving while the camera stays still. Each agent you run lights one rune under the painting, and the whole painting turns blood red while an agent waits for you. There are six characters, and each is a complete look: colors, lettering, stone, landscape, icons and scene.

![Dark Fantasy](preview.png)

## What you see

Measures are px at zoom 1. The six looks share one layout tree and differ only in what the table under **Built from** lists.

- **Sidebar**, 268 wide (44 to 480), full height, on its own carved wall (`<slug>-ruins.jpg`, `cover`). From top to bottom:
  - **Top row**, 46: a "Search or run" field (28 high, radius 7, on `hover`) with its shortcut, and the button that folds the sidebar.
  - **Spaces** and **Agents**, equal shares, each at least 90, with a 1 px `border` line between them. Rows are 30 high, radius 7, text 13 to 14 bold. The chosen row sits on `selected`. Agents are grouped as Needs you, Done, Working and Idle, with the space, the title and the time.
  - **The painting**, 350: a 252 × 342 framed picture, 8 from each side. The top 311 are the scene, with its corners held by the metal frame. The leather plate below holds ten rune slots, 23.6 apart.
  - **Foot**, 32: the machine menu on the left and the settings gear on the right.
- **Tab row**, 46: tabs 35 high, then a `+`. On the right are Files, Changes and the window buttons. It sits on a plain brick wall (`<slug>-wall.jpg`) that also shows in the 8 px margins to the right and below, so sidebar, tabs and edges read as one wall.
- **Terminals**, over the carved hall (`<slug>-hall.jpg`): three arches with the landscape behind them. Terminals are fully transparent (`terminal_opacity` 0) with 6 × 18 padding. Each pane has a 32 px header with the program's icon, its name in bold, the folder and branch on a dark pill (`background` at 85%), and a line of burning runes behind.
- **Files / Changes panel**, 368 (280 to 900), hidden until asked for.
- **Alerts**: `popover` cards with a 5 px stripe in the status color, the character's face in a 48 px ring, a 15 px bold title and a 13.5 px body.
- **Settings**, a 1080 × 740 dialog in the character's metal frame. A 218 px menu on brick has Character, Look, Alerts, Machines, Updates and Privacy.

Panel lettering is always bold. The terminal keeps the person's own font, size and weight.

## How it behaves

| Agent | Rune | Painting | Elsewhere |
|---|---|---|---|
| working | gold, pulsing from 60% to 100% every 1.9 s | as painted | a turning ring in `working` |
| blocked | red, pulsing from 40% to 100% every 1.1 s | turns blood red, breathing every 2.4 s | "Needs you" or "!" in `blocked` |
| done | green, steady | as painted | a dot in `done` |
| idle | dim | as painted | nothing |

- With more than ten agents, the ten most urgent get the runes: blocked, working, done, idle.
- Clicking a lit rune focuses that agent. Hovering names it.
- Clicking the painting opens all of it. Any click closes it.
- **Settings > Character** switches looks with `layout.switch`. It also chooses which slice of the painting the panel shows, kept in shared state as `elf.scene.<id>`, and turns the scene's movement off (the layout option `animate`).
- The scene plays only at the central framing. Any other slice shows the still painting.
- Narrower than 160, the sidebar becomes a rail and the painting hides.
- What moves: the scene, the rune pulses, the red veil, the working ring. The camera never does.
- Clicking an alert goes to its agent.

## Built from

**Tree** (every `layouts/dark-fantasy-*.json`):

```
root row (terminal_opacity 0, titlebar none, toast elf-toast, terminal_menu elf-menu)
├ sidebar column 268, ruins.jpg
│ ├ sidebar-top 46       elf-side {part: "top"}
│ ├ sidebar-lists        elf-side {part: "spaces"} / {part: "agents"}
│ ├ keep 350             dark-fantasy
│ └ sidebar-footer 32    elf-side {part: "foot"}
└ work column, wall.jpg
  ├ tabs 46              elf-tabs
  ├ work-body row
  │ ├ sheet, hall.jpg, radius 3
  │ │ ├ main             the active tab; pane header elf-pane, 32
  │ │ └ panel 368        stack: elf-files {bare} / elf-changes {bare}
  │ └ sheet-right-margin 8
  └ work-bottom 8
```

**The six looks.** Every color sits in the layout's `colors`, over `"theme": "graphite"`, so no theme file is needed.

| Layout | Font | `background` | `chrome` | `selected` | `accent` | `ring` | Runes in the stone | Arches |
|---|---|---|---|---|---|---|---|---|
| `dark-fantasy-watcher` | Almendra | `#12160c` | `#1d2318` | `#3c4532` | `#e9c47f` | `#cea54e` | `#ffae52` | pointed, with vines |
| `dark-fantasy-archmage` | Caudex | `#0d151d` | `#162330` | `#304459` | `#afccee` | `#89afd8` | `#a9cbf2` | lancet, with constellations |
| `dark-fantasy-knight` | Grenze Gotisch | `#101519` | `#1b2328` | `#38444c` | `#c6d3de` | `#e25e5c` | `#f2543f` | round, with snow |
| `dark-fantasy-druid` | Uncial Antiqua | `#051716` | `#0e2524` | `#234845` | `#e1bbf6` | `#c89ae2` | `#62ecd2` | ogee, with vines |
| `dark-fantasy-runesmith` | Metamorphous | `#141417` | `#212125` | `#414247` | `#ffab75` | `#f79158` | `#ff8c38` | angular, with ember cracks |
| `dark-fantasy-shadow` | Texturina | `#15131c` | `#23202e` | `#443f56` | `#f0c280` | `#d6a251` | `#b98aff` | lancet, with vines |

In all six, `working` is `#f7c46f`, `blocked` `#fe948e` and `done` `#7dd7c1`.

**Mods**

- `dark-fantasy`: the framed scene and the runes, plus every shared asset. It has `backgrounds/` (three per look), `icons/<slug>/` (39 SVGs each), `fonts/`, `scenes/<id>/` and the frames. Calls `agents`, `layoutOptions`, `openOverlay` and `run("pane.focus")`.
- `elf-side`, `elf-tabs`, `elf-pane`, `elf-files`, `elf-changes`, `elf-menu`, `elf-new-menu`, `elf-agents`, `elf-toast`: Herdr's own `sheet-side`, `sheet-tabs`, `sheet-pane`, `files`, `changes`, `menu`, `new-menu`, `agents` and `toast`, with larger bold text and the character's icons.
- `elf-settings`: Herdr's settings screen with the Character section added and the rest regrouped.
- Shipped mods it opens: `worktree`, `machine-add`.

**Programs it runs:** `git` (Files, Changes, branches), `sh` or `powershell` (listing folders), `hc` (machines, pinned agents) and `wsl.exe` (Settings > Machines on Windows).

**Art**

- **Paintings:** six wide oil-style paintings, the character in the middle 60% and only scenery at the sides, 1440 × 1080 (The Watcher: 1600 × 900). Generated with Google Gemini. To make your own, ask for one character, one place and a three-color palette.
- **Scenes:** `scene.webp`, 480 × 593, 84 frames of 70 ms in a seamless loop, made from the painting with masks. Hair, cloth, water, snow, sparks and light move; the camera does not.
- **Stone:** a height map of bricks, arches, rosettes and runes, sculpted in code and lit from one side. The landscape inside the arches is a piece of the painting without the character. It is then darkened to night, and the rune grooves are lit in the look's color with a soft glow on the stone around them.
- **`blood.png`:** the painting's own light and shadow as a red layer, so the scene turns red without a second painting.
- **Icons:** drawn once in brass and leather, recolored for each look, with a thin rim of light so they stand out on dark stone.

## Watch out

- **Layout names matter.** Icons and scenes find their character by the layout's name, `dark-fantasy-<slug>`. If you rename a layout, change `scenes.js` (three copies) and the pattern in each `elf-*` mod too.
- `scenes.js` and `paintings.js` are the same file in `dark-fantasy`, `elf-settings` and `elf-toast`. Change them together.
- Text has to win over the stone. Keep the hall's landscape dim where words sit; terminal text here measures about 10:1. Backgrounds straight from a painting are far too bright.
- With many spaces open, the lower names of the Spaces list sit over the sidebar's landscape, where contrast is lowest.
- Images reload for a few seconds after any file under `mods/` changes. A missing painting right after an edit is usually just that.
- Give the painting a `focus` (percent of its width). The panel shows only about 60% of a 4:3 painting's width.
- `elf-settings` was made from Herdr 0.1.21. A later Herdr may add settings it doesn't show; **Stock settings** opens Herdr's own screen.
- Built and tested on Windows 11. macOS and Linux are untested.
- Dark only.

## Done when

- `herdr-app check` passes for `dark-fantasy` and the ten `elf-*` mods, and `herdr-app status` shows `"errors": []` with each of the six layouts on.
- Switching looks changes the colors, the lettering, all three walls, the icons and the scene together.
- An agent that starts working lights a gold rune, one that asks for something turns the painting red, and one that finishes lights a green rune.
- Clicking a lit rune focuses that agent, and clicking the painting opens all of it.
- Hair or light moves in the scene while the picture's edges stay still. With **Animated scene** off, nothing in it moves.
- Files, Changes, the `+` menu, the right-click menu, alerts and Settings all open in the character's colors.
