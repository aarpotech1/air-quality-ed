'use strict';

(() => {
  const STORAGE_KEY = 'kujo.chat.v1';
  const SPEAK_KEY = 'kujo.speak';
  const MAX_STORED = 40;
  const MAX_INPUT_HEIGHT = 160;
  const MAX_ATTACHMENTS = 4;
  const MAX_TEXT_FILE = 20000;
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speechSupported = 'speechSynthesis' in window;

  const state = {
    messages: [],
    docs: [],
    health: null,
    pending: false,
    attachments: [],
    listening: false,
    attachTrayOpen: false,
    speakReplies: localStorage.getItem(SPEAK_KEY) === '1' && speechSupported,
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    sidebar: $('sidebar'),
    scrim: $('scrim'),
    openSidebar: $('openSidebar'),
    closeSidebar: $('closeSidebar'),
    modeCard: $('modeCard'),
    modeTitle: $('modeTitle'),
    modeSub: $('modeSub'),
    sidebarNewChat: $('sidebarNewChat'),
    topbarNewChat: $('topbarNewChat'),
    docCount: $('docCount'),
    librarySearch: $('librarySearch'),
    libraryList: $('libraryList'),
    statusPill: $('statusPill'),
    statusText: $('statusText'),
    chatScroll: $('chatScroll'),
    welcome: $('welcome'),
    messages: $('messages'),
    composer: $('composer'),
    input: $('input'),
    sendBtn: $('sendBtn'),
    modeHint: $('modeHint'),
    sourceModal: $('sourceModal'),
    sourceGroup: $('sourceGroup'),
    sourceTitle: $('sourceTitle'),
    sourceHeading: $('sourceHeading'),
    sourceExcerpt: $('sourceExcerpt'),
    closeSource: $('closeSource'),
    senseOptic: $('senseOptic'),
    senseVoice: $('senseVoice'),
    senseSpeech: $('senseSpeech'),
    senseRunner: $('senseRunner'),
    opticBtn: $('opticBtn'),
    voiceBtn: $('voiceBtn'),
    speakBtn: $('speakBtn'),
    cameraBtn: $('cameraBtn'),
    photoBtn: $('photoBtn'),
    fileBtn: $('fileBtn'),
    cameraInput: $('cameraInput'),
    imageInput: $('imageInput'),
    fileInput: $('fileInput'),
    attachments: $('attachments'),
    attachTray: $('attachTray'),
    composerStatus: $('composerStatus'),
  };

  const coarsePointer = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
  let lastFocused = null;
  let recognition = null;
  let statusTimer = null;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  function codeBlockHtml(language, code) {
    const lang = String(language || '').toLowerCase();
    const canRun = ['js', 'javascript', 'node'].includes(lang);
    const label = lang || 'text';
    return `<div class="code-block" data-lang="${escapeHtml(label)}"><div class="code-head"><span class="code-lang">${escapeHtml(label)}</span><div class="code-actions">${canRun ? '<button type="button" class="code-btn run-code">Run</button>' : ''}<button type="button" class="code-btn copy-code">Copy</button></div></div><pre><code>${escapeHtml(code)}</code></pre><div class="code-output" hidden></div></div>`;
  }

  function renderInline(text, sources) {
    let out = escapeHtml(text);
    const codeSpans = [];
    out = out.replace(/`([^`\n]+)`/g, (match, code) => {
      codeSpans.push(code);
      return `\u0000CODE${codeSpans.length - 1}\u0000`;
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
    out = out.replace(/\[Source (\d+)\]/g, (match, n) => {
      if (Array.isArray(sources) && sources.some((source) => String(source.n) === n)) {
        return `<button type="button" class="inline-cite" data-source="${n}" aria-label="Open source ${n}">${n}</button>`;
      }
      return match;
    });
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    out = out.replace(/\u0000CODE(\d+)\u0000/g, (match, i) => `<code>${codeSpans[Number(i)]}</code>`);
    return out;
  }

  function renderMarkdown(text, sources) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let paragraph = [];
    let list = null;
    let quote = [];
    let code = null;
    let codeLang = '';

    const flushParagraph = () => {
      if (paragraph.length) {
        const body = renderInline(paragraph.join('\n'), sources).replace(/\n/g, '<br>');
        html.push(`<p>${body}</p>`);
        paragraph = [];
      }
    };
    const flushList = () => {
      if (list) {
        const items = list.items.map((item) => `<li>${renderInline(item, sources)}</li>`).join('');
        html.push(`<${list.type}>${items}</${list.type}>`);
        list = null;
      }
    };
    const flushQuote = () => {
      if (quote.length) {
        const body = quote.map((line) => renderInline(line, sources)).join('<br>');
        html.push(`<blockquote>${body}</blockquote>`);
        quote = [];
      }
    };
    const flushAll = () => {
      flushParagraph();
      flushList();
      flushQuote();
    };

    for (const raw of lines) {
      const line = raw.replace(/\s+$/, '');
      const fence = line.match(/^```(.*)$/);
      if (fence) {
        if (code === null) {
          flushAll();
          code = [];
          codeLang = fence[1].trim().split(/\s+/)[0] || '';
        } else {
          html.push(codeBlockHtml(codeLang, code.join('\n')));
          code = null;
          codeLang = '';
        }
        continue;
      }
      if (code !== null) {
        code.push(raw);
        continue;
      }
      if (!line.trim()) {
        flushAll();
        continue;
      }
      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        flushAll();
        const level = heading[1].length <= 2 ? 3 : 4;
        html.push(`<h${level}>${renderInline(heading[2], sources)}</h${level}>`);
        continue;
      }
      const quoteMatch = line.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        flushParagraph();
        flushList();
        quote.push(quoteMatch[1]);
        continue;
      }
      const unordered = line.match(/^\s*[-*]\s+(.+)$/);
      if (unordered) {
        flushParagraph();
        flushQuote();
        if (!list || list.type !== 'ul') {
          flushList();
          list = { type: 'ul', items: [] };
        }
        list.items.push(unordered[1]);
        continue;
      }
      const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (ordered) {
        flushParagraph();
        flushQuote();
        if (!list || list.type !== 'ol') {
          flushList();
          list = { type: 'ol', items: [] };
        }
        list.items.push(ordered[1]);
        continue;
      }
      flushList();
      flushQuote();
      paragraph.push(line);
    }

    if (code !== null) html.push(codeBlockHtml(codeLang, code.join('\n')));
    flushAll();
    return html.join('');
  }

  function normalizeStoredAttachment(attachment) {
    if (!attachment || typeof attachment !== 'object') return null;
    if (attachment.kind === 'image' && typeof attachment.name === 'string') {
      return {
        kind: 'image',
        name: attachment.name,
        mime: typeof attachment.mime === 'string' ? attachment.mime : 'image/jpeg',
        dataUrl: typeof attachment.dataUrl === 'string' && attachment.dataUrl.startsWith('data:image/') ? attachment.dataUrl : null,
        data: typeof attachment.data === 'string' ? attachment.data : '',
      };
    }
    if (attachment.kind === 'text' && typeof attachment.text === 'string') {
      return {
        kind: 'text',
        name: typeof attachment.name === 'string' ? attachment.name : 'file.txt',
        text: attachment.text.slice(0, MAX_TEXT_FILE),
      };
    }
    return null;
  }

  function loadStored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
        .slice(-MAX_STORED)
        .map((message) => ({
          role: message.role,
          content: message.content,
          attachments: Array.isArray(message.attachments) ? message.attachments.map(normalizeStoredAttachment).filter(Boolean) : [],
          sources: Array.isArray(message.sources) ? message.sources : [],
          provider: message.provider || null,
          notice: typeof message.notice === 'string' ? message.notice : null,
          error: Boolean(message.error),
        }));
    } catch {
      return [];
    }
  }

  function storedMessages(keepImages) {
    let imageBudget = 2;
    const reversed = state.messages.slice(-MAX_STORED).slice().reverse();
    const stored = [];
    for (const message of reversed) {
      const attachments = (message.attachments || []).map((attachment) => {
        if (attachment.kind === 'image') {
          const keep = keepImages && imageBudget > 0 && attachment.dataUrl;
          if (keep) imageBudget -= 1;
          return {
            kind: 'image',
            name: attachment.name,
            mime: attachment.mime,
            dataUrl: keep ? attachment.dataUrl : null,
          };
        }
        return { kind: 'text', name: attachment.name, text: attachment.text };
      });
      stored.push({
        role: message.role,
        content: message.content,
        attachments,
        sources: message.sources || [],
        provider: message.provider || null,
        notice: message.notice || null,
        error: Boolean(message.error),
      });
    }
    return stored.reverse();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(storedMessages(true)));
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(storedMessages(false)));
      } catch {
        // Storage can be unavailable in private windows; the conversation still works in memory.
      }
    }
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
    });
  }

  function buildMessage(message, index) {
    const row = document.createElement('div');
    row.className = `message ${message.role}${message.error ? ' error' : ''}`;
    row.dataset.index = String(index);

    if (message.role === 'assistant') {
      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.innerHTML = '<svg aria-hidden="true"><use href="#kujo-mark"></use></svg>';
      row.appendChild(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    meta.textContent = message.role === 'user' ? 'Captain' : 'KUJO';
    bubble.appendChild(meta);

    if (Array.isArray(message.attachments) && message.attachments.length) {
      const attachments = document.createElement('div');
      attachments.className = 'msg-attachments';
      for (const attachment of message.attachments) {
        if (attachment.kind === 'image' && attachment.dataUrl) {
          const img = document.createElement('img');
          img.className = 'msg-image';
          img.src = attachment.dataUrl;
          img.alt = `Attached image: ${attachment.name || 'image'}`;
          img.loading = 'lazy';
          attachments.appendChild(img);
        } else {
          const file = document.createElement('span');
          file.className = 'msg-file';
          file.innerHTML = `<svg aria-hidden="true"><use href="#${attachment.kind === 'image' ? 'icon-image' : 'icon-file'}"></use></svg>`;
          const label = document.createElement('span');
          label.textContent = attachment.name || (attachment.kind === 'image' ? 'image' : 'file');
          file.appendChild(label);
          attachments.appendChild(file);
        }
      }
      bubble.appendChild(attachments);
    }

    const content = document.createElement('div');
    content.className = 'content';
    if (message.role === 'user') {
      content.textContent = message.content;
    } else {
      content.innerHTML = renderMarkdown(message.content, message.sources || []);
    }
    bubble.appendChild(content);

    if (message.notice) {
      const notice = document.createElement('div');
      notice.className = 'notice';
      notice.textContent = message.notice;
      bubble.appendChild(notice);
    }

    if (Array.isArray(message.sources) && message.sources.length) {
      const sources = document.createElement('div');
      sources.className = 'sources';
      for (const source of message.sources) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'source-chip';
        const heading = source.heading ? ` · ${source.heading}` : '';
        chip.title = `${source.title}${heading}`;
        chip.innerHTML = `<span class="num">${escapeHtml(source.n)}</span><span class="label">${escapeHtml(source.title)}</span>`;
        chip.addEventListener('click', () => openSource(source));
        sources.appendChild(chip);
      }
      bubble.appendChild(sources);
    }

    if (message.role === 'assistant' && !message.error) {
      const tools = document.createElement('div');
      tools.className = 'msg-tools';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'tool-btn';
      copyBtn.innerHTML = '<svg aria-hidden="true"><use href="#icon-copy"></use></svg><span>Copy</span>';
      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(message.content);
        const label = copyBtn.querySelector('span');
        if (label) label.textContent = ok ? 'Copied' : 'No copy';
        setTimeout(() => {
          if (label) label.textContent = 'Copy';
        }, 1500);
      });
      tools.appendChild(copyBtn);
      if (message.provider === 'library') {
        const tag = document.createElement('span');
        tag.className = 'notice';
        tag.style.marginTop = '0';
        tag.style.padding = '4px 8px';
        tag.textContent = 'From the files';
        tools.appendChild(tag);
      }
      bubble.appendChild(tools);
    }

    if (message.error) {
      const tools = document.createElement('div');
      tools.className = 'msg-tools';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'tool-btn';
      retry.innerHTML = '<svg aria-hidden="true"><use href="#icon-retry"></use></svg><span>Try again</span>';
      retry.addEventListener('click', retryReply);
      tools.appendChild(retry);
      bubble.appendChild(tools);
    }

    row.appendChild(bubble);
    return row;
  }

  function renderAll() {
    const hasMessages = state.messages.length > 0;
    els.welcome.hidden = hasMessages;
    els.messages.hidden = !hasMessages;
    els.messages.innerHTML = '';
    if (!hasMessages) return;
    state.messages.forEach((message, index) => {
      els.messages.appendChild(buildMessage(message, index));
    });
    scrollToBottom();
  }

  function showTyping() {
    const row = document.createElement('div');
    row.className = 'message assistant typing';
    row.id = 'typingRow';
    row.innerHTML = `
      <div class="avatar"><svg aria-hidden="true"><use href="#kujo-mark"></use></svg></div>
      <div class="bubble">
        <span class="dots" aria-hidden="true"><span></span><span></span><span></span></span>
        <span class="typing-label">KUJO is thinking</span>
      </div>`;
    els.messages.appendChild(row);
    scrollToBottom();
  }

  function removeTyping() {
    const row = $('typingRow');
    if (row) row.remove();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to the older copy path.
    }
    try {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.top = '-1000px';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      const ok = document.execCommand('copy');
      helper.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function setPending(pending) {
    state.pending = pending;
    els.sendBtn.disabled = pending;
    els.messages.setAttribute('aria-busy', pending ? 'true' : 'false');
  }

  function historyPayload() {
    return state.messages
      .filter((message) => !message.error)
      .slice(-16)
      .map((message) => ({
        role: message.role,
        content: message.content,
        attachments: (message.attachments || [])
          .map((attachment) => {
            if (attachment.kind === 'text') {
              return { kind: 'text', name: attachment.name, text: attachment.text };
            }
            const data = attachment.data || (attachment.dataUrl ? attachment.dataUrl.split(',')[1] || '' : '');
            if (!data) return null;
            return { kind: 'image', name: attachment.name, mime: attachment.mime, data };
          })
          .filter(Boolean),
      }));
  }

  function stripForSpeech(text) {
    let out = String(text || '');
    const hadCode = /```/.test(out);
    out = out.replace(/```[\s\S]*?```/g, ' ');
    out = out.replace(/`([^`]+)`/g, '$1');
    out = out.replace(/\[Source \d+\]/g, '');
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1');
    out = out.replace(/[*_>#-]+/g, ' ');
    out = out.replace(/\s+/g, ' ').trim();
    if (!out) return hadCode ? "I've put the code on screen, Captain." : '';
    return out.length > 900 ? out.slice(0, 900).trimEnd() + '…' : out;
  }

  function speakReply(text) {
    if (!speechSupported || !state.speakReplies) return;
    const spoken = stripForSpeech(text);
    if (!spoken) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spoken);
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const preferred = voices.find((voice) => /^en/i.test(voice.lang) && /google|samantha|daniel|alex|ava|allison/i.test(voice.name))
        || voices.find((voice) => /^en/i.test(voice.lang));
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      } else {
        utterance.lang = navigator.language || 'en-US';
      }
      utterance.rate = 1;
      utterance.pitch = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech is a convenience; a browser refusing it never blocks the conversation.
    }
  }

  async function requestReply() {
    if (state.pending) return;
    setPending(true);
    removeTyping();
    showTyping();
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historyPayload() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) {
        throw new Error((data && data.error) || 'The link did not answer.');
      }
      removeTyping();
      state.messages.push({
        role: 'assistant',
        content: data.reply,
        attachments: [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        provider: data.provider || 'library',
        notice: data.notice || null,
      });
      save();
      renderAll();
      speakReply(data.reply);
    } catch (error) {
      removeTyping();
      state.messages.push({
        role: 'assistant',
        content: 'The link broke before KUJO could answer. Check the connection and try again, Captain.',
        error: true,
        attachments: [],
        sources: [],
        provider: null,
      });
      save();
      renderAll();
    } finally {
      setPending(false);
      els.input.focus({ preventScroll: true });
    }
  }

  function retryReply() {
    if (state.pending) return;
    while (state.messages.length && state.messages[state.messages.length - 1].role === 'assistant' && state.messages[state.messages.length - 1].error) {
      state.messages.pop();
    }
    const last = state.messages[state.messages.length - 1];
    if (!last || last.role !== 'user') return;
    save();
    renderAll();
    requestReply();
  }

  function sendMessage(text) {
    const content = String(text || '').trim();
    const attachments = state.attachments.slice();
    if ((!content && !attachments.length) || state.pending) return;
    if (speechSupported) window.speechSynthesis.cancel();
    els.input.value = '';
    autoResize();
    state.attachments = [];
    renderAttachments();
    closeAttachTray();
    hideStatus();
    state.messages.push({ role: 'user', content, attachments, sources: [] });
    save();
    renderAll();
    requestReply();
  }

  function autoResize() {
    const input = els.input;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight || 44, MAX_INPUT_HEIGHT)}px`;
  }

  function openSource(source) {
    lastFocused = document.activeElement;
    els.sourceGroup.textContent = source.group || "The Captain's library";
    els.sourceTitle.textContent = source.title || 'Source';
    els.sourceHeading.textContent = source.heading || '';
    els.sourceHeading.hidden = !source.heading;
    els.sourceExcerpt.textContent = source.excerpt || '';
    els.sourceModal.hidden = false;
    els.closeSource.focus({ preventScroll: true });
  }

  function closeSource() {
    els.sourceModal.hidden = true;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus({ preventScroll: true });
    }
  }

  function openSidebar() {
    els.sidebar.classList.add('open');
    els.scrim.classList.add('open');
    els.openSidebar.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.scrim.classList.remove('open');
    els.openSidebar.setAttribute('aria-expanded', 'false');
  }

  function newChat() {
    if (state.pending) return;
    if (speechSupported) window.speechSynthesis.cancel();
    state.messages = [];
    state.attachments = [];
    save();
    renderAttachments();
    renderAll();
    closeSidebar();
    closeAttachTray();
    hideStatus();
    els.input.value = '';
    autoResize();
    els.chatScroll.scrollTop = 0;
    els.input.focus({ preventScroll: true });
  }

  function updateSenses() {
    const live = state.health && state.health.provider === 'gemini';
    els.senseOptic.textContent = live ? 'Live' : 'Key needed';
    els.senseOptic.closest('.sense').classList.toggle('is-off', !live);
    els.senseVoice.textContent = SpeechRecognitionCtor ? 'Ready' : 'Type only';
    els.senseVoice.closest('.sense').classList.toggle('is-off', !SpeechRecognitionCtor);
    els.senseSpeech.textContent = state.speakReplies && speechSupported ? 'On' : 'Off';
    els.senseSpeech.closest('.sense').classList.toggle('is-off', !state.speakReplies);
    els.senseRunner.textContent = 'JS';
    els.senseRunner.closest('.sense').classList.remove('is-off');
  }

  function applyHealth() {
    const health = state.health;
    if (!health) {
      els.modeCard.className = 'mode-card is-library';
      els.modeTitle.textContent = 'Link unavailable';
      els.modeSub.textContent = 'The library server did not answer.';
      els.statusPill.className = 'status-pill is-library';
      els.statusText.textContent = 'Offline';
      updateSenses();
      return;
    }

    els.docCount.textContent = String(state.docs.length);
    const isLive = health.provider === 'gemini';
    els.modeCard.className = `mode-card ${isLive ? 'is-live' : 'is-library'}`;
    els.statusPill.className = `status-pill ${isLive ? 'is-live' : 'is-library'}`;

    if (isLive) {
      const model = health.model || 'Gemini';
      els.modeTitle.textContent = 'Neural link live';
      els.modeSub.textContent = `${model} · ${state.docs.length} files indexed`;
      els.statusText.textContent = 'AI online';
      els.modeHint.innerHTML = `KUJO is connected and ready to <strong>see, hear, design, build programs, and write and run code</strong> beside you, grounded in your ${state.docs.length} files. Tap the mic to talk and the speaker to hear replies.`;
    } else {
      els.modeTitle.textContent = 'Library mode';
      els.modeSub.textContent = `${state.docs.length} files indexed · key not connected`;
      els.statusText.textContent = 'Library mode';
      els.modeHint.innerHTML = `KUJO is in <strong>library mode</strong> — answers come straight from your files. Connect the Gemini key to unlock full conversation, optic vision, voice, program building, and code. Tap the mic to dictate.`;
    }
    updateSenses();
    renderLibrary();
  }

  function renderLibrary() {
    const query = (els.librarySearch.value || '').trim().toLowerCase();
    const docs = state.docs.filter((doc) => {
      if (!query) return true;
      return `${doc.title} ${doc.group} ${doc.id}`.toLowerCase().includes(query);
    });
    els.libraryList.innerHTML = '';
    if (!docs.length) {
      const empty = document.createElement('div');
      empty.className = 'library-empty';
      empty.textContent = query
        ? `Nothing in the library matches “${query}”.`
        : 'The library is still loading.';
      els.libraryList.appendChild(empty);
      return;
    }
    const groups = new Map();
    for (const doc of docs) {
      if (!groups.has(doc.group)) groups.set(doc.group, []);
      groups.get(doc.group).push(doc);
    }
    for (const [group, groupDocs] of groups) {
      const label = document.createElement('div');
      label.className = 'lib-group';
      label.textContent = `${group} · ${groupDocs.length}`;
      els.libraryList.appendChild(label);
      for (const doc of groupDocs) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'lib-doc';
        item.title = doc.id;
        item.innerHTML = `<span class="lib-doc-title">${escapeHtml(doc.title)}</span><span class="lib-doc-meta">${Number(doc.words || 0).toLocaleString()} words · ${Number(doc.chunks || 0)} passages</span>`;
        item.addEventListener('click', () => {
          els.input.value = `Summarize "${doc.title}" from the library.`;
          autoResize();
          closeSidebar();
          els.input.focus({ preventScroll: true });
        });
        els.libraryList.appendChild(item);
      }
    }
  }

  async function loadHealth() {
    try {
      const response = await fetch('/api/health', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('health');
      const health = await response.json();
      state.health = health;
      state.docs = Array.isArray(health.docs) ? health.docs : [];
      applyHealth();
    } catch {
      state.health = null;
      state.docs = [];
      applyHealth();
      els.libraryList.innerHTML = '<div class="library-empty">The library could not be read right now.</div>';
    }
  }

  function showStatus(message, kind = 'info', autoHide = 0) {
    clearTimeout(statusTimer);
    els.composerStatus.textContent = message;
    els.composerStatus.dataset.kind = kind;
    els.composerStatus.className = `composer-status${kind === 'error' ? ' is-error' : ''}`;
    els.composerStatus.hidden = false;
    if (autoHide > 0) {
      statusTimer = setTimeout(() => {
        if (els.composerStatus.dataset.kind === kind) hideStatus();
      }, autoHide);
    }
  }

  function hideStatus() {
    clearTimeout(statusTimer);
    els.composerStatus.hidden = true;
    els.composerStatus.dataset.kind = '';
  }

  function closeAttachTray() {
    state.attachTrayOpen = false;
    els.attachTray.hidden = true;
    els.opticBtn.classList.remove('is-on');
    els.opticBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleAttachTray() {
    if (state.attachTrayOpen) {
      closeAttachTray();
      return;
    }
    state.attachTrayOpen = true;
    els.attachTray.hidden = false;
    els.opticBtn.classList.add('is-on');
    els.opticBtn.setAttribute('aria-expanded', 'true');
  }

  function renderAttachments() {
    els.attachments.innerHTML = '';
    if (!state.attachments.length) {
      els.attachments.hidden = true;
      return;
    }
    els.attachments.hidden = false;
    state.attachments.forEach((attachment, index) => {
      const chip = document.createElement('div');
      chip.className = 'attachment-chip';
      if (attachment.kind === 'image' && attachment.dataUrl) {
        const img = document.createElement('img');
        img.src = attachment.dataUrl;
        img.alt = '';
        chip.appendChild(img);
      } else {
        const icon = document.createElement('span');
        icon.className = 'att-icon';
        icon.innerHTML = `<svg aria-hidden="true"><use href="#${attachment.kind === 'image' ? 'icon-image' : 'icon-file'}"></use></svg>`;
        chip.appendChild(icon);
      }
      const name = document.createElement('span');
      name.className = 'att-name';
      name.textContent = attachment.name || (attachment.kind === 'image' ? 'image' : 'file');
      chip.appendChild(name);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.setAttribute('aria-label', `Remove ${attachment.name || 'attachment'}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        state.attachments.splice(index, 1);
        renderAttachments();
      });
      chip.appendChild(remove);
      els.attachments.appendChild(chip);
    });
  }

  function prepareImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('That file is not an image.'));
        return;
      }
      if (file.size > 30 * 1024 * 1024) {
        reject(new Error('That image is over 30 MB. Pick a smaller one.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('That image could not be read.'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const rawMime = file.type || 'image/jpeg';
        if (!rawUrl.startsWith('data:image/')) {
          reject(new Error('That image could not be read.'));
          return;
        }
        const img = new Image();
        img.onerror = () => resolve({ dataUrl: rawUrl, mime: rawMime });
        img.onload = () => {
          try {
            const maxSide = 1280;
            const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
            const width = Math.max(1, Math.round((img.width || 1) * scale));
            const height = Math.max(1, Math.round((img.height || 1) * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ dataUrl: rawUrl, mime: rawMime });
              return;
            }
            ctx.fillStyle = '#0a1812';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
            resolve({ dataUrl, mime: 'image/jpeg' });
          } catch {
            resolve({ dataUrl: rawUrl, mime: rawMime });
          }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(fileList, sourceKind) {
    const files = Array.from(fileList || []).slice(0, MAX_ATTACHMENTS);
    closeAttachTray();
    if (!files.length) return;
    for (const file of files) {
      if (state.attachments.length >= MAX_ATTACHMENTS) {
        showStatus(`KUJO can carry ${MAX_ATTACHMENTS} attachments at a time, Captain.`, 'error', 3500);
        break;
      }
      try {
        if (file.type.startsWith('image/')) {
          showStatus('Reading the image…', 'info');
          const prepared = await prepareImage(file);
          const dataUrl = prepared.dataUrl;
          state.attachments.push({
            kind: 'image',
            name: file.name || (sourceKind === 'camera' ? 'camera-photo.jpg' : 'image.jpg'),
            mime: prepared.mime,
            dataUrl,
            data: dataUrl.split(',')[1] || '',
          });
        } else {
          if (file.size > MAX_TEXT_FILE * 2) {
            showStatus('That file is large; KUJO will carry the first 20,000 characters.', 'info', 3500);
          }
          const text = await file.text();
          if (!text.trim()) {
            showStatus(`"${file.name}" is empty.`, 'error', 3000);
            continue;
          }
          state.attachments.push({ kind: 'text', name: file.name || 'file.txt', text: text.slice(0, MAX_TEXT_FILE) });
        }
      } catch (error) {
        showStatus(error.message || 'That file could not be read.', 'error', 3500);
      }
    }
    renderAttachments();
    if (els.composerStatus.dataset.kind === 'info') hideStatus();
    els.input.focus({ preventScroll: true });
  }

  function updateVoiceUi() {
    els.voiceBtn.classList.toggle('listening', state.listening);
    els.voiceBtn.setAttribute('aria-pressed', state.listening ? 'true' : 'false');
    els.voiceBtn.title = state.listening ? 'Stop dictating' : 'Voice — dictate';
  }

  function toggleVoice() {
    if (!SpeechRecognitionCtor) {
      showStatus("Voice input is not available in this browser. You can type, or use the microphone key on your keyboard.", 'error', 5000);
      return;
    }
    if (state.listening && recognition) {
      try { recognition.stop(); } catch { /* already stopped */ }
      return;
    }
    try {
      const rec = new SpeechRecognitionCtor();
      recognition = rec;
      const base = els.input.value.trim();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        state.listening = true;
        updateVoiceUi();
        showStatus('Listening, Captain — speak now.', 'listening');
      };
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        els.input.value = `${base ? base + ' ' : ''}${transcript.trim()}`;
        autoResize();
      };
      rec.onerror = (event) => {
        state.listening = false;
        updateVoiceUi();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          showStatus('Microphone permission was not granted. Allow it in your browser and tap the mic again.', 'error', 5000);
        } else if (event.error === 'no-speech') {
          showStatus('I did not catch any words. Tap the mic and try again.', 'error', 3500);
        } else if (event.error !== 'aborted') {
          showStatus(`The microphone stopped (${event.error}).`, 'error', 3500);
        }
      };
      rec.onend = () => {
        state.listening = false;
        updateVoiceUi();
        if (els.composerStatus.dataset.kind === 'listening') hideStatus();
      };
      rec.start();
    } catch {
      state.listening = false;
      updateVoiceUi();
      showStatus('The microphone could not start. Check the browser permission and try again.', 'error', 4000);
    }
  }

  function updateSpeakUi() {
    const on = state.speakReplies && speechSupported;
    els.speakBtn.classList.toggle('is-on', on);
    els.speakBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    els.speakBtn.title = on ? 'Speech is on — tap to mute' : 'Speech — read replies aloud';
    const icon = els.speakBtn.querySelector('use');
    if (icon) icon.setAttribute('href', on ? '#icon-speaker' : '#icon-speaker-off');
    updateSenses();
  }

  function toggleSpeak() {
    if (!speechSupported) {
      showStatus('Speech output is not available in this browser.', 'error', 3500);
      return;
    }
    state.speakReplies = !state.speakReplies;
    try { localStorage.setItem(SPEAK_KEY, state.speakReplies ? '1' : '0'); } catch { /* optional */ }
    if (!state.speakReplies) {
      try { window.speechSynthesis.cancel(); } catch { /* optional */ }
      showStatus('Speech is off.', 'info', 1800);
    } else {
      showStatus('Speech is on — KUJO will read his replies aloud.', 'info', 2500);
    }
    updateSpeakUi();
  }

  async function runCode(button) {
    const block = button.closest('.code-block');
    if (!block) return;
    const codeEl = block.querySelector('pre code');
    const output = block.querySelector('.code-output');
    if (!codeEl || !output) return;
    const code = codeEl.textContent || '';
    const language = block.dataset.lang || 'javascript';
    button.disabled = true;
    const oldLabel = button.textContent;
    button.textContent = 'Running';
    output.hidden = false;
    output.classList.remove('error');
    output.textContent = 'Running…';
    try {
      const response = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language }),
      });
      const data = await response.json().catch(() => null);
      if (!data) throw new Error('The runner did not answer.');
      if (!data.ok && data.error) {
        output.classList.add('error');
        output.textContent = data.error;
        return;
      }
      const lines = [];
      if (data.stdout) lines.push(data.stdout);
      if (data.stderr) lines.push(data.stderr);
      if (data.timedOut) lines.push('Timed out after 5 seconds.');
      if (typeof data.exitCode === 'number' && data.exitCode !== 0 && !data.stderr) {
        lines.push(`Exited with code ${data.exitCode}.`);
      }
      output.textContent = lines.length ? lines.join('\n') : 'Ran with no output.';
      const failed = Boolean(data.error) || Boolean(data.timedOut) || (typeof data.exitCode === 'number' && data.exitCode !== 0);
      output.classList.toggle('error', failed);
    } catch (error) {
      output.classList.add('error');
      output.textContent = 'The runner could not be reached.';
    } finally {
      button.disabled = false;
      button.textContent = oldLabel || 'Run';
      scrollToBottom();
    }
  }

  function bindEvents() {
    els.composer.addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage(els.input.value);
    });

    els.input.addEventListener('input', autoResize);
    els.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      if (event.shiftKey) return;
      if (coarsePointer && !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      sendMessage(els.input.value);
    });

    document.querySelectorAll('.prompt-card').forEach((card) => {
      card.addEventListener('click', () => sendMessage(card.dataset.prompt || ''));
    });

    els.openSidebar.addEventListener('click', openSidebar);
    els.closeSidebar.addEventListener('click', closeSidebar);
    els.scrim.addEventListener('click', closeSidebar);
    els.sidebarNewChat.addEventListener('click', newChat);
    els.topbarNewChat.addEventListener('click', newChat);
    els.librarySearch.addEventListener('input', renderLibrary);

    els.opticBtn.addEventListener('click', toggleAttachTray);
    els.cameraBtn.addEventListener('click', () => els.cameraInput.click());
    els.photoBtn.addEventListener('click', () => els.imageInput.click());
    els.fileBtn.addEventListener('click', () => els.fileInput.click());

    [els.cameraInput, els.imageInput, els.fileInput].forEach((input) => {
      input.addEventListener('change', () => {
        const sourceKind = input === els.cameraInput ? 'camera' : input === els.imageInput ? 'photo' : 'file';
        handleFiles(input.files, sourceKind).finally(() => { input.value = ''; });
      });
    });

    els.voiceBtn.addEventListener('click', toggleVoice);
    els.speakBtn.addEventListener('click', toggleSpeak);

    els.messages.addEventListener('click', (event) => {
      const copyCode = event.target.closest('.copy-code');
      if (copyCode) {
        const block = copyCode.closest('.code-block');
        const codeEl = block && block.querySelector('pre code');
        if (codeEl) {
          copyText(codeEl.textContent || '').then((ok) => {
            copyCode.textContent = ok ? 'Copied' : 'No copy';
            setTimeout(() => { copyCode.textContent = 'Copy'; }, 1500);
          });
        }
        return;
      }
      const runBtn = event.target.closest('.run-code');
      if (runBtn) {
        runCode(runBtn);
        return;
      }
      const cite = event.target.closest('.inline-cite');
      if (cite) {
        const row = cite.closest('.message');
        const index = Number(row && row.dataset.index);
        const message = state.messages[index];
        const source = message && Array.isArray(message.sources)
          ? message.sources.find((item) => String(item.n) === cite.dataset.source)
          : null;
        if (source) openSource(source);
      }
    });

    els.closeSource.addEventListener('click', closeSource);
    els.sourceModal.addEventListener('click', (event) => {
      if (event.target === els.sourceModal) closeSource();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!els.sourceModal.hidden) {
        closeSource();
        return;
      }
      if (state.attachTrayOpen) {
        closeAttachTray();
        return;
      }
      if (els.sidebar.classList.contains('open')) closeSidebar();
    });

    const desktop = window.matchMedia('(min-width: 901px)');
    const handleDesktop = (event) => {
      if (event.matches) closeSidebar();
    };
    if (typeof desktop.addEventListener === 'function') desktop.addEventListener('change', handleDesktop);
  }

  function init() {
    state.messages = loadStored().filter((message) => !message.error);
    bindEvents();
    renderAll();
    renderAttachments();
    autoResize();
    updateSpeakUi();
    updateSenses();
    loadHealth();
  }

  init();
})();
