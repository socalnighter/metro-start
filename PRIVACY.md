# Privacy

Metro Start has no account, no server of its own, no analytics and no tracking.

## What stays on your computer

Your tiles, folders, settings, uploaded pictures, chosen wallpaper and game progress are stored in your Chrome profile (`chrome.storage.local`). They never leave your computer unless you export a backup yourself, or turn on **Sync across my computers**, which stores a compressed copy of your tiles, folders, notes and settings in Chrome's own sync storage for your Google account (pictures you upload and game progress stay on this computer).

## What is sent to other services

Metro Start talks directly to these services, and only for the features you use:

| Feature | Service | What it sends |
| --- | --- | --- |
| Weather | Open-Meteo | Your approximate coordinates, or the city you chose |
| Weather (city name) | BigDataCloud | Your coordinates; without them, the service estimates your location from your internet connection |
| City search | Open-Meteo geocoding | The city name you type |
| News widget | Google News, or your own feed | A request for the headlines feed |
| News feed tiles | The news sites you add | A request for each site's feed (and, when you add a site by its address, its home page to find the feed). Story pictures load from the news sites |
| More weather places | Open-Meteo | The coordinates of the cities you add |
| Markets widget | Yahoo Finance | The stock symbols you chose |
| Sync across computers (off unless you turn it on) | Chrome sync, through your Google account | Your tiles, folders, notes and settings, compressed, stored by Chrome's own sync like your bookmarks. Pictures you upload and game progress stay on the computer |
| Wallpaper gallery | Wikimedia Commons | Requests for the gallery list and the pictures you view or pick |
| Site icons | Google's favicon service | The website addresses of your tiles |
| Bookmark import (sharp icons) | The websites you import | A normal page request to each site, without your cookies |
| Radio | The station you play | A request for its audio stream, straight to that broadcaster |
| Lyrics (only when you open lyrics for a song, after you say OK) | LRCLIB (lrclib.net), an open lyrics library | The song's title, artist, album and length |
| Album covers and details (only after you say OK) | MusicBrainz and the Cover Art Archive (pictures are served by the Internet Archive) | The names of albums without a cover and their artists |
| Radio station search and logos | radio-browser.info, an open list of stations | What you type in the station search, and the addresses and names of your stations to find their logos. Logos load from each station's own site |

Like any web request, these services can see your IP address. No request includes your name, email, browsing history or bookmarks.

## Music

When you choose a music folder, Metro Start reads the songs in it (their titles, artists, albums and cover pictures, from the files themselves) and keeps that list and small cover pictures in your browser, so the library opens quickly. Your music files are never uploaded or copied anywhere; songs play straight from the folder on your computer. The folder, the list and your queue stay on this computer and are not synced. Lyrics and covers that Metro Start finds are kept in this browser with the library; your music files are never changed. Stations you add to the radio are saved with your settings (and synced if you turned sync on).

## Alarms

When you give a note an alarm, Metro Start's background script asks Chrome (`chrome.alarms`) to wake it at that time and shows a Chrome notification (`chrome.notifications`) with the note's first lines. This all happens on your computer; nothing is sent anywhere.

## Open tabs

When you use **Save open tabs**, Metro Start asks Chrome for permission to see your tabs (`tabs`, `tabGroups`), reads the addresses and titles of the tabs in your normal windows once, and gives the permission back right away. The tabs you choose are saved as tiles on your computer like any other tile; nothing is sent anywhere. Private (Incognito) windows are never read.

## Terminal

The terminal reads your tiles, and, if you go to `/bookmarks` and allow it, your Chrome bookmarks, to list and open them. It only reads; it never changes or sends them anywhere. Your past commands are kept on this computer so ↑ can bring them back.

## Recently closed

If you turn on the **Recently closed tabs** widget, Metro Start asks Chrome for the `sessions` permission and reads the titles and addresses of the last few tabs and windows you closed, to list them at the bottom of Start. They are only shown, never stored or sent anywhere.

## Permissions

The bookmarks, tabs, tab groups, sessions, alarms and notifications permissions and site access for imports and widgets are optional. Chrome asks for them only when you use those features (bookmarks when you import bookmarks or open them in the terminal; alarms and notifications the first time you set an alarm; tabs and tab groups each time you save your open tabs, given back right after; sessions when you turn on Recently closed tabs), and site access for icon fetching is given back as soon as the import finishes. You can review or remove permissions at any time in `chrome://extensions`.
