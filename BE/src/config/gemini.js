import ApiError from "../utils/apiError.js";

// Hardcoded on request. GEMINI_API_KEY in the environment takes precedence when set.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "AQ.Ab8RN6I3fdS-UTEBMJtIV37Zq9D8zW5H41RoSQrD3taSciAOfA";
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const CHAT_MODEL = "gemini-2.5-flash";
export const EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;
const EMBEDDING_BATCH = 50;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(path, body, { timeoutMs = 60_000, retries = 2, busyWaitMs = 2000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(`${BASE_URL}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (attempt < retries) {
        await wait(1000 * (attempt + 1));
        continue;
      }
      throw new ApiError(502, "Không kết nối được dịch vụ AI. Vui lòng thử lại.");
    }
    if (response.ok) return response.json();
    const busy = response.status === 429 || response.status >= 500;
    if (busy && attempt < retries) {
      await wait(busyWaitMs * (attempt + 1));
      continue;
    }
    const detail = await response.json().catch(() => null);
    console.error("[Gemini]", response.status, detail?.error?.message);
    if (response.status === 429) throw new ApiError(429, "Dịch vụ AI đang quá tải hoặc hết hạn mức. Vui lòng thử lại sau ít phút.");
    if ([400, 401, 403].includes(response.status)) throw new ApiError(502, "Khóa hoặc yêu cầu gửi tới dịch vụ AI không hợp lệ.");
    throw new ApiError(502, "Dịch vụ AI gặp lỗi. Vui lòng thử lại.");
  }
}

// taskType: RETRIEVAL_DOCUMENT for stored chunks, RETRIEVAL_QUERY for questions.
export async function embedTexts(texts, taskType) {
  const vectors = [];
  for (let offset = 0; offset < texts.length; offset += EMBEDDING_BATCH) {
    const result = await call(`models/${EMBEDDING_MODEL}:batchEmbedContents`, {
      requests: texts.slice(offset, offset + EMBEDDING_BATCH).map((text) => ({
        model: `models/${EMBEDDING_MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      })),
    // The free tier caps embedding tokens per minute; a large first sync waits the limit out.
    }, { retries: taskType === "RETRIEVAL_DOCUMENT" ? 3 : 2, busyWaitMs: taskType === "RETRIEVAL_DOCUMENT" ? 20_000 : 2000 });
    vectors.push(...result.embeddings.map((item) => item.values));
  }
  if (vectors.length !== texts.length) throw new ApiError(502, "Dịch vụ AI trả về thiếu dữ liệu.");
  return vectors;
}

export async function generateAnswer(systemInstruction, contents) {
  const result = await call(`models/${CHAT_MODEL}:generateContent`, {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    // No thinking budget: answers only restate retrieved figures, and speed matters here.
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } },
  });
  const candidate = result.candidates?.[0];
  const text = candidate?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) throw new ApiError(502, "Dịch vụ AI không trả lời được câu hỏi này. Vui lòng thử hỏi lại.");
  // A cut-off list must not read as the complete one.
  if (candidate.finishReason === "MAX_TOKENS") return `${text}…\n\n(Câu trả lời quá dài nên bị cắt. Hãy hỏi hẹp hơn, ví dụ theo một chi nhánh hoặc một nhóm sản phẩm.)`;
  return text;
}
