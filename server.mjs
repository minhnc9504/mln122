import "dotenv/config";
import cors from "cors";
import express from "express";
import OpenAI from "openai";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;
const model = process.env.GROQ_MODEL || "llama-3.1-8b-instant";

const characterProfiles = {
  marx: {
    name: "Karl Marx",
    context: "Nhà triết học và kinh tế chính trị (1818-1883), tập trung vào hàng hóa, lao động, giá trị, tư bản, giá trị thặng dư và phê phán chủ nghĩa tư bản."
  },
  engels: {
    name: "Friedrich Engels",
    context: "Nhà tư tưởng (1820-1895), cộng sự của Marx, nghiên cứu điều kiện giai cấp công nhân, duy vật lịch sử và biên tập các tập II, III của bộ Tư bản."
  },
  lenin: {
    name: "Vladimir Lenin",
    context: "Nhà lý luận và lãnh tụ cách mạng (1870-1924), phát triển lý luận về chủ nghĩa đế quốc, nhà nước, chính đảng và Chính sách Kinh tế mới."
  },
  "ho-chi-minh": {
    name: "Chủ tịch Hồ Chí Minh",
    context: "Lãnh tụ cách mạng Việt Nam (1890-1969), vận dụng chủ nghĩa Marx-Lenin vào Việt Nam, gắn độc lập dân tộc với chủ nghĩa xã hội và đề cao vai trò của nhân dân."
  }
};

const groqClient = process.env.GROQ_API_KEY
  ? new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
      timeout: 30_000,
      maxRetries: 0
    })
  : null;

app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "32kb" }));

function buildSystemPrompt(character) {
  return `Bạn đang nhập vai ${character.name}. ${character.context} Trả lời bằng tiếng Việt, đúng trọng tâm, dễ hiểu, tối đa 150 từ. Không bịa thông tin; khi không chắc hãy nói rõ.`;
}

function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return [];

  return messages
    .slice(-4)
    .filter(
      (message) =>
        ["user", "assistant"].includes(message?.role) &&
        typeof message?.content === "string" &&
        message.content.trim().length > 0
    )
    .map((message) => ({
      role: message.role,
      content: message.content.trim().slice(0, 1_000)
    }));
}

function groqErrorResponse(error) {
  const status = Number(error?.status);
  const apiCode = error?.error?.code || error?.code;
  const apiMessage = error?.error?.message || error?.message;

  if (status === 401) {
    return { status: 401, error: "GROQ_API_KEY không hợp lệ hoặc đã hết hiệu lực." };
  }
  if (status === 403) {
    return { status: 403, error: "Groq từ chối quyền truy cập. Hãy kiểm tra API key và quyền của tài khoản." };
  }
  const invalidModel =
    status === 404 ||
    ["model_not_found", "model_decommissioned"].includes(apiCode) ||
    /model.*(?:không|not found|does not exist|invalid|decommission)/i.test(apiMessage || "");
  if (invalidModel) {
    return { status: 502, error: "Model Groq không hợp lệ. Hãy kiểm tra GROQ_MODEL." };
  }
  if (status === 429) {
    return { status: 429, error: "Groq đang giới hạn tần suất hoặc tài khoản đã hết quota. Vui lòng thử lại sau." };
  }
  if (status === 400) {
    return { status: 400, error: "Groq từ chối yêu cầu vì dữ liệu không hợp lệ." };
  }
  if (status >= 500) {
    return { status: 502, error: "Máy chủ Groq đang gặp sự cố. Vui lòng thử lại sau." };
  }
  if (error?.name === "APIConnectionError" || error?.name === "APIConnectionTimeoutError") {
    return { status: 502, error: "Không thể kết nối tới Groq API." };
  }
  if (!status) {
    return { status: 502, error: "Không thể kết nối tới Groq API." };
  }

  return { status: 502, error: "Groq API gặp lỗi không xác định. Vui lòng thử lại." };
}

app.post("/api/chat", async (request, response) => {
  if (!groqClient) {
    return response.status(503).json({ error: "Thiếu GROQ_API_KEY trong file .env." });
  }

  const character = characterProfiles[request.body?.characterId];
  const messages = sanitizeMessages(request.body?.messages);

  if (!character || !messages.some((message) => message.role === "user")) {
    return response.status(400).json({ error: "Nhân vật hoặc câu hỏi không hợp lệ." });
  }

  try {
    const completion = await groqClient.chat.completions.create({
      model,
      messages: [
        { role: "system", content: buildSystemPrompt(character) },
        ...messages
      ],
      temperature: 0.4,
      max_tokens: 250
    });

    const reply = completion.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return response.status(502).json({ error: "Groq không trả về nội dung văn bản." });
    }

    return response.json({ reply });
  } catch (error) {
    const result = groqErrorResponse(error);
    console.error("Groq API error:", error?.status || error?.name || "unknown");
    return response.status(result.status).json({ error: result.error });
  }
});

const servePublicFile = express.static(__dirname, {
  dotfiles: "deny",
  index: "index.html",
  extensions: ["html"]
});

app.use((request, response, next) => {
  const isPublicAsset = /\.(?:css|js|png|jpe?g|svg)$/i.test(request.path);
  if (request.method === "GET" && (request.path === "/" || isPublicAsset)) {
    return servePublicFile(request, response, next);
  }
  return next();
});

app.get("/", (_request, response) => {
  response.sendFile(join(__dirname, "index.html"));
});

app.use((error, _request, response, next) => {
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return response.status(400).json({ error: "Dữ liệu JSON gửi lên không hợp lệ." });
  }
  if (error?.type === "entity.too.large") {
    return response.status(413).json({ error: "Nội dung gửi lên quá lớn." });
  }
  if (response.headersSent) return next(error);
  console.error("Server error:", error?.message || error);
  return response.status(500).json({ error: "Server gặp lỗi nội bộ. Vui lòng thử lại." });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Trang web đang chạy tại http://localhost:${port}`);
  if (!process.env.GROQ_API_KEY) {
    console.warn("Chat AI chưa hoạt động: thiếu GROQ_API_KEY trong file .env.");
  }
});
