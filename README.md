<div align="center">

<img src="docs/icon.png" width="110" alt="Game icon">

# Fireboy & Watergirl Trilogy

**Three temples, 110 levels, one Windows game. Play on one PC or online with a friend.**

### [⬇️ Download for Windows](https://github.com/cinarsavas/fbwg-trilogy/releases/latest)

<img src="docs/menu.png" width="800" alt="Main menu with the Ice, Forest and Light temples">

</div>

## The temples

| 🌿 Forest | ☀️ Light | ❄️ Ice |
|:---:|:---:|:---:|
| <img src="docs/forest.png" alt="A Forest Temple level"> | <img src="docs/light.png" alt="A Light Temple level"> | <img src="docs/ice.png" alt="An Ice Temple level"> |
| 32 levels | 41 levels | 37 levels |

## Features

- 🎮 **Two players on one keyboard**
- 🌐 **Online co-op** with a 6-letter room code
- 🖥️ **Smooth on fast monitors**: matches your screen's refresh rate
- 🚫 **No ads**

## Install

1. Download **`fbwg-1.1.zip`** from the [latest release](https://github.com/cinarsavas/fbwg-trilogy/releases/latest).
2. Right-click the zip and choose **Extract All**.
3. Open the **Game** folder and run **`Fireboy and Watergirl.exe`**. Keep it in that folder.

> [!NOTE]
> Windows may say "Windows protected your PC" because the game isn't signed. If you're happy to run it, click **More info > Run anyway**.

## How to play

Get both characters to their doors. Collect the diamonds on the way.

| Pool | 🔥 Fireboy | 💧 Watergirl |
|---|:---:|:---:|
| Red (lava) | ✅ Safe | ❌ |
| Blue (water) | ❌ | ✅ Safe |
| Green (goo) | ❌ | ❌ |

### Controls

| | Jump | Left | Right |
|---|:---:|:---:|:---:|
| 🔥 **Fireboy** | <kbd>↑</kbd> | <kbd>←</kbd> | <kbd>→</kbd> |
| 💧 **Watergirl** | <kbd>W</kbd> | <kbd>A</kbd> | <kbd>D</kbd> |

| Key | What it does |
|:---:|---|
| <kbd>P</kbd> | Pause |
| <kbd>R</kbd> | Restart the level |
| <kbd>C</kbd> | Switch camera: whole level or zoomed in |
| <kbd>F11</kbd> | Fullscreen on/off |
| <kbd>F3</kbd> | Show FPS |
| <kbd>F4</kbd> | Uncap FPS on/off (restarts the game) |

## Play online

<img src="docs/online.png" width="640" alt="Play Online screen with Create Room and Join">

1. Both players need the **same version** of the game.
2. **Player 1:** click **Play Online > Create Room** and send the code to your friend.
3. **Player 2:** click **Play Online**, type the code and click **Join**.
4. **Player 1:** click **Pick Level** and choose a level. Your friend follows automatically.

Online, you each control one character with the arrow keys or WASD. Player 1 can click **Swap** to trade characters.

<details>
<summary><b>Can't connect?</b></summary>

- **"There is no room with that code"**: check the code, and make sure Player 1 still has the room open.
- **"Your game versions are different"**: both of you should download the latest release.
- **"Could not reach your friend's PC"**: a firewall, VPN or strict network may be blocking the connection. Try turning off the VPN or using another network.

</details>

## Run from source

You need [Node.js](https://nodejs.org/) and [Git](https://git-scm.com/).

```
git clone https://github.com/cinarsavas/fbwg-trilogy.git
cd fbwg-trilogy/app
npm install
npm start
```

The first start takes longer because it downloads Electron.

<details>
<summary><b>What's in each folder</b></summary>

| Path | What it is |
|---|---|
| `app/` | The desktop app, including the finished game in `app/game/` |
| `src/` | Code added for this version: smooth rendering, online play and its menus |
| `build.py`, `art.py` | Scripts that merged the three games. They're here for reference and need the original game files, so you don't need them to play. |

</details>

## Credits

Fireboy and Watergirl was created by **Oslo Albet**. The original game, art, music and levels belong to their original creators.

This is an unofficial, non-commercial fan project. It is not affiliated with or endorsed by them.
