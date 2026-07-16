# Hành Trình Lịch Sử

## Yêu cầu

- Node.js 18 trở lên.
- Groq API key, tạo tại `https://console.groq.com/keys`.

## Cài đặt và chạy

1. Cài dependencies:

```powershell
npm install
```

2. Sao chép `.env.example` thành `.env`:

```powershell
Copy-Item .env.example .env
```

3. Điền cấu hình vào `.env`:

```env
GROQ_API_KEY=your-groq-api-key
GROQ_MODEL=llama-3.1-8b-instant
PORT=3000
```

4. Khởi động server:

```powershell
npm start
```

5. Mở `http://localhost:3000`.

Không mở trực tiếp `index.html` và không dùng Live Server cho tính năng chat, vì endpoint `POST /api/chat` được cung cấp bởi server Express.

## Backend chat

Backend sử dụng OpenAI JavaScript SDK với Groq OpenAI-compatible API:

- Base URL: `https://api.groq.com/openai/v1`
- API: Chat Completions
- Model mặc định: `llama-3.1-8b-instant`
- Tối đa 4 tin nhắn gần nhất, 250 output token và câu trả lời khoảng 150 từ
- Request từ frontend: `{ "characterId": "lenin", "messages": [...] }`
- Response thành công: `{ "reply": "..." }`
- Response lỗi: `{ "error": "..." }`

API key chỉ được lưu trong `.env`. Không đưa key vào `index.html`, `app.js`, `data.js` hoặc commit lên Git.
