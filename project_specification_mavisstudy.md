# PROJECT SPECIFICATION: MavisStudy — Interactive Document-to-Exercise Web App

## 1. Project Overview
Build a modern, gamified, interactive web application using **React (Vite) + Tailwind CSS** (deployable to Vercel) that transforms static study materials (images, PDFs, Word `.docx` files, or pasted text) into live, auto-graded interactive exercises while **preserving the original document layout and context**.

- **Core Value Proposition:** Users upload/paste a photo of a textbook page, a PDF worksheet, or a Word document (e.g., English grammar fill-in-the-blanks, translation exercises, multiple-choice tests, or math/logic drills). Gemini API scans the document, extracts the exact structure, converts blanks into live interactive input fields (`<input>`), auto-grades answers (using either the answer key found in the document or AI-generated solutions), and provides progressive hints and error tracking.
- **Target UI/UX Vibe:** Duolingo-inspired gamified interface with a warm, soft pastel color palette (**cream/yellow `#FFFDF5`, soft pink `#FADADD`, warm brown `#5C4033`, sage green `#A8E6CF` for correct states, coral `#FF8B94` for errors**), rounded cards (`rounded-2xl`), tactile button press animations, and a cute floating mascot assistant ("Trợ lý Mavis" — a sparkling star/cute chibi badge) in the corner that reacts to user progress.

---

## 2. Tech Stack & Libraries
- **Framework:** React 18+ (Vite) + Tailwind CSS + Lucide React (icons)
- **AI Engine:** `@google/genai` (Gemini API — supporting `gemini-2.5-flash` for fast multimodal image/PDF parsing and grading). Users can input their own Gemini API Key in a clean Settings modal (stored securely in `localStorage`).
- **Document Parsers (Client-side):**
  - `pdfjs-dist`: Render PDF pages to high-res images/canvas or extract text so users can select specific pages to convert.
  - `mammoth`: Extract text and structure from `.docx` Word files.
  - Native Clipboard Paste (`Ctrl+V`) & Drag-and-Drop image upload (`PNG`, `JPG`, `WEBP`).
- **Effects & Storage:**
  - `canvas-confetti` for level-up / high-score celebrations.
  - `localStorage` for persisting API keys, saved workspaces/exercises, user streaks, and the "Mistake Notebook" (Sổ tay lỗi sai).

---

## 3. Core Features & User Workflow

### Step 1: Multi-Format Input Zone (Home / Upload Screen)
- **Drag & Drop / File Picker:** Accepts `.jpg`, `.png`, `.webp`, `.pdf`, `.docx`.
- **Instant Paste (`Ctrl+V`):** Users can screenshot any textbook page or exercise and paste directly anywhere on the screen.
- **PDF Page Selector:** If a multi-page PDF is uploaded, show page thumbnails and let the user click 1–3 pages to convert into an interactive lesson.
- **Optional Answer Key Attachment:** A toggle/dropzone allowing users to upload a separate answer-key image/file (or let Gemini auto-solve if no answer key is provided).

### Step 2: AI Document Parsing & Strict JSON Output
Send the uploaded image(s) or extracted text to Gemini API with a **strict Structured JSON Schema** so the UI never breaks. Gemini must preserve the exact reading passages, numbered questions, and blank positions using placeholders like `{{blank_1}}`, `{{blank_2}}`.

**Required JSON Schema from Gemini:**
```json
{
  "title": "String (Inferred title of the worksheet/lesson)",
  "subject": "String (e.g., English, Math, Chinese, General)",
  "sections": [
    {
      "section_id": "sec_1",
      "instruction": "String (Original instruction, e.g., 'Fill in the blanks with the correct form of the verb')",
      "exercise_type": "fill_in_blanks | multiple_choice | translation | short_answer",
      "passage_or_content": "String (For fill_in_blanks, use exact text with {{blank_1}}, {{blank_2}} markers inline)",
      "items": [
        {
          "item_id": "blank_1",
          "question_text": "String (Full sentence or question prompt)",
          "options": ["Array of strings (only for multiple_choice, else empty)"],
          "correct_answer": "String (Extracted from answer key or solved by AI)",
          "acceptable_variants": ["Array of alternative valid answers"],
          "hints": [
            "Hint 1: Part of speech or grammar rule (e.g., 'Cần một trạng từ chỉ tần suất')",
            "Hint 2: First letter + Vietnamese meaning (e.g., 'Bắt đầu bằng chữ O..., nghĩa là thường xuyên')"
          ],
          "explanation_vi": "String (Clear, everyday Vietnamese explanation of why this answer is correct, avoiding overly dry academic jargon)"
        }
      ]
    }
  ]
}
```

### Step 3: Interactive "X-Ray" Study Workspace (Main Screen)
- **Split-Screen / Toggle View:**
  - **Left Panel (Collapsible):** Original document image/PDF viewer so the user can always cross-check figures, tables, or original formatting.
  - **Right Panel (Interactive Canvas):** Renders the parsed JSON smoothly:
    - **Inline Fill-in-the-Blanks:** Replaces `{{blank_1}}` directly inside paragraphs/sentences with clean inline text inputs that auto-expand as the user types.
    - **Multiple Choice:** Clickable tactile cards (`A`, `B`, `C`, `D`) with keyboard shortcuts (`1-4`).
    - **Translation / Open-Ended:** Textarea where users type their translation. When submitted, Gemini evaluates semantic accuracy (score 0–10), highlights grammar errors, and suggests a more natural native phrasing alongside the textbook answer.
- **Progressive 3-Tier Hint Button ("Bơm gợi ý từng nấc"):**
  - Each question/blank has a small lightbulb icon:
    - **Click 1:** Shows `hints[0]` (grammar/logic clue).
    - **Click 2:** Shows `hints[1]` (first letter + meaning).
    - **Click 3:** Reveals `correct_answer` and marks the item as "Assisted".
- **Instant Highlight-to-Flashcard:**
  - When a user highlights any word or phrase in the passage/explanation, a floating tooltip **"Lưu thẻ nhớ + Giải thích nhanh"** pops up, fetches a 2-sentence everyday Vietnamese explanation + example via Gemini, and saves it to the Flashcard deck.

### Step 4: Auto-Grading, Gamification & Retention Loops
- **Submit & Grade ("Chấm điểm ngay"):**
  - Turns correct inputs green (`#A8E6CF`) and incorrect inputs coral red (`#FF8B94`) with the correct answer displayed neatly below/beside it + an expandable **"Tại sao lại thế?"** explanation box.
  - Triggers confetti and awards XP stars if score ≥ 80%.
- **Infinite Practice Mode ("Biến hóa đề tương tự"):**
  - A button at the bottom of any completed exercise that asks Gemini to generate a brand-new set of 5–10 questions testing the **exact same vocabulary/grammar/math rules** from the uploaded document, but rewritten into a fun story or detective mystery context.
- **Mistake Notebook ("Sổ tay lỗi sai"):**
  - Automatically logs every incorrectly answered item into a dedicated tab (`Sổ tay lỗi sai`) so the user can re-practice only their weak spots in future sessions.
- **Saved Library ("Tủ tài liệu của tôi"):**
  - Saves all processed documents locally so users can resume unfinished exercises anytime without re-uploading.

---

## 4. UI Layout & Navigation Structure
- **Top Navbar:**
  - App Logo (Cute Star/Mavis badge + title **MavisStudy**).
  - Navigation Tabs: `1. Tạo bài học mới` | `2. Tủ tài liệu` | `3. Sổ tay lỗi sai (badge count)` | `4. Thẻ ghi nhớ (Flashcards)`.
  - Right controls: Daily Streak counter (🔥), XP Stars counter (⭐), and `API Key Settings` button.
- **Floating Assistant ("Trợ lý Mavis"):**
  - A draggable floating star/chibi widget in the bottom-right corner. Clicking it opens a mini chat drawer pre-loaded with the current document's context so the user can ask follow-up questions (e.g., *"Giải thích lại câu 3 bằng ví dụ đời thường giúp mình"*).

---

## 5. Build Execution Plan for Antigravity
Please scaffold and implement this application in clean, modular React components:
1. `src/services/geminiService.js`: Handle Gemini API initialization, multimodal image/text prompt execution with `responseMimeType: "application/json"`, semantic translation grading, and "Infinite Practice" variation generation.
2. `src/utils/fileParser.js`: Handle `Ctrl+V` clipboard images, image-to-base64 conversion, PDF page-to-image rendering (`pdfjs-dist`), and `.docx` text extraction (`mammoth`).
3. `src/components/UploadZone.jsx`: Pastel drag-and-drop + paste zone with PDF page selector.
4. `src/components/InteractiveExercise.jsx`: The core engine rendering inline `{{blank_X}}` inputs, multiple-choice cards, translation boxes, 3-tier hint popovers, and auto-grading feedback.
5. `src/components/HighlightTooltip.jsx`: Text selection detector for instant dictionary lookup and flashcard creation.
6. `src/components/MistakeNotebook.jsx` & `src/components/FlashcardDeck.jsx`: Retention tabs backed by `localStorage`.
7. `src/components/FloatingAssistant.jsx`: Draggable mascot Q&A drawer aware of the active worksheet.

Ensure the entire UI copy is in natural, friendly **Vietnamese**, responsive on both desktop and tablet/mobile screens, and handles API errors gracefully with clear user notifications.