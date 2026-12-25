# PACZKA

**Polski** · [English](README.en.md)

> **In English:** drop in a song, get a sample pack, then play it live. Runs entirely on your Mac. [Read more](README.en.md)

Wrzucasz własne nagranie albo wklejasz link. PACZKA sama rozkłada utwór na części
(wokal, bębny, bas, gitara, klawisze, syntezatory) i robi z niego gotowy **sample pack**:
pojedyncze uderzenia, pętle, nuty, wokalne frazy i chopy, z tempem i tonacją w nazwach plików.
Folder dostaje tylko to, co w utworze naprawdę gra.

![Na skos: każdy rząd to instrument, każda kolumna to inne miejsce piosenki](docs/na-skos.jpg)

Potem możesz od razu na tym grać:

- **Na skos**: piosenka pocięta na dwutaktowe fragmenty, jeden rząd na instrument. Dla każdego instrumentu
  wybierasz inne miejsce, więc bębny z intra grają pod wokalem z refrenu. Grasz na padach z klawiatury,
  trzymasz strzałki, żeby puścić muzykę od tyłu, zatrzymać ją jak taśmę albo zaciąć, nagrywasz pętle
  i dokładasz drugą piosenkę w innych kolorach (tempo i tonacja dopasowują się same).
- **Auto** gra na tych padach samo, w jednym z czterech stylów: układa zwrotki, podbicia i refreny,
  zmienia pady także w środku taktu i dodaje efekty. W każdej chwili możesz mu się wtrącić.
- **Graj**: cały utwór z Twoich sampli. „Zrób za mnie” układa pierwszą wersję, a Ty zmieniasz, co chcesz.
- **Nagraj**: nagrywa Twoje granie. Potem zapisujesz je jako dźwięk (WAV) albo jako wideo z padami, które świecą
  w rytmie: pionowe na Instagram i TikToka albo poziome na YouTube.

Wszystko działa na Twoim Macu. Nic nie jest wysyłane do żadnej chmury. Aplikacja działa po polsku i po angielsku.

<p align="center"><img src="docs/rolka.gif" width="300" alt="Rolka zrobiona w Na skos: pady świecą wtedy, kiedy grają (tu bez dźwięku)"></p>

---

## Czego potrzebujesz

- **Maca z procesorem Apple**: M1, M2, M3, M4 albo M5.
  Sprawdzisz to tak: kliknij jabłko w lewym górnym rogu ekranu, potem **Ten Mac**.
  Przy „Układ” albo „Procesor” musi być napisane **Apple M…**. Na Macach z Intelem PACZKA nie działa.
- **Co najmniej 6 GB wolnego miejsca** na dysku.
- **Internet** (instalacja pobiera ok. 3 GB).
- **Hasło do Maca** (to, którym się logujesz). Może być potrzebne raz, przy instalacji.

## Instalacja (raz, ok. 10–30 minut)

1. **Otwórz Terminal.** Naciśnij razem **Cmd + Spacja**, wpisz `Terminal` i naciśnij **Enter**.
   Otworzy się okno z tekstem. Tam wkleja się komendy.

2. **Skopiuj całą linijkę poniżej** (w szarym polu jest przycisk do kopiowania po prawej stronie):

   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/yoobzz/paczka/main/zainstaluj.sh)"
   ```

3. **Wklej ją do Terminala** (Cmd + V) i naciśnij **Enter**.

4. **Czekaj.** Na ekranie lecą napisy, kroki od [1/6] do [6/6]. Najdłużej trwa krok 4.
   - Jeśli Terminal poprosi o **Password**, wpisz hasło do Maca i naciśnij Enter.
     **Podczas wpisywania nic się nie wyświetla, nawet kropki. To normalne.**
   - Jeśli pojawi się **Press RETURN/ENTER to continue**, naciśnij Enter.
   - Jeśli wyskoczy okienko o instalacji „narzędzi wiersza poleceń” (Command Line Tools),
     kliknij **Zainstaluj** i poczekaj, aż się skończy.

5. Na końcu zobaczysz **Zainstalowane.** i PACZKA sama otworzy się w przeglądarce.
   Terminal możesz zamknąć.

PACZKA ląduje w folderze `Paczka` w Twoim folderze domowym, a w **Aplikacjach** pojawia się skrót **Paczka**.

## Uruchamianie

Naciśnij **Cmd + Spacja**, wpisz `Paczka`, naciśnij **Enter**.
Okno PACZKI otwiera się w przeglądarce (adres `http://127.0.0.1:8960`).

Za pierwszym razem macOS może zapytać, czy pozwolić „Paczka” uruchomić skrypt albo sterować
innymi programami: kliknij **OK / Zezwól**.

Język (polski albo angielski) PACZKA bierze z przeglądarki. Zmienisz go przyciskiem **EN / PL** w prawym górnym rogu.

## Jak używać

1. **Zrób paczkę**: przeciągnij plik (mp3, wav, m4a, flac, także filmy mp4/mov) albo wklej link z YouTube'a
   w pole na górze i kliknij **zrób paczkę**.
2. Poczekaj. Pasek pokazuje etap i ile zostało. Utwór 3–4 minuty liczy się zwykle **6–15 minut**
   (najdłużej trwa oddzielanie wokalu). W tym czasie nie zamykaj okna przeglądarki ani Maca.
3. Gotowa paczka jest w **Pobrane > Sample packi > (tytuł) - Sample Pack**, a obok leży ten sam folder jako zip.
   Kliknij **Próbki** przy okładce, żeby odsłuchać dźwięki, otworzyć folder w Finderze lub pobrać ZIP.
4. **Na skos**. Kliknij okładkę albo przycisk **Na skos**.
   - **Na początku jest cicho.** Kliknij pad, a zacznie grać. Drugi klik w ten sam pad go wyłącza.
   - Rząd to instrument, a kolumna to inne miejsce piosenki. Przeciągnij po padach, żeby każdy instrument grał z innego miejsca. Kreska nad kolumną włącza wszystkie instrumenty z tego miejsca. Mała kreseczka zamiast padu oznacza, że w tym fragmencie instrument jest za cichy albo go nie ma.
   - **Nie wiesz, co robi przycisk?** Znak zapytania w prawym górnym rogu (klawisz `/`) pokazuje nazwy wszystkich przycisków i klawisze, które je włączają. Drugie kliknięcie chowa podpisy.
   - Ikona instrumentu włącza i wycisza cały rząd. **Kłódka** pilnuje, żeby Losuj i Auto go nie ruszały. **Losuj** układa nowy miks z pozostałych rzędów.
   - Graj klawiszami. Pierwsze rzędy to `12345`, `QWERT`, `ASDFG` i `ZXCVB`, a spacja gra i zatrzymuje. Żeby zmienić skrót, wybierz **Klawisze** (na telefonie w menu **•••**), kliknij przycisk lub pad i wciśnij literę albo cyfrę. Zajęty klawisz przejdzie na nowy przycisk. Backspace usuwa przypisanie.
   - **Efekty** działają, dopóki trzymasz przycisk pod padami albo strzałkę na klawiaturze. **←** puszcza muzykę od tyłu, **↓** zatrzymuje ją jak taśmę, **↑** zabiera bas i dodaje echo, a **→** powtarza kawałek coraz szybciej. Po puszczeniu muzyka wraca równo w rytmie. **↑** możesz łączyć z każdą inną strzałką. Podczas nagrywania pętli efekty są wyłączone.
   - **Druga piosenka.** Kliknij plus u góry i wybierz paczkę. To, co gra, się nie zmienia: dochodzą nowe rzędy w innych kolorach, na razie wyciszone. Włączasz je, kiedy chcesz. Jej pady grasz tymi samymi klawiszami z **Shiftem**. **×** przy tytule zabiera piosenkę. Paczka dopasowuje tempo oraz przesuwa partie melodyczne o najkrótszy odstęp między wykrytymi tonacjami, uwzględniając równoległe dur i moll. Dopasowanie jest przybliżone, więc przy zmiennym tempie lub różnych akordach słuchaj, które miejsca do siebie pasują.
   - **Auto** (robot) gra samo. Układa całe części utworu, zmienia pady także w środku taktu i sam sięga po efekty. Obok widać, jaka część gra i co będzie potem. Style:
     - **Numer**: cały utwór, ze zwrotkami, podbiciami i wracającym refrenem,
     - **Impreza**: set DJ-a, czyli równy bit, cięcie basu i drop,
     - **Siekanka**: pady jak na MPC, z motywem, odpowiedzią i rolką,
     - **Spokój**: dwie, trzy warstwy i powolne zmiany.

     Twój pad przejmuje rząd na dwa takty, a rzędów, które wyciszysz albo zamkniesz na kłódkę, Auto nie rusza. Gdy je wyłączysz, miks gra dalej.

     Przy dwóch piosenkach Auto miesza obie, na przykład bit jednej pod wokalem drugiej. Piosenki dodanej w trakcie grania nie rusza, dopóki nie włączysz któregoś jej padu.
   - **Nagraj** (Enter) nagrywa to, co grasz, do 10 minut. Po zatrzymaniu możesz posłuchać nagrania i zapisać **Dźwięk**, **Wideo pionowe** albo **Wideo poziome**. Podczas robienia wideo możesz grać dalej.
   - Zapomniałeś włączyć nagrywanie? **Ostatnie 30 s** ratuje to, co przed chwilą grałeś. Znika po odświeżeniu strony lub wyjściu z ekranu. **Pętla WAV** zapisuje dwa takty, które teraz grają w kółko, bez efektów.
   - Czerwona kropka na końcu rzędu nagrywa **własną pętlę**. Pierwsze uderzenie w pad w tym rzędzie rozpoczyna nagrywanie. Każde następne gra fragment od początku. Po dwóch taktach pętla pojawi się jako dodatkowy, okrągły pad w tym samym rzędzie. Drugie kliknięcie kropki kończy wcześniej i pozwala ostatniemu padowi dograć do końca dwóch taktów. Esc albo **×** u góry anuluje. **×** na pętli usuwa ją z obu miksów, a **Cofnij** ją przywraca.
   - Każda nowa pętla i każda kropka dostają automatycznie wolny klawisz. **Shift + klawisz** padu, pętli lub kropki wycisza cały rząd, a powtórzony włącza go z tym samym wyborem. Tak samo działa **Shift + klik**. Przy dwóch piosenkach Shift na klawiaturze gra drugą, więc rząd wycisza sam **Shift + klik**.
   - Dwie miniatury na dole to dwa osobne miksy, **A** i **B**. Suwak **DNA** obok nich przestawia, odwraca i powtarza kawałki całej pętli.
   - Miksy, pętle i skróty zapisują się same w tej przeglądarce, osobno dla każdej piosenki. Piosenka dołożona do innej ma osobny zapis, bo gra wtedy w cudzym tempie.
5. Otwórz **Graj**, żeby ułożyć cały utwór.
   - Na start kliknij duży przycisk **zrób za mnie** albo przejdź **samouczek** (przycisk na górze),
     który krok po kroku pokaże, jak zrobić bit.
   - Klik w kafelek włącza i wyłącza instrument w danej części utworu, ołówek na kafelku otwiera nuty.
   - **zapisz utwór (WAV)** zgrywa utwór do pliku.

![Graj: części utworu w poziomie, instrumenty w pionie](docs/graj.jpg)

## Gdy coś nie działa

| Co się dzieje | Co zrobić |
|---|---|
| Link z YouTube'a się nie pobiera | YouTube często coś zmienia. PACZKA sama aktualizuje moduł do pobierania i próbuje jeszcze raz. Jeśli to nie pomoże, otwórz Terminal i wklej: `~/Paczka/aktualizuj.sh` |
| Po kliknięciu „Paczka” nic się nie dzieje | Poczekaj 20 sekund. Jeśli dalej nic, wklej w Terminalu: `~/Paczka/start.sh` i przeczytaj, co napisze |
| Instalacja przerwała się czerwonym napisem | Wklej tę samą komendę instalacji jeszcze raz. Robi tylko to, czego brakuje |
| „Za mało miejsca na dysku” | Zwolnij miejsce (np. opróżnij Kosz) i zainstaluj jeszcze raz |
| Mac bardzo zwalnia przy robieniu paczki | To normalne: rozdzielanie mocno liczy. Rób jeden utwór naraz |
| W paczce brakuje instrumentu | PACZKA pomija instrumenty, które grają za cicho albo bardzo krótko (to zwykle przeciek z innych ścieżek) |

Znalazłeś błąd albo masz pomysł? [Zgłoś go tutaj](https://github.com/yoobzz/paczka/issues/new/choose),
najlepiej ze zrzutem ekranu.

## Aktualizacja

W Terminalu:

```bash
~/Paczka/aktualizuj.sh
```

Pobiera nową wersję i najnowszy moduł do YouTube'a. Twoje paczki i zapisane utwory zostają.

## Odinstalowanie

Przeciągnij do Kosza folder `Paczka` z folderu domowego i skrót `Paczka` z folderu **Aplikacje**
w Twoim folderze domowym. Gotowe paczki w **Pobrane > Sample packi** zostają, dopóki sam ich nie usuniesz.

## Uwaga o prawach autorskich

PACZKA tnie to, co jej dasz. Próbek z cudzych utworów używaj zgodnie z prawem:
do nauki i zabawy u siebie zwykle wolno, do publikowania potrzebujesz zgody właściciela praw.
Dotyczy to też wideo: Instagram i TikTok mogą wyciszyć film zrobiony z cudzej piosenki.

---

## Dla ciekawych: jak to działa

1. **Źródło**: yt-dlp (`--js-runtimes node`) albo ffmpeg z dowolnego pliku → WAV 44,1 kHz stereo.
2. **Rozdzielanie** (`paczka/rozdziel.py`, biblioteka audio-separator, akceleracja MPS):
   - BS-Roformer `model_bs_roformer_ep_317_sdr_12.9755.ckpt` (native fp16): wokal / reszta.
     Najwolniejszy etap (ok. 1,2–2,5 × długość utworu).
   - Demucs `htdemucs_6s` na reszcie: drums, bass, guitar, piano, other.
   - MDX23C DrumSep na bębnach (tylko gdy bębny grają): kick, snare, toms, hh, ride, crash.
   - Ścieżki zapamiętywane w `robocze/<hash źródła>/stems/*.flac`; ponowne cięcie tego samego utworu trwa ok. minuty.
3. **Co gra** (`analiza.stem_activity`): ścieżka liczy się, gdy w ≥ 8% głośnych miejsc utworu jest nie więcej niż
   20 dB pod miksem i jej energia jest ≥ -26 dB względem miksu. Reszta to przeciek i nie dostaje folderu.
4. **Tempo i takt**: beat tracker librosy na bębnach, tempo z prostej dopasowanej do uderzeń, „raz” taktu
   z najmocniejszej stopy/basu. Tonacja: chroma + profile Krumhansla.
5. **Cięcie** (`paczka/przepis.py` decyduje co, `paczka/tnij.py` jak): pojedyncze uderzenia, pętle 1/2/4 takty,
   nuty z nazwą, frazy i chopy wokalu. Duplikaty wyrzucane po podobieństwie log-mel, cięcia w zerze,
   krótkie wyciszenia, szczyt -1 dBFS, WAV 24-bit. `Stems/` z pełnymi ścieżkami i instrumentalem.
6. **GRAJ** (`web/graj*.js`): czyste moduły ES bez budowania. Model utworu w `graj-utwor.js`, odtwarzanie
   Web Audio z bramkami na żywo w `graj-dzwiek.js`, taśma w `graj-tasma.js`. Zapis w localStorage przeglądarki.
7. **Efekty w Na skos** (`web/efekty*.js`): od tyłu, taśma i zacinka zmieniają to, skąd każdy pad bierze dźwięk,
   więc wyciszanie i zmiana padów działają też w trakcie efektu. Rytm liczy `efekty-logika.js` bez przeglądarki.
8. **Fale w Na skos** (`web/pole*.js`): jedno płótno pod przyciskami. Rusza się według tego samego zegara i tych samych
   dźwięków, które słychać, a w ciszy nie rysuje niczego. Ikony, nazwy i menu trzyma `web/skos-ekran.js`.
9. **Auto** (`web/auto-logika.js`, `web/auto.js`): pierwszy plik układa utwór (części, motywy, efekty) i nic nie wie
   o przeglądarce, drugi pilnuje zegara i oddaje rzędy człowiekowi. Zmiany trafiają w szesnastki co do próbki.
10. **Nagrywanie i wideo** (`web/skos-nagranie.js`, `web/rolka*.js`, `paczka/rolka.py`): przeglądarka zapisuje, co i kiedy
   zagrało według zegara audio, rysuje klatki w osobnych wątkach i wysyła je do lokalnego serwera, a ffmpeg skleja je
   z nagranym dźwiękiem.
11. **Angielski** (`web/jezyk*.js`): kod jest po polsku, a słownik (`jezyk-en.js`, `jezyk-en-graj.js`)
   tłumaczy stronę, zanim się narysuje.

Serwer: FastAPI na `127.0.0.1:8960` (inny port: zmienna `PACZKA_PORT`). Restart bez przerywania pracy:
`narzedzia/restart.sh` (odmawia, gdy coś się liczy).

### Testy

```bash
.venv/bin/python -m pytest testy -q
```

```bash
node --test testy/
```

### Pułapki

- librosa 1.0 nie ciągnie już `audioread`, a audio-separator go importuje: jest w `requirements.txt` osobno.
- audio-separator na Apple Silicon wymaga torch ≥ 2.13.
- Modele leżą w `modele/` (ok. 1,3 GB), bo domyślny `/tmp/audio-separator-models` macOS czyści.
