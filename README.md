# Metro Start

A tile Start screen inspired by Windows 8 for Chrome's new tab page, with folders, bookmark import, live widgets, a wallpaper gallery and offline games.

![Metro Start](docs/screenshots/start.png)

## Features

- **Tiles in the Windows 8 style.** Four sizes (small, medium, wide, large), the Metro color palette or any color. Each site tile shows its icon at the top left with the site's name in bold and its address underneath.
- **Group names and a zoomed-out view.** Click above a group to name it, like Windows 8. Ctrl+scroll, a trackpad pinch or the button next to + zooms out to see every group at once: click a group to jump to it, or drag a group to move it.
- **Tiles stay where you put them.** Drag a tile to any square and it stays there; an outline shows where it will land, and tiles in the way move aside. New tiles and imported bookmarks are added after your existing tiles, in order, in groups four tiles wide like Windows 8.
- **Folders, nested as deep as you like.** Folder tiles preview what's inside. Open a folder to see its path, jump back along it, or press Esc to go up one level.
- **Drag and drop.** Move tiles anywhere, drop a tile onto the middle of a folder to file it, or drag it out of an open folder to move it up a level. Hold a tile over the middle of another tile for half a second to make a folder of the two. While you drag, a trash appears at the bottom: drop a tile on it to delete it (Undo brings it back).
- **Notes.** A sticky-note tile you type into right on Start; it saves as you type, and search finds notes by their text. Web and email addresses become links. Give a note a time and it becomes a little calendar event: type "Dentist Friday 3pm" and Metro Start offers the time, the tile shows a calendar page with "Today · 3:00 PM · in 25 min", pick an alarm and Chrome rings it with Snooze and Done even when no new tab is open, and right-click → Add to calendar sends it to Google Calendar, Outlook.com or a calendar file. Notes can repeat (daily, weekly, monthly, yearly).
- **Music.** A Zune-style player (with synced lyrics, and covers found for albums that have none) for the music on your computer and internet radio: choose your music folder and browse artists, albums and songs with their covers, or play one of twelve stations, find any other by name, city or style, or add your own. It keeps playing when you leave Start, with the song on the big Music tile and a mini player in the bottom bar.
- **Markdown, checklists, dates and places in notes.** Headings, bold, italic, lists, links, quotes and code show formatted on the tile. `- [ ]` makes a checklist you tick right on the tile ("2 of 5 done"). `[date: Friday 3pm]` becomes a date chip that turns orange when it's close and red when it's overdue; `[place: Costco, Tustin]` becomes a chip that opens the map, and goes along as the location when you add the note to your calendar. The Expand button opens a big editor with formatting buttons and the finished note beside it.
- **Save open tabs.** + → Save open tabs turns the tabs in your windows into tiles in a new folder named after the date, with a folder per window and per Chrome tab group (name and color kept), and can close them for you. Chrome's permission to see tabs is used once and given back.
- **Import calendar events.** + → Import calendar events turns the events in a calendar file into notes with their times and alarms (time zones, all-day and repeating events included), in a folder named after the calendar. Events that are over move to a Past events folder (or stay, or are deleted; your choice in Personalize). **Coming up** in the bottom bar lists the next 3 or 5.
- **Bookmark import.** Pick whole bookmark folders or single sites. Tiles keep your bookmarks' order and folder structure, duplicates are skipped, bookmarks with long names get double-width tiles, and each tile gets a sharp icon from the site itself or the one Chrome saved. You can also replace everything on Start with your bookmarks while keeping your games. Undo reverses any import.
- **News feed tiles.** Add BBC News, NPR, The New York Times, The Guardian, The Verge, Ars Technica, Google News or any site with an RSS or Atom feed. New tiles use the **Headlines** style, like the Windows 8.1 News tile: the newest three stories with small pictures, each opening its own story. Switch a tile to **Top story** (one big photo and headline) with right-click → Style. Small tiles show the site's icon and how many stories are new. Tiles stay still (no flipping) and update quietly every 20 minutes. Right-click → **All headlines** lists the latest stories with thumbnails.
- **Clock, weather, news and markets** in the bottom bar. Weather comes from Open-Meteo for your location or a city you choose; headlines from Google News or any RSS feed; prices from Yahoo Finance.
- **More clocks and weather places.** Scroll over the clock to switch between your time and other cities (Los Angeles, New York, UTC and New Delhi to start with), and over the weather to switch between places you add. Another city's name and how far ahead or behind it is float in a small tag above the clock, so the bottom bar never changes size. Dots show where you are.
- **Wallpaper gallery.** Landscapes, Seascapes, Cities, Night sky and Paintings, from Wikimedia Commons' community-chosen Featured Pictures. Your pick is saved locally, credited to its photographer, and works offline. You can also upload your own picture or pick a solid color.
- **Windows 8 parallax.** The wallpaper slides more slowly than the tiles as you scroll.
- **Ten offline games.** Solitaire, Minesweeper, Sudoku (with a daily puzzle), Cat Nap (a cat logic puzzle with a daily puzzle), 2048, Five Letters (a daily word game), Pairs (animal memory match), Snake, Blocks and Bricks. Progress and best scores are saved as you play. Lost your Games folder? **+ → Add a game → All games** brings it back.
- **Sync across your computers** (optional): tiles, folders, notes and settings follow you to every computer where you're signed in to Chrome, through Chrome's own sync. Pictures you upload stay on the computer you added them on.
- **English and Persian (فارسی).** In Persian, menus and settings flow right to left and the clock uses the Persian calendar; the tile grid keeps its layout. Personalize → Language.
- **Type to search.** Start typing anywhere to filter your tiles. Enter opens the first match; Shift+Enter searches the web.
- **Keyboard control.** Arrow keys move between tiles, Enter opens one, Esc goes back out of a folder. Hold Alt to see numbers on the first nine tiles; Alt+1 to 9 opens them.
- **Terminal.** Press ` (or + → Terminal) for shell commands over Start (`~`) and your Chrome bookmarks (`/bookmarks`): `ls`, `cd`, `tree`, `find`, `cat`, `open` (a site, note or game; `open .` for a whole folder), with Tab completion and history. Read-only. Try `snow`, `countdown` and `fortune` too.
- **Open all.** Right-click a folder → Open all opens every site in it as tabs, or all in a new window.
- **Recently closed** (optional widget): the last tabs you closed, one click to bring one back.
- **Personalize** fonts, tile size, animations, flip-on-open, clock format, units and more. Export and import a backup of everything.

| Folders | Personalize |
| --- | --- |
| ![Games folder](docs/screenshots/folder.png) | ![Personalize panel](docs/screenshots/personalize.png) |

| Cat Nap | Pairs | Solitaire |
| --- | --- | --- |
| ![Cat Nap](docs/screenshots/catnap.png) | ![Pairs](docs/screenshots/pairs.png) | ![Solitaire](docs/screenshots/solitaire.png) |

| Five Letters | Minesweeper |
| --- | --- |
| ![Five Letters](docs/screenshots/five-letters.png) | ![Minesweeper](docs/screenshots/minesweeper.png) |

> The screenshots were taken without internet access, so tiles show letters. Once installed, they show each site's icon.

## Install

Metro Start isn't on the Chrome Web Store yet. To install it from this repository:

1. Download or clone this repository (**Code → Download ZIP**, then unzip it).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. Open a new tab. If Chrome asks whether to keep the new tab page, choose **Keep it**.

To update, replace the folder with the new version and click the reload icon on the extension's card in `chrome://extensions`.

## Using it

- **Add** tiles, folders and games with the **+** button, or right-click empty space.
- **Right-click a tile** to edit it, resize it, move it to any folder, or delete it.
- **Personalize** (gear icon) holds the background, wallpaper gallery, tile options, clock and weather, widgets and backup.
- **Games:** Esc or the back arrow returns to Start. Arcade games pause when you switch tabs, and P pauses them too.

## Permissions

| Permission | Why |
| --- | --- |
| `storage`, `unlimitedStorage` | Saves your tiles, settings, pictures and game progress in your Chrome profile. |
| `favicon` | Falls back to Chrome's saved site icons. |
| `geolocation` | Weather for where you are. You can pick a city instead. |
| `search` | Shift+Enter searches with your default search engine. |
| `offscreen` | Plays your music and radio in Chrome's hidden page for extensions, so it keeps playing after you leave Start. |
| `bookmarks` (optional) | Asked only when you import bookmarks or go to `/bookmarks` in the terminal. |
| `alarms`, `notifications` (optional) | Asked the first time you give a note an alarm, so Chrome can ring it even when no new tab is open. |
| `tabs`, `tabGroups` (optional) | Asked each time you use Save open tabs; read once and given back right after. |
| `sessions` (optional) | Asked when you turn on the Recently closed tabs widget. |
| Site access (optional) | Asked only when needed: for the sites you're importing (to fetch sharp icons, given back right after), and for the News and Markets widgets. |

See [PRIVACY.md](PRIVACY.md) for what is sent where.

## Project layout

| Path | What it is |
| --- | --- |
| `manifest.json` | Extension manifest (Manifest V3); overrides the new tab page |
| `newtab.html`, `styles.css` | Page markup and Metro styling |
| `app.js` | Tiles, folders, drag and drop, editor, menus, settings, search, import, games screen |
| `store.js` | Storage (`chrome.storage.local`, or `localStorage` when the page is opened directly) |
| `weather.js` | Weather and city search (Open-Meteo) |
| `widgets.js` | News and Markets widgets |
| `wallpapers.js` | Wallpaper gallery (Wikimedia Commons) |
| `games/` | The ten games; `core.js` holds shared helpers |
| `tests/` | Automated browser tests (Playwright) |
| `docs/screenshots/` | Images used in this README |

There's no build step: the files are loaded as they are.

## Tests

The `tests/` folder has an automated suite that drives the page in Chromium with Playwright and checks tiles, folders, drag and drop, bookmark import, widgets, weather, games, backups and parallax. All network calls are simulated, so it runs offline. See [tests/README.md](tests/README.md).

## Services used

- **Weather:** [Open-Meteo](https://open-meteo.com/) (no key); city names from [BigDataCloud](https://www.bigdatacloud.com/)'s free reverse geocoding.
- **News:** Google News RSS, or a feed you choose.
- **Markets:** Yahoo Finance's chart data. It's unofficial, may be delayed, and could stop working; the widget says so if it does.
- **Wallpapers:** [Wikimedia Commons](https://commons.wikimedia.org/) Featured Pictures. Each picture keeps its own license, and its credit is shown on screen.
- **Site icons:** Google's favicon service, the sites themselves during bookmark import, and Chrome's local icon cache.

## Credits

- The Five Letters word list is derived from the Hunspell en_US dictionary, built from SCOWL by Kevin Atkinson and others. See [games/WORDLIST-LICENSE.txt](games/WORDLIST-LICENSE.txt).
- Windows, Windows 8 and Metro are associated with Microsoft. This project is an independent tribute and is not affiliated with or endorsed by Microsoft.

## License

[MIT](LICENSE) © 2026 Alireza Farmad
