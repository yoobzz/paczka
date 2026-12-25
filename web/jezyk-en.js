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
  Więcej: 'More',
  Zapisz: 'Save',
  'Szukam fragmentów, które zagrają razem…': 'Looking for clips that work together…',

  // piosenki
  'Pierwsza piosenka': 'First song',
  'Druga piosenka': 'Second song',
  'Bez drugiej piosenki': 'No second song',
  'Dodaj drugą piosenkę': 'Add a second song',
  'Brak drugiej paczki': 'No second pack yet',
  '$1 półt.': '$1 st',
  'Zmienne tempo. Niektóre uderzenia mogą się rozchodzić.': 'The tempo changes. Some hits may drift apart.',
  'Wczytuję $1…': 'Loading $1…',
  'Nie udało się wczytać piosenki. {1}': 'Couldn’t load the song. {1}',
  'Kliknij dowolny pad.': 'Click any pad.',
  'Nowe rzędy są wyłączone. Kliknij pad, żeby je włączyć.': 'The new rows are off. Click a pad to turn them on.',
  'Zdejmij piosenkę': 'Remove song',
  'Zdjęto piosenkę': 'Song removed',
  'Nie znaleziono paczki.': 'Pack not found.',
  'Wróć do biblioteki': 'Back to the library',
  'Niepełny dźwięk. Spróbuj ponownie.': 'The sound didn’t load fully. Try again.',

  // pady
  Graj: 'Play',
  Stop: 'Stop',
  'Wybór fragmentów': 'Clips',
  Efekty: 'Effects',
  'Od tyłu': 'Backwards',
  Taśma: 'Tape stop',
  Odlot: 'Lift-off',
  Zacinka: 'Stutter',
  'Muzyka leci od tyłu, równo w rytmie.': 'The music runs backwards, right on the beat.',
  'Muzyka zwalnia i staje jak wyłączany magnetofon.': 'The music slows to a halt like a tape machine switched off.',
  'Bas znika i rośnie echo. Puść, a wszystko wróci.': 'The bass drops out and the echo builds. Let go and it all comes back.',
  'Powtarza kawałek. Im dłużej trzymasz, tym szybciej.': 'Repeats a slice. The longer you hold, the faster it goes.',
  'Zagraj fragment od $1': 'Play everything from $1',
  'Włącz {1}': 'Turn on {1}',
  'Wyłącz {1}': 'Turn off {1}',
  'Odblokuj ścieżkę, żeby zmienić jej fragment.': 'Unlock the track to change its clip.',
  'Odblokuj {1}': 'Unlock {1}',
  'Wszystkie rzędy są wyłączone.': 'Every row is off.',
  'Wszystko jest wyłączone. Kliknij dowolny pad.': 'Everything is off. Click any pad.',
  'Zablokuj {1}': 'Lock {1}',
  'wyłączono.': 'off.',
  'włączono.': 'on.',
  'fragment zablokowany.': 'clip locked.',
  'możesz znów zmieniać fragment.': 'you can change the clip again.',
  'Fragment od @1 z zachowaniem blokad.': 'Playing from @1. Locked tracks stayed as they were.',
  'Fragment od @1.': 'Playing from @1.',

  // miks
  'Wersja $1': 'Version $1',
  Oryginał: 'Original',
  Powtórki: 'Repeats',
  Zamiana: 'Swap',
  Wstecz: 'Reverse',
  Rozsypka: 'Scatter',
  Auto: 'Auto',
  'Auto gra. Twój pad przejmuje rząd na dwa takty, a kłódka na stałe.':
    'Auto is playing. Your pad takes over its row for two bars, a lock keeps it for good.',
  'Auto wyłączone. Miks gra dalej.': 'Auto is off. The mix keeps playing.',
  'Auto wyłączone.': 'Auto is off.',
  'Auto się zatrzymało. Włącz je jeszcze raz.': 'Auto stopped. Turn it on again.',
  'Styl Auto': 'Auto style',
  'potem {1}': 'then {1}',
  'Za chwilę': 'Up next',
  Numer: 'Track',
  Impreza: 'Party',
  Siekanka: 'Chops',
  Spokój: 'Calm',
  Intro: 'Intro',
  Zwrotka: 'Verse',
  Podbicie: 'Build',
  Refren: 'Chorus',
  Przerwa: 'Break',
  Narastanie: 'Rise',
  Finał: 'Finale',
  Wyjście: 'Outro',
  Rozgrzewka: 'Warm-up',
  Drop: 'Drop',
  'Zmiana głosu': 'Voice swap',
  'Zmiana basu': 'Bass swap',
  Groove: 'Groove',
  Napięcie: 'Tension',
  Bit: 'Beat',
  Motyw: 'Motif',
  Rozmowa: 'Talk',
  Oddech: 'Breath',
  Solo: 'Solo',
  Świt: 'Dawn',
  Głos: 'Voice',
  Odpływ: 'Ebb',
  Puls: 'Pulse',
  Fala: 'Wave',
  Cofnij: 'Undo',
  Losuj: 'Shuffle',
  'DNA: $1': 'DNA: $1',
  'Nowy miks.': 'New mix.',
  'Przywrócono poprzedni miks.': 'Back to the previous mix.',
  'Brak miejsca na zapis w przeglądarce. Pobierz WAV przed wyjściem.':
    'This browser is out of storage. Download the WAV before you leave.',

  // nagrywanie pętli
  'Nagraj pętlę': 'Record a loop',
  'zagraj w tym rzędzie': 'play this row',
  'nagrywam (#1)': 'recording (#1)',
  Czekam: 'Waiting',
  Anuluj: 'Cancel',
  'Nagranie anulowane.': 'Recording cancelled.',
  Pętla: 'Loop',
  'Pętla #1': 'Loop #1',
  'pętla #1': 'loop #1',
  'klawisz $1.': 'key $1.',
  'brak wolnych klawiszy. Zmień przypisania w „Klawiszach”.': 'no free keys left. Change the shortcuts in “Keys”.',
  'Usuń pętlę #1': 'Delete loop #1',
  'Usunięto pętlę. „Cofnij” ją przywróci.': 'Loop deleted. “Undo” brings it back.',

  // chopy: „Siekanka” to po angielsku już „Chops”, więc te nazywają się inaczej
  Chopy: 'One-shots',
  'Wybierz chopy': 'Choose one-shots',
  'Wybór chopów': 'All one-shots',
  'Dodaj chop': 'Add a one-shot',
  'Na pasek': 'Add to the strip',
  'Zdejmij z paska': 'Take off the strip',
  'zdjęto z paska.': 'taken off the strip.',
  'jest na pasku.': 'is on the strip.',
  'Pasek jest pełny. Zdejmij któryś chop.': 'The strip is full. Take one off first.',
  'Klik gra. Plus daje chop na pasek.': 'Click to hear it. Plus puts it on the strip.',

  // skróty klawiszowe
  Domyślne: 'Defaults',
  Gotowe: 'Done',
  'Kliknij przycisk, potem naciśnij klawisz.': 'Click a button, then press a key.',
  'naciśnij klawisz': 'press a key',
  'Usunięto skrót.': 'Shortcut removed.',
  'Przeniesiono klawisz $1.': 'Key $1 moved here.',
  'Przypisano klawisz $1.': 'Key $1 assigned.',
  'Przywrócono domyślne klawisze.': 'Default keys restored.',

  // nagrywanie i zapis
  'Ta przeglądarka nie umie nagrywać.': 'This browser can’t record.',
  'Nagrywam.': 'Recording.',
  'Nagranie ruszy z pierwszym dźwiękiem.': 'Recording starts with the first sound.',
  'Nic nie zagrało, więc nie ma czego zapisać.': 'Nothing played, so there’s nothing to save.',
  Nagranie: 'Recording',
  'Ostatnie sekundy': 'Last seconds',
  Nagraj: 'Record',
  'Zakończ nagranie': 'Stop recording',
  'Nagranie ma już 10 minut, więc je kończę.': 'That’s 10 minutes, so I’m ending the recording.',
  Posłuchaj: 'Listen',
  'Zatrzymaj odsłuch': 'Stop listening',
  Dźwięk: 'Audio',
  'Wideo pionowe': 'Vertical video',
  'Wideo poziome': 'Wide video',
  Zamknij: 'Close',
  GRAJ: 'Arrange',
  'Ostatnie 30 s': 'Last 30 s',
  '↶ Ostatnie 30 s': '↶ Last 30 s',
  'Najpierw zagraj kilka dźwięków.': 'Play a few sounds first.',
  'Pętla WAV': 'WAV loop',
  English: 'Polski',
  'na żywo': 'live',
  'Wideo potrzebuje co najmniej 3 sekund grania.': 'A video needs at least 3 seconds of playing.',
  'Robię wideo. Możesz grać dalej.': 'Making the video. You can keep playing.',
  'Wideo jest w Pobranych.': 'The video is in Downloads.',
  'Dźwięk jest w Pobranych.': 'The audio is in Downloads.',
  'Nie udało się zrobić wideo. {1}': 'Couldn’t make the video. {1}',
  'Ta przeglądarka nie umie narysować wideo.': 'This browser can’t draw the video.',
  'Spróbuj jeszcze raz.': 'Try again.',
  'PACZKA nie odpowiada. Sprawdź, czy jest włączona.': 'PACZKA isn’t responding. Check that it’s running.',
  'Nagranie nie jest jeszcze zapisane. Zrób to jeszcze raz, żeby je wyrzucić.':
    'This recording isn’t saved yet. Do it again to throw it away.',
};

// Pomoc na ekranie: jedno zdanie o każdym przycisku.
const HELP = {
  Pomoc: 'Help',
  'Pokazuje nazwy i klawisze wszystkich przycisków.': 'Shows the name and key of every button.',
  'Klik w pad włącza, drugi klik wyłącza.': 'Click a pad to turn it on, click again to turn it off.',
  'Kliknij, żeby zmienić piosenkę.': 'Click to change the song.',
  'Kliknij, żeby dołożyć drugą piosenkę.': 'Click to add a second song.',
  Dodaj: 'Add',
  'Włącza cały ten moment piosenki.': 'Turns on this whole moment of the song.',
  'Włącza i wyłącza ten rząd.': 'Turns this row on and off.',
  'Auto i losowanie nie ruszą tego rzędu.': 'Auto and Shuffle will leave this row alone.',
  'Nagrywa Twoją pętlę: graj w tym rzędzie przez dwa takty.': 'Records your own loop: play this row for two bars.',
  'Twoje pętle': 'Your loops',
  'Pojedyncze dźwięki. Grają od razu, nawet gdy muzyka stoi. Tu wybierasz, które masz na pasku.':
    'Single sounds. They play right away, even when the music is stopped. Choose which ones sit on the strip here.',
  'Trzymaj. {1}': 'Hold it. {1}',
  'Ratuje ostatnie 30 sekund grania, gdy nie było nagrywania.': 'Rescues your last 30 seconds when you weren’t recording.',
  'Nagrywa to, co grasz. Potem zapiszesz dźwięk albo wideo.': 'Records what you play. Then save it as audio or video.',
  'Zapisuje dwa takty, które teraz grają w kółko.': 'Saves the two bars that are looping now.',
  'Zmienia klawisze: kliknij przycisk, potem naciśnij klawisz.': 'Changes the keys: click a button, then press a key.',
  'Ta sama piosenka w edytorze GRAJ.': 'The same song in the Arrange editor.',
  'Drugą piosenkę grasz z Shiftem.': 'Hold Shift to play the second song.',
  'Zdejmuje tę piosenkę z ekranu.': 'Takes this song off the screen.',
  'Zmienia język na angielski.': 'Switches the language to Polish.',
  'Dwa osobne miksy. Przełączaj je w trakcie grania.': 'Two separate mixes. Switch between them as you play.',
  'Tnie i przestawia dźwięki. Im dalej w prawo, tym mocniej.': 'Cuts and rearranges the sounds. Further right means wilder.',
  'Włącza i zatrzymuje muzykę.': 'Starts and stops the music.',
  'Gra samo w stylu, który wybierzesz. Twój pad przejmuje rząd na dwa takty.':
    'Plays by itself in the style you pick. Your pad takes over its row for two bars.',
  'Cały utwór: zwrotki, podbicia i wracający refren': 'A whole track: verses, builds and a chorus that returns',
  'Set DJ-a: równy bit, riff, cięcie basu i drop': 'A DJ set: steady beat, riff, bass cuts and a drop',
  'Pady jak na MPC: motyw, powtórka, odpowiedź, rolka': 'Pads like on an MPC: motif, repeat, answer, roll',
  'Dwie, trzy warstwy, powolne zmiany, długie odloty': 'Two or three layers, slow changes, long lift-offs',
  'Cofa ostatnią zmianę.': 'Takes back your last change.',
  'Losuje nowy miks. Rzędy z kłódką zostają.': 'Rolls a new mix. Locked rows stay.',
  spacja: 'space',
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
  'Nie ma takiego wideo.': 'No such video.',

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
