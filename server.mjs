import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const page = await readFile(fileURLToPath(new URL('./chat.html', import.meta.url)));
const port = Number(process.env.PORT || 3000);
let ai;
const server = http.createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'GET' && (route === '/' || route === '/chat')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page);
    return;
  }
  if (req.method !== 'POST' || route !== '/api/chat') {
    res.writeHead(404); res.end(); return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk.toString();
      if (body.length > 50000) {
        res.writeHead(413); res.end(JSON.stringify({ error: 'Mesaj çok uzun.' })); return;
      }
    }
    const { messages } = JSON.parse(body);
    if (!Array.isArray(messages) || !messages.length ||
        messages.some(m => !m || !['user','assistant'].includes(m.role) || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 8000) ||
        messages.at(-1).role !== 'user') {
      res.writeHead(400); res.end(JSON.stringify({ error: 'Mesajlar geçersiz.' })); return;
    }
    const contents = messages.slice(-15).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }]
    }));
    ai ||= new GoogleGenAI({});
    const result = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
      config: { systemInstruction: 'Sen KaşifAI adlı meraklı bir keşif asistanısın. Türkçe sorulara anlaşılır, yaşa uygun ve doğru yanıtlar ver. Emin olmadığın bilgileri belirt.' }
    });
    if (!result.text?.trim()) throw new Error('Empty response');
    res.end(JSON.stringify({ reply: result.text }));
  } catch {
    res.writeHead(503);
    res.end(JSON.stringify({ error: 'Gemini şu anda yanıt veremedi. Daha sonra tekrar dene.' }));
  }
});
server.listen(port, '0.0.0.0', () => console.log('KaşifAI: http://localhost:' + port));
