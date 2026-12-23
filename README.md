# PACZKA

**Polski** · [English](README.en.md)

Wklejasz link z YouTube'a albo wrzucasz własny plik audio. PACZKA sama rozkłada utwór na części
(wokal, bębny, bas, gitara, klawisze, syntezatory) i robi z niego gotowy **sample pack**:
pojedyncze uderzenia, pętle, nuty, wokalne frazy i chopy, z tempem i tonacją w nazwach plików.
Folder dostaje tylko to, co w utworze naprawdę gra.

W bibliotece wyszukasz paczkę po tytule, instrumencie lub tempie.
Kliknij **Na skos**, żeby wymieszać fragmenty jednej lub dwóch piosenek.
Do układania całych utworów służy ekran **GRAJ**. Znajdziesz tam pady, sekwencer, gotowy utwór do przerobienia
(„zrób za mnie”), cięcie i obróbkę sampli oraz zapis do WAV.

Wszystko działa na Twoim Macu. Nic nie jest wysyłane do żadnej chmury.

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

## Jak używać

1. **Zrób paczkę**: wklej link z YouTube'a w pole na górze albo przeciągnij plik (mp3, wav, m4a, flac,
   także filmy mp4/mov) i kliknij **Zrób paczkę**.
2. Poczekaj. Pasek pokazuje etap i ile zostało. Utwór 3–4 minuty liczy się zwykle **6–15 minut**
   (najdłużej trwa oddzielanie wokalu). W tym czasie nie zamykaj okna przeglądarki ani Maca.
3. Gotowa paczka jest w **Pobrane > Sample packi > (tytuł) - Sample Pack**, a obok leży ten sam folder jako zip.
   Kliknij **Próbki** przy okładce, żeby odsłuchać dźwięki, otworzyć folder w Finderze lub pobrać ZIP.
4. **Na skos**. Kliknij okładkę albo przycisk **Na skos**.
   - Kliknij czas nad kolumną, żeby posłuchać dwóch taktów. Przeciągnij po padach, żeby każdy instrument grał z innego miejsca. Puste pole oznacza, że w tym fragmencie instrument jest za cichy albo go nie ma.
   - Kliknij nazwę instrumentu, żeby go wyciszyć. Kłódka zachowuje wybór padu podczas mieszania. **Pomieszaj** zmienia pozostałe słyszalne ścieżki.
   - Graj klawiszami widocznymi na padach. Pierwsze rzędy to `12345`, `QWERT`, `ASDFG` i `ZXCVB`. Żeby zmienić skrót, kliknij **Klawisze**, wybierz przycisk lub pad, wciśnij literę albo cyfrę i kliknij **Gotowe**. Zajęty klawisz przejdzie na nowy przycisk. Backspace usuwa przypisanie.
   - Kliknij **Loop** przy wybranym instrumencie. Pierwsze uderzenie w pad w tym rzędzie rozpoczyna nagrywanie. Każde następne gra fragment od początku. Po dwóch taktach sekwencja pojawi się jako dodatkowy kafelek w tym samym rzędzie. **Zapisz** kończy nagrywanie wcześniej i pozwala ostatniemu padowi dograć do końca dwóch taktów. Esc anuluje nagranie.
   - **Shift + klawisz** padu, pętli lub przycisku **Loop** wycisza cały rząd. Powtórz skrót, żeby włączyć go z tym samym wyborem. Tak samo działa **Shift + klik**.
   - Możesz nagrać kilka pętli. Każda nowa pętla i każdy przycisk **Loop** dostają automatycznie wolny klawisz. Gdy zabraknie wolnych klawiszy, możesz przenieść wybrany skrót w trybie **Klawisze**. Pętle i skróty są wspólne dla A i B i zapisują się w tej przeglądarce dla wybranej paczki lub pary paczek. **×** usuwa nagranie z obu wersji.
   - Suwak **DNA** przestawia, odwraca i powtarza kawałki całej pętli. **A** i **B** to dwa osobne miksy zapisywane lokalnie w przeglądarce.
   - **Auto** zmienia po jednym padzie w rytmie, od spokojnych zmian co takt po szybkie przejścia między wokalem i gitarą. Zagraj własny pad, żeby przejąć ścieżkę na dwa takty. Auto pomija zablokowane i wyciszone rzędy. Podczas nagrywania pętli i przypisywania klawiszy wstrzymuje zmiany. Ponowne kliknięcie **Auto** pozostawia aktualny miks.
   - Kliknij okładkę albo tytuł, żeby zmienić pierwszą lub drugą piosenkę. Numery i kolory nad kolumnami odpowiadają oznaczeniom piosenek. Wybierz **Bez drugiej piosenki**, żeby wrócić do jednej paczki. Podczas wczytywania nowej pary nadal gra poprzedni miks, a przejście zachowuje pozycję w dwóch taktach. Paczka dopasowuje tempo oraz przesuwa partie melodyczne o najkrótszy odstęp między wykrytymi tonacjami, uwzględniając równoległe dur i moll. Dopasowanie jest przybliżone. Przy zmiennym tempie lub różnych akordach słuchaj, które miejsca do siebie pasują.
   - **Zapisz WAV** pobiera pętlę w stereo. **Ostatnie 30 s** zapisuje fragment gry na żywo z bieżącego ekranu. Działa również w GRAJ. Bufor działa również podczas zmian piosenek w trybie Na skos. Znika po odświeżeniu strony lub wyjściu z ekranu. Nagrywa tylko dźwięk aplikacji.
5. Otwórz **Graj**, żeby ułożyć cały utwór.
   - Na start kliknij duży przycisk **zrób za mnie** albo przejdź **samouczek** (przycisk na górze),
     który krok po kroku pokaże, jak zrobić bit.
   - Klik w kafelek włącza i wyłącza instrument w danej części utworu, ołówek na kafelku otwiera nuty.
   - **Zapisz WAV** zgrywa utwór do pliku.

## Gdy coś nie działa

| Co się dzieje | Co zrobić |
|---|---|
| Link z YouTube'a się nie pobiera | YouTube często coś zmienia. Otwórz Terminal i wklej: `~/Paczka/aktualizuj.sh` |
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
