# Human Body Atlas

A 3D human body you can turn, zoom and tap. Tap any part to see what it is,
its common problems, how to take care of it, and good food for it.

**For learning only. This is not medical advice.**

---

## What is inside

| Folder / file | What it is | Do you edit it? |
|---|---|---|
| `index.html` | The web page | Rarely |
| `style.css` | Colours and layout | Yes, to change the look |
| `app.js` | The 3D viewer code | Only for new features |
| `models/` | 8 body layers (Z-Anatomy) + `female.glb` (female organs, Human Reference Atlas) | **No** |
| `data/health.json` | Diseases, care, food, doctor signs for each topic | **Yes, this is your main job** |
| `data/descriptions.json` | "About" text from Wikipedia (via Z-Anatomy) | No |
| `data/parts.json` | List of all 3,166 parts and their groups | No |
| `lib/three/` | three.js 3D library | No |
| `credits.html` | Credits and licenses | Add your names! |

### The 8 layers
Skin / body regions · Muscles · Bones · Joints & ligaments · Organs ·
Heart & blood vessels · Brain & nerves · Lymph system

---

## How to add health facts for a topic (main job)

Each **topic** (like Eye, Kidney, Hand) is one block in `data/health.json`.
One topic covers many small parts: tapping any tiny part of the eye shows the **Eye** facts,
because the site looks up the part's own name first, then its groups, then its whole layer.

1. Open the site and tap the part, for example the **Kidney**.
2. Look at its name and the grey line under it (its groups), e.g. `Urinary system › Kidney`.
3. Open `data/health.json` on GitHub and click the ✏️ pencil (Edit).
4. Copy the whole `"eye": { ... },` block and paste it below.
5. Change the key to the topic in small letters, e.g. `"kidney"`, and fill every field:

| Field | What to write |
|---|---|
| `title` | Name to show, e.g. `Kidney` |
| `match` | Names on the site that should show this topic: part names or group names exactly as the site shows them, e.g. `["Kidney", "Renal pelvis"]`. Use `"layer:muscles"` to cover a whole layer (`regions`, `muscles`, `bones`, `joints`, `organs`, `vessels`, `nerves`, `lymph`). |
| `simple` | 1 to 3 easy sentences: what it is and what it does |
| `diseases` | Common problems, one short line each |
| `care` | How to keep it healthy |
| `food` | Good foods (Indian foods are great!) |
| `doctor` | Danger signs: when to see a doctor quickly |
| `sources` | Web pages you used (WHO, NHS, MedlinePlus, NCERT) |

6. Click **Commit changes**. The site updates in 1 to 5 minutes.
7. Open the site on a phone and check how it looks.

### Rules
- Write in your own words. Never copy paragraphs from websites.
- Use trusted sources only, and list them.
- Keep commas right: each block ends with `},` except the last, which ends with `}`.
  If the site stops loading, paste the file into https://jsonlint.com to find the mistake.
- Ask a parent to read new facts before publishing.

### Topics to add next
**Head:** Brain ✔, Skull, Ear, Nose, Mouth, Teeth, Tongue, Throat, Thyroid
**Chest:** Heart ✔, Lungs ✔, Ribs, Diaphragm, Blood vessels
**Belly:** Stomach, Liver ✔, Gallbladder, Pancreas, Small intestine, Large intestine, Appendix, Kidney, Bladder, Spleen
**Arms and legs:** Hand, Arm, Shoulder, Spine, Hip, Femur ✔, Knee, Leg, Foot
**Female organs:** Female reproductive system, Uterus, Ovaries, Fallopian tubes
**Whole body (use `layer:`):** Skin, Muscles, Bones, Joints, Nerves, Lymph system

## Ideas for later
- A quiz: "Tap the liver!"
- Telugu names next to English names
- A "Kids mode" with simpler words
- Bookmarks for exam topics (Inter BiPC Zoology)

## Run it on your computer
3D files need a small web server (double-clicking `index.html` will not work).
With Python installed, open a terminal in this folder and run:

```
python -m http.server 8000
```

Then open http://localhost:8000

---

## About the 3D models
- Models: **Z-Anatomy** (https://www.z-anatomy.com), built from **BodyParts3D**
  (Database Center for Life Science, Japan). License: **CC BY-SA 4.0**.
- We converted the Z-Anatomy FBX files to compressed glTF (`.glb`), removed label
  markers and muscle attachment markers, and removed nothing else.
- The main model is a **male** body. Female reproductive organs come from a separate model
  (Human Reference Atlas, CC BY 4.0) and are shown on their own in the "Female organs" layer.
- Because of CC BY-SA, the models and descriptions in this project must stay
  under CC BY-SA 4.0, and the credit must stay on the site.
