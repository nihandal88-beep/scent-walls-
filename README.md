# Scent Walls — From Scent to Signal to Space

**Experimental Workshop · Olfactory Systems · İstanbul Bilgi University · Nihan Dal · December 2026**

A continuous olfactory landscape of **Mint, Lavender and Sage**, built from essential-oil research and recorded EEG data. It runs on desktop as a navigable 3D space and on **Meta Quest 3** in WebXR with hand tracking.

| Brief deliverable | Where |
|---|---|
| Live HTTPS site | `https://YOUR-USERNAME.github.io/scent-walls/` (after setup below) |
| Desktop experience (primary prototype) | `index.html`: keyboard and mouse, webcam hand tracking, click to push walls |
| Quest 3 test | the same link in Quest Browser → **Enter VR** (native hand tracking) |
| Presentation | `presentation/`: 23 slides, arrow keys, **N** for notes, **F** for fullscreen |
| Parameter atlas | [section below](#parameter-atlas) and presentation slide 13 |
| System diagram | [section below](#system-diagram) and presentation slide 19 |
| Walkthrough | [section below](#walkthrough) and presentation slide 18 |
| EEG data (derived only) | `data/eeg_window_means.csv` |

---

## Yükleme (Türkçe)

1. ZIP'i aç. github.com → **+ → New repository** → isim: `scent-walls` → **Public** → **Create repository**.
2. **uploading an existing file** linkine tıkla ve klasörün **içindeki** her şeyi sürükle. Dosyalar şunlar: `index.html`, `presentation/`, `css/`, `js/`, `data/`, `tests/`, `README.md`, `.nojekyll`. Ardından **Commit changes**.
3. **Settings → Pages → Deploy from a branch → main → /(root) → Save**. Birkaç dakika sonra site açılır:
   - mekan: `https://KULLANICI.github.io/scent-walls/`
   - sunum: `https://KULLANICI.github.io/scent-walls/presentation/`
4. **Quest 3:**
   - Ayarlar → Hareket takibi → **El takibi**'ni aç ve kumandaları bırak.
   - Quest Browser'da mekan linkini aç ve **Enter VR**'a bas.

---

## Concept

Three essential oils become three spaces that flow into each other with no border, like the bands of a rainbow.

- **The walls are the scent.** They breathe it out as coloured mist.
- **Touch releases it.** When you push a wall, it gives way, springs back and releases a burst of scent with a deep, breathy sound.

**Research question.** Can the documented and measured effects of Mint, Lavender and Sage (alertness, calm, recall) be turned into spatial, chromatic and acoustic parameters that visitors read intuitively? And can touch become the trigger for scent release?

**Brief direction.** *Olfactory Landscape*: botanical origins and EEG stay as distinct information layers.

| Space | Colours | Walls | Sound |
|---|---|---|---|
| **Mint**: start, strongest EEG response | yellow | tall slat cocoon, benches, a focus ring breathing 6× per minute | silence |
| **Lavender** | blue + purple | rod walls rising in wave crests, plus a cocoon | slow, deep, distant sea |
| **Sage** | green + orange | warm cocoon under a low light whose particles drift in | distant forest |

---

## Parameter atlas

Each parameter carries an evidence status: **measured**, **reported**, **documented**, **literature-derived** or **speculative**.

| Branch | Parameter | Value / source | Status |
|---|---|---|---|
| A · Material | Species and origin | *Mentha × piperita* (ISO 856 origins: USA, UK, FR, IT, IN, CN); *Lavandula angustifolia* (Mediterranean; Bulgaria, UK, France lead production); *Salvia officinalis* (Dalmatian sage, Balkans) | documented |
| A · Material | Dominant constituents | menthol 30–55 %, menthone 14–32 %; linalool 25–38 %, linalyl acetate 25–45 %; α-thujone 18–43 %, camphor 4.5–24.5 %, 1,8-cineole 5.5–13 % | literature-derived (not batch GC–MS) |
| A · Material | Volatility / release | monoterpene oils, fast release | literature-derived |
| A · Material | Blend ratio / drops | not used: drops do not give air concentration | — |
| A · Material | Exposure timing | four equal windows (no markers) | speculative |
| B · Perceptual | Intensity, pleasantness, familiarity | not yet collected (1–7 ratings next session) | — |
| B · Perceptual | Memory / place association | not yet collected | — |
| B · Perceptual | Expected effects | Mint alerting, Lavender relaxing, Sage cholinergic / recall | literature-derived |
| EEG | Attention, meditation per window | see `data/` | measured (one participant) |
| EEG | Calm / arousal | sum ≈ 96.7, r = −0.95 → redundant | measured, excluded |
| EEG | Signal quality | 55 / 286 samples flagged invalid (19 %) | measured |

### EEG data used (pseudonymous Student_A, derived means only)

| Window | Scent | Attention | Meditation | Attention > 60 |
|---|---|---|---|---|
| 0–71 s | almond (neutral base) | 37.0 | 37.7 | 5 % |
| 71–143 s | **mint** | **48.8** | **44.4** | **16 %** |
| 143–214 s | sage | 37.7 | **28.7** (lowest) | 4 % |
| 214–286 s | lavender | 33.9 (lowest) | 42.4 | 4 % |

**Interpreting the data:**
- The values are descriptive only: one participant, fixed order and no baseline.
- Lag-1 autocorrelation is 0.85 / 0.81, so a circular-shift test was used. It keeps the differences within the signal's own fluctuation.
- EEG here is scalp potential. It does not tell us the odour chemistry, the content of a memory, or a definite emotion.

### Mapping rules

Normalisation: n = (feature − min) / (max − min) across the four windows.

| Measured feature | Rule | Spatial behaviour |
|---|---|---|
| Mint: highest attention and meditation | strongest response → centre and start | largest cocoon (r 3.5 m, 3.4 m tall); silence |
| Attention SD: Mint 9.9; others 13.5–14.4 | steadier signal → calmer wall profile | Mint walls flat; Lavender crests ±0.6 m, Sage ±0.45 m |
| Lavender: meditation high, attention lowest | rest without a task → slow rhythm | sea swells every 10–15 s, 55 Hz drone |
| Sage: lowest meditation (most activated) | activation + recall literature → warm, moving light | orange light, drifting sun particles, distant forest |
| Differences within fluctuation | uncertainty → no hard thresholds | full strength within 10 m of a core, smooth fade to 34 m |

---

## System diagram

```mermaid
flowchart LR
  subgraph IN[Input]
    Q[Quest 3: 25 XRHand joints per hand]
    W[Desktop webcam: 21 MediaPipe landmarks]
    K[Keyboard / mouse / click]
  end
  subgraph PR[Processing]
    M[Map to one 21-point hand]
    N[Normalise by palm length]
    G[Pinch + fist classifiers, hysteresis, 40 ms confirm]
    C[Contact solver: 3,853 rods + 4,331 slats]
  end
  subgraph ST[State]
    Z["Position z → scent weights w(z) = 1 − smoothstep(10, 34, |z − core|)"]
    P[Continuous hue palette]
    D[Wall displacement + springs]
  end
  subgraph OUT[Output]
    L[Walk / turn]
    WL[Walls give way and wobble back]
    MI[Scent mist plumes]
    S[Deep, distant sound]
    CO[Colour of floor, haze, sky]
  end
  Q --> M; W --> M; K --> L
  M --> N --> G --> L
  N --> C --> D --> WL
  C --> MI
  C --> S
  L --> Z --> P --> CO
  Z --> S
  Z --> MI
```

| Input | Processing | Output |
|---|---|---|
| Thumb + index pinch | ratio < 0.20 (Quest) / 0.28 (webcam), held 40 ms | walk 1.4 m/s in the head's direction |
| Thumb + pinky / ring | same; opposite turns cancel | turn right / left 45°/s |
| Fist | curl ratio < 1.08 for 3 frames | blocks walking |
| Hand within 13 cm of a rod or slat | kinematic push, spring k = 38 | wall gives way and wobbles back; 8–28 mist clouds; deep breath sound panned to the touch |
| Hand moving through mist | palm velocity | mist stirred |
| Position along the path | w(z) per scent | colour, haze, sea / forest volume, sun particles |
| Time | 85 clouds/s from walls within 13 m | constant scent diffusion |

---

## Walkthrough

1. **Arrive.** Stand at the Mint door. You see yellow haze and hear nothing. The ring breathes at 6 per minute.
2. **Touch.** Push a slat. Yellow mist and a deep breath of sound come out where you touched.
3. **Drift.** Pinch to walk towards Lavender. The colours pass through cyan, then blue and purple, and a far sea rises as the colour deepens.
4. **Recall.** Turn and walk to Sage. You find green rods, an orange sun with drifting particles and a distant forest. Sit in the cocoon.

**Controls:**
- **Desktop:** W/S move, A/D turn, Shift faster, R reset, drag to look, click a wall to push it. **Start Camera** turns on hand control.
- **Quest 3:** pinch to walk and turn, push walls with your hands.

---

## Ethics and data

- The EEG recording is published only as the pseudonymous **Student_A** with derived window means.
- The raw EEG file and personal memories are not part of this repository and stay access-controlled.
- All sound is generated live (Web Audio). There are no audio files and nothing copyrighted.

## Files

```
index.html              the space (desktop + Quest 3)
presentation/           project presentation (23 slides) + images
data/                   derived EEG window means (no raw data)
js/zones.js             scent cores, weights, rainbow palette, sound levels
js/walls.js             rod walls + slat cocoons, push physics, collisions
js/mist.js              scent mist (ambient + touch bursts)
js/audio.js             deep soundscape + touch breath
js/hands.js, gestures.js, locomotion.js, xrSession.js, webcamHands.js
tests/run-tests.mjs     node tests/run-tests.mjs  (32 tests)
```

## Sources

- Bobei, Cîrneci & Podina (2026). Is the Proust phenomenon fact or fiction? *Psychonomic Bulletin & Review*.
- Chiera et al. (2024). An overview on olfaction in the biological, analytical, computational and machine learning fields. *Archiv der Pharmazie*.
- Greco-Vuilloud et al. (2025). What makes a scent trigger a memory? *iScience* 29(1).
- Herz (2016). The role of odor-evoked memory in psychological and physiological health. *Brain Sciences* 6(3).
- Kontaris, East & Wilson (2020). Behavioral and neurobiological convergence of odor, mood and emotion. *Front. Behav. Neurosci.* 14:35.
- Larsson et al. (2014). Olfactory LOVER. *Frontiers in Psychology* 5:312.
- Moss et al. (2003). Lavender and rosemary aromas, cognition and mood. *Int. J. Neuroscience*.
- Moss et al. (2008). Peppermint and ylang-ylang aromas. *Int. J. Neuroscience* 118(1).
- Moss et al. (2010). Aromas of Salvia species on memory and mood. *Hum. Psychopharmacol.* 25(5).
- Pannunzi & Nowotny (2019). Odor stimuli: not just chemical identity. *Front. Physiol.* 10:1428.
- Sayorwan et al. (2012). Lavender oil inhalation, ANS and brain activity. *J. Med. Assoc. Thai.* 95(4).
- Sharmeen et al. (2021). Essential oils as natural sources of fragrance compounds. *Molecules* 26(3).
- Sowndhararajan & Kim (2016). Fragrances and human EEG. *Sci. Pharm.* 84(4).
- Tildesley et al. (2003; 2005). *Salvia lavandulaefolia* and memory. *Pharmacol. Biochem. Behav.*; *Physiol. Behav.*
- ISO 856:2006 (peppermint oil); ISO 3515 (lavender oil).
- Project precedents: Random International, *Rain Room*; PluginHUMAN, *INTER-DREAM*; Marshmallow Laser Feast, *In the Eyes of the Animal*; Olafur Eliasson, *Your uncertain shadow (colour)*.

Libraries: three.js r170 and MediaPipe Tasks Vision 0.10.14, both loaded from pinned CDN URLs. There is no build step.
