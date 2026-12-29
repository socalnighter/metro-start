# Changelog

## 1.25.0
- Synced lyrics: Now playing has a lyrics button (or press L). The song, cover and controls move to the left and the words scroll on the right in time with the song: the line being sung is big and marked in magenta, lines already sung fade, and selecting a line jumps there. Bigger text, and a nudge (±0.5 s, kept per song) for words that come early or late. Lyrics stay on for the next songs until you turn them off.
  - Where lyrics come from: a .lrc file next to the song (same name), lyrics stored inside the song (MP3 USLT or a TXXX "lyrics" frame, M4A, FLAC, OGG and Opus), or LRCLIB, a free, open lyrics library, looked up only when you open lyrics for a song, and only after Chrome asks for your OK once. Only the song's title, artist, album and length are sent. Lyrics found are kept in this browser so they're not looked up again. Plain (unsynced) lyrics show as a page you can scroll; instrumentals and songs with no lyrics say so.
- Covers and details for your albums: albums without a cover get one from MusicBrainz and the Cover Art Archive (500px, kept small in this browser), and a missing year or genre is filled in. Matches must be the same album by the same artist; what your files say is never replaced, and your files are never changed. It runs in the background after you say OK (a one-line offer in your library, or Find missing covers and details in the folder menu), at MusicBrainz's pace of one request a second, and each album is looked up once a month at most. Stop finding covers and details turns it off.
- Change cover…: pick your own picture for any album, on its page.
- Album pages show the genre.

## 1.24.1
- Find any station: radio has a search box. Type a station's name, call letters, city or a style, and Metro Start looks it up in radio-browser.info, a free, open, community-kept list of stations. Results show each station's logo, place, style and quality; select one to listen and + to keep it in your stations. Only stations with a secure (https) stream that Chrome can play are shown. The first time, Chrome may ask for your OK to reach the list.
- Station logos: stations, including the ones you added before, show their logo on their tile, the Music tile, the mini player and Now playing. Logos are looked up once and kept on this computer.
- Stations you add get a Metro colour of their own instead of grey.
- Three Los Angeles stations join the presets: 102.7 KIIS FM (pop), ALT 98.7 (alternative rock) and KFI AM 640 (news and talk), with new pop, rock and talk filters. Filters only show the styles you have stations for.
- Esc in a station search goes back to your stations.
- A new Add a station: a tile the same size as the stations opens a panel under them. Paste a stream address and Metro Start checks it (plain http, playlist files and typos are explained), finds the station in the list to fill in its name and logo, and shows a preview card where you can Listen first and then Add to my stations. Pasting an address into the search box opens it too, and Esc closes it.
- Add to my stations: when a station you found is playing, its tile, Now playing and the playing bar have an Add to my stations button, and the mini player on Start has a +. Once it's kept they say In my stations.
- Switching stations or songs quickly no longer counts the one you left as a failure, and a station that won't play no longer leaves a warning on the extensions page (the station's tile already says it isn't playing).
- The playing station's label now switches from Tuning in… to Live · playing as soon as the sound starts.
- Station logos and search ask first: the station list doesn't answer extensions directly, so Metro Start now asks for Chrome's OK (an optional permission for radio-browser.info) the first time you search, or from a one-line offer in radio, and sends nothing to it before that. This stops the "blocked by CORS policy" errors on the extensions page.

## 1.24.0
- New: a music player, in the style of the Zune player. A large Music tile is added to Start once (delete it and it stays deleted; + → Music brings it back).
  - Your own music: choose the folder where you keep your songs. Metro Start reads each song's title, artist, album, album artist, track and disc number, genre, year, length and cover picture from the file itself (MP3 with ID3v2 or ID3v1, M4A/AAC/ALAC, FLAC, OGG Vorbis and Opus; WAV by its name), or uses a cover.jpg/folder.jpg in the album's folder. Songs without tags are named from their folders (Artist/Album/01 Title). The library is kept in this browser, so it opens instantly; "Look for new songs" reads only what changed. The files stay on your computer.
  - The player: a huge lowercase "music" header with artists · albums · songs · radio. Albums as a grid of covers, artists with their albums, every song A–Z, album pages with play and shuffle, shuffle all, and per-song Play next, Add to queue, Go to album and Go to artist.
  - Now playing: the cover blurred into the background, the artist's name set huge and drifting, a big cover, seek bar, shuffle, previous, play/pause, next, repeat (all / one), volume and up next (pick a song to jump to it).
  - It keeps playing when you leave Start: the music plays in Chrome's hidden page for extensions (the new `offscreen` permission, which Chrome shows no warning for), so you can open sites or close the tab. Every new tab shows the song on the Music tile and in a mini player in the bottom bar, and where you were (queue, song and position) is kept for next time.
  - Internet radio: nine stations to start with (Radio Paradise and its Mellow mix, SomaFM Groove Salad and Drone Zone, KEXP, FIP, Jazz24, Classical California KUSC, WQXR), filters (chill, eclectic, jazz, classical, my stations), and Add a station with any https:// stream address. Your stations sync with your settings.
  - Keyboard shortcuts for play/pause, next and previous that work from anywhere: set them at chrome://extensions/shortcuts.
  - Space plays and pauses in the player; Esc goes back a step.
- What's new for 1.24.0, and Persian translations for the player.

## 1.23.1
- Fixed: in the terminal, a long listing (ls, tree, help) ran off the bottom of the panel and couldn't be scrolled. The output area now scrolls and always shows the newest lines.
- Fixed: Tab completion with folder names that have spaces. "cd Work S" + Tab completed the wrong word ("Social") and "cd Wo" + Tab left a stray backslash. Now everything after the command counts as one name, so "cd Work S" + Tab gives "cd Work Stuff/", without quotes or backslashes (typing them still works).

## 1.23.0
- New: a terminal for Start and your bookmarks. Press ` (the key above Tab) or Ctrl+`, type > in the search box, or choose + → Terminal. `~` is Start and `/bookmarks` is your Chrome bookmarks (Chrome asks for the bookmarks permission the first time you go there).
  - `ls` (and `ls -l` with addresses and numbers), `cd` (with `..`, `~`, `-` and paths like `"Bookmarks bar/Dev"`), `pwd`, `tree`, `find`, `cat` for a note's text, `open` a site, note, game or news feed by name, part of a name or number (in a new tab; `-h` opens it in place of Start), `open .` for every site in a folder (`-w` in a new window; more than 20 asks for `-y`), `history`, `clear`, `help`, `exit`.
  - Tab completes commands and names (twice lists the choices), ↑ and ↓ go through past commands (kept between visits), quotes and backslash-spaces work for names with spaces, mistyped commands get "did you mean…?", and names in a listing can be clicked.
  - Read-only: `mkdir`, `rm`, `mv` and the like explain that the terminal only looks and opens. Nothing typed runs as code.
- New: holiday extras in the terminal: `snow` (snow falls over Start; again to stop), `countdown` (a live countdown to the New Year) and `fortune` (a random Metro Start tip).
- What's new for 1.23.0, and Persian translations for the terminal.

## 1.22.1
- Fixed: the Expand button on a note sometimes needed two or three clicks. If you were typing in the note, the first click closed the typing box and redrew the tile, which lost the click. Now one click opens it, with what you typed.
- New: lock a note (right-click → Lock note, or the Lock button in the expanded note). A locked note shows a padlock; clicking it ticks checklist items (anywhere on the item's line, not just the box) and opens links and places, but never starts typing. To edit it, use Expand or right-click → Unlock note.
- Changed: a checklist box is easier to hit; clicks just around it count too.

## 1.22.0
- New: Markdown in notes. `# headings`, `**bold**`, `*italic*`, `~~struck out~~`, `` `code` ``, `- lists`, `1. numbered lists`, `[links](https://…)`, `> quotes` and `---` lines show formatted on the tile whenever you're not typing. Formatting is built as page elements, never as HTML, so nothing typed or pasted into a note can run. Ctrl+B and Ctrl+I add bold and italic while typing.
- New: checklists. Start a line with `- [ ]` and tick it right on the tile (it doesn't open the note for typing); the corner shows "2 of 5 done", green when everything is done.
- New: date and place tags. `[date: Friday 3pm]` shows as a chip with the day, time and "in 5 days", orange when it's within a day and red once it's overdue (greyed out on a ticked checklist item). Words like "Friday" and "tomorrow" are saved as the actual date when you finish typing, so the date doesn't move on. `[place: Costco, Tustin]` shows as a chip that opens Google Maps in a new tab. In Persian, تاریخ and مکان work too. Dates in the text don't set alarms; only the note's own time does.
- New: a note's first place goes along as the location when you add it to Google Calendar, Outlook.com or a calendar file, and shows in its alarm notification. Text sent to calendars has the Markdown taken out, and a calendar file uses the note's own alarm. Imported calendar events with a location get a place chip.
- New: more room for notes. New notes start wide, long notes scroll inside the tile, notes can be up to 8,000 characters, and the Expand button (top corner of a note, or right-click → Expand) opens a big editor: formatting buttons (bold, italic, heading, list, checklist, Insert date, Insert place), a Formatting cheat sheet, and the finished note beside what you type.
- New: Open all. Right-click a folder → Open all (with the count) opens every site in it and its subfolders as tabs, or Open all in a new window. Sites in a folder twice open once. With more than 20, Start asks first.
- New: Recently closed. Personalize → Widgets → Recently closed tabs shows the last tabs and windows you closed in the bottom bar; one click brings one back. Chrome asks for the sessions permission when you turn it on.
- New: keyboard control. Arrow keys move between tiles (the down arrow from the search box goes to the results), Enter opens one, Esc goes back out of a folder. Hold Alt to see numbers on the first nine tiles and press Alt+1 to 9 to open them (Alt, so typing digits still searches, for example "2048").
- New: What's new for 1.22.0 lists all of these, with a Show me that opens a sample checklist note, expanded, with the formatting help.
- Fixed: the Save open tabs list and the expanded note's preview are no longer run through the Persian translator (a page called "Settings" could show up translated).

## 1.21.0
- New: save your open tabs as tiles. + → Save open tabs lists the tabs in every window (this window first), with checkboxes; Chrome's own pages, private windows and pages open twice are left out, and tabs already on Start are marked and unticked. Save puts them in a new folder named after the date (rename it if you like), with a folder for each window and a folder for each Chrome tab group, in the group's name and color. Turn on "Close these tabs after saving" to close the saved tabs too. Undo removes the folder. From inside an open folder, the tabs are saved there.
- Chrome asks for permission to see your tabs the first time; Metro Start reads them once and gives the permission back right away.
- What's new now only shows news up to the version you have, and the Personalize link shows the last few versions' news.

## 1.20.0
- New: alarms for notes. A note with a time can ring at the time, 5, 10, 15 or 30 minutes before, an hour before or a day before (tile editor → Alarm, or right-click → Alarm). Chrome shows the alarm as a notification with Snooze 10 min and Done, even when no new tab is open, as long as Chrome is running; alarms missed while the computer slept ring when it wakes (up to an hour late). All-day notes ring at 9 AM. Chrome asks once for permission to show notifications; without it, alarms ring on the Start page while one is open. A soft chime plays on the page; Personalize → Notes and events → Alarm sound turns it (and the notification sound) off.
- New: imported calendar events keep their own reminders as alarms (rounded to the nearest choice). Fixed: an event's reminder text could replace its description when importing.
- New: drag to delete. While you drag a tile, a trash appears at the bottom of the screen (also inside folders); drop the tile on it to delete it. Undo brings it back.
- New: past events tidy themselves up. Once a one-time event is over (marked done and its time has passed, or an imported event more than a day ago), it moves into a Past events folder, with Undo. Personalize → Notes and events chooses Keep it, Move to Past events (the default) or Delete it. Notes without a time, repeating notes and your own overdue to-dos are never touched, and an event you move out of Past events stays where you put it.
- New: What's new. After an update with new features, a short band shows what changed, once on each computer (versions you skipped are combined), with Show me buttons. New installs get a short welcome instead. Personalize has a What's new link to see it again.
- Changed: the menu item is now just "Import calendar events".
- Fixed: after dropping a tile in some places, Start could think a drag was still going on.

## 1.19.0
- New: import calendar events. + → Import calendar events (.ics)… reads a calendar file exported from Google Calendar, Outlook, Apple Calendar and others. Pick the events you want (upcoming ones are listed by time; past ones too if you ask), and each becomes a note with its time, place and description, in a folder named after the calendar. Time zones (including Outlook's Windows names), all-day events, to-dos and repeating events (daily, weekly, monthly such as "2nd Tuesday", yearly, with skipped dates and end dates) are understood. Importing the same file again updates those notes instead of adding copies.
- New: repeating notes. A note can repeat every day, week, month or year (tile editor → Repeat); when its time passes, or you mark it done, it moves on to the next time. Repeating notes show ↻.
- New: "Coming up" in the bottom bar: the next 3 (or 5) notes with a time, in order, shown whenever there are any. Select one to go to its note (its folder opens and the note blinks). Personalize → Widgets turns it off or switches between 3 and 5.
- Folders show notes as little calendar pages (or a note icon) in their preview.
- Notes show short day names ("Tue · 7:00 PM") so the time fits on medium tiles.

## 1.18.0
- Notes: web and email addresses in a note are now links. Click one to open it (Ctrl+click for a new tab); click anywhere else in the note to edit it.
- Notes can have a time, like a calendar event. A small calendar page and "Today · 3:00 PM · in 25 min" appear at the top of the note; it pulses when the time comes, turns red when it's overdue, and fades when you mark it done. Small note tiles show just the calendar page.
- Type a time in a note ("Dentist Friday 3pm", "tomorrow at noon", "Dec 15") and Metro Start offers it; one click adds it. Or right-click → Add a time… to pick one, all day or at a set time.
- When a note's time comes and Start is open, a reminder pops up with Snooze 10 min and Done.
- Right-click → Add to calendar sends the note to Google Calendar or Outlook.com, or saves a calendar file (.ics) for Apple Calendar, Outlook and others.

## 1.17.1
- Fixed: typing in a note lost focus after a few letters. Chrome reports saved data back with its keys in a different order, so Metro Start didn't recognize its own saves and redrew Start each time, throwing away the note box. Saves are now compared regardless of key order (which also stops needless redraws after every change), and an open note now survives a redraw with its text and cursor.
- Fixed: closing a note and quickly reopening it could lose what you typed the second time.

## 1.17.0
- New: group names. Click the space above a group to name it (Enter saves, Esc cancels); groups without a name show a faint "Name group" when you point at them.
- New: zoomed-out view. Ctrl+scroll, a trackpad pinch or the new button next to + shrinks Start so every group fits. Click a group to jump to it; drag a group onto another to move it (names move with their groups). Esc or Ctrl+scroll up comes back.
- New: note tiles. + → Add a note gives a sticky note you type into right on Start; it saves as you type, and search finds notes by their text.
- New: sync across computers (Personalize → Sync and backup, off until you turn it on). Tiles, folders, notes, group names and settings go through Chrome's own sync for the Google account signed in to Chrome. Pictures you upload stay on the computer they were added on. When turning it on, if another computer already synced, you choose which Start screen to keep. Changes made on a computer while offline aren't overwritten by an older copy.
- New: Persian (فارسی). Personalize → Language (Automatic follows Chrome's language). Menus, settings, messages and games are translated; the page flows right to left; the clock and date use the Persian calendar and digits. The tile grid keeps its layout, and your own tile names are never translated.
- Changed: another city's clock now shows its name, time zone and how far ahead or behind it is in a small tag floating above the clock, and the time slides in when you switch, so the bottom bar keeps its size.
- Fixed: in Cat Nap a crossed-out square could not be cleared (clicking it tried to place a cat and cost a heart). Now a click crosses out or clears, a double-click or right-click places a cat, and clicking a cat takes it away. Crossing out never costs a heart.

## 1.16.0
- New: a Headlines style for news feed tiles, like the Windows 8.1 News tile. A large tile shows the three newest stories, each with a small picture; wide shows two; medium shows two titles. The site's icon sits in the corner, and each headline opens its own story (Ctrl+click or middle-click for a new tab). New feed tiles start in this style as large tiles; switch any tile between Headlines and Top story with right-click → Style, or in the tile editor. When a feed has no pictures, the headlines use the tile's full width.
- Tests: the folder drag check now drags with real mouse steps, so it no longer fails now and then.

## 1.15.0
- New: make a folder by dragging one tile onto another. Hold it over the middle of the other tile for half a second until the outline says "Make a folder", then let go. The folder is named after both tiles ("Gmail + Drive"), takes the other tile's spot, size and color, and nothing else moves. Undo splits them again. Works inside folders too (it makes a subfolder). A quick drop, or a drop near a tile's edge, still just moves the tile.

## 1.14.1
- Start now uses as many rows as fit on your screen (up to 12) instead of always 6, so a large tile can go under another large tile. Tiles you've already placed keep their spots.
- Fixed a harmless error when saving the tile editor right after typing an address.

## 1.14.0
- New: news feed tiles. Add one from **+ → Add a news feed** (BBC News, NPR, The New York Times, The Guardian, The Verge, Ars Technica, Google News), or paste any site's address and Metro Start finds its feed. Large, wide and medium tiles show the newest story's photo and headline; small tiles show the site's icon and a count of new stories. Tiles don't flip or rotate; they update quietly every 20 minutes and keep the last stories for when you're offline. Right-click → **All headlines** shows the latest stories with thumbnails.
- New: more clocks. Scroll over the clock (or use the arrow keys) to switch between your own time and other cities. Starts with Los Angeles, New York, UTC and New Delhi (IST); add any city or remove these in Personalize. A clock in your own time zone is skipped.
- New: more weather places. Add cities in Personalize, then scroll over the weather to switch between them and your location.

## 1.13.0
- The right-click menu is now short, with submenus. "Move to folder" opens a list of your folders, and folders that have subfolders open their own submenu, so Delete is always on screen. Submenus open on hover or click, and work with the arrow keys (→ opens, ← goes back, Esc closes).
- "Add a game" in the + menu is a submenu too.
- New default tiles (for new installs, or Personalize → Reset): Google sites are grouped in a Google folder, and streaming and music services (Netflix, YouTube, Hulu, Max, Disney+, Prime Video, Apple TV+, Spotify, Twitch) are in an Entertainment folder.

## 1.12.3
- Fixed: tiles inside folders were stacked in one narrow column. Folders now use the full width of the window.
- Fixed: tiles inside folders snapped back after being moved or resized. Like the Start screen, a folder now keeps each tile on the square you put it on, shows an outline while dragging, and moves tiles that are in the way to the nearest free space.

## 1.12.2
- Fixed: a tile dropped in the empty space beside or below your tiles snapped back. The whole Start area now accepts drops, and dragging near the left or right edge scrolls.
- Fewer entries on the extension's Errors page: weather problems are logged as information, and bookmark-import icon lookups no longer follow redirects to other sites (which Chrome reported as errors).

## 1.12.1
- Fixed: tiles snapped back after being moved or resized. Tiles now keep the exact square you put them on. While dragging, an outline shows where the tile will land, and any tile in the way moves to the nearest free space. Resizing keeps the tile's corner in place.
- Fixed: making several changes quickly could briefly bring back an older layout.

## 1.12.0
- New tile design: the site's icon at the top left, its name in bold beside it, and its address underneath.
- Tiles always appear in your order: they flow left to right and top to bottom in groups, like Windows 8, instead of jumping ahead to fill gaps.
- Bookmark import keeps your bookmarks' order, and bookmarks with long names get double-width tiles (can be turned off).
- Erase-and-import keeps your games by default. New "All games" option (and a button in Personalize) brings the Games folder back or fills in missing games.
- New games: Cat Nap, a cat logic puzzle with a daily puzzle, and Pairs, an animal memory match.

## 1.11.1
- Store-ready icon (96×96 artwork with transparent padding) and updated description.

## 1.11.0
- Windows 8 parallax: the wallpaper slides more slowly than the tiles as you scroll. Can be turned off in Personalize.

## 1.10.0
- Wallpaper gallery with Landscapes, Seascapes, Cities, Night sky and Paintings from Wikimedia Commons Featured Pictures. Picks are saved locally and credited on screen.

## 1.9.0
- New games: Five Letters (daily word game with practice words), Snake, Blocks and Bricks.

## 1.8.1
- Flipping tiles on open is now off by default.

## 1.8.0
- Games: Solitaire, Minesweeper, Sudoku (with a daily puzzle) and 2048, with saved progress and best scores.
- Optional flip animation when opening a tile.

## 1.7.0
- Folder tiles have a tab, a folder icon and a chevron so they stand out from sites.
- News and Markets widgets in the bottom bar.
- Bookmark import can erase Start first; import options are stacked.

## 1.6.0
- Nested folders, with a path you can click and Esc to go up a level.

## 1.5.0
- Bookmark import fetches sharp icons from each website, or uses the icon Chrome saved.

## 1.4.x
- Rounded (Nunito) or Metro (Segoe UI) font.
- Weather falls back to an approximate location and explains errors.
- Fixed the icon options in the tile editor.

## 1.3.0
- Removed live tiles.

## 1.1.0
- Import Chrome bookmarks as tiles and folders.

## 1.0.0
- First version: tiles in four sizes, folders, drag and drop, backgrounds, clock and weather, type to search, backup.
