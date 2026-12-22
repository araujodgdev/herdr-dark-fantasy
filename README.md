# Dark Fantasy

Six dark looks for the [Herdr](https://herdr.dev) desktop app. A painted character keeps watch from your sidebar, your terminals hang in front of carved elven stone, and every agent you run lights a rune.

![The Archmage look in Herdr](preview.png)

## The six characters

Each one is a whole layout with its own colors, lettering, carved backgrounds, icons and moving scene.

| | |
|---|---|
| **The Watcher**: an elven forest at sunset ![The Watcher](docs/watcher.jpg) | **The Archmage**: a flooded library under the moon ![The Archmage](docs/archmage.jpg) |
| **The Sworn Knight**: a bridge in a blizzard ![The Sworn Knight](docs/knight.jpg) | **The Antlered Druid**: a glowing swamp ![The Antlered Druid](docs/druid.jpg) |
| **The Runesmith**: a forge inside a mountain ![The Runesmith](docs/runesmith.jpg) | **The Shadow**: gothic rooftops in a storm ![The Shadow](docs/shadow.jpg) |

## Install

Paste this to an agent running in Herdr:

```
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/araujodgdev/herdr-dark-fantasy
```

By hand: copy `layouts/` and `mods/` into `~/.config/herdr-app/`, then press `Ctrl+Shift+L` until a character shows up. Colors, fonts, icons and pictures are all inside those two folders.

Your own layout stays as it is. To remove everything, delete `layouts/dark-fantasy-*.json`, `mods/dark-fantasy` and the `mods/elf-*` folders.

## Use it

- **Change character:** the gear at the bottom of the sidebar, then **Character**. `Ctrl+Shift+L` also goes through them.
- **Runes under the painting:** one for each agent. Gold pulses while it works, green means finished, red means it needs you, dim means idle. Click a lit rune to go to that agent.
- **The painting turns red** while any agent waits for your answer.
- **Click the painting** to see all of it. In **Character** you choose which part the panel shows, or turn the movement off.

![The painting turns red when an agent needs you](docs/needs-you.jpg)

![The settings screen](docs/settings.jpg)

## Before you install

- No mod here makes network requests of its own.
- The Files and Changes panels run `git` and list folders, as Herdr's own do. The settings screen reads and writes Herdr's `settings.json`, lists your machines with `hc`, and on Windows asks `wsl.exe` which distros you have.
- Built and tested on Windows 11 with Herdr 0.1.21. macOS and Linux are untested.
- The download is about 30 MB, mostly pictures.

## License

Code: [Apache 2.0](LICENSE). Several mods are modified copies of Herdr's own; [NOTICE](NOTICE) lists them. Fonts: SIL Open Font License, in [LICENSES](LICENSES). The paintings were generated with Google Gemini, then animated in code. The terminal sessions in the pictures are staged.
