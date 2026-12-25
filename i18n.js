'use strict';
/* Languages. English is written straight into the page and scripts; for another language this file translates
   what's shown, as it appears: exact strings, then patterns with {placeholders} (for messages with names or numbers),
   then sentence by sentence. User content (tile names, headlines, cities, bookmarks) is never translated.
   Persian also turns the page right to left; the tile grid keeps its layout so positions and dragging work the same. */
const I18N = (() => {
  const LANGS = { en: 'English', fa: 'فارسی' };
  const RTL = new Set(['fa']);
  let lang = 'en';

  // ---- Persian
  const FA = {
    // page and header
    'New Tab': 'زبانه جدید',
    'Start': 'شروع',
    'Start typing to find a tile or search the web': 'برای یافتن کاشی یا جستجوی وب تایپ کنید',
    'Search': 'جستجو',
    'Enter opens the first tile. Shift+Enter searches the web.': 'Enter نخستین کاشی را باز می‌کند. Shift+Enter در وب جستجو می‌کند.',
    'See all groups (Ctrl+scroll)': 'دیدن همه گروه‌ها (Ctrl+پیمایش)',
    'Zoom out to see all groups': 'کوچک‌نمایی برای دیدن همه گروه‌ها',
    'Add a tile or folder': 'افزودن کاشی یا پوشه',
    'Personalize': 'شخصی‌سازی',
    'Personalize…': 'شخصی‌سازی…',
    'Clock': 'ساعت',
    'Weather': 'آب‌وهوا',
    'Loading weather…': 'در حال دریافت آب‌وهوا…',
    'News': 'اخبار',
    'Markets': 'بازارها',
    'Back to Start': 'بازگشت به شروع',
    'Your Start screen is empty. Select + to add a tile or import your bookmarks.': 'صفحه شروع شما خالی است. برای افزودن کاشی یا وارد کردن نشانک‌ها + را انتخاب کنید.',
    'No tiles match “{q}”. Press Enter to search the web.': 'هیچ کاشی‌ای با «{q}» جور نیست. برای جستجو در وب Enter بزنید.',

    // folders
    'Folder path': 'مسیر پوشه',
    'Folder name': 'نام پوشه',
    'Add…': 'افزودن…',
    'Done': 'تمام',
    'This folder is empty. Add a tile or folder, or drag one onto this folder’s tile.': 'این پوشه خالی است. کاشی یا پوشه‌ای اضافه کنید، یا یکی را روی کاشی این پوشه بکشید.',
    'Drag a tile outside this band to move it back to Start.': 'برای بردن کاشی به صفحه شروع، آن را بیرون از این نوار بکشید.',
    'Drag a tile outside this band to move it to “{f}”.': 'برای بردن کاشی به «{f}»، آن را بیرون از این نوار بکشید.',
    'Moved “{x}” to “{y}”': '«{x}» به «{y}» منتقل شد',
    'Moved “{x}” to Start': '«{x}» به صفحه شروع منتقل شد',
    'A folder can’t go inside itself.': 'پوشه نمی‌تواند داخل خودش برود.',
    'Folder': 'پوشه',
    'New folder': 'پوشه جدید',
    'Edit folder': 'ویرایش پوشه',
    'Untitled folder': 'پوشه بی‌نام',
    'Made the folder “{x}”': 'پوشه «{x}» ساخته شد',

    // right-click menu
    'Add a tile': 'افزودن کاشی',
    'Add a folder': 'افزودن پوشه',
    'Add a note': 'افزودن یادداشت',
    'Add a news feed': 'افزودن خبرخوان',
    'Add a game': 'افزودن بازی',
    'Import bookmarks…': 'وارد کردن نشانک‌ها…',
    'All games (Games folder)': 'همه بازی‌ها (پوشه بازی‌ها)',
    'Add one game': 'افزودن یک بازی',
    'Another site…': 'سایتی دیگر…',
    'Open': 'باز کردن',
    'Play': 'بازی',
    'Play {x}': 'بازی {x}',
    'Edit note': 'ویرایش یادداشت',
    'Open top story': 'باز کردن خبر اصلی',
    'All headlines': 'همه تیترها',
    'Style': 'سبک',
    '✓ Headlines': '✓ تیترها',
    '✓ Top story': '✓ خبر اصلی',
    'Headlines': 'تیترها',
    'Top story': 'خبر اصلی',
    'Open site': 'باز کردن سایت',
    'Open in new tab': 'باز کردن در زبانه جدید',
    'Edit…': 'ویرایش…',
    'Move up to “{x}”': 'انتقال به بالا، به «{x}»',
    'Move out of folder': 'بیرون بردن از پوشه',
    'Move to folder': 'انتقال به پوشه',
    'Into “{x}”': 'به داخل «{x}»',
    'Delete': 'حذف',
    'Drop here to delete': 'برای حذف اینجا رها کنید',
    'Delete “{x}”': 'حذف «{x}»',
    'Delete folder': 'حذف پوشه',
    'Deleted “{x}”': '«{x}» حذف شد',
    'Undo': 'واگرد',
    'Size': 'اندازه',
    'Small': 'کوچک',
    'Medium': 'متوسط',
    'Wide': 'پهن',
    'Large': 'بزرگ',
    'Make a folder': 'ساخت پوشه',

    // group names and zoom
    'Name group': 'نام گروه',
    'Name this group': 'نام‌گذاری این گروه',
    'Rename this group': 'تغییر نام این گروه',
    'Group name': 'نام گروه',
    'Group {x}. Select to rename': 'گروه {x}. برای تغییر نام انتخاب کنید',
    '{x}. Select to go there': '{x}. برای رفتن به آن انتخاب کنید',
    'Group {n}. Select to go there': 'گروه {n}. برای رفتن به آن انتخاب کنید',

    // tile editor
    'Edit tile': 'ویرایش کاشی',
    'Edit game tile': 'ویرایش کاشی بازی',
    'Edit news feed': 'ویرایش خبرخوان',
    'Tile type': 'نوع کاشی',
    'Link': 'پیوند',
    'News feed': 'خبرخوان',
    'Web address': 'نشانی وب',
    'Site or feed address': 'نشانی سایت یا خبرخوان',
    'bbc.com, or a feed’s address': 'bbc.com یا نشانی خبرخوان',
    'Name': 'نام',
    'Uses the site name if left blank': 'اگر خالی بماند، نام سایت به کار می‌رود',
    'Tile size': 'اندازه کاشی',
    'News feed tile style': 'سبک کاشی خبرخوان',
    'Color': 'رنگ',
    'Color {c}': 'رنگ {c}',
    'Pick any color': 'انتخاب هر رنگ',
    'Icon': 'نماد',
    'Site icon': 'نماد سایت',
    'Letter': 'حرف',
    'Your picture': 'تصویر شما',
    'Paste a picture URL, or upload one': 'نشانی یک تصویر را جای‌گذاری کنید یا تصویری بارگذاری کنید',
    'Using your uploaded picture': 'از تصویر بارگذاری‌شده شما استفاده می‌شود',
    'Upload…': 'بارگذاری…',
    'Fill the whole tile': 'پر کردن کل کاشی',
    'Cancel': 'لغو',
    'Save': 'ذخیره',
    'Preview': 'پیش‌نمایش',
    'New tile': 'کاشی جدید',
    'Enter a web address, like youtube.com': 'یک نشانی وب وارد کنید، مانند youtube.com',
    'Enter a site or feed address, like bbc.com': 'نشانی یک سایت یا خبرخوان وارد کنید، مانند bbc.com',
    'That file isn’t a picture Chrome can read.': 'کروم نمی‌تواند این پرونده را به عنوان تصویر بخواند.',

    // notes
    'Note': 'یادداشت',
    'Today': 'امروز',
    'Tomorrow': 'فردا',
    'Yesterday': 'دیروز',
    'Now': 'اکنون',
    'now': 'اکنون',
    'today': 'امروز',
    'all day': 'تمام روز',
    'in {n} min': '{n} دقیقه دیگر',
    'in {n} h': '{n} ساعت دیگر',
    'in {n} days': '{n} روز دیگر',
    'in {n} day': '{n} روز دیگر',
    '{n} min ago': '{n} دقیقه پیش',
    '{n} h ago': '{n} ساعت پیش',
    '{n} days ago': '{n} روز پیش',
    '{n} day ago': '{n} روز پیش',
    'Add time': 'افزودن زمان',
    'Add this time to the note': 'افزودن این زمان به یادداشت',
    'Added the time {x}': 'زمان {x} اضافه شد',
    'Add a time…': 'افزودن زمان…',
    'Change the time…': 'تغییر زمان…',
    'Mark as done': 'علامت انجام‌شده',
    'Mark as not done': 'برداشتن علامت انجام‌شده',
    'Add to calendar': 'افزودن به تقویم',
    'Calendar file (.ics)': 'پرونده تقویم (.ics)',
    'Remove the time': 'حذف زمان',
    'Snooze 10 min': 'یادآوری ۱۰ دقیقه بعد',
    "Bookmarks": "نشانک‌ها",
    "Bookmarks need Metro Start installed as an extension.": "نشانک‌ها فقط وقتی مترو استارت به‌صورت افزونه نصب باشد در دسترس‌اند.",
    "Metro Start needs permission to read your bookmarks. Type cd /bookmarks again and choose Allow.": "مترو استارت برای خواندن نشانک‌ها اجازه لازم دارد. دوباره cd /bookmarks را بنویسید و «اجازه» را بزنید.",
    "cd: no previous folder": "cd: پوشهٔ قبلی‌ای نیست",
    "No such folder: {x}": "چنین پوشه‌ای نیست: {x}",
    "That folder is gone.": "این پوشه دیگر وجود ندارد.",
    "“{x}” could be: {list}": "«{x}» می‌تواند این‌ها باشد: {list}",
    "No such folder or item: {x}": "چنین پوشه یا موردی نیست: {x}",
    "did you mean {x}?": "منظورتان {x} بود؟",
    "Not a folder: {x}": "پوشه نیست: {x}",
    "(empty)": "(خالی)",
    "note": "یادداشت",
    "game": "بازی",
    "{n} items": "{n} مورد",
    "try open {x}": "open {x} را امتحان کنید",
    "… and more": "… و بیشتر",
    "No sites to open here.": "اینجا سایتی برای باز کردن نیست.",
    "That’s {n} tabs. Add -y to open them all: {cmd}": "این {n} زبانه است. برای باز کردن همه ‎-y‎ را اضافه کنید: {cmd}",
    "Opening {n} sites…": "باز کردن {n} سایت…",
    "open: what should I open? Try ls, then open and a name or number.": "open: چه چیزی باز شود؟ اول ls را بزنید، بعد open و یک نام یا شماره.",
    "Opening {x}…": "باز کردن {x}…",
    "Can’t open {x} from here.": "{x} را از اینجا نمی‌شود باز کرد.",
    "find: what should I look for?": "find: دنبال چه بگردم؟",
    "Nothing found for “{x}”.": "چیزی برای «{x}» پیدا نشد.",
    "… and {n} more": "… و {n} مورد دیگر",
    "cat: which note?": "cat: کدام یادداشت؟",
    "Not a note: {x}": "یادداشت نیست: {x}",
    "The snow stops.": "برف بند آمد.",
    "It isn’t snowing.": "برف نمی‌بارد.",
    "❄ Let it snow. Type snow again to stop it.": "❄ برف ببارد. برای بند آمدنش دوباره snow را بنویسید.",
    "Happy New Year {y}!": "سال نو {y} مبارک!",
    "{d} days {t} until {y}": "{d} روز و {t} تا {y}",
    "Move around Start and your bookmarks. Tab completes names, ↑ and ↓ go through past commands.": "در استارت و نشانک‌ها جابه‌جا شوید. Tab نام‌ها را کامل می‌کند و ↑ و ↓ فرمان‌های قبلی را می‌آورند.",
    "you": "شما",
    "{x}: the terminal only looks and opens. To change tiles, use Start itself.": "{x}: ترمینال فقط نشان می‌دهد و باز می‌کند. برای تغییر کاشی‌ها از خود استارت استفاده کنید.",
    "Nice try. 🎅": "تلاش خوبی بود. 🎅",
    "{x}: command not found": "{x}: فرمان پیدا نشد",
    "type help": "help را بنویسید",
    "Metro Start terminal": "ترمینال مترو استارت",
    "type help to see what you can do": "help را بنویسید تا ببینید چه کارهایی می‌شود کرد",
    "List what’s here; -l adds addresses and numbers": "فهرست چیزهای اینجا؛ ‎-l‎ نشانی و شماره اضافه می‌کند",
    "Go into a folder: .. goes up, ~ is Start, - goes back, /bookmarks is Chrome’s bookmarks": "رفتن به پوشه: .. بالا می‌رود، ~ استارت است، - برمی‌گردد، ‎/bookmarks‎ نشانک‌های کروم است",
    "Show where you are": "نشان دادن جایی که هستید",
    "Show the folders and what’s in them": "نشان دادن پوشه‌ها و محتوایشان",
    "Open a site, note, game or news feed in a new tab (-h here instead)": "باز کردن سایت، یادداشت، بازی یا خبرخوان در زبانهٔ جدید (‎-h‎ برای همین‌جا)",
    "Open every site in this folder (-w in a new window)": "باز کردن همهٔ سایت‌های این پوشه (‎-w‎ در پنجرهٔ جدید)",
    "Search every folder here by name and address": "جستجو در همهٔ پوشه‌های اینجا با نام و نشانی",
    "Show a note’s text": "نشان دادن متن یادداشت",
    "Past commands, clear the screen, close the terminal": "فرمان‌های قبلی، پاک کردن صفحه، بستن ترمینال",
    "Holiday extras": "سرگرمی‌های تعطیلات",
    "Hold Alt to see numbers on your first nine tiles, then press Alt+1 to 9 to open them.": "Alt را نگه دارید تا روی نُه کاشی اول شماره ببینید و با Alt+1 تا 9 بازشان کنید.",
    "Hold one tile over another for half a second to make a folder of the two.": "یک کاشی را نیم ثانیه روی دیگری نگه دارید تا از هر دو پوشه ساخته شود.",
    "Start a line in a note with - [ ] to make a checklist you tick right on the tile.": "خطی از یادداشت را با - [ ] شروع کنید تا فهرست کاری بسازید که روی خود کاشی تیک می‌خورد.",
    "Lock a note and clicking it only ticks checklist items.": "یادداشت را قفل کنید تا کلیک فقط موارد فهرست را تیک بزند.",
    "Right-click a folder and choose Open all to open every site in it.": "روی پوشه راست‌کلیک کنید و «باز کردن همه» را بزنید تا همهٔ سایت‌هایش باز شوند.",
    "Press Ctrl and scroll to zoom out and see all your groups at once.": "Ctrl را نگه دارید و پیمایش کنید تا همهٔ گروه‌ها را یک‌جا ببینید.",
    "+ → Save open tabs turns your open tabs into a folder of tiles.": "+ ← «ذخیرهٔ زبانه‌های باز» زبانه‌های بازتان را به پوشه‌ای از کاشی‌ها تبدیل می‌کند.",
    "Scroll over the clock to see the time in other cities.": "روی ساعت پیمایش کنید تا ساعت شهرهای دیگر را ببینید.",
    "Drag a tile onto the trash at the bottom to delete it. Undo brings it back.": "کاشی را روی سطل زبالهٔ پایین صفحه بکشید تا حذف شود. «واگرد» آن را برمی‌گرداند.",
    "Type [place: somewhere] in a note for a link to the map.": "در یادداشت [place: جایی] بنویسید تا پیوندی به نقشه داشته باشید.",
    "Turn on Recently closed in Personalize to bring back tabs you closed.": "«اخیراً بسته‌شده» را در «شخصی‌سازی» روشن کنید تا زبانه‌های بسته‌شده را برگردانید.",
    "Terminal": "ترمینال",
    "Close the terminal": "بستن ترمینال",
    "Close (Esc)": "بستن (Esc)",
    "Command": "فرمان",
    "Type commands for your tiles and bookmarks": "برای کاشی‌ها و نشانک‌ها فرمان بنویسید",
    "Press ` (the key above Tab) or select + and then Terminal. Use ls to list, cd to go into folders, including /bookmarks for your Chrome bookmarks, and open to open a site. Tab completes names; ↑ brings back past commands.": "کلید ` (بالای Tab) را بزنید یا + و بعد «ترمینال» را انتخاب کنید. با ls فهرست بگیرید، با cd وارد پوشه‌ها شوید (حتی ‎/bookmarks‎ برای نشانک‌های کروم) و با open سایت را باز کنید. Tab نام‌ها را کامل می‌کند و ↑ فرمان‌های قبلی را برمی‌گرداند.",
    "Holiday extras in the terminal": "سرگرمی‌های تعطیلات در ترمینال",
    "Type snow for falling snow over Start, countdown for a live countdown to the New Year, and fortune for a tip. Happy holidays!": "snow را بنویسید تا روی استارت برف ببارد، countdown برای شمارش معکوس تا سال نو، و fortune برای یک نکته. تعطیلات خوش!",
    "New notes start wide, long notes scroll, and the Expand button opens a big editor with formatting buttons and the finished note beside it. Lock a note and clicking it only ticks items and opens links.": "یادداشت‌های جدید پهن شروع می‌شوند، یادداشت‌های بلند پیمایش می‌شوند و دکمهٔ «بزرگ کردن» ویرایشگری بزرگ با دکمه‌های قالب‌بندی و پیش‌نمایش یادداشت باز می‌کند. یادداشت را قفل کنید تا کلیک فقط موارد را تیک بزند و پیوندها را باز کند.",
    "Locked": "قفل‌شده",
    "Lock": "قفل",
    "Unlock": "باز کردن قفل",
    "Lock note": "قفل کردن یادداشت",
    "Unlock note": "باز کردن قفل یادداشت",
    "Note unlocked": "قفل یادداشت باز شد",
    "This note is locked.": "این یادداشت قفل است.",
    "Note locked: clicks tick items and open links, but won’t start typing.": "یادداشت قفل شد: کلیک موارد را تیک می‌زند و پیوندها را باز می‌کند، اما حالت نوشتن را باز نمی‌کند.",
    "Locked notes don’t start typing when you click them, so ticking checklist items is easy": "یادداشت‌های قفل‌شده با کلیک به حالت نوشتن نمی‌روند، پس تیک زدن موارد فهرست آسان است",
    "Open all ({n})": "باز کردن همه ({n})",
    "Open all in a new window": "باز کردن همه در پنجرهٔ جدید",
    "Open {n} tabs?": "{n} زبانه باز شود؟",
    "Open them": "باز کن",
    "{a} of {b} done": "{a} از {b} انجام شد",
    "Expand": "بزرگ کردن",
    "Open {x} in Google Maps": "باز کردن {x} در نقشهٔ گوگل",
    "Not done": "انجام نشده",
    "Your formatted note shows here.": "یادداشت قالب‌بندی‌شده اینجا نمایش داده می‌شود.",
    "{n} of {max} characters": "{n} از {max} نویسه",
    "Bold (Ctrl+B)": "پررنگ (Ctrl+B)",
    "Italic (Ctrl+I)": "کج (Ctrl+I)",
    "Heading": "عنوان",
    "• List": "• فهرست",
    "☐ Checklist": "☐ فهرست کارها",
    "List": "فهرست",
    "Checklist": "فهرست کارها",
    "Insert date": "درج تاریخ",
    "Insert place": "درج مکان",
    "Formatting": "قالب‌بندی",
    "Dates like “Friday” are saved as the actual date when you finish, so they don’t move on.": "تاریخ‌هایی مثل «جمعه» وقتی کارتان تمام شد به‌صورت تاریخ واقعی ذخیره می‌شوند تا جابه‌جا نشوند.",
    "line": "خط",
    "Note text": "متن یادداشت",
    "How the note looks": "ظاهر یادداشت",
    "Recently closed": "اخیراً بسته‌شده",
    "Recently closed tabs": "زبانه‌های اخیراً بسته‌شده",
    "Allow Metro Start to show your recently closed tabs": "اجازه دهید مترو استارت زبانه‌های اخیراً بسته‌شده را نشان دهد",
    "Window with {n} tabs": "پنجره با {n} زبانه",
    "Format your notes": "یادداشت‌ها را قالب‌بندی کنید",
    "Notes understand Markdown: # headings, **bold**, *italic*, lists and links. Start a line with - [ ] for a checklist you can tick right on the tile, with “2 of 5 done” in the corner.": "یادداشت‌ها مارک‌داون را می‌فهمند: # عنوان، **پررنگ**، *کج*، فهرست و پیوند. خطی را با - [ ] شروع کنید تا فهرست کارهایی بسازید که روی خود کاشی تیک می‌خورد، با «۲ از ۵ انجام شد» در گوشه.",
    "Dates and places in notes": "تاریخ و مکان در یادداشت‌ها",
    "Type [date: Friday 3pm] for a date that turns orange when it’s close and red when it’s overdue, or [place: Costco, Tustin] for a link to the map. A note’s first place goes along when you add it to your calendar.": "بنویسید [date: Friday 3pm] تا تاریخی بسازید که نزدیکش نارنجی و پس از گذشتنش قرمز می‌شود، یا [place: Costco, Tustin] برای پیوند به نقشه. اولین مکان یادداشت هنگام افزودن به تقویم هم می‌رود.",
    "More room to write": "جای بیشتر برای نوشتن",
    "Open a whole folder": "یک پوشه را یک‌جا باز کنید",
    "Right-click a folder and choose Open all to open every site in it at once, or Open all in a new window. Handy with Save open tabs.": "روی پوشه راست‌کلیک کنید و «باز کردن همه» را بزنید تا همهٔ سایت‌هایش یک‌جا باز شوند، یا «باز کردن همه در پنجرهٔ جدید». همراه «ذخیرهٔ زبانه‌های باز» به کار می‌آید.",
    "Turn on Recently closed in Personalize to see the tabs you just closed at the bottom of Start. One click brings one back.": "«اخیراً بسته‌شده» را در «شخصی‌سازی» روشن کنید تا زبانه‌هایی که تازه بسته‌اید پایین استارت دیده شوند. یک کلیک برشان می‌گرداند.",
    "Keyboard shortcuts": "میان‌برهای صفحه‌کلید",
    "Use the arrow keys to move between tiles and Enter to open one. Hold Alt to see numbers on your first nine tiles, and press Alt+1 to 9 to open them.": "با کلیدهای جهت بین کاشی‌ها جابه‌جا شوید و با Enter بازشان کنید. Alt را نگه دارید تا روی نُه کاشی اول شماره ببینید و با Alt+1 تا 9 بازشان کنید.",
    "Select + and then Save open tabs to turn the tabs you have open into tiles, in a new folder named after today’s date. Pick the tabs you want; ones already on Start are left unticked.": "روی + و بعد «ذخیرهٔ زبانه‌های باز» بزنید تا زبانه‌های باز به کاشی در پوشه‌ای تازه با تاریخ امروز تبدیل شوند. زبانه‌های دلخواه را انتخاب کنید؛ آن‌هایی که در استارت هستند انتخاب نمی‌شوند.",
    "Windows and tab groups come along": "پنجره‌ها و گروه‌های زبانه هم می‌آیند",
    "Each window gets its own folder, and each Chrome tab group becomes a folder with the group’s name and color.": "هر پنجره پوشهٔ خودش را می‌گیرد و هر گروه زبانهٔ کروم پوشه‌ای با نام و رنگ همان گروه می‌شود.",
    "Close them in one go": "همه را یک‌جا ببندید",
    "Turn on “Close these tabs after saving” to tidy up your windows. Your tabs wait on Start until you need them again.": "«بستن این زبانه‌ها پس از ذخیره» را روشن کنید تا پنجره‌ها خلوت شوند. زبانه‌ها در استارت منتظرتان می‌مانند.",
    "Save open tabs": "ذخیرهٔ زبانه‌های باز",
    "Choose the tabs to save as tiles in a new folder. Each window gets its own folder inside it, and Chrome tab groups keep their names and colors. Chrome’s own pages and private windows are left out.": "زبانه‌هایی را که می‌خواهید به‌صورت کاشی در پوشه‌ای تازه ذخیره شوند انتخاب کنید. هر پنجره پوشهٔ خودش را در آن می‌گیرد و گروه‌های زبانهٔ کروم نام و رنگشان را نگه می‌دارند. صفحه‌های خود کروم و پنجره‌های خصوصی کنار گذاشته می‌شوند.",
    "Close these tabs after saving": "بستن این زبانه‌ها پس از ذخیره",
    "Save tabs": "ذخیرهٔ زبانه‌ها",
    "Save 1 tab": "ذخیرهٔ ۱ زبانه",
    "Save {n} tabs": "ذخیرهٔ {n} زبانه",
    "Saving open tabs works once Metro Start is installed as an extension.": "ذخیرهٔ زبانه‌های باز وقتی کار می‌کند که مترو استارت به‌صورت افزونه نصب شده باشد.",
    "Allow Metro Start to see your open tabs to save them.": "برای ذخیرهٔ زبانه‌های باز، به مترو استارت اجازهٔ دیدن آن‌ها را بدهید.",
    "This window": "این پنجره",
    "Window {n}": "پنجرهٔ {n}",
    "Tab group": "گروه زبانه",
    "Tabs · {d}": "زبانه‌ها · {d}",
    "Tabs": "زبانه‌ها",
    "No open tabs to save.": "زبانهٔ بازی برای ذخیره نیست.",
    "already on Start": "در استارت هست",
    "{a} of {b}": "{a} از {b}",
    "Saved 1 tab to “{x}”": "۱ زبانه در «{x}» ذخیره شد",
    "Saved {n} tabs to “{x}”": "{n} زبانه در «{x}» ذخیره شد",
    "Saved 1 tab to “{x}” and closed it": "۱ زبانه در «{x}» ذخیره و بسته شد",
    "Saved {n} tabs to “{x}” and closed them": "{n} زبانه در «{x}» ذخیره و بسته شد",
    "Save your open tabs": "زبانه‌های بازتان را ذخیره کنید",
    'Alarm': "هشدار",
    'None': "هیچ",
    'At the time': "سر وقت",
    '5 minutes before': "۵ دقیقه قبل",
    '10 minutes before': "۱۰ دقیقه قبل",
    '15 minutes before': "۱۵ دقیقه قبل",
    '30 minutes before': "۳۰ دقیقه قبل",
    '1 hour before': "۱ ساعت قبل",
    '1 day before': "۱ روز قبل",
    'Alarms ring with a Chrome notification, even when no new tab is open. All-day notes ring at 9 AM.': "هشدارها با اعلان کروم به صدا درمی‌آیند، حتی وقتی هیچ زبانهٔ جدیدی باز نیست. یادداشت‌های تمام‌روز ساعت ۹ صبح.",
    'Without notifications, alarms ring only while a new tab is open.': "بدون اعلان، هشدارها فقط وقتی یک زبانهٔ جدید باز است به صدا درمی‌آیند.",
    'Notes and events': "یادداشت‌ها و رویدادها",
    'Alarm sound': "صدای هشدار",
    'When an event is over': "وقتی رویدادی تمام شد",
    'Keep it': "نگه دار",
    'Move to Past events': "انتقال به رویدادهای گذشته",
    'Delete it': "حذف کن",
    'Only one-time events that are done, or imported events from more than a day ago. Notes without a time, repeating notes and overdue to-dos stay where they are.': "فقط رویدادهای یک‌باره‌ای که انجام شده‌اند، یا رویدادهای واردشده‌ای که بیش از یک روز از آن‌ها گذشته. یادداشت‌های بدون زمان، تکرارشونده و کارهای عقب‌افتاده سر جایشان می‌مانند.",
    'Past events': "رویدادهای گذشته",
    'Moved a past event to Past events': "یک رویداد گذشته به «رویدادهای گذشته» رفت",
    'Moved {n} past events to Past events': "{n} رویداد گذشته به «رویدادهای گذشته» رفت",
    'Deleted a past event': "یک رویداد گذشته حذف شد",
    'Deleted {n} past events': "{n} رویداد گذشته حذف شد",
    'What’s new': "تازه‌ها",
    'What’s new in Metro Start': "تازه‌های مترو استارت",
    'Welcome to Metro Start': "به مترو استارت خوش آمدید",
    'A few things to know:': "چند نکته:",
    'Version {x}': "نسخهٔ {x}",
    'Got it': "متوجه شدم",
    'Show me': "نشانم بده",
    'Drag a tile here': "کاشی را اینجا بکشید",
    'Alarms for your notes': "هشدار برای یادداشت‌ها",
    'Give a note a time and pick when it rings: at the time, minutes before, or a day before. Chrome shows the alarm with Snooze and Done, even when no new tab is open.': "به یادداشت زمان بدهید و انتخاب کنید کی به صدا درآید: سر وقت، چند دقیقه قبل یا یک روز قبل. کروم هشدار را با «یادآوری بعد» و «انجام شد» نشان می‌دهد، حتی وقتی زبانهٔ جدیدی باز نیست.",
    'Drag to delete': "بکشید تا حذف شود",
    'Start dragging any tile and a trash appears at the bottom. Drop the tile on it to delete it. Undo brings it back.': "کشیدن هر کاشی را شروع کنید تا سطل زباله پایین صفحه ظاهر شود. کاشی را رویش رها کنید تا حذف شود. «واگرد» آن را برمی‌گرداند.",
    'Past events tidy themselves up': "رویدادهای گذشته خودشان مرتب می‌شوند",
    'Once a one-time event is over, it moves to a Past events folder. Choose Keep, Move or Delete in Personalize.': "وقتی رویداد یک‌باره‌ای تمام شد، به پوشهٔ «رویدادهای گذشته» می‌رود. در «شخصی‌سازی» نگه‌داشتن، انتقال یا حذف را انتخاب کنید.",
    'Calendar alarms come along': "هشدارهای تقویم هم می‌آیند",
    'Events you import from a calendar file keep their own reminders as alarms.': "رویدادهایی که از فایل تقویم وارد می‌کنید، یادآورهای خودشان را به‌صورت هشدار نگه می‌دارند.",
    'Right-click for everything': "برای همه‌چیز راست‌کلیک کنید",
    'Right-click any empty spot (or a tile) to add tiles, folders, notes, news feeds and games.': "روی هر جای خالی (یا یک کاشی) راست‌کلیک کنید تا کاشی، پوشه، یادداشت، خبرخوان و بازی اضافه کنید.",
    'Drag to arrange': "بکشید و مرتب کنید",
    'Drag tiles where you like. Hold one over another to make a folder; drop it on the trash to delete it.': "کاشی‌ها را هر جا خواستید بکشید. یکی را روی دیگری نگه دارید تا پوشه شود؛ روی سطل زباله رها کنید تا حذف شود.",
    'Notes with times and alarms': "یادداشت با زمان و هشدار",
    'Type “Dentist Friday 3pm” in a note and Metro Start offers to set the time and an alarm.': "در یادداشت بنویسید «دندانپزشک جمعه ساعت ۳ بعدازظهر» تا مترو استارت پیشنهاد زمان و هشدار بدهد.",
    'Make it yours': "مال خودتان کنید",
    'Wallpapers, colors, clocks, weather and more, in Personalize.': "تصویر زمینه، رنگ‌ها، ساعت‌ها، آب‌وهوا و بیشتر، در «شخصی‌سازی».",
    'Time': 'زمان',
    'All day': 'تمام روز',
    'No time': 'بدون زمان',
    'Repeat': 'تکرار',
    'Never': 'هرگز',
    'Every day': 'هر روز',
    'Every week': 'هر هفته',
    'Every month': 'هر ماه',
    'Every year': 'هر سال',
    'Repeats daily': 'تکرار روزانه',
    'Repeats weekly': 'تکرار هفتگی',
    'Repeats monthly': 'تکرار ماهانه',
    'Repeats yearly': 'تکرار سالانه',
    'Next time: {x}': 'دفعه بعد: {x}',
    'Coming up': 'پیش رو',
    'Coming up (notes with a time)': 'پیش رو (یادداشت‌های زمان‌دار)',
    'Show': 'نمایش',
    'How many to show': 'تعداد نمایش',
    '{n} more': '{n} مورد دیگر',
    'Import calendar events (.ics)…': 'وارد کردن رویدادهای تقویم (.ics)…',
    'Import calendar events': 'وارد کردن رویدادهای تقویم',
    'That file has no calendar events.': 'این پرونده رویداد تقویمی ندارد.',
    'Calendar': 'تقویم',
    '{n} events in “{f}”. Pick the ones to add as notes with their times.': '{n} رویداد در «{f}». آن‌هایی را که می‌خواهید با زمانشان به صورت یادداشت اضافه شوند انتخاب کنید.',
    'No date': 'بدون تاریخ',
    'updates your note': 'یادداشتتان را به‌روز می‌کند',
    'Showing the first 500.': '۵۰۰ مورد نخست نشان داده می‌شود.',
    'Add 1 event': 'افزودن ۱ رویداد',
    'Add {n} events': 'افزودن {n} رویداد',
    'Added 1 event': '۱ رویداد اضافه شد',
    'Added {n} events': '{n} رویداد اضافه شد',
    'updated 1': '۱ مورد به‌روز شد',
    'updated {n}': '{n} مورد به‌روز شد',
    'Only events from today on': 'فقط رویدادهای امروز به بعد',
    'Put them in a folder': 'در یک پوشه قرار بگیرند',
    'Add events': 'افزودن رویدادها',
    'Journal entry': 'یادداشت روزانه',
    'Event': 'رویداد',
    'Tip: type a time in the note, like “Dentist Friday 3pm”, and Metro Start offers it.': 'نکته: اگر در یادداشت زمانی بنویسید (به انگلیسی، مانند «Dentist Friday 3pm»)، مترو استارت آن را پیشنهاد می‌دهد.',
    'Click to write a note': 'برای نوشتن یادداشت کلیک کنید',
    'Empty': 'خالی',

    // news feed tiles
    'Looking for the news feed…': 'در حال یافتن خبرخوان…',
    'Allow {h}': 'اجازه به {h}',
    'Chrome needs your OK to read that feed.': 'کروم برای خواندن این خبرخوان به اجازه شما نیاز دارد.',
    'Couldn’t read that feed.': 'خواندن این خبرخوان ممکن نشد.',
    'Chrome needs your OK for this tile to read the site.': 'کروم برای این‌که این کاشی سایت را بخواند به اجازه شما نیاز دارد.',
    'Chrome needs your OK for this tile to read its news feed.': 'کروم برای این‌که این کاشی خبرخوانش را بخواند به اجازه شما نیاز دارد.',
    'Select to let Metro Start read this feed': 'برای اجازه خواندن این خبرخوان انتخاب کنید',
    'Loading stories…': 'در حال دریافت خبرها…',
    'Headlines from this feed show here': 'تیترهای این خبرخوان اینجا نشان داده می‌شوند',
    'The newest story from this feed shows here': 'تازه‌ترین خبر این خبرخوان اینجا نشان داده می‌شود',
    'Can’t reach this feed.': 'دسترسی به این خبرخوان ممکن نیست.',
    'The site answered with error {n}.': 'سایت با خطای {n} پاسخ داد.',
    'That address isn’t a news feed.': 'این نشانی خبرخوان نیست.',
    'This feed has no stories right now.': 'این خبرخوان فعلاً خبری ندارد.',
    'The feed for this site is on {h}.': 'خبرخوان این سایت روی {h} است.',
    'Couldn’t find a news feed on that site. Try pasting the feed’s address instead.': 'خبرخوانی در آن سایت پیدا نشد. به جای آن، نشانی خود خبرخوان را جای‌گذاری کنید.',
    'Refresh': 'به‌روزرسانی',
    'Updating…': 'در حال به‌روزرسانی…',
    'Updated just now': 'همین حالا به‌روز شد',
    'Updated {x} ago': '{x} پیش به‌روز شد',
    'Metro Start needs your OK to read this feed.': 'مترو استارت برای خواندن این خبرخوان به اجازه شما نیاز دارد.',
    'Allow': 'اجازه دادن',
    'Added {x}': '{x} اضافه شد',

    // bookmarks
    'Import bookmarks': 'وارد کردن نشانک‌ها',
    'Choose the bookmarks to add as tiles. Open a folder with the arrow to pick individual sites. Tiles use the icons Chrome saved with your bookmarks. With “Get sharp icons from the websites” on, Chrome asks once to let Metro Start read those sites, and the access is given back as soon as the icons are saved.':
      'نشانک‌هایی را که می‌خواهید کاشی شوند انتخاب کنید. برای برگزیدن تک‌تک سایت‌ها، پوشه را با پیکان باز کنید. کاشی‌ها از نمادهایی استفاده می‌کنند که کروم همراه نشانک‌ها ذخیره کرده است. اگر «گرفتن نمادهای واضح از سایت‌ها» روشن باشد، کروم یک بار اجازه خواندن آن سایت‌ها را می‌پرسد و پس از ذخیره نمادها، دسترسی پس گرفته می‌شود.',
    'Select all': 'انتخاب همه',
    'Clear': 'پاک کردن',
    'Turn bookmark folders into tile folders': 'تبدیل پوشه‌های نشانک به پوشه‌های کاشی',
    'Skip sites already on Start': 'رد کردن سایت‌هایی که در شروع هستند',
    'Get sharp icons from the websites': 'گرفتن نمادهای واضح از سایت‌ها',
    'Make tiles with long names double width': 'کاشی‌های با نام بلند دوپهنا شوند',
    'Erase everything on Start first, then import': 'اول همه چیز را از شروع پاک کن، بعد وارد کن',
    'Keep my games when erasing': 'هنگام پاک کردن، بازی‌هایم بمانند',
    'Add tiles': 'افزودن کاشی‌ها',
    'Add {n} tiles': 'افزودن {n} کاشی',
    'Add {n} tile': 'افزودن {n} کاشی',
    'Erase Start and add {n} tiles': 'پاک کردن شروع و افزودن {n} کاشی',
    'Erase Start and add {n} tile': 'پاک کردن شروع و افزودن {n} کاشی',
    'Erase Start (except games) and add {n} tiles': 'پاک کردن شروع (به‌جز بازی‌ها) و افزودن {n} کاشی',
    'Erase Start (except games) and add {n} tile': 'پاک کردن شروع (به‌جز بازی‌ها) و افزودن {n} کاشی',
    'Select everything in {x}': 'انتخاب همه موارد در {x}',
    'Collapse folder': 'بستن پوشه',
    'Expand folder': 'باز کردن پوشه',
    'Skip icons': 'بدون نماد',
    'Close': 'بستن',
    'Bookmark import works once Metro Start is installed as an extension.': 'وارد کردن نشانک‌ها پس از نصب مترو استارت به عنوان افزونه کار می‌کند.',
    'Allow Metro Start to read your bookmarks to import them.': 'برای وارد کردن نشانک‌ها، به مترو استارت اجازه خواندن آن‌ها را بدهید.',
    'Chrome has no bookmarks to import.': 'کروم نشانکی برای وارد کردن ندارد.',
    'Imported {n} tiles': '{n} کاشی وارد شد',

    // games folder
    'Added the Games folder': 'پوشه بازی‌ها اضافه شد',
    'Added {n} games to “{f}”': '{n} بازی به «{f}» اضافه شد',
    'Added {n} game to “{f}”': '{n} بازی به «{f}» اضافه شد',
    'All the games are already in “{f}”': 'همه بازی‌ها از قبل در «{f}» هستند',
    'Games': 'بازی‌ها',

    // personalize
    'You': 'شما',
    'Name shown in the corner': 'نامی که در گوشه نشان داده می‌شود',
    'Your name': 'نام شما',
    'Show the “Start” title': 'نمایش عنوان «شروع»',
    'Language': 'زبان',
    'Automatic': 'خودکار',
    'Background': 'پس‌زمینه',
    'Choose a wallpaper…': 'انتخاب تصویر زمینه…',
    'Upload picture…': 'بارگذاری تصویر…',
    'Remove picture': 'حذف تصویر',
    'Or use a picture from the web': 'یا از تصویری در وب استفاده کنید',
    'Darken picture:': 'تیره‌تر کردن تصویر:',
    'Tiles and text': 'کاشی‌ها و متن',
    'Compact': 'فشرده',
    'Normal': 'معمولی',
    'Animations': 'پویانمایی‌ها',
    'Flip tiles when opening': 'چرخیدن کاشی هنگام باز شدن',
    'Restore the Games folder': 'بازگرداندن پوشه بازی‌ها',
    'Background moves as you scroll': 'پس‌زمینه با پیمایش حرکت کند',
    'Font': 'قلم',
    'Rounded': 'گرد',
    'Metro': 'مترو',
    'Clock and weather': 'ساعت و آب‌وهوا',
    'Position': 'جایگاه',
    'Left': 'چپ',
    'Right': 'راست',
    'Off': 'خاموش',
    '12-hour': '۱۲ ساعته',
    '24-hour': '۲۴ ساعته',
    'More clocks': 'ساعت‌های بیشتر',
    'Scroll over the clock to switch between your time and these.': 'روی ساعت پیمایش کنید تا میان ساعت خودتان و این‌ها جابه‌جا شوید.',
    'Add a city’s time': 'افزودن ساعت یک شهر',
    'Show weather': 'نمایش آب‌وهوا',
    'Units': 'یکاها',
    'Location': 'مکان',
    'Use my location': 'استفاده از مکان من',
    'Or search for a city': 'یا شهری را جستجو کنید',
    'More weather places': 'مکان‌های بیشتر برای آب‌وهوا',
    'Scroll over the weather to switch between your location and these.': 'روی آب‌وهوا پیمایش کنید تا میان مکان خودتان و این‌ها جابه‌جا شوید.',
    'Add a city': 'افزودن شهر',
    'Move up': 'بالا بردن',
    'Move {x} up': 'بالا بردن {x}',
    'Remove': 'حذف',
    'Remove {x}': 'حذف {x}',
    'your time zone, so it’s skipped': 'منطقه زمانی خودتان است، پس نشان داده نمی‌شود',
    'No cities found with that name.': 'شهری با این نام پیدا نشد.',
    'City search needs an internet connection.': 'جستجوی شهر به اینترنت نیاز دارد.',
    'Couldn’t find the time zone for that city.': 'منطقه زمانی آن شهر پیدا نشد.',
    'Showing weather for your current location.': 'آب‌وهوای مکان فعلی شما نشان داده می‌شود.',
    'Showing weather for {x}.': 'آب‌وهوای {x} نشان داده می‌شود.',
    'Widgets': 'ابزارک‌ها',
    'Headlines from': 'تیترها از',
    'Paste a news feed address (RSS or Atom)': 'نشانی یک خبرخوان (RSS یا Atom) را جای‌گذاری کنید',
    'Symbols, separated by commas (up to 6)': 'نمادها، جداشده با ویرگول (حداکثر ۶)',
    'Tip: for photos and headlines on a tile, try': 'نکته: برای عکس و تیتر روی یک کاشی، از',
    '+ → Add a news feed': '+ ← افزودن خبرخوان',
    '. Headlines come from Google News or your own feed. Prices come from Yahoo Finance and may be delayed. Chrome asks once before a widget reads its site.':
      ' استفاده کنید. تیترها از Google News یا خبرخوان خودتان می‌آیند. قیمت‌ها از Yahoo Finance می‌آیند و ممکن است با تأخیر باشند. کروم پیش از آن‌که ابزارکی سایتش را بخواند یک بار اجازه می‌گیرد.',
    'Sync and backup': 'همگام‌سازی و پشتیبان',
    'Sync across my computers': 'همگام‌سازی میان رایانه‌هایم',
    'Use the synced one': 'استفاده از نسخه همگام‌شده',
    'Use this computer’s': 'استفاده از نسخه این رایانه',
    'Import Chrome bookmarks…': 'وارد کردن نشانک‌های کروم…',
    'Export': 'خروجی گرفتن',
    'Import…': 'وارد کردن…',
    'Reset': 'بازنشانی',
    'Your tiles and settings are saved in this Chrome profile. Export a backup to keep a copy or move it by hand.': 'کاشی‌ها و تنظیمات شما در همین نمایه کروم ذخیره می‌شوند. برای نگه داشتن یک نسخه یا انتقال دستی، از آن خروجی بگیرید.',
    'That file isn’t a Metro Start backup.': 'این پرونده پشتیبان مترو استارت نیست.',
    'Reset all tiles, folders and settings to the defaults?': 'همه کاشی‌ها، پوشه‌ها و تنظیمات به حالت پیش‌فرض برگردند؟',
    'Metro Start {v}': 'مترو استارت {v}',
    'Metro Start (preview)': 'مترو استارت (پیش‌نمایش)',

    // sync
    'Sync works when Metro Start is installed in Chrome.': 'همگام‌سازی وقتی کار می‌کند که مترو استارت در کروم نصب شده باشد.',
    'Your tiles, folders, notes and settings follow you to every computer where you’re signed in to Chrome. Pictures you upload stay on this computer.':
      'کاشی‌ها، پوشه‌ها، یادداشت‌ها و تنظیمات شما در هر رایانه‌ای که با آن وارد کروم شده‌اید همراهتان می‌آیند. تصویرهایی که بارگذاری می‌کنید روی همین رایانه می‌مانند.',
    'Syncing…': 'در حال همگام‌سازی…',
    'Your Start screen is too big to sync: {a} of 100 KB. Remove some tiles, or turn sync off.': 'صفحه شروع شما برای همگام‌سازی بزرگ است: {a} از ۱۰۰ کیلوبایت. چند کاشی را حذف کنید یا همگام‌سازی را خاموش کنید.',
    'Couldn’t sync just now. It will try again shortly.': 'همگام‌سازی فعلاً ممکن نشد. به‌زودی دوباره تلاش می‌کند.',
    'Synced just now.': 'همین حالا همگام شد.',
    'Synced {x} ago.': '{x} پیش همگام شد.',
    'Synced just now · using {a} of 100 KB.': 'همین حالا همگام شد · {a} از ۱۰۰ کیلوبایت',
    'Synced {x} ago · using {a} of 100 KB.': '{x} پیش همگام شد · {a} از ۱۰۰ کیلوبایت',
    'Sync is on.': 'همگام‌سازی روشن است.',
    'Updated from your other computer': 'از رایانه دیگرتان به‌روز شد',
    'Another computer already synced its Start screen ({d}). Which one should your computers use?': 'رایانه دیگری پیش‌تر صفحه شروعش را همگام کرده است ({d}). رایانه‌هایتان از کدام استفاده کنند؟',
    'Couldn’t save your tiles: {e}': 'ذخیره کاشی‌ها ممکن نشد: {e}',
    'Couldn’t save settings: {e}': 'ذخیره تنظیمات ممکن نشد: {e}',

    // clock and weather
    'Scroll to see your other clocks': 'برای دیدن ساعت‌های دیگر پیمایش کنید',
    'Scroll to see your other weather places': 'برای دیدن مکان‌های دیگر پیمایش کنید',
    'High {a}°, low {b}°': 'بیشینه {a}°، کمینه {b}°',
    'Weather for {x}': 'آب‌وهوای {x}',
    'Weather unavailable': 'آب‌وهوا در دسترس نیست',
    'Weather unavailable:': 'آب‌وهوا در دسترس نیست:',
    'Select to try again': 'برای تلاش دوباره انتخاب کنید',
    'Try again': 'تلاش دوباره',
    'same time': 'هم‌زمان',
    'Mostly clear': 'بیشتر صاف',
    'Partly cloudy': 'نیمه‌ابری',
    'Cloudy': 'ابری',
    'Fog': 'مه',
    'Drizzle': 'نم‌نم باران',
    'Rain': 'باران',
    'Showers': 'رگبار',
    'Snow': 'برف',
    'Thunderstorms': 'رعدوبرق',
    'Can’t reach the internet to find your location. Check your connection.': 'برای یافتن مکان شما به اینترنت دسترسی نیست. اتصال را بررسی کنید.',
    'Couldn’t find your location. Choose a city in Personalize.': 'مکان شما پیدا نشد. در شخصی‌سازی شهری انتخاب کنید.',
    'Can’t reach the weather service. Check your internet connection.': 'دسترسی به سرویس آب‌وهوا ممکن نیست. اتصال اینترنت را بررسی کنید.',
    'The weather service didn’t answer (error {n}). Try again later.': 'سرویس آب‌وهوا پاسخ نداد (خطای {n}). بعداً دوباره تلاش کنید.',
    'Los Angeles': 'لس‌آنجلس',
    'New York': 'نیویورک',
    'New Delhi': 'دهلی نو',

    // widgets
    'Top stories': 'خبرهای مهم',
    'World': 'جهان',
    'Business': 'اقتصاد',
    'Technology': 'فناوری',
    'Science': 'علم',
    'Health': 'سلامت',
    'Sports': 'ورزش',
    'Your feed': 'خبرخوان شما',
    'Can’t reach the news feed.': 'دسترسی به خبرخوان ممکن نیست.',
    'The news feed answered with error {n}.': 'خبرخوان با خطای {n} پاسخ داد.',
    'No headlines right now.': 'فعلاً تیتری نیست.',
    'No price': 'بدون قیمت',
    'Can’t get prices from Yahoo Finance right now.': 'فعلاً دریافت قیمت از Yahoo Finance ممکن نیست.',
    'Show the latest headlines here.': 'تازه‌ترین تیترها را اینجا نشان بده.',
    'Show market prices here.': 'قیمت‌های بازار را اینجا نشان بده.',
    'Turn on': 'روشن کردن',
    'Chrome needs your OK for this widget to read its site.': 'کروم برای این‌که این ابزارک سایتش را بخواند به اجازه شما نیاز دارد.',

    // wallpapers
    'Choose a wallpaper': 'انتخاب تصویر زمینه',
    'Categories': 'دسته‌ها',
    'Show more': 'بیشتر',
    'Featured Pictures from Wikimedia Commons, chosen by its community as some of its finest images. Your pick is saved in this Chrome profile, so it stays the same and works offline. The photographer is credited in the corner of your Start screen.':
      'تصویرهای برگزیده ویکی‌انبار که جامعه آن از بهترین تصویرهایش برگزیده است. انتخاب شما در همین نمایه کروم ذخیره می‌شود، پس ثابت می‌ماند و بدون اینترنت هم کار می‌کند. نام عکاس در گوشه صفحه شروع آمده است.',
    'See this picture on Wikimedia Commons': 'دیدن این تصویر در ویکی‌انبار',

    // games: shared
    'New game': 'بازی جدید',
    'Start a new game? This one will be lost.': 'بازی جدیدی شروع شود؟ این بازی از دست می‌رود.',
    'New puzzle': 'معمای جدید',
    'Start a new puzzle? This one will be lost.': 'معمای جدیدی شروع شود؟ این معما از دست می‌رود.',
    'Difficulty': 'سختی',
    'Easy': 'آسان',
    'Hard': 'سخت',
    'Expert': 'حرفه‌ای',
    'Daily': 'روزانه',
    'Daily {d}': 'روزانه {d}',
    'Moves': 'حرکت‌ها',
    'Score': 'امتیاز',
    'Best': 'بهترین',
    'Level': 'مرحله',
    'Lives': 'جان‌ها',
    'Lines': 'خط‌ها',
    'Next': 'بعدی',
    'Hold': 'نگه‌داشته',
    'Pause': 'مکث',
    'Paused': 'متوقف',
    'Play again': 'دوباره بازی کن',
    'Play again whenever you like.': 'هر وقت خواستید دوباره بازی کنید.',
    'Game over': 'بازی تمام شد',
    'Restart': 'از نو',
    'Hint': 'راهنمایی',
    'That’s your best.': 'بهترین رکورد شماست.',
    'That’s your best time.': 'بهترین زمان شماست.',
    'Best: {x}.': 'بهترین: {x}.',
    'Best: {x} moves.': 'بهترین: {x} حرکت.',
    'Score {s}.': 'امتیاز {s}.',
    'Score {s}, level {l}.': 'امتیاز {s}، مرحله {l}.',
    'Score {s}, {l} lines.': 'امتیاز {s}، {l} خط.',
    'Score {s}, {l} line.': 'امتیاز {s}، {l} خط.',
    'Level {n}': 'مرحله {n}',
    '{n} moves in {t}.': '{n} حرکت در {t}.',
    'Undo (Ctrl+Z)': 'واگرد (Ctrl+Z)',
    'Undo last move': 'واگرد آخرین حرکت',
    'Undo the last move (Ctrl+Z)': 'واگرد آخرین حرکت (Ctrl+Z)',
    // Solitaire
    'Solitaire': 'سولیتر',
    'You won': 'برنده شدید',
    'Deal again': 'پخش دوباره',
    'Deal': 'پخش',
    'Draw 1': 'یک کارت',
    'Draw 3': 'سه کارت',
    'Cards to draw': 'کارت‌های هر برداشت',
    'Turn the pile over': 'برگرداندن دسته',
    'Deal a new game? This one will be lost.': 'بازی تازه‌ای پخش شود؟ این بازی از دست می‌رود.',
    'Deal a new Draw {v} game? This one will be lost.': 'بازی تازه با برداشت {v} کارتی پخش شود؟ این بازی از دست می‌رود.',
    'Deal again whenever you like.': 'هر وقت خواستید دوباره پخش کنید.',
    // Minesweeper
    'Minesweeper': 'مین‌یاب',
    'Minefield': 'میدان مین',
    'Mines': 'مین‌ها',
    'Boom': 'بوم!',
    'That was a mine. Have another go?': 'آن یک مین بود. دوباره امتحان می‌کنید؟',
    'Look at the board': 'نگاه به صفحه',
    'You cleared the field': 'میدان را پاک‌سازی کردید',
    '{l} in {t}.': '{l} در {t}.',
    // Sudoku
    'Sudoku': 'سودوکو',
    'Sudoku board': 'صفحه سودوکو',
    'Notes': 'یادداشت',
    'Notes on': 'یادداشت روشن',
    'Erase': 'پاک کردن',
    'Mistakes': 'اشتباه‌ها',
    'Solved': 'حل شد',
    'Daily puzzle solved': 'معمای روزانه حل شد',
    'Play an easy one': 'یک معمای آسان',
    'Play a hard one': 'یک معمای سخت',
    'Type 1–9, Backspace to erase, N for notes, arrows to move.': 'برای عدد ۱ تا ۹ را تایپ کنید، Backspace برای پاک کردن، N برای یادداشت و پیکان‌ها برای حرکت.',
    'Start another puzzle whenever you like.': 'هر وقت خواستید معمای دیگری شروع کنید.',
    '{t} with {n} mistakes.': '{t} با {n} اشتباه.',
    '{t} with {n} mistake.': '{t} با {n} اشتباه.',
    // Cat Nap
    'Cat Nap': 'چرت گربه',
    'Cat Nap board': 'صفحه چرت گربه',
    'One cat per row, column and cushion, and cats can’t touch, even at the corners. Click to cross out (click again to clear). Double-click or right-click for a cat.':
      'در هر سطر، ستون و کوسن یک گربه؛ گربه‌ها حتی از گوشه هم نباید به هم بچسبند. برای ضربدر کلیک کنید (کلیک دوباره پاکش می‌کند). برای گربه دوبار کلیک یا کلیک راست کنید.',
    'Cats': 'گربه‌ها',
    'Hearts': 'قلب‌ها',
    'Out of hearts': 'قلب‌ها تمام شد',
    'Those cats wanted different cushions. Try this puzzle again, or start a new one.': 'آن گربه‌ها کوسن‌های دیگری می‌خواستند. این معما را دوباره امتحان کنید یا معمای تازه‌ای شروع کنید.',
    'Every cat is napping': 'همه گربه‌ها چرت می‌زنند',
    'Admire the cats': 'تماشای گربه‌ها',
    'Auto-cross: on': 'ضربدر خودکار: روشن',
    'Auto-cross: off': 'ضربدر خودکار: خاموش',
    'Faintly cross out squares that can’t hold a cat': 'خانه‌هایی که گربه نمی‌گیرند کم‌رنگ ضربدر بخورند',
    'Place one cat for you': 'یک گربه برایتان می‌گذارد',
    'Clear the board and start this puzzle again?': 'صفحه پاک شود و این معما از نو شروع شود؟',
    'Start a new puzzle whenever you like.': 'هر وقت خواستید معمای تازه‌ای شروع کنید.',
    'Try this puzzle again, or start a new one.': 'این معما را دوباره امتحان کنید یا معمای تازه‌ای شروع کنید.',
    // 2048
    'Use the arrow keys or swipe. Tiles with the same number merge into one.': 'از کلیدهای پیکان استفاده کنید یا بکشید. خانه‌های با عدد یکسان با هم یکی می‌شوند.',
    'You made 2048': 'به ۲۰۴۸ رسیدید',
    'Keep going': 'ادامه بده',
    'No more moves': 'حرکت دیگری نمانده',
    'Final score {s}.': 'امتیاز نهایی {s}.',
    'Score {s}. Keep going for a bigger tile, or start over.': 'امتیاز {s}. برای خانه بزرگ‌تر ادامه دهید یا از نو شروع کنید.',
    // Five Letters (the words stay English)
    'Five Letters': 'پنج حرفی',
    'Guesses': 'حدس‌ها',
    'Practice': 'تمرین',
    'Streak': 'پیاپی',
    'Not enough letters': 'حرف‌ها کافی نیست',
    'Not in the word list': 'در فهرست واژه‌ها نیست',
    'Genius': 'نابغه',
    'Brilliant': 'درخشان',
    'Great': 'عالی',
    'Nice': 'خوب',
    'Good': 'بد نیست',
    'Phew': 'به زور!',
    'The word was {w}': 'واژه {w} بود',
    'Solved in {n}.': 'در {n} حدس حل شد.',
    'Solved: {w}': 'حل شد: {w}',
    'A new daily word arrives tomorrow.': 'واژه روزانه بعدی فردا می‌رسد.',
    'Better luck with the next one.': 'دفعه بعد بیشتر شانس بیاورید.',
    'Play a practice word': 'بازی با واژه تمرینی',
    'Next word': 'واژه بعدی',
    'New practice word': 'واژه تمرینی جدید',
    'Word': 'واژه',
    // Pairs
    'Pairs': 'جفت‌ها',
    'Turn over two cards at a time. Find every pair in as few moves as you can.': 'هر بار دو کارت را برگردانید. همه جفت‌ها را با کمترین حرکت پیدا کنید.',
    'Card': 'کارت',
    'Face-down card': 'کارت پشت‌ورو',
    'All pairs found': 'همه جفت‌ها پیدا شد',
    // Snake, Blocks, Bricks
    'Snake': 'مار',
    'You filled the board': 'صفحه را پر کردید',
    'Press an arrow key to start': 'برای شروع یک کلید پیکان را بزنید',
    'Press an arrow key or P to carry on': 'برای ادامه یک کلید پیکان یا P را بزنید',
    'Arrow keys, WASD or swipe. P pauses.': 'کلیدهای پیکان، WASD یا کشیدن. P مکث می‌کند.',
    'Blocks': 'بلوک‌ها',
    'Press P to carry on': 'برای ادامه P را بزنید',
    'Bricks': 'آجرها',
  };

  // a few labels mean different things in different places: inside these parts of the page, these come first
  const PLACES = { fa: [['#weather-widget', { 'Clear': 'صاف' }]] };
  const dicts = { fa: FA };
  const DIGITS = { fa: '۰۱۲۳۴۵۶۷۸۹' };
  const ago = { fa: { now: 'همین حالا', m: '{n} دقیقه', h: '{n} ساعت', d: '{n} روز' } };

  let dict = null;
  let patterns = [];
  const toDigits = s => (DIGITS[lang] ? String(s).replace(/\d/g, d => DIGITS[lang][d]) : String(s));
  function compile() {
    dict = dicts[lang] || null;
    patterns = [];
    if (!dict) return;
    for (const [k, v] of Object.entries(dict)) {
      if (!k.includes('{')) continue;
      const names = [];
      const src = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\w+)\\\}/g, (_, n) => { names.push(n); return '(.+?)'; });
      patterns.push({ re: new RegExp(`^${src}$`), names, out: v });
    }
  }
  // English text → this language, or null when there's no translation
  function lookup(text) {
    if (!dict) return null;
    if (Object.prototype.hasOwnProperty.call(dict, text)) return dict[text];
    for (const p of patterns) {
      const m = p.re.exec(text);
      if (!m) continue;
      let out = p.out;
      p.names.forEach((n, i) => {
        let val = m[i + 1];
        const inner = lookup(val); // e.g. "Easy in 1:23." → the level name is translated too
        if (inner != null) val = inner;
        else val = translateAgo(val);
        out = out.replace(`{${n}}`, /^[\d.,:/ ]+$/.test(val) ? toDigits(val) : val);
      });
      return out;
    }
    // a message made of several sentences: translate each one
    const parts = text.split(/(?<=[.!?])\s+(?=\S)/);
    if (parts.length > 1) {
      const done = parts.map(p => lookup(p));
      if (done.every(x => x != null)) return done.join(' ');
    }
    return null;
  }
  // "5m" / "2h" / "3d" / "now" (from Feeds.ago)
  function translateAgo(v) {
    const a = ago[lang];
    if (!a) return v;
    if (v === 'now') return a.now;
    const m = /^(\d+)([mhd])$/.exec(v);
    return m ? a[m[2]].replace('{n}', toDigits(m[1])) : v;
  }
  function t(text, vars) {
    let s = lookup(text) ?? text;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
    return s;
  }

  // ---- translating the page as it's drawn
  // Parts of the page that show the person's own things (tile names, headlines, places, bookmarks)
  const KEEP = '.tile, #feed-list, #news-list, #stock-list, #nx-preview, #tabs-tree, #closed-list, #term-out, #w-place, #user-name, #bm-tree, #folder-title, #folder-path, .place-name, .city-results, .group-title:not(.unnamed), .wp-grid, #bg-credit, .ws-board, .group-block, #clock-tag, #time, #date, .toast-keep';
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const keep = el => !!(el && el.closest && el.closest(KEEP));
  function fixText(node) {
    const raw = node.nodeValue;
    const text = raw.trim();
    if (!text || !/[A-Za-z]/.test(text) || keep(node.parentElement)) return;
    const key = text.replace(/\s+/g, ' ');
    const place = (PLACES[lang] || []).find(([sel, d]) => d[key] && node.parentElement && node.parentElement.closest(sel));
    const out = place ? place[1][key] : lookup(key);
    if (out != null) node.nodeValue = raw.replace(text, out);
  }
  function fixAttrs(el) {
    if (keep(el)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (!v || !/[A-Za-z]/.test(v)) continue;
      const out = lookup(v.trim());
      if (out != null && out !== v) el.setAttribute(a, out);
    }
  }
  function translateTree(root) {
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 || root.closest('svg') && root.tagName !== 'svg') return;
    if (['SCRIPT', 'STYLE', 'TEXTAREA'].includes(root.tagName)) return;
    fixAttrs(root);
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.nodeType === 1 && ['SCRIPT', 'STYLE', 'TEXTAREA', 'svg'].includes(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }
  let observer = null;
  function setLang(code) {
    lang = dicts[code] ? code : 'en';
    compile();
    const root = document.documentElement;
    root.lang = lang;
    root.dir = RTL.has(lang) ? 'rtl' : 'ltr';
    if (observer) { observer.disconnect(); observer = null; }
    if (!dict) return;
    translateTree(document.body);
    document.title = lookup(document.title) ?? document.title;
    observer = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(translateTree);
        else if (m.type === 'characterData') fixText(m.target);
        else if (m.type === 'attributes') fixAttrs(m.target);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  // 'auto' follows Chrome's language
  function resolve(choice) {
    if (choice && choice !== 'auto') return choice;
    const nav = (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || 'en';
    return nav.toLowerCase().startsWith('fa') ? 'fa' : 'en';
  }
  const locale = () => (lang === 'fa' ? 'fa-IR' : undefined);

  // For the background script: translate without a page
  function use(code) { lang = dicts[code] ? code : 'en'; compile(); }

  return { LANGS, setLang, use, resolve, t, locale, lang: () => lang, translateAgo, _lookup: lookup };
})();
