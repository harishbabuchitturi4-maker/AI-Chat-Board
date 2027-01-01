import { DEFAULT_MODEL_ID } from '../constants/models';

function sanitizeFilename(title) {
  return (title || 'nova-ai-conversation')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'nova-ai-conversation';
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportConversation(conversation, messages, format = 'markdown') {
  const baseName = sanitizeFilename(conversation?.title);
  const timestamp = new Date().toISOString();

  if (format === 'json') {
    const payload = {
      title: conversation?.title || 'NOVA AI Conversation',
      exportedAt: timestamp,
      model: conversation?.model || DEFAULT_MODEL_ID,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
        createdAt: m.createdAtMs ? new Date(m.createdAtMs).toISOString() : null,
      })),
    };
    triggerDownload(JSON.stringify(payload, null, 2), `${baseName}.json`, 'application/json');
    return;
  }

  if (format === 'txt') {
    const lines = [
      `NOVA AI Conversation: ${conversation?.title || 'Untitled'}`,
      `Exported: ${new Date().toLocaleString()}`,
      '='.repeat(50),
      '',
    ];
    messages.forEach((m) => {
      const speaker = m.role === 'user' ? 'USER' : 'NOVA AI';
      lines.push(`[${speaker}]`);
      lines.push(m.content);
      lines.push('');
      lines.push('-'.repeat(40));
      lines.push('');
    });
    triggerDownload(lines.join('\n'), `${baseName}.txt`, 'text/plain;charset=utf-8');
    return;
  }

  // Default: Markdown
  const mdLines = [
    `# ${conversation?.title || 'NOVA AI Conversation'}`,
    '',
    `> Exported from **NOVA AI** on ${new Date().toLocaleString()}`,
    '',
    '---',
    '',
  ];

  messages.forEach((m) => {
    const speaker = m.role === 'user' ? '### You' : '### NOVA AI';
    mdLines.push(speaker);
    mdLines.push('');
    mdLines.push(m.content);
    mdLines.push('');
    mdLines.push('---');
    mdLines.push('');
  });

  triggerDownload(mdLines.join('\n'), `${baseName}.md`, 'text/markdown;charset=utf-8');
}
