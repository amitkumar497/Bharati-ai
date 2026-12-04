import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSystemInstruction,
  createSlidingWindowLimiter,
  exportConversationJson,
  exportConversationMarkdown,
  filterAndSortConversations,
  formatBytes,
  getModelById,
  getVisibleModels,
  trimConversationHistory,
  validateUploadFile,
} from './bharatai-logic';

test('model catalog and visibility filtering respect enabled models', () => {
  const defaultModel = getModelById('unknown-id');
  assert.equal(defaultModel.id, 'bharatai-fast');

  const visible = getVisibleModels(['bharatai-lite']);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'bharatai-lite');

  const fallback = getVisibleModels([]);
  assert.ok(fallback.length >= 2);
});

test('trimConversationHistory keeps most recent turns within character budget', () => {
  const turns = [
    { role: 'user' as const, content: 'a'.repeat(50) },
    { role: 'assistant' as const, content: 'b'.repeat(50) },
    { role: 'user' as const, content: 'c'.repeat(40) },
  ];

  const trimmed = trimConversationHistory(turns, 95);
  assert.equal(trimmed.wasTruncated, true);
  assert.equal(trimmed.turns.length, 2);
  assert.equal(trimmed.turns[0].content, 'b'.repeat(50));
  assert.equal(trimmed.turns[1].content, 'c'.repeat(40));
});

test('buildSystemInstruction includes locale, project instructions, and memories', () => {
  const hiPrompt = buildSystemInstruction({
    locale: 'hi',
    projectName: 'UPSC Notes',
    projectInstructions: 'Focus on concise bullet points.',
    memories: ['Prefer Devanagari script'],
    webSearchActive: true,
  });

  assert.match(hiPrompt, /Hindi \(Devanagari script\)/);
  assert.match(hiPrompt, /UPSC Notes/);
  assert.match(hiPrompt, /Prefer Devanagari script/);
  assert.match(hiPrompt, /Web search grounding is enabled/);

  const hinglishPrompt = buildSystemInstruction({ locale: 'hinglish' });
  assert.match(hinglishPrompt, /Hinglish/);
});

test('validateUploadFile enforces allowed types and 10 MB limit', () => {
  assert.deepEqual(validateUploadFile('notes.pdf', 'application/pdf', 1024), {
    valid: true,
    category: 'pdf',
  });
  assert.deepEqual(validateUploadFile('sheet.xlsx', 'application/octet-stream', 2048), {
    valid: true,
    category: 'xlsx',
  });
  assert.deepEqual(validateUploadFile('photo.webp', 'image/webp', 5000), {
    valid: true,
    category: 'image',
  });

  const emptyRes = validateUploadFile('empty.txt', 'text/plain', 0);
  assert.equal(emptyRes.valid, false);

  const bigRes = validateUploadFile('huge.pdf', 'application/pdf', 11 * 1024 * 1024);
  assert.equal(bigRes.valid, false);

  const exeRes = validateUploadFile('script.exe', 'application/x-msdownload', 100);
  assert.equal(exeRes.valid, false);

  assert.equal(formatBytes(1536), '1.5 KB');
});

test('filterAndSortConversations places pinned first and filters by query/status', () => {
  const items = [
    { id: '1', title: 'React Debug', status: 'active' as const, pinned: false, projectId: '', updatedAtMs: 300 },
    { id: '2', title: 'GST Checklist', status: 'active' as const, pinned: true, projectId: 'p1', updatedAtMs: 100 },
    { id: '3', title: 'Old Archive', status: 'archived' as const, pinned: false, projectId: '', updatedAtMs: 500 },
  ];

  const active = filterAndSortConversations(items, { status: 'active' });
  assert.deepEqual(
    active.map((i) => i.id),
    ['2', '1']
  );

  const searched = filterAndSortConversations(items, { status: 'active', query: 'gst' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, '2');
});

test('export formats include citations and valid JSON', () => {
  const md = exportConversationMarkdown('Test Chat', [
    { role: 'user', content: 'Hello' },
    {
      role: 'assistant',
      content: 'Hi there',
      modelId: 'bharatai-fast',
      citations: [{ title: 'Example', uri: 'https://example.com' }],
    },
  ]);
  assert.match(md, /# Test Chat/);
  assert.match(md, /https:\/\/example\.com/);

  const rawJson = exportConversationJson('c1', 'Test Chat', [{ role: 'user', content: 'Hello' }]);
  const parsed = JSON.parse(rawJson);
  assert.equal(parsed.id, 'c1');
  assert.equal(parsed.messages.length, 1);
});

test('sliding window limiter enforces maxRequests within windowMs', () => {
  const check = createSlidingWindowLimiter(2, 1000);
  assert.equal(check('u1', 100).allowed, true);
  assert.equal(check('u1', 200).allowed, true);
  assert.equal(check('u1', 300).allowed, false);
  assert.equal(check('u1', 1200).allowed, true);
});
