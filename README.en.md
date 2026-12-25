# PACZKA

[Polski](README.md) · **English**

Drop in your own recording or paste a link. PACZKA ("package" in Polish, say *patch-ka*) splits the song into
vocals, drums, bass, guitar, keys and synths, and turns it into a ready **sample pack**: one-shots, loops,
single notes, vocal phrases and chops, with tempo and key in the file names.
A folder is made only for what actually plays in the song.

![Slant: every row is an instrument, every column is a different moment of the song](docs/slant.jpg)

Then you can play with it right away:

- **Slant**: the song cut into two-bar moments, one row per instrument. Pick a different moment for each
  instrument and the drums from the intro play under the vocal from the chorus. Play the pads from your
  keyboard, hold the arrow keys to run the music backwards, stop it like a tape or make it stutter, record
  loops, or add a second song in its own colours (tempo and key are matched).
- **Auto** plays those pads by itself in one of four styles: it builds verses, lifts and choruses, switches pads
  in the middle of a bar too, and uses the effects. You can jump in whenever you like.
- **Arrange**: a whole track built from your samples. "Do it for me" writes a first version, you change what you like.
- **Record** captures what you play. Save it as sound (WAV) or as a video in which the pads light up in time:
  vertical for Instagram and TikTok, or wide for YouTube.

Everything runs on your Mac. Nothing is uploaded anywhere. The app speaks English and Polish.

<p align="center"><img src="docs/reel.gif" width="300" alt="A reel made in Slant: the pads that play light up in time (no sound here)"></p>

---

## What you need

- **A Mac with Apple silicon**: M1, M2, M3, M4 or M5.
  To check: Apple menu (top-left corner) > **About This Mac**. It must say **Apple M…** next to "Chip".
  Intel Macs are not supported.
- **At least 6 GB of free disk space.**
- **An internet connection** (the install downloads about 3 GB).
- **Your Mac password** (the one you log in with). You may need it once during the install.

## Install (once, about 10–30 minutes)

1. **Open Terminal.** Press **Cmd + Space**, type `Terminal` and press **Enter**.

2. **Copy this whole line** (there is a copy button on the right of the grey box):

   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/yoobzz/paczka/main/zainstaluj.sh)"
   ```

3. **Paste it into Terminal** (Cmd + V) and press **Enter**.

4. **Wait.** Steps [1/6] to [6/6] scroll by. Step 4 takes longest.
   - If Terminal asks for a **Password**, type your Mac password and press Enter.
     **Nothing shows while you type, not even dots. That's normal.**
   - If you see **Press RETURN/ENTER to continue**, press Enter.
   - If a window offers to install the "Command Line Tools", click **Install** and wait for it to finish.

5. At the end you'll see **Installed.** and PACZKA opens in your browser. You can close Terminal.

PACZKA lives in the `Paczka` folder in your home folder, and a **Paczka** shortcut appears in your Applications.

What the installer does: installs Homebrew if missing, then `ffmpeg`, `node` and `uv`, creates a Python 3.12
environment with the libraries from `requirements.txt`, downloads the separation models (about 1.3 GB, resumes
if the connection drops) and creates the app shortcut. Running it again only does what's missing.

## Starting it

Press **Cmd + Space**, type `Paczka`, press **Enter**. PACZKA opens in your browser at `http://127.0.0.1:8960`.

The first time, macOS may ask whether "Paczka" may run a script or control other apps: click **OK / Allow**.

The app picks English or Polish from your browser. The **EN / PL** button at the top right switches it.

## How to use it

1. **Make a pack**: drag a file in (mp3, wav, m4a, flac, also mp4/mov videos) or paste a YouTube link into
   the box at the top, then click **make a pack**.
2. Wait. The bar shows the current stage and the time left. A 3–4 minute song usually takes **6–15 minutes**
   (splitting off the vocals is the slow part). Keep the browser window and the Mac open meanwhile.
3. The pack lands in **Downloads > Sample packi > (title) - Sample Pack**, with a zip of the same folder next to it.
   Click **Samples** next to the cover to listen, open the folder in Finder or download the zip.
4. **Slant**: click the cover or the **Slant** button.
   - **It starts silent.** Click a pad and it plays. Click the same pad again to turn it off.
   - A row is an instrument, a column is another spot in the song. Drag across the pads so each instrument plays
     from a different place. The bar above a column turns on every instrument from that spot. A tiny dash instead of a pad
     means the instrument is too quiet or absent there.
   - **Not sure what a button does?** The question mark in the top right corner (the `/` key) shows the name of every
     button and the key that works it. Click it again to hide them.
   - An instrument's icon turns the whole row on or off. The **lock** keeps Shuffle and Auto away from a row.
     **Shuffle** makes a new mix from the other rows.
   - Play the keyboard: the first rows are `12345`, `QWERT`, `ASDFG` and `ZXCVB`, and Space plays and stops. To change
     a shortcut, choose **Keys** (on a phone it's in the **•••** menu), click a button and press a key.
   - **Effects** work while you hold a button under the pads or an arrow key: **←** plays the music backwards,
     **↓** stops it like a tape, **↑** takes the bass away and adds echo, **→** repeats a slice faster and faster.
     Let go and the music comes back right on the beat. **↑** combines with any other arrow.
   - **A second song.** Click the plus at the top and pick a pack. What's playing doesn't change: new rows appear
     in other colours, muted until you turn them on. Play its pads with the same keys plus **Shift**. The **×** next
     to a title takes that song away. Tempo is matched and melodic parts are moved by the shortest interval between
     the detected keys, so trust your ears.
   - **Auto** (the robot) plays by itself. It builds whole sections, switches pads in the middle of a bar too, and
     reaches for the effects. Next to it you can see which section is playing and what comes next. Styles:
     - **Track**: a whole song with verses, lifts and a returning chorus,
     - **Party**: a DJ set with a steady beat, bass cuts and drops,
     - **Chops**: MPC-style pads with a motif, an answer and a roll,
     - **Calm**: two or three layers and slow changes.

     Your pad takes a row over for two bars, and Auto leaves alone any row you mute or lock. Turn it off and the mix
     keeps playing.

     With two songs it mixes both, for example the beat of one under the vocals of the other. A song you add while Auto
     is playing stays silent until you turn on one of its pads.
   - **Record** (Enter) captures what you play, up to 10 minutes. When you stop, listen back and save **Audio**,
     **Vertical video** or **Wide video**. You can keep playing while the video is being made.
   - Forgot to press Record? **Last 30 s** saves what you just played. It's gone after a refresh or when you leave
     the screen. **WAV loop** saves the two bars that are looping now, without effects.
   - The red dot at the end of a row records **your own loop**: two bars of your playing there, added as a new round pad.
     **×** deletes it, **Undo** brings it back.
   - **Shift + click** on a pad mutes its whole row. With one song, **Shift + key** does the same.
   - The two thumbnails are two separate mixes. The **DNA** slider next to them reorders, reverses and repeats slices
     of the loop.
   - Mixes, loops and shortcuts are saved in this browser, separately for each song. A song added to another one
     has its own save, because it plays at the other song’s tempo.
5. **Arrange** builds a whole track. Click **do it for me**, or open the **tutorial** for a step-by-step first beat.
   Click a tile to switch an instrument on or off in that section, even while it plays. The pencil opens its notes.
   **save song (WAV)** exports the track.

![Arrange: sections of the song across, instruments down](docs/arrange.jpg)

## When something goes wrong

| What happens | What to do |
|---|---|
| A YouTube link won't download | YouTube changes often. PACZKA updates its downloader by itself and tries again. If that doesn't help, open Terminal and paste: `~/Paczka/aktualizuj.sh` |
| Clicking "Paczka" does nothing | Wait 20 seconds. If still nothing, paste `~/Paczka/start.sh` in Terminal and read what it says |
| The install stopped with red text | Run the same install line again. It only does what's missing |
| "Not enough disk space" | Free up some space (e.g. empty the Trash) and install again |
| The Mac slows down a lot while making a pack | Normal: separation is heavy. Do one song at a time |
| An instrument is missing from the pack | PACZKA skips instruments that are too quiet or too short (usually bleed from other tracks) |

Found a bug or have an idea? [Open an issue](https://github.com/yoobzz/paczka/issues/new/choose).
A screenshot helps a lot.

## Updating

```bash
~/Paczka/aktualizuj.sh
```

Gets the new version and the latest YouTube downloader. Your packs and saved tracks stay.

## Uninstalling

Drag the `Paczka` folder from your home folder and the `Paczka` shortcut from the **Applications** folder
in your home folder to the Trash. Finished packs in **Downloads > Sample packi** stay until you delete them.

## About copyright

PACZKA cuts whatever you give it. Use samples from other people's music lawfully:
playing around at home is usually fine, publishing needs permission from the rights holder.
That goes for videos too: Instagram and TikTok may mute a video made from someone else's song.

## Sound quality, honestly

Vocals and drums come out well: vocals are split with BS-Roformer, one of the best open models, roughly on par
with paid online splitters. Guitar, piano and cymbals are weaker and can carry bleed and artifacts.
Sparse arrangements with dry vocals work best, dense rock and lo-fi worst.

---

## How it works (for the curious)

1. **Source**: yt-dlp (`--js-runtimes node`) or ffmpeg from any file → 44.1 kHz stereo WAV.
2. **Separation** (`paczka/rozdziel.py`, audio-separator library, MPS acceleration):
   - BS-Roformer `model_bs_roformer_ep_317_sdr_12.9755.ckpt` (native fp16): vocals / rest.
   - Demucs `htdemucs_6s` on the rest: drums, bass, guitar, piano, other.
   - MDX23C DrumSep on the drums (only when drums play): kick, snare, toms, hh, ride, crash.
   - Stems are cached in `robocze/<source hash>/stems/*.flac`; re-cutting the same song takes about a minute.
3. **What plays** (`analiza.stem_activity`): a stem counts when in ≥ 8% of the loud parts of the song it is within
   20 dB of the mix and its energy is ≥ -26 dB relative to the mix. Anything else is bleed and gets no folder.
4. **Tempo and bars**: librosa beat tracking on the drums, tempo from a line fitted to the beats, the downbeat
   from the strongest kick/bass. Key: chroma + Krumhansl profiles.
5. **Cutting** (`paczka/przepis.py` decides what, `paczka/tnij.py` how): one-shots, 1/2/4-bar loops, named notes,
   vocal phrases and chops. Near-duplicates dropped by log-mel similarity, cuts at zero crossings, short fades,
   -1 dBFS peak, 24-bit WAV. `Stems/` holds the full stems and an instrumental.
6. **Slant** (`paczka/skos.py`, `web/skos*.js`): two-bar windows from the stems, time-stretched and transposed
   by the shortest interval between the detected keys when blending two songs.
7. **Effects in Slant** (`web/efekty*.js`): backwards, tape stop and stutter change where each pad reads its sound
   from, so muting and switching pads still work while an effect is held.
8. **Waveforms in Slant** (`web/pole*.js`): one canvas under the buttons. It moves by the same clock and the same sounds
   you hear, and draws nothing while it's quiet. Icons, names and the menu live in `web/skos-ekran.js`.
9. **Arrange** (`web/graj*.js`): plain ES modules, no build step. Web Audio with live gates. State in the browser's localStorage.
10. **Auto** (`web/auto-logika.js`, `web/auto.js`): the first file writes the arrangement (sections, motifs, effects) and
   knows nothing about the browser, the second keeps time and hands rows over to you. Changes land on exact sixteenths.
11. **Recording and video** (`web/skos-nagranie.js`, `web/rolka*.js`, `paczka/rolka.py`): the browser logs what sounded
   against the audio clock, draws the frames in Web Workers and sends them to the local server, where ffmpeg joins them
   with the recorded audio.
12. **English** (`web/jezyk*.js`): the code is in Polish, and a dictionary (`jezyk-en.js`, `jezyk-en-graj.js`)
   translates the page before it is painted.

Server: FastAPI on `127.0.0.1:8960` (other port: `PACZKA_PORT`). Safe restart: `narzedzia/restart.sh`
(refuses while a job is running).

### Tests

```bash
.venv/bin/python -m pytest testy -q
```

```bash
node --test testy/
```
