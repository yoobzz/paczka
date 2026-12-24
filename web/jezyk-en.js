// Angielskie teksty: lista paczek, Na skos i komunikaty serwera. GRAJ ma swój plik: jezyk-en-graj.js.
//
// Miejsca na zmienne fragmenty (te same po obu stronach):
//   {1}  tekst, który też trzeba przetłumaczyć, np. nazwa instrumentu
//   $1   dowolny tekst bez zmian, np. tytuł piosenki
//   #1   liczba          @1   czas, np. 0:42
// Teksty z „·” w środku tłumaczą się po kawałku, więc zwykle nie trzeba dla nich osobnych wpisów.

const COMMON = {
  paczka: 'paczka',
  EN: 'PL', // przełącznik pokazuje ten drugi język
  'English version': 'Wersja polska',
  BPM: 'BPM',
  '$1 BPM': '$1 BPM',
  Esc: 'Esc',
  ZIP: 'ZIP',
  WAV: 'WAV',
  DNA: 'DNA',
  Finder: 'Finder',

  Bębny: 'Drums',
  Bas: 'Bass',
  Gitara: 'Guitar',
  Wokal: 'Vocals',
  Klawisze: 'Keys',
  Inne: 'Other',
  bębny: 'drums',
  bas: 'bass',
  gitara: 'guitar',
  wokal: 'vocals',
  klawisze: 'keys',
  'syntezatory i reszta': 'synths & other',
};

const LIBRARY = {
  'Wrzuć piosenkę. Wyjmij instrument.': 'Drop in a song. Pull out an instrument.',
  "wklej link z YouTube'a albo upuść tu plik": 'paste a YouTube link or drop a file here',
  plik: 'file',
  'zrób paczkę': 'make a pack',
  'Moje paczki': 'My packs',
  'Szukaj w paczkach': 'Search your packs',
  'Tytuł, instrument, BPM…': 'Title, instrument, BPM…',
  'Nie ma takiej paczki. Spróbuj innego tytułu lub instrumentu.': 'No such pack. Try another title or instrument.',
  'Paczki lądują w Pobranych, w folderze „Sample packi”.': 'Packs go to Downloads, in a folder called “Sample packi”.',

  'Wklej link albo wybierz plik.': 'Paste a link or choose a file.',
  'Coś poszło nie tak.': 'Something went wrong.',
  'Wgrywam $1…': 'Uploading $1…',
  'Nie udało się odtworzyć próbki.': 'Couldn’t play this sample.',

  'w kolejce': 'in line',
  pracuje: 'working',
  błąd: 'error',
  'jeszcze ok. @1': 'about @1 left',
  'zaraz…': 'any moment now…',

  'Na skos': 'Slant',
  Próbki: 'Samples',
  Zwiń: 'Close',
  '#1 próbek': '#1 samples',
  'zmienne tempo': 'changing tempo',
  'Skąd jest każda próbka': 'Where each sample comes from',
};

const SLANT = {
  'Paczka — Na skos': 'Paczka — Slant',
  '$1 — Na skos': '$1 — Slant',
  Paczki: 'Packs',
  'Jak grać?': 'How to play',
  Zapisz: 'Save',
  'Zapisz WAV': 'Save WAV',
  'Szukam fragmentów, które zagrają razem…': 'Looking for clips that work together…',

  // piosenki
  'Pierwsza piosenka': 'First song',
  'Połącz z drugą paczką': 'Combine with another pack',
  'Bez drugiej piosenki': 'No second song',
  'Dodaj drugą piosenkę': 'Add a second song',
  'Brak drugiej paczki': 'No second pack yet',
  '$1 półt.': '$1 st',
  'Zmienne tempo. Niektóre uderzenia mogą się rozchodzić.': 'The tempo changes. Some hits may drift apart.',
  'Wczytuję $1…': 'Loading $1…',
  'Nie udało się zmienić miksu. {1}': 'Couldn’t change the mix. {1}',
  'Nie znaleziono paczki.': 'Pack not found.',
  'Wróć do jednej paczki': 'Back to one pack',
  'Wróć do biblioteki': 'Back to the library',
  'Niepełny dźwięk. Spróbuj ponownie.': 'The sound didn’t load fully. Try again.',

  // pady
  Graj: 'Play',
  Stop: 'Stop',
  Pętla: 'Loop',
  Pętle: 'Loops',
  Loop: 'Loop',
  Fragment: 'Moment',
  'Wybór fragmentów': 'Clips',
  Efekty: 'Effects',
  trzymaj: 'hold',
  'Od tyłu': 'Backwards',
  Taśma: 'Tape stop',
  Odlot: 'Lift-off',
  Zacinka: 'Stutter',
  'Muzyka leci od tyłu, równo w rytmie.': 'The music runs backwards, right on the beat.',
  'Muzyka zwalnia i staje jak wyłączany magnetofon.': 'The music slows to a halt like a tape machine switched off.',
  'Bas znika i rośnie echo. Puść, a wszystko wróci.': 'The bass drops out and the echo builds. Let go and it all comes back.',
  'Powtarza kawałek. Im dłużej trzymasz, tym szybciej.': 'Repeats a slice. The longer you hold, the faster it goes.',
  'Zagraj fragment od $1': 'Play everything from $1',
  'Włącz {1}': 'Unmute {1}',
  'Wycisz {1}': 'Mute {1}',
  'Odblokuj ścieżkę, żeby zmienić jej fragment.': 'Unlock the track to change its clip.',
  'Odblokuj {1}': 'Unlock {1}',
  'Zablokuj {1}': 'Lock {1}',
  '{1}. Kliknij kłódkę, żeby zachować ten fragment.': '{1}. Click the lock to keep this clip.',
  'Wszystkie ścieżki są wyciszone. Kliknij nazwę, żeby ją włączyć.': 'Every track is muted. Click a name to unmute it.',
  'wyciszono.': 'muted.',
  'włączono.': 'unmuted.',
  'fragment zablokowany.': 'clip locked.',
  'możesz znów zmieniać fragment.': 'you can change the clip again.',
  'Fragment od @1 z zachowaniem blokad.': 'Playing from @1. Locked tracks stayed as they were.',
  'Fragment od @1. Przeciągnij po skosie, żeby zrobić własną wersję.':
    'Playing from @1. Drag diagonally across the pads to make your own version.',
  'Graj na padach lub klawiaturze. Trzymaj strzałki, żeby dodać efekt. Shift + klawisz albo Shift + klik wycisza i włącza ścieżkę.':
    'Play the pads or your keyboard. Hold the arrow keys to add an effect. Shift + key or Shift + click mutes and unmutes a track.',
  'Shift + klawisz albo Shift + klik wycisza i włącza ścieżkę.':
    'Shift + key or Shift + click mutes and unmutes a track.',

  // miks
  Wersja: 'Version',
  'Wersja $1. Zmiany dotyczą tylko tej wersji.': 'Version $1. Changes only affect this version.',
  'Wersja $1': 'Version $1',
  Oryginał: 'Original',
  Powtórki: 'Repeats',
  Zamiana: 'Swap',
  Wstecz: 'Reverse',
  Rozsypka: 'Scatter',
  Auto: 'Auto',
  'Automatycznie zmieniaj pady w rytmie': 'Change pads automatically, in time',
  'Auto gra w rytmie. Zagraj pad, żeby przejąć rząd na dwa takty, albo zablokuj go kłódką.':
    'Auto is playing in time. Play a pad to take over its row for two bars, or lock the row.',
  'Auto wyłączone. Miks gra dalej.': 'Auto is off. The mix keeps playing.',
  'Auto wyłączone.': 'Auto is off.',
  Cofnij: 'Undo',
  Pomieszaj: 'Shuffle',
  'Nowy miks. Kliknij „Cofnij”, żeby wrócić do poprzedniego.': 'New mix. Click “Undo” to go back to the last one.',
  'Przywrócono poprzedni miks.': 'Back to the previous mix.',
  'Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.':
    'This browser is out of storage. Download the WAV before you leave.',

  // nagrywanie pętli
  'Nagraj sekwencję': 'Record a sequence',
  'zagraj pierwszy pad w tym rzędzie. Masz dwa takty.': 'play the first pad in this row. You have two bars.',
  'nagrywam (#1). Kliknij „Zapisz” lub graj do końca dwóch taktów.':
    'recording (#1). Click “Save” or play on until the two bars end.',
  Czekam: 'Waiting',
  Anuluj: 'Cancel',
  'Nagranie anulowane.': 'Recording cancelled.',
  'Pętla #1': 'Loop #1',
  'pętla #1': 'loop #1',
  'klawisz $1. Shift + $2 wycisza ścieżkę.': 'key $1. Shift + $2 mutes the track.',
  'brak wolnych klawiszy. Zmień przypisania w „Klawiszach”.': 'no free keys left. Change the shortcuts in “Keys”.',
  'Usuń pętlę #1': 'Delete loop #1',
  'Usunąć pętlę #1 z rzędu „{2}” z obu wersji?': 'Delete loop #1 from the “{2}” row in both versions?',
  'Usunięto pętlę. Oryginalne fragmenty są nadal dostępne.': 'Loop deleted. The original clips are still here.',

  // skróty klawiszowe
  Domyślne: 'Defaults',
  Gotowe: 'Done',
  'Kliknij przycisk i naciśnij klawisz. Backspace usuwa skrót.':
    'Click a button, then press a key. Backspace removes its shortcut.',
  'wybierz klawisz lub naciśnij Backspace.': 'press a key, or Backspace to remove the shortcut.',
  'Usunięto skrót. Wybierz kolejny przycisk lub kliknij „Gotowe”.':
    'Shortcut removed. Pick another button or click “Done”.',
  'Przeniesiono klawisz $1. Wybierz kolejny przycisk lub kliknij „Gotowe”.':
    'Key $1 moved here. Pick another button or click “Done”.',
  'Przypisano klawisz $1. Wybierz kolejny przycisk lub kliknij „Gotowe”.':
    'Key $1 assigned. Pick another button or click “Done”.',
  'Przywrócono domyślne klawisze.': 'Default keys restored.',

  // zapis i rolka
  Biblioteka: 'Library',
  'Edytor GRAJ ↗': 'Arrange editor ↗',
  '↶ Ostatnie 30 s': '↶ Last 30 s',
  'Pobierz ostatnie 30 sekund gry jako WAV': 'Download your last 30 seconds as WAV',
  'na żywo': 'live',
  'Najpierw zagraj kilka dźwięków.': 'Play a few sounds first.',
  'Ta przeglądarka nie obsługuje magnetofonu.': 'This browser can’t record what you play.',
  'Zapisano ostatni fragment gry.': 'Saved what you just played.',
  'Zagraj przez chwilę i spróbuj ponownie.': 'Play for a moment and try again.',
  'Zrób rolkę': 'Make a reel',
  'Pionowe wideo z ostatnich 30 sekund gry: TikTok, Reels, Shorts':
    'A vertical video of your last 30 seconds: TikTok, Reels, Shorts',
  'Pograj chociaż 3 sekundy, a zrobię z tego rolkę.': 'Play for at least 3 seconds and I’ll turn it into a reel.',
  'Robię rolkę z ostatnich sekund. Możesz grać dalej.': 'Making a reel of what you just played. You can keep playing.',
  'Rolka #1%': 'Reel #1%',
  'Rolka gotowa. Jest w Pobranych.': 'Your reel is ready. It’s in Downloads.',
  'Nie udało się zrobić rolki. {1}': 'Couldn’t make the reel. {1}',
  'Ta przeglądarka nie umie narysować wideo.': 'This browser can’t draw the video.',
};

// Okno „Jak grać?”
const HELP = {
  'Każda kolumna to dwa takty z innego miejsca w utworze. Kliknij czas, żeby zagrać wszystkie niezablokowane ścieżki z tego miejsca.':
    'Each column is two bars from a different spot in the song. Click a time to play every unlocked track from that spot.',
  'Narysuj swój miks.': 'Draw your mix.',
  'Przeciągnij po padach od góry do dołu. Każdy rząd gra jeden fragment. Nazwa instrumentu wycisza go, a kłódka chroni Twój wybór podczas mieszania.':
    'Drag across the pads from top to bottom. Each row plays one clip. Click an instrument’s name to mute it. The lock keeps your pick when you shuffle.',
  'Klawisze.': 'Keys.',
  'Shift + klawisz padu lub pętli wycisza cały rząd. Powtórz, żeby go włączyć. Tak samo działa Shift + klik. Żeby zmienić skrót, włącz „Klawisze”, kliknij pad albo przycisk i naciśnij wybrany klawisz. Zajęty klawisz trafi do nowego przycisku. Backspace usuwa przypisanie. Wybierz „Gotowe”, żeby znów grać.':
    'Shift + the key of a pad or loop mutes its whole row. Do it again to unmute. Shift + click works the same way. To change a shortcut, turn on “Keys”, click a pad or button and press the key you want. A key that is already taken moves to the new button. Backspace removes a shortcut. Choose “Done” to play again.',
  'Efekty.': 'Effects.',
  'Działają, dopóki trzymasz przycisk pod padami albo strzałkę. ← puszcza muzykę od tyłu, ↓ zatrzymuje ją jak taśmę, ↑ zabiera bas i dodaje echo, a → powtarza kawałek coraz szybciej. Gdy puścisz, muzyka wraca równo w rytmie. ↑ możesz łączyć z każdą inną strzałką.':
    'They work while you hold a button under the pads or an arrow key. ← plays the music backwards, ↓ stops it like a tape, ↑ takes the bass away and adds echo, and → repeats a slice faster and faster. Let go and the music comes back right on the beat. You can combine ↑ with any other arrow.',
  'Auto.': 'Auto.',
  'Zmienia po jednym padzie w rytmie utworu. Łączy dłuższe frazy z szybkimi przejściami między wokalem i gitarą. Pomija wyciszone i zablokowane rzędy. Zagraj pad, żeby przejąć rząd na dwa takty. Kliknij Auto ponownie, żeby zostawić bieżący miks.':
    'Changes one pad at a time, in time with the song. It mixes longer phrases with quick switches between vocals and guitar, and skips muted and locked rows. Play a pad to take over its row for two bars. Click Auto again to keep the current mix.',
  'Loop.': 'Loop.',
  'Kliknij Loop w wybranym rzędzie. Pierwsze uderzenie w pad rozpoczyna nagrywanie. Każde kolejne gra fragment od początku. Po dwóch taktach lub po kliknięciu „Zapisz” sekwencja pojawi się w tym rzędzie. Przy wcześniejszym zapisie ostatni pad dogra do końca dwóch taktów. Esc anuluje nagranie. Przycisk Loop i każda nowa pętla dostają wolny klawisz. Pętle są wspólne dla A i B.':
    'Click Loop in a row. Your first pad hit starts the recording, and every hit after that plays its clip from the start. After two bars, or when you click “Save”, the sequence appears in that row. If you save early, the last pad plays on until the two bars end. Esc cancels. The Loop button and every new loop get a free key. A and B share the same loops.',
  'A i B': 'A and B',
  'to dwa niezależne miksy. Przełączaj je w trakcie gry. Spacja uruchamia i zatrzymuje pętlę. Miksy zapamiętuję w tej przeglądarce. „Zapisz WAV” pobiera dwa takty, a „Ostatnie 30 s” zachowuje Twoją grę na żywo.':
    'are two separate mixes. Switch between them while you play. Space starts and stops the loop. This browser remembers your mixes. “Save WAV” downloads two bars, and “Last 30 s” keeps what you just played live.',
  'Rolka.': 'Reel.',
  'Pograj, a potem kliknij „Zrób rolkę”. Dostaniesz pionowe wideo na TikToka, Reelsy albo Shorts: ostatnie 30 sekund z padami, które świecą dokładnie wtedy, kiedy grały. Zaczyna się i kończy równo z taktem.':
    'Play for a bit, then click “Make a reel”. You get a vertical video for TikTok, Reels or Shorts: your last 30 seconds, with the pads lighting up exactly when they played. It starts and ends on the bar.',
  'zmienia kolejność cięć i dodaje powtórki oraz odwrócone dźwięki. Kłódka chroni wybór padu. Puste pola oznaczają brak wyraźnego dźwięku.':
    'reorders the cuts and adds repeats and reversed sounds. The lock keeps the pad you picked. Empty spaces mean there was no clear sound there.',
  'Zmiana piosenki.': 'Changing songs.',
  'Kliknij tytuł lub okładkę. Numery nad kolumnami wskazują źródło. Druga piosenka gra w tempie pierwszej. Podczas wczytywania nadal gra poprzedni miks, a magnetofon zachowuje ostatnie 30 sekund.':
    'Click a title or a cover. The numbers above the columns show which song they come from. The second song plays at the tempo of the first. While a new song loads, the old mix keeps playing and your last 30 seconds stay on tape.',
  'Wracam do gry': 'Back to playing',
};

const SERVER = {
  // etapy
  'Czeka na swoją kolej': 'Waiting in line',
  'Pobieram dźwięk': 'Getting the audio',
  'Aktualizuję pobieranie': 'Updating the downloader',
  'Rozdzielam utwór na ścieżki': 'Splitting the song into stems',
  'Oddzielam wokal': 'Separating the vocals',
  'Rozdzielam instrumenty': 'Separating the instruments',
  'Rozbijam perkusję': 'Splitting up the drums',
  'Sprawdzam, co gra, tempo i tonację': 'Checking what plays, the tempo and the key',
  'Tnę: $1': 'Cutting: $1',
  'Zapisuję paczkę': 'Saving the pack',

  // link i plik
  'Nie udało się': 'Failed',
  'To nie wygląda na link. Wklej adres zaczynający się od https://':
    'That doesn’t look like a link. Paste an address that starts with https://',
  "To adres samej PACZKI. Wklej link do piosenki, np. z YouTube'a, albo wrzuć plik.":
    'That’s the address of paczka itself. Paste a link to a song, for example from YouTube, or drop in a file.',
  'Nie znam formatu (brak). Wrzuć plik audio albo wideo.':
    'I can’t tell what kind of file this is. Drop in an audio or video file.',
  'Nie znam formatu $1. Wrzuć plik audio albo wideo.': 'I don’t know the $1 format. Drop in an audio or video file.',
  'Nagranie jest krótsze niż 5 sekund': 'The recording is shorter than 5 seconds',
  'Nie udało się odczytać pliku audio: $1': 'Couldn’t read the audio file: $1',
  '$1: oczekiwano $2 Hz, jest $3 Hz': '$1: expected $2 Hz, got $3 Hz',
  'Nie ma takiej paczki': 'No such pack',
  'Nie ma takiej próbki': 'No such sample',
  'Nie ma takiego pliku: $1': 'No such file: $1',
  'Nie ma takiego pliku': 'No such file',

  // pobieranie z sieci
  'Pod tym adresem nie ma piosenki, którą umiem pobrać. Wklej link do konkretnego utworu albo wrzuć plik.':
    'There’s no song I can download at this address. Paste a link to a specific song or drop in a file.',
  'Pod tym adresem nic nie ma. Sprawdź, czy link jest cały, albo wrzuć plik.':
    'There’s nothing at this address. Check that the whole link is there, or drop in a file.',
  'Ten film jest prywatny. Jeśli masz plik z tą piosenką, wrzuć go.':
    'This video is private. If you have the song as a file, drop it in.',
  'Ten film wymaga potwierdzenia wieku, więc nie mogę go pobrać. Wrzuć plik.':
    'This video is age-restricted, so I can’t download it. Drop in a file instead.',
  'YouTube chwilowo blokuje pobieranie z tego łącza. Spróbuj za kilkanaście minut albo wrzuć plik.':
    'YouTube is blocking downloads from this connection for now. Try again in 15 minutes or so, or drop in a file.',
  'Ten film jest zablokowany w Twoim kraju. Wrzuć plik, jeśli go masz.':
    'This video is blocked in your country. Drop in the file if you have it.',
  'Ten film jest niedostępny albo został usunięty.': 'This video is unavailable or has been removed.',
  'Nie mogę się połączyć. Sprawdź internet i spróbuj jeszcze raz.':
    'I can’t connect. Check your internet connection and try again.',
  'YouTube coś zmienił i pobieranie na razie nie działa. Uruchom aktualizację PACZKI albo wrzuć plik.':
    'YouTube changed something, so downloads don’t work right now. Update paczka or drop in a file.',
  'Nie udało się pobrać. Spróbuj jeszcze raz albo wrzuć plik.': 'Download failed. Try again or drop in a file.',
  'Nie udało się pobrać: $1': 'Download failed: $1',
  'Pobieranie trwa za długo. Sprawdź internet i spróbuj jeszcze raz.':
    'The download is taking too long. Check your internet connection and try again.',

  // Na skos i rolka
  'Brakuje wiarygodnego tempa utworu.': 'This song has no reliable tempo.',
  'Brakuje ścieżek w folderze Stems. Utwórz tę paczkę ponownie.':
    'Some stems are missing from the Stems folder. Make this pack again.',
  'Potrzebuję co najmniej dwóch pełnych taktów.': 'I need at least two full bars.',
  'Potrzebne są ścieżki WAV 44,1 kHz mono lub stereo.': 'The stems have to be 44.1 kHz WAV files, mono or stereo.',
  'Nie znalazłem słyszalnego fragmentu.': 'I couldn’t find a clip you could hear.',
  'Nie udało się odczytać ścieżek. Sprawdź folder Stems i FFmpeg.':
    'Couldn’t read the stems. Check the Stems folder and FFmpeg.',
  'Nie udało się złożyć wideo. Spróbuj jeszcze raz.': 'Couldn’t put the video together. Try again.',
};

export const EN = { ...COMMON, ...LIBRARY, ...SLANT, ...HELP, ...SERVER };

// Wzory, które pasują do wielu tekstów. Sprawdzane na końcu, po rozdzieleniu tekstu na „·”.
export const GENERAL = {
  '{1} (kliknij, żeby posłuchać)': '{1} (click to listen)',
  '{1} ↩': '{1} ↩',
  '▾ {1}': '▾ {1}',
  '▸ {1}': '▸ {1}',
  '{1} / {2}': '{1} / {2}',
  '{1} @2': '{1} @2',
};
