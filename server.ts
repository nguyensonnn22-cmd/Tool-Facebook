import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

const app = express();
const PORT = 3000;

app.post('/api/ai/rewrite-content', express.json(), async (req, res) => {
  try {
    const { content, count } = req.body as { content?: string; count?: number };
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Thiếu nội dung gốc để viết lại.' });
    }
    const targetCount = Math.min(Math.max(Number(count) || 1, 1), 30);
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Chưa cấu hình GEMINI_API_KEY trên server.' });
    }

    const ai = new GoogleGenAI({ apiKey });
    const promptText = `Bạn là chuyên gia viết nội dung Facebook. Hãy viết lại ${targetCount} phiên bản khác nhau từ nội dung gốc dưới đây để đăng lên ${targetCount} Fanpage khác nhau mà không bị Facebook đánh dấu trùng lặp nội dung (spam).

Yêu cầu BẮT BUỘC:
1. Thay đổi nhẹ câu mở đầu, cách diễn đạt và hashtag cho tự nhiên, hấp dẫn.
2. GIỮ NGUYÊN Y HỆT mã sản phẩm (hoặc dòng cuối cùng chứa mã sản phẩm) ở cuối mỗi bài viết, không được thay đổi hay xóa.
3. Trả về đúng ${targetCount} phiên bản trong mảng JSON.

Nội dung gốc:
"""
${content}
"""`;

    let response: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: promptText,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                variations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['variations'],
            },
          },
        });
        break;
      } catch (err: any) {
        const msg = String(err?.message || '');
        if ((msg.includes('503') || msg.includes('UNAVAILABLE')) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
          // Fallback local variation generator (giữ nguyên dòng cuối chứa mã SP)
          const lines = content.trim().split('\n');
          const lastLine = lines.length > 1 ? lines[lines.length - 1] : '';
          const bodyText = lines.length > 1 ? lines.slice(0, -1).join('\n') : content.trim();
          const openers = [
            '🔥 Hàng mới về cực hot:',
            '✨ Gợi ý hôm nay dành cho bạn:',
            '💥 Đừng bỏ lỡ mẫu đang được săn đón:',
            '👉 Cập nhật ngay phiên bản mới nhất:',
            '🌟 Lựa chọn chất lượng cho bạn:',
          ];
          const localVariations = Array.from({ length: targetCount }, (_, i) => {
            const opener = openers[i % openers.length];
            return lastLine
              ? `${opener}\n${bodyText}\n${lastLine}`
              : `${opener}\n${bodyText}`;
          });
          return res.json({ variations: localVariations });
        }
        throw err;
      }
    }

    const parsed = JSON.parse(response.text || '{}');
    const variations: string[] = Array.isArray(parsed.variations)
      ? parsed.variations
      : [];

    return res.json({ variations });
  } catch (err: any) {
    return res.status(500).json({
      error: err.message || 'Không thể viết lại nội dung bằng AI.',
    });
  }
});

// Proxy endpoint for Facebook Reels video upload (avoids browser CORS on rupload.facebook.com)
app.post(
  '/api/facebook/upload-reel',
  express.raw({ type: '*/*', limit: '500mb' }),
  async (req, res) => {
    try {
      const uploadUrl = req.headers['x-fb-upload-url'] as string;
      const accessToken = req.headers['x-fb-access-token'] as string;
      const fileUrl = req.headers['x-fb-file-url'] as string | undefined;
      const fileSize = req.headers['x-fb-file-size'] as string | undefined;
      const offset = (req.headers['x-fb-offset'] as string | undefined) || '0';

      if (!uploadUrl || !accessToken) {
        return res.status(400).json({ error: { message: 'Missing uploadUrl or accessToken' } });
      }

      const headers: Record<string, string> = {
        Authorization: `OAuth ${accessToken}`,
      };

      let body: any = undefined;
      if (fileUrl) {
        headers['file_url'] = fileUrl;
      } else if (req.body && Buffer.isBuffer(req.body) && req.body.length > 0) {
        headers['offset'] = offset;
        headers['file_size'] = fileSize || String(req.body.length);
        body = req.body;
      } else {
        return res.status(400).json({ error: { message: 'Missing video binary or file_url' } });
      }

      const fbRes = await fetch(uploadUrl, {
        method: 'POST',
        headers,
        body,
      });

      const text = await fbRes.text();
      let data: any;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { error: { message: text } };
      }

      return res.status(fbRes.status).json(data);
    } catch (err: any) {
      return res.status(500).json({
        error: { message: err.message || 'Server proxy error uploading Reel' },
      });
    }
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
