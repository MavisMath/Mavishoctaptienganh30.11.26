# MavisStudy — Ứng Dụng Biến Tài Liệu Thành Bài Tập Tương Tác

Ứng dụng web học tập tương tác xây dựng bằng **React (Vite) + Tailwind CSS + Vercel Serverless Functions + Gemini AI** với giao diện pastel ấm áp, tiếng Việt tự nhiên.

## Tính năng chính
- **Đa định dạng đầu vào:** Kéo thả hoặc tải lên ảnh (`PNG`, `JPG`, `WEBP`), file `PDF` (chọn 1–3 trang từ thumbnail), file Word `.docx`, dán văn bản hoặc dán ảnh trực tiếp bằng `Ctrl + V`.
- **Không gian làm bài X-Quang:** Chia đôi màn hình giữa tài liệu gốc (phóng to/thu nhỏ) và bài tập tương tác — tự động bóc tách `{{blank_X}}` thành ô điền từ trực tiếp trên đoạn văn, trắc nghiệm hỗ trợ phím `1–4`, và chấm bài dịch thuật theo sắc thái (0–10).
- **Gợi ý 3 nấc & Chấm điểm tự động:** Gợi ý tiến bộ (Ngữ pháp → Chữ cái đầu + nghĩa → Mở khóa đáp án), giải thích *"Tại sao lại thế?"*, bắn pháo hoa khi đạt ≥ 80%.
- **Vòng lặp ghi nhớ:** Sổ tay lỗi sai (kèm chế độ ôn lại từng câu sai), bôi đen tạo Thẻ ghi nhớ (Flashcards 3D), Tủ tài liệu lưu cục bộ, Biến hóa đề tương tự và Trợ lý Mavis kéo thả.

## Chạy thử trên máy cá nhân (Local)
1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Tạo file `.env.local` ở thư mục gốc (đã được chặn bởi `.gitignore`):
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```
3. Khởi động ứng dụng:
   ```bash
   npm run dev
   ```
   Server chạy tại `http://localhost:5173/` và tự động xử lý endpoint `/api/gemini` bằng biến `GEMINI_API_KEY` trong `.env.local`.

## Deploy lên Vercel
1. Kết nối repository GitHub này với [Vercel](https://vercel.com/).
2. Vào **Project Settings → Environment Variables**, thêm biến:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** *(Gemini API Key của bạn)*
3. Nhấn **Deploy** — người dùng truy cập web là dùng ngay toàn bộ tính năng AI mà không cần nhập API Key.
