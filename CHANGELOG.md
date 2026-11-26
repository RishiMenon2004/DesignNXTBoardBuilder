# DesigNXT Board Builder: Changelog

## 23 November 2026

### 13. Photo follows the layout, upload into a specific box, pixel sizes in boxes
**Extend photo follows the layout (fix)**
- Picking a layout now sets the photo to that layout's default: **Tall Portrait** extends it, every other layout resets it to 5 × 5 in with its full-width header.
- Before, switching away from Tall Portrait left the photo extended and cut the new layout's header short. Students can still tick or untick **Extend photo** afterwards.

**Upload straight into a box**
- **Click an empty "+ ADD IMAGE" box** to open the file picker. The chosen image goes into that box.
- **Drag image files from your computer onto a box** (or onto the profile photo). The target is highlighted while dragging. Extra files dropped at once go into Project images and fill any empty boxes.
- The side panel has **Upload image for this block** for empty boxes and **Replace image** for filled ones.
- Clicking a filled box still selects it for cropping, and dragging never opens the picker.

**Pixel sizes**
- Every empty box (and the empty profile photo) shows the **exact pixel size to prepare** its image at **300 ppi** at real print size, e.g. `3035 × 1500 px`, with the **minimum** at 150 ppi underneath (`min 1518 × 750`).
- Sizes include the 3 mm bleed on boxes that touch the board edge (e.g. 1535 instead of 1500).
- When a filled box or the photo is **selected**, a small tag shows its size, and the side panel lists the 300 ppi size and the minimum.

**Other**
- Reopening the builder shows "Restoring your board…" while large saved images load, so the board never looks empty by mistake.

## 20 November 2026

### 12. Longer names, sticker position, one-line "Looking for"
- **Sticker moved right:** its centre now sits on the photo's right edge (380 pt from the left, 510 pt from the top of the trim). It still covers the photo's corner and now overlaps the neighbouring block slightly more. Same size, 160 pt.
- **Longer names allowed:** the name line can now run to 288 pt, up from 209, which is about 20–21 capital letters. For example "SANHITA DESHMUKH", "CHAITANYA KULKARNI" and "ANUSHKA RAGHUNATHAN" all fit.
- **"Looking for" reads as one line:** the value follows the label after a single space, e.g. `LOOKING FOR 4 – 6 MONTH INTERNSHIP`, all white on the black bar.

## 19 November 2026 (update 2)

### 11. WhatsApp number limited to 10 digits
- The number field accepts **digits only, at most 10**. Spaces, letters and symbols are removed as you type, and extra digits are dropped with a short note.
- **Pasted numbers are cleaned:** `+91 98765 43210`, `098765 43210` and `91-98765-43210` all become `9876543210`.
- **Exactly 10 digits are required** to generate the QR. Export is blocked until then, with a clear message (e.g. "Enter exactly 10 digits (you have 9)").
- With country code **+91**, the number must start with **6, 7, 8 or 9**, like every Indian mobile number.
- The country code box takes digits only, at most 3 (default 91).
- Numbers saved before this change are cleaned automatically when the board is opened.

## 19 November 2026 (update)

### 10. File naming, Safari backup reminder, spelling check
**File names follow the upload folders**
- VC, DPD and GAD boards: `LAB4_VC_Aanya_Mehta_v3.pdf` (or `_DPD_`, `_GAD_`).
- PG boards: `LabProX_Aanya_Mehta_v3.pdf`.
- Saved projects use the same pattern with `_project`, e.g. `LAB4_VC_Aanya_Mehta_project_v2.json`.
- Names are title-cased with underscores, and accents are removed so the file name is safe everywhere. The version number counts up separately for each name and course.

**Safari backup reminder**
- Safari (on Mac, iPhone and iPad) deletes a website's stored data after 7 days without a visit, which would wipe autosave and Versions.
- Students on Safari now get a dialog when they open the builder (unless they saved a backup in the last day) and again after 30 minutes of edits without one. It asks them to save a project file, with a **Save project now** button.
- Other browsers don't see it.

**Spelling check**
- **About you** is checked offline as students type, against British and American English dictionaries plus a list of common design words and tools (Figma, wireframes, moodboard, UI/UX and more).
- **Indian English is accepted.** It follows British spelling (colour, organisation, programme), which is built in. There is also a list of about 400 everyday Indian words that aren't flagged: cities and states (Mumbai, Bengaluru, Kochi), languages, food (chai, biryani, vada pav), festivals (Diwali, Navratri, Onam), dance and music (kathak, garba, tabla), art forms and crafts (Madhubani, Warli, Kalamkari, ikat, khadi) and usage like lakh, crore, prepone and jugaad.
- A small note under the text box lists possible typos with one-click suggestions and an **Ignore** option.
- Acronyms, web addresses, emails and capitalised names mid-sentence are skipped, to avoid false alarms.
- It's only a heads-up: export is never blocked. Issues also appear as a note in the rules panel and as a reminder when exporting.

**Other**
- Removed em dashes from the builder's own wording and metadata.

## 19 November 2026

### 9. Print quality: original resolution, true CMYK, uncompressed option
**Resolution**
- Photos now keep their **original pixels**: each image is only cropped to its block, never resampled. Previously everything above 300 ppi was scaled down to 300 ppi.
- Only images above **600 ppi** at print size are reduced, to exactly 600 ppi.
- There's **no pixel cap** any more. Very large images are processed in strips, so even 80-megapixel files go through at full quality.

**Colour (CMYK only)**
- RGB images are now converted with a real colour engine (**LittleCMS**) from sRGB to the **Coated FOGRA39 (ISO 12647-2)** print profile, using perceptual intent with black point compensation. This replaces the simple formula used before, and gives proper rich blacks, ink limits and grey handling.
- The PDF includes a **FOGRA39 output intent**, so the printer's software knows which CMYK condition the file was made for.
- **CMYK files are never converted again:**
  - **CMYK JPEGs** are embedded **byte-for-byte as the original file**. They're cropped by the PDF itself, so nothing is decoded or recompressed.
  - **CMYK TIFFs** keep their **exact original ink values**, cropped to the block.
- Palette colours, stickers, text, bars and the QR code were already exact CMYK vectors and are unchanged.
- The FOGRA39 profile comes from the colord project (CC0) and is built from FOGRA's official measurement data.

**File type (chosen next to the Export button)**
- **Uncompressed** (default): raw image data, the largest file. Expect roughly 100–600 MB depending on the photos.
- **Lossless compressed**: decodes to **exactly the same pixels** (verified bit-for-bit) at a smaller size, typically 40–70% of uncompressed for real photos.

**Other**
- Fixed: the status line under the Export button now shows the exported version, file size and mode.
- The PDF is written without object streams, for maximum compatibility with print RIPs.
- The site is about 0.7 MB larger (3.9 MB), because it now includes the colour engine and print profile.

## 17 November 2026 (update)

### 7. Board zoom
- The board now has **its own zoom**, separate from the page. Zooming no longer enlarges the whole interface.
  - **Ctrl/⌘ + scroll** or a **trackpad pinch** over the board zooms in and out around the cursor.
  - **Ctrl/⌘ + = / − / 0** zoom in, zoom out, or fit the whole board when the cursor isn't in a text field.
  - **Toolbar controls:** − / zoom % / +. Click the percentage to fit the board again.
  - **Hold Space and drag**, use the middle mouse button, or use the scrollbars to move around while zoomed in (up to 800%).
- Drawing, selecting, resizing and cropping work normally at any zoom level.
- Plain scrolling over a selected image still zooms that image's crop, as before.

### 8. "Scan for an interview" text
- Increased from **12.5 pt to 16 pt** (EIL Sans Regular), on the same baseline under the 4 cm QR, so it matches the bigger code.

## 17 November 2026

### 1. "Looking for" bar
- The black box now runs the **full width** of the text panel, as one continuous bar under the name.
- The value prints in **white capitals**, EIL Sans Bold 14 pt: `PLACEMENT` or `4 – 6 MONTH INTERNSHIP`.
- The free-text field is gone. Students choose one of the two options.

### 2. New colour palette
The template's 8 colours are replaced by the 9 EIL board colours. The PDF uses the CMYK values and the screen preview uses the hex values.

| Colour | City | CMYK | Hex |
|---|---|---|---|
| Lime | Paris | C17 M0 Y62 K0 | #E1E47F |
| Sand | Mumbai | C0 M15 Y55 K0 | #FCDD88 |
| Teal | São Paulo | C40 M0 Y30 K0 | #ABDBC6 |
| Sky | Marseille | C42 M10 Y0 K0 | #9DC6E5 |
| Salmon | Kolkata | C0 M55 Y40 K0 | #F48D88 |
| Violet | New Delhi | C45 M43 Y0 K0 | #9C91D0 |
| Tangerine | Shanghai | C0 M40 Y50 K0 | #F7AE83 |
| Rose | Bengaluru | C23 M48 Y0 K0 | #CC99CC |
| Aqua | Dubai | C48 M0 Y22 K0 | #73FCEA |

- The palette is used for the text panel, the board background and colour blocks. Hovering a swatch shows its name, city and CMYK.
- Defaults: Sand text panel, Sky background.
- Note: Aqua's hex is brighter than its CMYK can print, so it will look softer on paper than on screen.

### 3. Programme stickers (required)
- New **Programme sticker** picker with four options: **VC** (Visual Comm.), **DPD** (Digital Product Design), **GAD** (Game Art Design), **PG** (Post Graduate).
- **A sticker is required**: export is blocked until one is chosen.
- **Fixed position on every board (position A):** on the bottom-right corner of the profile photo, 160 pt (≈ 2.2 in) wide, centred 312 pt from the left and 522 pt from the top of the trim.
- **Rebuilt as vector artwork**: an 18-lobe scalloped badge traced from the supplied artwork, with the lettering set in EIL Sans Bold. It stays sharp at any print size.
- **Colours are locked** to the supplied artwork and can't be changed. Their CMYK values were matched to the palette's hex↔CMYK relationship:

| Sticker | Hex (artwork) | CMYK (print) |
|---|---|---|
| VC | #A6D8C0 | C43 M0 Y28 K0 |
| DPD | #A0C9EC | C44 M10 Y0 K0 |
| GAD | #F0B986 | C5 M31 Y50 K0 |
| PG | #EEC1CD | C2 M32 Y5 K0 |

- The **name line is now capped** so the name always ends before the sticker. Overly long names are trimmed as you type, with a tip to use a shorter form. (Limit raised on 20 Nov, see item 12.)

### 4. Layout gallery
- The three old preset buttons are replaced by a **Layouts** gallery of 8 thumbnails: **Split Rows, Banner Stack, Gallery Strip, Grid Four, Tall Portrait, Framed Mosaic, Stacked Panels, Halves**.
- All 8 follow the template grid, use 9 blocks or fewer, and pass every template rule, with or without the extended photo.
- Custom drawing, resizing and **Clear blocks** work as before. Picking a layout keeps uploaded images and re-places them.
- **Extend photo works with every layout.** When it's ticked, blocks in the two top-left cells are trimmed: a full-width header now starts at column 3, and a small block there is set aside. Unticking restores them exactly. Layouts picked while the photo is extended are trimmed automatically.
- Tall Portrait turns the extended photo on when picked, and it can be unticked.

### 5. Bigger QR code
- The QR box is now **4 × 4 cm on print** (113.39 pt), up from about 2.9 cm. It grows up and to the right from the same bottom-left corner, and "Scan for an interview" stays where it was.
- Each square of the code is now about 0.7 mm, up from about 0.5 mm, so it scans more easily.
- "About you" has about 1–2 fewer lines available, and the text limit and line meter adjust to match.

### 6. Saving, versions and undo
- **Automatic saving:** the whole board, *including all images*, now saves continuously in the browser. Reloading or returning later restores it exactly. Before, images had to be re-uploaded after a reload.
- **Versions panel** (top bar → *Versions*):
  - A snapshot is saved automatically on **every PDF export**.
  - **Named versions** can be saved at any time.
  - **Autosaves** are taken every 5 minutes while editing, keeping the latest 20.
  - Every version shows a thumbnail, date and time, and can be **Restored**, **Duplicated** or **Deleted**. Restoring first saves the current board as a version, so no work is lost.
  - A note explains that versions live in this browser only, and that **Save project** is the way to back up or move computers.
- **Numbered downloads:** exports are named `NAME_Board_v1.pdf`, `v2`, … and saved projects `NAME_Project_v1.json`, `v2`, …
- **Undo / Redo:** toolbar buttons plus **Ctrl/Cmd + Z** and **Ctrl/Cmd + Shift + Z** (or Ctrl + Y). This covers blocks (draw, resize, delete, crop, zoom), layouts, colours, stickers, "Looking for", extend photo and the image library. Typing in text fields keeps the browser's own undo.

### Compatibility
- Project files saved before this update still open. "Looking for" text is converted to the matching option, and a sticker must be chosen before export.

### Unchanged
- The template grid and rule checks, CMYK print PDF with 3 mm bleed and no marks, embedded EIL fonts, WhatsApp QR, supported image formats, site icon, link previews and hosting files.
