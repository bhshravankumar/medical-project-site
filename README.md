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
| `models/` | 8 body layers as 3D files (`.glb`) | **No** |
| `data/health.json` | Diseases, care, food for each part | **Yes, this is your main job** |
| `data/descriptions.json` | "About" text from Wikipedia (via Z-Anatomy) | No |
| `data/parts.json` | List of all 3,166 parts and their groups | No |
| `lib/three/` | three.js 3D library | No |
| `credits.html` | Credits and licenses | Add your names! |

### The 8 layers
Skin / body regions · Muscles · Bones · Joints & ligaments · Organs ·
Heart & blood vessels · Brain & nerves · Lymph system

---

## How to add health facts for a part (main job)

1. Open the site and tap the part, for example the **Kidney**.
2. Note its name exactly as the site shows it (without "(left)" / "(right)").
3. Open `data/health.json` on GitHub and click the ✏️ pencil (Edit).
4. Copy the whole `"femur": { ... },` block and paste it below.
5. Change the key to the part name in **small letters**, e.g. `"kidney"`.
6. Fill in:
   - `title`: the name to show
   - `simple`: 1 to 3 easy sentences: what it is and what it does
   - `diseases`: common problems, one short line each
   - `care`: how to keep it healthy
   - `food`: good foods for it (Indian foods are great!)
   - `sources`: the web pages you used (WHO, NHS, MedlinePlus, NCERT)
7. Click **Commit changes**. The site updates in 1 to 5 minutes.

### Tips
- You can add facts for a **group**, like `"lungs"` or `"heart"`. Then every small
  part inside that group (like one lung segment) shows the group's facts.
- To find group names, tap a part and look at the grey line under its name,
  e.g. `Bones of lower limb › Bones of free part of lower limb`.
- Keep commas right! Each block ends with `},` except the very last one, which ends with `}`.
  If the site stops loading, check your commas and quotes at https://jsonlint.com
- Use trusted sources only. Never copy whole paragraphs; write in your own words.
- Ask a parent to read new facts before publishing.

### Ideas for parts to add next
Kidney, Stomach, Small intestine, Large intestine, Pancreas, Spleen, Eye, Tongue,
Teeth, Skull, Spine (Vertebral column), Ribs, Biceps, Quadriceps, Diaphragm,
Spinal cord, Thyroid gland, Skin.

---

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
- The model is a **male** body. Female reproductive organs are not included.
- Because of CC BY-SA, the models and descriptions in this project must stay
  under CC BY-SA 4.0, and the credit must stay on the site.
