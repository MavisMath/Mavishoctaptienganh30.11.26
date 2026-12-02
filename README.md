<div align="center">

<img src="public/thamie-logo-day.png" width="88" height="88" alt="Thamie Study Logo" />

# Thamie Study

**Nền tảng học ngoại ngữ & biến tài liệu thành bài tập tương tác cùng Trợ lý Mavis AI**

*Tối giản · Đa thiết bị (Desktop / Tablet / Mobile) · Chống chán với không gian Ghibli 24h & âm thanh kiểu Duolingo*

<p>
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=111827" alt="React 18" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Gemini_AI-Serverless-8E75B2?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini AI" />
  <img src="https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=111827" alt="Firebase" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

<p>
  <a href="#-giao-diện-thực-tế">Giao diện</a> •
  <a href="#-6-không-gian-học-tập-cốt-lõi">Tính năng</a> •
  <a href="#-trải-nghiệm-ux--tối-ưu-hiệu-năng">Trải nghiệm UX</a> •
  <a href="#-hệ-thống-phân-gói-4-cấp">Gói học</a> •
  <a href="#-cấu-trúc-dự-án">Kiến trúc</a> •
  <a href="#-cài-đặt--chạy-local">Cài đặt Local</a> •
  <a href="#-triển-khai-lên-vercel--firebase">Deploy</a>
</p>

</div>

---

## 📸 Giao diện thực tế

<table>
  <tr>
    <td width="68%" align="center">
      <img src="docs/screenshots/desktop-home.jpg" alt="Thamie Study — Giao diện Desktop" />
      <br />
      <sub><b>Desktop</b> — Không gian tạo bài tập kính mờ, phong cảnh Ghibli 24h &amp; Bé Trợ Lý Bướm Hồng</sub>
    </td>
    <td width="32%" align="center">
      <img src="docs/screenshots/mobile-home.jpg" alt="Thamie Study — Giao diện Mobile" />
      <br />
      <sub><b>Mobile</b> — Bottom Nav 6 tab, chụp ảnh đề bài &amp; cài đặt nhanh</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/desktop-selfstudy.jpg" alt="Thamie Study — Góc Tự học Pomodoro & Nhạc tập trung" />
      <br />
      <sub><b>Góc Tự học</b> — Đồng hồ Pomodoro 25/5, Trình phát nhạc tập trung, Sổ tay buổi học &amp; Bức tranh động Zen Mode</sub>
    </td>
  </tr>
</table>

---

## ✨ 6 Không gian học tập cốt lõi

| Tab | Chức năng chính |
| :--- | :--- |
| 📖 **Làm bài** | Tải ảnh (`PNG`, `JPG`, `WEBP`), chụp đề bài trên điện thoại, tải `PDF` (chọn trang), Word `.docx`, dán văn bản hoặc `Ctrl + V`. Chia đôi màn hình tài liệu gốc & bài tập tương tác (điền từ trực tiếp, trắc nghiệm phím `1–4`, chấm dịch thuật 0–10, gợi ý 3 nấc, giải thích RAG, tạo đề tương tự). |
| 🗺️ **Lộ trình** | Tải nguyên cuốn sách `PDF` cùng thư mục âm thanh `MP3` — AI tự đọc mục lục, chia lịch học theo ngày, tự ghép đúng file nghe Listening từng buổi, hỗ trợ tạo bài lười theo ngày & xuất PDF. |
| 📂 **Tài liệu** | Lưu trữ các đề bài đã tạo, tiếp tục làm dở bất kỳ lúc nào, đồng bộ theo tài khoản hoặc dùng ngay ở chế độ Khách. |
| 📓 **Lỗi sai** | Tự động gom các câu làm sai sau mỗi bài chấm điểm; cung cấp chế độ ôn tập lại từng lỗi cho tới khi thành thạo. |
| 🗂️ **Từ vựng** | Bôi đen từ bất kỳ để tra & lưu thành Flashcard 3D theo bộ thẻ (SRS), hỗ trợ **3 ngôn ngữ học tập** (Anh · Trung · Pháp) kèm phát âm chuẩn Web Speech API và 4 chế độ luyện tập tương tác. |
| 🎧 **Tự học** | Đồng hồ Pomodoro `25/5`, bộ đếm thời gian học thực tế theo ngày, trình phát nhạc tập trung YouTube (kèm thanh **Mini Player** thu gọn được khi chuyển tab), Sổ tay đánh giá buổi học AI sắp lại lịch & chế độ **Bức tranh động (Zen Mode)**. |

---

## 🎨 Trải nghiệm UX & Tối ưu hiệu năng

- **Không gian Ghibli 24h & Chủ đề Tối giản:** 5 khung giờ chuyển sắc theo thời gian thực (`Bình minh`, `Buổi trưa`, `Hoàng hôn`, `Chạng vạng`, `Ban đêm`) + chế độ nền tối giản gợn sóng nước; tùy chỉnh tắt/bật 3 lớp hiệu ứng độc lập.
- **Bé Trợ Lý Bướm Hồng Mavis AI:** Icon SVG bướm hồng kéo thả được trên mọi thiết bị, vỗ cánh nhẹ khi hover (tự đứng im khi tắt hiệu ứng nền), tự đẩy cao tránh đè Mini Player và hỗ trợ ẩn/hiện lưu trong `localStorage`.
- **Âm thanh tương tác kiểu Duolingo (Web Audio API):** Tổng hợp 100% không cần file `.mp3`, qua chuỗi `DynamicsCompressorNode` + `DelayNode` (echo 85ms) cho âm thanh giòn và vang; tự mở khóa `AudioContext` ngay cú chạm đầu tiên.
- **Đa ngôn ngữ giao diện:** Hỗ trợ chuyển đổi mượt mà **4 ngôn ngữ giao diện** (`Tiếng Việt`, `English`, `中文`, `Français`).
- **Tối ưu tốc độ & độ mượt 60fps:**
  - Code-splitting toàn bộ tab & modal nặng bằng `React.lazy` + `Suspense` + `ErrorBoundary` chống trắng trang.
  - Tách state đồng hồ và Pomodoro ra store riêng (`useSyncExternalStore`) để không re-render `App.jsx` mỗi giây.
  - Dùng `100dvh`, `overscroll-behavior: none`, `touch-action: manipulation`, giới hạn canvas `dpr <= 1.5`, tự tạm dừng animation khi ẩn tab (`visibilitychange`) hoặc bật `prefers-reduced-motion`.

---

## 💎 Hệ thống Phân gói 4 cấp

| Gói | Giá tham khảo | Làm bài AI | Lộ trình sách PDF | Thiết bị & Quyền lợi nổi bật |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | `0đ` | 3 lượt / ngày | Xem giới thiệu & mở Trial 24h | 1 thiết bị · Dùng đầy đủ Tủ tài liệu, Lỗi sai, Từ vựng tự thêm & Tự học |
| **Trial 24h** | Miễn phí 1 lần | 10 lượt / 24h | 1 sách mẫu (≤ 20 trang, 3 ngày) | 1 thiết bị · Mở thử Chế độ Kỷ luật · Hết hạn áp dụng Soft-Lock vẫn xem lại được bài đã tạo |
| **Pro** | `69.000đ/tháng`<br>`499.000đ/năm` | Fair Use 30 lượt / ngày | Tối đa 12 cuốn / tháng | 2 thiết bị · Full Chế độ Kỷ luật · Từ vựng AI 3 ngôn ngữ |
| **Premium** | `169.000đ/tháng`<br>`1.290.000đ/năm` | Không giới hạn | Không giới hạn | 4 thiết bị · Ưu tiên model AI chuyên sâu/OCR · Xuất đề & Từ vựng ra PDF |

> **Tối ưu & Bảo mật hệ thống AI:** Cache bài tập theo mã băm nội dung (`0 token` khi tải lại đề trùng), giới hạn tần suất chống lạm dụng (`10 request/phút/uid`) trên `/api/gemini`, và bảo vệ quyền ghi gói bằng [`firestore.rules`](firestore.rules).

---

## 🛠️ Công nghệ sử dụng

- **Frontend:** React 18, Vite 6, Tailwind CSS 3, Lucide Icons, Canvas Confetti
- **AI & Backend Serverless:** Google Gemini API (`@google/genai`) chạy qua Vercel Serverless Functions (`api/gemini.js`, `api/daily-status.js`)
- **Dữ liệu & Xác thực:** Firebase Auth (Google / Email), Cloud Firestore, IndexedDB (lưu PDF/Audio cục bộ dung lượng lớn), `localStorage`
- **Xử lý tài liệu:** `pdfjs-dist` (đọc & cắt trang PDF), `mammoth` (đọc Word `.docx`), Web Audio API & Web Speech API

---

## 🗂️ Cấu trúc dự án

```text
thamie-study/
├── api/                         # Vercel Serverless APIs
│   ├── gemini.js                # Proxy gọi Gemini AI, model routing & rate-limit
│   └── daily-status.js          # Endpoint trạng thái Chế độ Kỷ luật (Strict Focus)
├── docs/                        # Tài liệu kỹ thuật & ảnh xem trước
│   ├── screenshots/             # Ảnh giao diện Desktop & Mobile
│   └── specification.md         # Đặc tả kiến trúc & thiết kế dự án
├── public/                      # Tài nguyên tĩnh (logo ngày/đêm, hình nền 24h, favicon)
├── src/
│   ├── components/              # 29 component UI (StudyRoadmap, InteractiveExercise, FlashcardDeck, SelfStudyHub, PricingModal, ErrorBoundary...)
│   ├── context/                 # LanguageContext (4 ngôn ngữ), ThemeContext (24h & hiệu ứng)
│   ├── data/                    # Đề mẫu & danh sách nhạc tập trung
│   ├── i18n/                    # Bộ từ điển giao diện VI / EN / ZH / FR
│   ├── services/                # Firebase config, Gemini service & đồng bộ Firestore
│   └── utils/                   # Plan entitlements, cache AI 0-token, PDF/DOCX parser, Web Audio SFX, Pomodoro external store
├── firestore.rules              # Security Rules chống sửa gói/quota từ phía client
├── vercel.json                  # Cấu hình routing & deploy Vercel
└── vite.config.js               # Cấu hình Vite, manualChunks & local API plugin
```

---

## 🚀 Cài đặt & Chạy Local

**Yêu cầu:** Node.js `>= 18` và `npm`.

1. **Clone dự án & cài đặt thư viện:**
   ```bash
   git clone https://github.com/MavisMath/Mavishoctaptienganh30.11.26.git
   cd Mavishoctaptienganh30.11.26
   npm install
   ```

2. **Tạo file `.env.local`** từ mẫu [`.env.example`](.env.example) (file `.env.local` đã được chặn bởi `.gitignore`):
   ```env
   # Bắt buộc cho tính năng AI (chỉ chạy phía server, không lộ ra trình duyệt)
   GEMINI_API_KEY=your_gemini_api_key_here

   # Tùy chọn — cấu hình Firebase Auth & Firestore (để trống vẫn chạy mượt ở chế độ Khách)
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   ```

3. **Khởi chạy máy chủ phát triển:**
   ```bash
   npm run dev
   ```
   Truy cập `http://localhost:5173/` (plugin Vite tích hợp tự phục vụ `/api/gemini` và `/api/daily-status` ngay trên máy cá nhân).

4. **Build & xem trước bản production:**
   ```bash
   npm run build
   npm run preview
   ```

---

## ☁️ Triển khai lên Vercel & Firebase

### 1. Deploy web lên Vercel
1. Import repository này vào [Vercel](https://vercel.com/).
2. Vào **Project Settings → Environment Variables** và thêm `GEMINI_API_KEY` (cùng các biến `VITE_FIREBASE_*` nếu bật đăng nhập & đồng bộ đám mây).
3. Nhấn **Deploy** — hệ thống tự nhận diện Vite + thư mục `api/` Serverless Functions.

### 2. Áp dụng Firestore Security Rules (nếu dùng Firebase)
- Sao chép nội dung file [`firestore.rules`](firestore.rules) vào **Firebase Console → Firestore Database → Rules** và nhấn **Publish** (hoặc chạy `firebase deploy --only firestore:rules`) để bảo vệ trường `plan`, `trial` và `usage`.

---

## 🌐 Hệ sinh thái Thamie × Mavis

| Ứng dụng | Mô tả | Liên kết |
| :--- | :--- | :--- |
| **Thamie Study** | Học ngoại ngữ & bài tập tài liệu PDF tương tác | Repo hiện tại |
| **Thamie Math 9** | Ôn thi Toán 9 chuyên sâu | [toan9-1.onrender.com](https://toan9-1.onrender.com/) |
| **Thamie Board** | Bảng học tập & theo dõi độ chăm học | [mavischamhoc.onrender.com](https://mavischamhoc.onrender.com/) |
| **Thamie Life** | Quản lý cuộc sống & thói quen | [mavisagentquanlycuocsong-252.streamlit.app](https://mavisagentquanlycuocsong-252.streamlit.app/) |
| **Thamie Sleep** | Thư giãn & chúc ngủ ngon | [chucbanngungon-2.onrender.com](https://chucbanngungon-2.onrender.com/) |
| **Thamie Prep** | Luyện đề & ôn thi tốc độ | [mavisonthi.vercel.app](https://mavisonthi.vercel.app/) |
| **Thamie Portfolio** | Hồ sơ sáng tạo Thamie × Mavis | [mavisportfolio252.vercel.app](https://mavisportfolio252.vercel.app/) |

---

<div align="center">
  <sub>Tài liệu chi tiết xem tại <a href="docs/specification.md">docs/specification.md</a> · Được xây dựng với sự chăm chút cho trải nghiệm học tập mỗi ngày ✨</sub>
</div>
