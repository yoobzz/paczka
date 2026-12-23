// Angielskie teksty edytora GRAJ (po angielsku: Arrange). Zasady zapisu: patrz jezyk-en.js.

const WORDS = {
  'graj · paczka': 'arrange · paczka',
  takt: 'bar',
  takty: 'bars',
  taktów: 'bars',
  '#1 takt': '#1 bar',
  '#1 takty': '#1 bars',
  '#1 taktów': '#1 bars',

  // instrumenty
  BĘBNY: 'DRUMS',
  BAS: 'BASS',
  WOKAL: 'VOCALS',
  KLAWISZE: 'KEYS',
  SYNTH: 'SYNTH',
  GITARA: 'GUITAR',
  synth: 'synth',

  // części utworu
  INTRO: 'INTRO',
  ZWROTKA: 'VERSE',
  REFREN: 'CHORUS',
  KONIEC: 'OUTRO',
  intro: 'intro',
  zwrotka: 'verse',
  refren: 'chorus',
  koniec: 'outro',
  'INTRO #1': 'INTRO #1',
  'ZWROTKA #1': 'VERSE #1',
  'REFREN #1': 'CHORUS #1',
  'KONIEC #1': 'OUTRO #1',
  'CZĘŚĆ #1': 'SECTION #1',
  'intro #1': 'intro #1',
  'zwrotka #1': 'verse #1',
  'refren #1': 'chorus #1',
  'koniec #1': 'outro #1',
  'część #1': 'section #1',

  // rodzaje dźwięków
  stopy: 'kicks',
  werble: 'snares',
  'hi-haty': 'hi-hats',
  talerze: 'cymbals',
  tomy: 'toms',
  pętle: 'loops',
  chopy: 'chops',
  frazy: 'phrases',
  nuty: 'notes',
  kawałki: 'slices',
  Stopa: 'Kick',
  Werbel: 'Snare',
  'Hi-hat': 'Hi-hat',
  Talerz: 'Cymbal',
  Tom: 'Tom',
  Chop: 'Chop',
  Fraza: 'Phrase',
  Nuta: 'Note',
  Kawałek: 'Slice',
  'H#1': 'B#1', // po angielsku nuta H to B
  'Pętla #1 takt': 'Loop #1 bar',
  'Pętla #1 takty': 'Loop #1 bars',
  'Stopa {1}': 'Kick {1}',
  'Werbel {1}': 'Snare {1}',
  'Hi-hat {1}': 'Hi-hat {1}',
  'Talerz {1}': 'Cymbal {1}',
  'Tom {1}': 'Tom {1}',
  'Chop {1}': 'Chop {1}',
  'Fraza {1}': 'Phrase {1}',
  'Nuta {1}': 'Note {1}',
  '(syntezator)': '(synthetic)',
  'kawałek #1': 'slice #1',
  ciemny: 'dark',
  jasny: 'bright',
  mocny: 'strong', // o dźwięku i o swingu
  cichy: 'quiet',
  krótki: 'short',
  długi: 'long',
  'z @1': 'at @1',
};

const START = {
  'wczytuję paczkę…': 'loading the pack…',
  'słucham dźwięków z paczki…': 'listening to the sounds in the pack…',
  'Nie ma takiej paczki.': 'No such pack.',
  'Wróć do listy': 'Back to the list',
  'Coś poszło nie tak: {1}': 'Something went wrong: {1}',
  'brak próbki $1': 'missing sample $1',
  paczki: 'packs',

  'Pierwszy raz?': 'First time?',
  'Samouczek: zrobimy razem nutę krok po kroku': 'Tutorial: let’s make a track together, step by step',
  '1. Z jakich części ma być utwór': '1. Which sections the song has',
  'Kliknij część, żeby ją wyłączyć albo włączyć. Przyciski − i + zmieniają, ile trwa.':
    'Click a section to turn it on or off. The − and + buttons change how long it is.',
  'wyłącz tę część': 'turn this section off',
  'włącz tę część': 'turn this section on',
  krócej: 'shorter',
  dłużej: 'longer',
  '+ część': '+ section',
  'dodaj część': 'add a section',
  razem: 'total',
  ', około @1': ', about @1',
  'zwykły układ': 'default layout',
  '2. Z jakich instrumentów': '2. Which instruments',
  '3. Kto robi nuty': '3. Who writes the notes',
  'zrób za mnie': 'do it for me',
  'układam…': 'writing…',
  'Ułożę wszystkie nuty z najlepszych dźwięków. Potem zmienisz, co chcesz.':
    'I’ll write all the notes using the best sounds. Then you change whatever you like.',
  'pętle z piosenki': 'loops from the song',
  'odwrócone dźwięki': 'reversed sounds',
  'sam robię': 'I’ll do it myself',
  'Pusty utwór z wybranymi częściami i dobrymi dźwiękami. Nuty wstawiasz ty.':
    'An empty song with your sections and good sounds. You add the notes.',
  'wróć do poprzedniego utworu': 'back to the previous song',
  'Samouczek zrobi nowy, pusty utwór. Obecny przywrócisz przyciskiem „cofnij”.':
    'The tutorial starts a new, empty song. “Undo” brings the current one back.',
  'Zacząć od nowa? Obecny utwór da się przywrócić przyciskiem „cofnij”.':
    'Start over? “Undo” brings the current song back.',
};

const TAPE = {
  graj: 'play',
  stop: 'stop',
  'cofnij (Cmd+Z)': 'undo (Cmd+Z)',
  tempo: 'tempo',
  wolniej: 'slower',
  szybciej: 'faster',
  'wpisz tempo i Enter': 'type a tempo and press Enter',
  'gra cały utwór': 'playing the whole song',
  'w kółko:': 'looping:',
  'wróć do całego utworu': 'back to the whole song',
  rytm: 'groove',
  'swing: co druga szesnastka gra później, jak w hip-hopie i funku':
    'swing: every other sixteenth plays late, like in hip-hop and funk',
  równo: 'straight',
  lekki: 'light',
  swing: 'swing',
  'jak człowiek': 'human feel',
  'drobne nierówności w czasie i sile, jakby grał człowiek':
    'small differences in timing and loudness, as if a person were playing',
  'samouczek krok po kroku': 'step-by-step tutorial',
  'zacznij od nowa': 'start over',
  'Zapisz ostatnie 30 sekund gry do WAV': 'Save your last 30 seconds to WAV',
  'Brak obsługi nagrywania': 'Can’t record here',
  'Najpierw zagraj': 'Play something first',
  'zapisz utwór (WAV)': 'save song (WAV)',
  'zgrywam…': 'rendering…',
  utwór: 'song',

  // podpowiedź pod paskiem
  'Zmieniasz jeden instrument w jednej części, a ona gra w kółko.':
    'You’re editing one instrument in one section while it loops.',
  'zamyka i wraca do całego utworu.': 'closes this and goes back to the whole song.',
  'Pusty utwór. Kliknij': 'Empty song. Click',
  'na kafelku i wstaw nuty. Nie wiesz jak? „?” uruchomi samouczek.':
    'on a tile and add some notes. Not sure how? “?” starts the tutorial.',
  kafelek: 'tile',
  'gra / nie gra': 'on / off',
  'nazwa instrumentu': 'instrument name',
  'nazwa części': 'section name',
  wycisz: 'mute',
  przeskocz: 'jump',
  '… przeskocz': '… jump',
  'w kółko': 'loop',
  spacja: 'space',

  // części utworu
  'przeskocz tu od następnego taktu (klawisz $1)': 'jump here at the next bar (key $1)',
  'przeskocz tu od następnego taktu': 'jump here at the next bar',
  'graj od tej części (klawisz $1)': 'play from this section (key $1)',
  'graj od tej części': 'play from this section',
  'graj cały utwór': 'play the whole song',
  'graj tę część w kółko': 'loop this section',
  'nazwa, długość, kopia, przesuń, usuń': 'name, length, copy, move, delete',
  'dodaj część utworu': 'add a section',
  nazwa: 'name',
  długość: 'length',
  'Ta sama nazwa i te same nuty w #1 częściach tego rodzaju.': 'Same name and same notes in all #1 sections of this kind.',
  'jeszcze raz obok': 'repeat it right after',
  'te same nuty': 'same notes',
  'kopia obok z osobnymi nutami': 'copy with its own notes',
  'do zmiany bez psucia tej': 'change it without touching this one',
  'osobne nuty tylko tutaj': 'separate notes just here',
  'inne {1} bez zmian': 'any other {1} stays the same',
  '↗ przejście przed tą częścią:': '↗ transition into this section:',
  jest: 'yes',
  '← w lewo': '← left',
  'w prawo →': 'right →',
  'usuń tę część': 'delete this section',
  'nowa część na końcu': 'new section at the end',
  'nazwa, np. DROP': 'name, e.g. DROP',
  dodaj: 'add',
  'Pusta, ze wszystkimi instrumentami. Nuty wstawisz ołówkiem.':
    'Empty, with every instrument. Add notes with the pencil.',
  'albo jeszcze raz': 'or repeat one of these',

  // kafelki
  '{1} w: {2} · klik: wyłącz': '{1} in: {2} · click: turn off',
  '{1} w: {2} · klik: włącz': '{1} in: {2} · click: turn on',
  'nuty: {1} w: {2}': 'notes: {1} in: {2}',
  'przejście przed następną częścią': 'transition into the next section',
  'włącz cały instrument (klawisz #1)': 'unmute the whole instrument (key #1)',
  'wycisz cały instrument (klawisz #1)': 'mute the whole instrument (key #1)',
  cisza: 'muted',
};

const PANEL = {
  'w części:': 'in:',
  'zmiana dotyczy każdej (#1×)': 'changes every one of them (#1×)',
  'gra tutaj': 'plays here',
  'nie gra tutaj': 'silent here',
  'losuj nuty': 'random notes',
  'nowe nuty tego instrumentu w tej części, te same dźwięki':
    'new notes for this instrument in this section, same sounds',
  'skopiuj z…': 'copy from…',
  'weź nuty tego instrumentu z innej części utworu': 'take this instrument’s notes from another section',
  'skopiuj nuty z części': 'copy the notes from',
  'Ten instrument nie ma jeszcze nut w innej części.': 'This instrument has no notes in any other section yet.',
  'inne dźwięki': 'other sounds',
  'inne dźwięki i nowe nuty we wszystkich częściach': 'other sounds and new notes in every section',
  'zamknij (Esc)': 'close (Esc)',
  głośność: 'volume',
  efekt: 'effect',
  brak: 'none',
  pogłos: 'reverb',
  echo: 'echo',
  filtr: 'filter',
  'grają melodię': 'play the melody',
  'grają użyte dźwięki': 'play the sounds in use',
  'nagrywaj granie': 'record my playing',
  'zapisuje to, co grasz klawiszami, kiedy gra muzyka': 'records what you play on the keys while the music plays',

  // wybrany dźwięk
  'Kliknij nazwę dźwięku po lewej, żeby go posłuchać i zmienić. Kliknij kratkę, żeby go wstawić.':
    'Click a sound’s name on the left to hear it and change it. Click a square to place it.',
  'Melodia: {1}': 'Melody: {1}',
  posłuchaj: 'listen',
  'obróbka i cięcie': 'edit and slice',
  'jeszcze nieużyty: kliknij kratkę w jego rzędzie': 'not used yet: click a square in its row',
  odwróć: 'reverse',
  'graj od końca do początku': 'play it from end to start',
  'wysokość $1': 'pitch $1',
  'oktawa niżej': 'an octave down',
  'oktawa wyżej': 'an octave up',
  'pół tonu niżej': 'a semitone down',
  'pół tonu wyżej': 'a semitone up',
  'głośność tego dźwięku': 'volume of this sound',
  'przytnij, wycisz brzegi, zmień barwę albo potnij na kawałki':
    'trim it, fade its edges, change its tone or cut it into slices',
  'czym grać melodię…': 'melody sound…',
  'czym grać melodię': 'melody sound',
  'usuń ten dźwięk ze wszystkich części': 'remove this sound from every section',

  // obróbka i cięcie
  'przytnij i obrób': 'trim and edit',
  'potnij na kawałki': 'cut into slices',
  'zamknij edytor': 'close the editor',
  początek: 'start',
  wejście: 'fade in',
  wyjście: 'fade out',
  barwa: 'tone',
  '#1 ms': '#1 ms',
  'bez zmian': 'unchanged',
  ciemniej: 'darker',
  jaśniej: 'brighter',
  'od nowa': 'reset',
  'Ciągnij uchwyty „początek” i „koniec”, żeby przyciąć. Wejście i wyjście łagodnie wyciszają brzegi, barwa robi dźwięk ciemniejszym albo jaśniejszym.':
    'Drag the “start” and “end” handles to trim. The fades soften the edges, and tone makes the sound darker or brighter.',
  'po uderzeniach': 'at every hit',
  'albo równo na': 'or evenly into',
  kawałków: 'slices',
  'posłuchaj kawałka #1': 'listen to slice #1',
  'dodaj kawałki jako dźwięki': 'add slices as sounds',
  'dodaj i ułóż po kolei': 'add and lay out in order',
  'Kliknij falę, żeby dodać cięcie. Ciągnij kreskę, żeby je przesunąć, dwuklik ją usuwa. Kawałki pojawią się w grupie „kawałki” i grasz nimi jak każdym dźwiękiem.':
    'Click the wave to add a cut. Drag a line to move it, double-click to remove it. The slices appear in the “slices” group and play like any other sound.',

  // rzędy
  'takt #1': 'bar #1',
  Melodia: 'Melody',
  'każda nuta w tonacji': 'every note is in key',
  '1 gra tutaj': '1 plays here',
  '#1 gra tutaj': '#1 play here',
  'losuj z różnych': 'random from several',
  'wzór dla całej grupy, każde uderzenie z innego dźwięku':
    'a pattern for the whole group, with a different sound on every hit',
  'gotowe wzory i losowanie tylko dla tego dźwięku': 'ready-made patterns and random hits, just for this sound',

  // wzory
  '{1}: zastąp nuty w tym rzędzie': '{1}: replace the notes in this row',
  '{1}: każde uderzenie z innego dźwięku': '{1}: a different sound on every hit',
  'z ilu różnych': 'how many sounds',
  wszystkich: 'all',
  'co 1/4': 'every 1/4',
  'na każde uderzenie': 'on every beat',
  'co 1/8': 'every 1/8',
  'dwa razy na uderzenie': 'twice per beat',
  'co 1/16': 'every 1/16',
  'cztery razy na uderzenie': 'four times per beat',
  pomiędzy: 'in between',
  'w połowie każdego uderzenia (jak hi-hat w house)': 'halfway through each beat (like a house hi-hat)',
  'na 2 i 4': 'on 2 and 4',
  'jak werbel': 'like a snare',
  'losuj rzadko': 'random, a few',
  'losuj średnio': 'random, some',
  'losuj gęsto': 'random, lots',
  'w kółko przez całą część': 'loop through the whole section',
  'raz, na początku': 'once, at the start',
  'od połowy': 'from halfway',
  'różne po kolei, w kółko': 'one after another, looped',
  'losowo, z przerwami': 'random, with gaps',
  'wyczyść ten rząd': 'clear this row',
  'wyczyść całą grupę': 'clear the whole group',
};

const TUTORIAL = {
  samouczek: 'tutorial',
  'krok #1 z #2': 'step #1 of #2',
  'zakończ samouczek': 'end the tutorial',
  wstecz: 'back',
  dalej: 'next',
  pomiń: 'skip',
  'zrób to za mnie': 'do it for me',

  'Zrobimy razem prosty kawałek: <b>bębny, bas i melodię</b>. Utwór ma dwie części, zwrotkę i refren, po 4 takty. To, co masz kliknąć, zawsze świeci na fioletowo. Jak nie chcesz klikać sam, jest <b>„zrób to za mnie”</b>.':
    'Let’s make a simple track together: <b>drums, bass and a melody</b>. The song has two sections, a verse and a chorus, 4 bars each. Whatever you need to click always glows purple. If you’d rather not click it yourself, use <b>“do it for me”</b>.',
  'Zaczynamy od rytmu. Kliknij świecący <b>ołówek</b> na kafelku <b>{1} w ZWROTCE</b>. (Sam kafelek włącza i wyłącza instrument w tej części.)':
    'We start with the beat. Click the glowing <b>pencil</b> on the <b>{1}</b> tile in the <b>VERSE</b>. (The tile itself turns the instrument on and off in that section.)',
  'To panel bębnów. Każdy rząd to inny dźwięk z paczki, najlepsze są na górze każdej grupy. Kratki idą w prawo jak czas: 2 takty, w każdym 16 kratek. Kliknij nazwę <b>Stopa</b> po lewej, żeby jej posłuchać.':
    'This is the drum panel. Every row is a different sound from the pack, with the best ones at the top of each group. The squares run left to right like time: 2 bars, 16 squares in each. Click the name <b>Kick</b> on the left to hear it.',
  '<b>Stopa</b> to „bum”. Kliknij 4 świecące kratki w rzędzie Stopa: na początku każdego pół taktu. Druga kratka w tym samym miejscu usuwa dźwięk.':
    'The <b>kick</b> is the “boom”. Click the 4 glowing squares in the Kick row, at the start of every half bar. Clicking the same square again removes the sound.',
  '<b>Werbel</b> to „klap”, gra pomiędzy stopami. Kliknij świecące kratki w rzędzie Werbel.':
    'The <b>snare</b> is the “clap” that plays between the kicks. Click the glowing squares in the Snare row.',
  '<b>Hi-hat</b> to „ts”, gra w przerwach i trzyma tempo. Kliknij świecące kratki w rzędzie Hi-hat.':
    'The <b>hi-hat</b> is the “ts” that fills the gaps and keeps time. Click the glowing squares in the Hi-hat row.',
  'Posłuchaj rytmu: kliknij <b>graj</b> (albo spację). Gra w kółko tylko zwrotka bębnów. Biała kolumna pokazuje, gdzie jesteś.':
    'Listen to the beat: click <b>play</b> (or press space). Only the drum verse loops. The white column shows where you are.',
  'Teraz bas. Kliknij ołówek na kafelku <b>{1} w ZWROTCE</b>. Muzyka może grać dalej.':
    'Now the bass. Click the pencil on the <b>{1}</b> tile in the <b>VERSE</b>. The music can keep playing.',
  'Tu rzędy to wysokości nut. Wszystkie są w tonacji piosenki, więc nie da się trafić źle. <b>Kliknij pierwszą świecącą kratkę i przeciągnij w prawo</b> do końca świecenia: powstanie długa nuta.':
    'Here the rows are pitches. They’re all in the song’s key, so you can’t hit a wrong note. <b>Click the first glowing square and drag right</b> to the end of the glow to make one long note.',
  'Druga nuta, w drugim takcie i wyżej. Znowu: kliknij i przeciągnij do końca świecenia. Nutę przesuniesz, łapiąc ją za środek, a skrócisz za prawy brzeg.':
    'The second note is in the second bar and higher. Again, click and drag to the end of the glow. To move a note, grab its middle. To shorten it, drag its right edge.',
  'Melodia będzie w refrenie. Kliknij ołówek na kafelku <b>{1} w REFRENIE</b>.':
    'The melody goes in the chorus. Click the pencil on the <b>{1}</b> tile in the <b>CHORUS</b>.',
  'Naciśnij na klawiaturze <b>A, S, D, F, G, H, J, K</b>: każdy klawisz to jedna nuta z tych rzędów. Potem wstaw nuty: kliknij świecące miejsca (wystarczą 3). Możesz też układać po swojemu.':
    'Press <b>A, S, D, F, G, H, J, K</b> on your keyboard: each key plays one note from these rows. Then add some notes by clicking the glowing spots (3 is enough). Or write your own.',
  'W refrenie bębny są jeszcze puste. Kliknij ołówek na kafelku <b>{1} w REFRENIE</b>.':
    'The drums are still empty in the chorus. Click the pencil on the <b>{1}</b> tile in the <b>CHORUS</b>.',
  'Nie trzeba klikać wszystkiego od nowa: kliknij <b>„skopiuj z…”</b> i wybierz <b>zwrotka</b>. Potem możesz w refrenie coś dodać, np. więcej hi-hatu.':
    'You don’t have to click it all again: click <b>“copy from…”</b> and choose <b>verse</b>. After that you can add something to the chorus, like more hi-hat.',
  'To samo z basem: ołówek na kafelku <b>{1} w REFRENIE</b>, potem „skopiuj z…” i zwrotka.':
    'Same with the bass: the pencil on the <b>{1}</b> tile in the <b>CHORUS</b>, then “copy from…” and verse.',
  'Posłuchaj całości. Zamknij panel (<b>×</b> albo Esc) i kliknij <b>graj</b>: usłyszysz zwrotkę, a po niej refren.':
    'Now hear the whole thing. Close the panel (<b>×</b> or Esc) and click <b>play</b>: you’ll hear the verse, then the chorus.',
  'Gotowe, to twoja pierwsza nuta. Możesz ją zapisać przyciskiem <b>„zapisz utwór (WAV)”</b> albo zmieniać dalej: klik w kafelek włącza i wyłącza instrument w części (także w trakcie grania), ołówek otwiera nuty. Przy nazwie części: ⟳ gra ją w kółko, ⋯ zmienia nazwę i długość. „+” obok taśmy dodaje nową część, np. DROP.':
    'Done, that’s your first track. Save it with <b>“save song (WAV)”</b> or keep changing it: clicking a tile turns an instrument on or off in that section (even while it plays), and the pencil opens the notes. Next to a section’s name, ⟳ loops it and ⋯ changes its name and length. The “+” beside the tape adds a new section, like a DROP.',
};

export const EN_GRAJ = { ...WORDS, ...START, ...TAPE, ...PANEL, ...TUTORIAL };
