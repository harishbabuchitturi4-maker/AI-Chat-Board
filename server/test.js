import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from './app.js';
import {
  validateAudioPayload,
  validateChatPayload,
  validateToolPayload,
} from './services/validationService.js';
import {
  extractTextFromResponse,
  isGeminiConfigured,
  mapGeminiError,
  resolveModel,
  toGeminiContents,
} from './services/geminiService.js';
import { AppError } from './middleware/errorMiddleware.js';
import { isClerkAuthConfigured, requireAuth } from './middleware/authMiddleware.js';

test('validateChatPayload validates and normalizes valid chat input', () => {
  const result = validateChatPayload({
    messages: [
      { role: 'user', content: '  Hi NOVA  ' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'Explain closures' },
    ],
    mode: 'study-assistant',
    temperature: 5,
  });

  assert.equal(result.messages.length, 3);
  assert.equal(result.messages[0].content, 'Hi NOVA');
  assert.equal(result.mode, 'study-assistant');
  assert.equal(result.temperature, 2);
});

test('validateChatPayload rejects empty messages', () => {
  assert.throws(
    () => validateChatPayload({ messages: [] }),
    (err) => err instanceof AppError && err.code === 'EMPTY_MESSAGE'
  );
  assert.throws(
    () => validateChatPayload({ messages: [{ role: 'user', content: '   ' }] }),
    (err) => err instanceof AppError && err.code === 'EMPTY_MESSAGE'
  );
});

test('validateToolPayload validates tool name and builds options header', () => {
  const result = validateToolPayload({
    tool: 'code-explainer',
    input: 'const x = 1;',
    options: { language: 'JavaScript' },
  });

  assert.equal(result.tool, 'code-explainer');
  assert.match(result.prompt, /Programming Language: JavaScript/);
  assert.match(result.prompt, /const x = 1;/);

  assert.throws(
    () => validateToolPayload({ tool: 'chat', input: 'hello' }),
    (err) => err instanceof AppError && err.code === 'INVALID_TOOL'
  );
});

test('mapGeminiError maps API key, quota, unavailable, timeout, and network errors to friendly AppErrors', () => {
  const authErr = mapGeminiError({ status: 401, message: 'API_KEY_INVALID' });
  assert.equal(authErr.statusCode, 401);
  assert.equal(authErr.code, 'INVALID_GEMINI_KEY');

  const rateErr = mapGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(rateErr.statusCode, 429);
  assert.equal(rateErr.code, 'GEMINI_RATE_LIMIT');

  const unavailableErr = mapGeminiError({ status: 503, message: 'service_unavailable' });
  assert.equal(unavailableErr.statusCode, 503);
  assert.equal(unavailableErr.code, 'GEMINI_UNAVAILABLE');

  const timeoutErr = mapGeminiError(Object.assign(new Error('Gemini API request timed out.'), { name: 'TimeoutError' }));
  assert.equal(timeoutErr.statusCode, 504);
  assert.equal(timeoutErr.code, 'GEMINI_TIMEOUT');

  const netErr = mapGeminiError(new Error('fetch failed ECONNREFUSED'));
  assert.equal(netErr.statusCode, 502);
  assert.equal(netErr.code, 'GEMINI_NETWORK_ERROR');
});

test('resolveModel falls back safely for unknown or deprecated models and strips quoted env vars', () => {
  assert.equal(resolveModel('gemini-3.1-flash-lite'), 'gemini-3.1-flash-lite');
  assert.equal(resolveModel('gemini-3-flash-preview'), 'gemini-3-flash-preview');
  assert.equal(resolveModel('gemini-4-hydrogen'), 'gemini-3.1-flash-lite');
  assert.equal(resolveModel('unknown-model'), 'gemini-3.1-flash-lite');
  assert.equal(typeof isGeminiConfigured(), 'boolean');

  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = ' "test-placeholder-value" ';
  assert.equal(isGeminiConfigured(), true);
  process.env.GEMINI_API_KEY = 'your_gemini_api_key_here';
  assert.equal(isGeminiConfigured(), false);
  if (prevKey !== undefined) {
    process.env.GEMINI_API_KEY = prevKey;
  } else {
    delete process.env.GEMINI_API_KEY;
  }
});

test('toGeminiContents drops leading model turns, empty messages, and merges consecutive same-role turns', () => {
  const contents = toGeminiContents([
    { role: 'assistant', content: 'Leading model message' },
    { role: 'user', content: '' },
    { role: 'user', content: 'Hello' },
    { role: 'user', content: 'My budget is 5000' },
    { role: 'assistant', content: 'Hi there!' },
  ]);
  assert.equal(contents.length, 2);
  assert.equal(contents[0].role, 'user');
  assert.equal(contents[0].parts.length, 2);
  assert.equal(contents[0].parts[0].text, 'Hello');
  assert.equal(contents[0].parts[1].text, 'My budget is 5000');
  assert.equal(contents[1].role, 'model');
  assert.equal(contents[1].parts[0].text, 'Hi there!');
});

test('extractTextFromResponse reads candidate parts and skips thought parts', () => {
  const text = extractTextFromResponse({
    candidates: [
      {
        content: {
          parts: [
            { thought: true, text: 'Internal reasoning' },
            { text: 'Hello ' },
            { text: 'world' },
          ],
        },
      },
    ],
  });
  assert.equal(text, 'Hello world');
});

test('validateChatPayload accepts multimodal image and video attachments without text', () => {
  const result = validateChatPayload({
    messages: [
      {
        role: 'user',
        content: '',
        attachments: [
          { name: 'test.png', mimeType: 'image/png', data: 'aGVsbG8=' },
          { name: 'clip.mp4', mimeType: 'video/mp4', data: 'AAAA' },
        ],
      },
    ],
  });
  assert.equal(result.messages[0].attachments.length, 2);
  assert.equal(result.messages[0].attachments[0].mimeType, 'image/png');
  assert.equal(result.messages[0].attachments[1].mimeType, 'video/mp4');
});

test('validateAudioPayload validates audio mime and base64', () => {
  const valid = validateAudioPayload({
    audioBase64: 'aGVsbG8=',
    mimeType: 'audio/webm;codecs=opus',
  });
  assert.equal(valid.mimeType, 'audio/webm');

  assert.throws(
    () => validateAudioPayload({ audioBase64: '', mimeType: 'audio/webm' }),
    (err) => err instanceof AppError && err.code === 'EMPTY_AUDIO'
  );
});

test('requireAuth allows guest requests when REQUIRE_AUTH is false', async () => {
  const prev = process.env.REQUIRE_AUTH;
  process.env.REQUIRE_AUTH = 'false';
  const req = { headers: {} };
  let nextErr = null;
  await requireAuth(req, {}, (err) => {
    nextErr = err || null;
  });
  assert.equal(nextErr, null);
  assert.equal(req.user.uid, 'guest');
  assert.equal(typeof isClerkAuthConfigured(), 'boolean');
  process.env.REQUIRE_AUTH = prev;
});

test('serves /robots.txt, /sitemap.xml, and /api/health', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    const robotsText = await robotsRes.text();
    assert.equal(robotsRes.status, 200);
    assert.match(robotsText, /Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    const sitemapText = await sitemapRes.text();
    assert.equal(sitemapRes.status, 200);
    assert.match(sitemapText, /<urlset/);
    assert.match(sitemapText, /\/tools<\/loc>/);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthJson = await healthRes.json();
    assert.equal(healthRes.status, 200);
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.provider, 'gemini');

    // Verify /api/chat/stream returns 503 JSON when GEMINI_API_KEY is absent and does not abort prematurely
    const prevKey = process.env.GEMINI_API_KEY;
    const prevAuth = process.env.REQUIRE_AUTH;
    delete process.env.GEMINI_API_KEY;
    process.env.REQUIRE_AUTH = 'false';
    try {
      const streamRes = await fetch(`${baseUrl}/api/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Hello' }],
        }),
      });
      const streamJson = await streamRes.json();
      assert.equal(streamRes.status, 503);
      assert.equal(streamJson.code, 'GEMINI_NOT_CONFIGURED');

      const chatRes = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Hello' }],
        }),
      });
      const chatJson = await chatRes.json();
      assert.equal(chatRes.status, 503);
      assert.equal(chatJson.code, 'GEMINI_NOT_CONFIGURED');

      const wrongMethodStream = await fetch(`${baseUrl}/api/chat/stream`, { method: 'GET' });
      const wrongMethodJson = await wrongMethodStream.json();
      assert.equal(wrongMethodStream.status, 405);
      assert.equal(wrongMethodStream.headers.get('allow'), 'POST');
      assert.equal(wrongMethodJson.code, 'METHOD_NOT_ALLOWED');
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
      if (prevAuth !== undefined) {
        process.env.REQUIRE_AUTH = prevAuth;
      } else {
        delete process.env.REQUIRE_AUTH;
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
