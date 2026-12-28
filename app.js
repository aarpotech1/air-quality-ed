'use strict';

(() => {
  const STORAGE_KEY = 'ed.chat.v1';
  const SPEAK_KEY = 'ed.speak';
  const LANGUAGE_KEY = 'ed.lang';
  const AIR_HISTORY_KEY = 'ed.air-quality.history.v1';
  const WORKSPACE_KEY = 'ed.workspace.v1';
  const MAX_STORED = 40;
  const MAX_INPUT_HEIGHT = 160;
  const MAX_ATTACHMENTS = 4;
  const MAX_TEXT_FILE = 20000;
  const MAX_WORKSPACE_FILES = 40;
  const MAX_WORKSPACE_BYTES = 500000;
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speechSupported = 'speechSynthesis' in window;
  const RUNNABLE_LANGUAGES = ['js', 'javascript', 'node', 'python', 'python3', 'py', 'c', 'cpp', 'c++'];
  const COMPILED_LANGUAGES = ['c', 'cpp', 'c++'];

  const state = {
    messages: [],
    docs: [],
    health: null,
    pending: false,
    attachments: [],
    workspace: [],
    diagnostic: null,
    airQualityReport: null,
    addonContext: '',
    isAddon: false,
    listening: false,
    attachTrayOpen: false,
    voiceAudio: null,
    language: ['en', 'es', 'pt'].includes(localStorage.getItem(LANGUAGE_KEY)) ? localStorage.getItem(LANGUAGE_KEY) : 'en',
    speakReplies: localStorage.getItem(SPEAK_KEY) === '1',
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
    workspaceBtn: $('workspaceBtn'),
    workspaceCount: $('workspaceCount'),
    workspaceModal: $('workspaceModal'),
    closeWorkspace: $('closeWorkspace'),
    workspaceEmpty: $('workspaceEmpty'),
    workspaceFiles: $('workspaceFiles'),
    workspaceActions: $('workspaceActions'),
    downloadZipBtn: $('downloadZipBtn'),
    clearWorkspaceBtn: $('clearWorkspaceBtn'),
    githubToken: $('githubToken'),
    githubRepo: $('githubRepo'),
    pushGithubBtn: $('pushGithubBtn'),
    githubResult: $('githubResult'),
    diagnoseBtn: $('diagnoseBtn'),
    diagnosticModal: $('diagnosticModal'),
    closeDiagnostic: $('closeDiagnostic'),
    diagnosticSummary: $('diagnosticSummary'),
    diagnosticList: $('diagnosticList'),
    rerunDiagnostic: $('rerunDiagnostic'),
    airQualityBtn: $('airQualityBtn'),
    heroAirQualityBtn: $('heroAirQualityBtn'),
    airQualityModal: $('airQualityModal'),
    closeAirQuality: $('closeAirQuality'),
    airQualityForm: $('airQualityForm'),
    airStation: $('airStation'),
    pm25Input: $('pm25Input'),
    pm10Input: $('pm10Input'),
    runAirQuality: $('runAirQuality'),
    airQualityError: $('airQualityError'),
    airQualityResult: $('airQualityResult'),
    airQualityHeadline: $('airQualityHeadline'),
    airQualityIndex: $('airQualityIndex'),
    airQualityPollutants: $('airQualityPollutants'),
    airQualityAdvice: $('airQualityAdvice'),
    airQualityTrend: $('airQualityTrend'),
    askEdBtn: $('askEdBtn'),
    benchBtn: $('benchBtn'),
    benchModal: $('benchModal'),
    closeBench: $('closeBench'),
    benchSummary: $('benchSummary'),
    benchList: $('benchList'),
    runBenchBtn: $('runBenchBtn'),
    payBtn: $('payBtn'),
    paymentModal: $('paymentModal'),
    closePayment: $('closePayment'),
    plans: $('plans'),
    pricingNote: $('pricingNote'),
    paymentResult: $('paymentResult'),
    addonContext: $('addonContext'),
    addonContextText: $('addonContextText'),
    clearAddonContext: $('clearAddonContext'),
    githubPr: $('githubPr'),
    githubImportRepo: $('githubImportRepo'),
    importGithubBtn: $('importGithubBtn'),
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
    const canRun = RUNNABLE_LANGUAGES.includes(lang);
    const label = lang || 'text';
    const runLabel = COMPILED_LANGUAGES.includes(lang) ? 'Build &amp; Run' : 'Run';
    return `<div class="code-block" data-lang="${escapeHtml(label)}"><div class="code-head"><span class="code-lang">${escapeHtml(label)}</span><div class="code-actions">${canRun ? `<button type="button" class="code-btn run-code">${runLabel}</button>` : ''}<button type="button" class="code-btn save-code">Save</button><button type="button" class="code-btn copy-code">Copy</button></div></div><pre><code>${escapeHtml(code)}</code></pre><div class="code-output" hidden></div></div>`;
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
    meta.textContent = message.role === 'user' ? 'You' : 'Ed';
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
        <span class="typing-label">Ed is thinking</span>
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
    if (!out) return hadCode ? "I've put the code on screen." : '';
    return out.length > 900 ? out.slice(0, 900).trimEnd() + '…' : out;
  }

  function stopSpeech() {
    if (state.voiceAudio) {
      try {
        state.voiceAudio.pause();
        if (state.voiceAudio.src && state.voiceAudio.src.startsWith('blob:')) URL.revokeObjectURL(state.voiceAudio.src);
      } catch {
        // Audio cleanup is best-effort.
      }
      state.voiceAudio = null;
    }
    if (speechSupported) {
      try { window.speechSynthesis.cancel(); } catch { /* optional */ }
    }
  }

  function browserSpeak(spoken) {
    if (!speechSupported) return;
    try {
      const utterance = new SpeechSynthesisUtterance(spoken);
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const langCode = state.language === 'es' ? 'es' : state.language === 'pt' ? 'pt' : 'en';
      const preferred = voices.find((voice) => voice.lang.toLowerCase().startsWith(langCode))
        || voices.find((voice) => /^en/i.test(voice.lang));
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      } else {
        utterance.lang = state.language === 'es' ? 'es-ES' : state.language === 'pt' ? 'pt-BR' : (navigator.language || 'en-US');
      }
      utterance.rate = 1;
      utterance.pitch = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Browser speech is only a fallback.
    }
  }

  async function speakReply(text) {
    if (!state.speakReplies) return;
    const spoken = stripForSpeech(text);
    if (!spoken) return;
    stopSpeech();
    try {
      const response = await fetch('/api/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spoken, language: state.language }),
      });
      if (response.ok) {
        const blob = await response.blob();
        if (!state.speakReplies) return;
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        state.voiceAudio = audio;
        audio.addEventListener('ended', () => {
          URL.revokeObjectURL(url);
          if (state.voiceAudio === audio) state.voiceAudio = null;
        }, { once: true });
        try {
          await audio.play();
          return;
        } catch {
          URL.revokeObjectURL(url);
          if (state.voiceAudio === audio) state.voiceAudio = null;
        }
      }
    } catch {
      // Fall back to browser speech below.
    }
    if (state.speakReplies) browserSpeak(spoken);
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
        body: JSON.stringify({ messages: historyPayload(), language: state.language }),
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
      if (state.isAddon) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'kujo:reply', text: data.reply, sources: data.sources || [] }, '*');
          }
        } catch {
          // Parent bridge is optional.
        }
      }
    } catch (error) {
      removeTyping();
      state.messages.push({
        role: 'assistant',
        content: 'The link broke before Ed could answer. Check the connection and try again.',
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
    if (state.addonContext && attachments.length < MAX_ATTACHMENTS) {
      attachments.push({ kind: 'text', name: 'Essence Browser context', text: state.addonContext });
      clearAddonContext();
    }
    if ((!content && !attachments.length) || state.pending) return;
    stopSpeech();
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
    els.sourceGroup.textContent = source.group || "Ed's reference library";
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
    stopSpeech();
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
    const live = state.health && state.health.provider === 'gemini' && !state.health.keyInvalid;
    els.senseOptic.textContent = live ? 'Live' : 'Key needed';
    els.senseOptic.closest('.sense').classList.toggle('is-off', !live);
    els.senseVoice.textContent = SpeechRecognitionCtor ? 'Ready' : 'Type only';
    els.senseVoice.closest('.sense').classList.toggle('is-off', !SpeechRecognitionCtor);
    els.senseSpeech.textContent = state.speakReplies ? 'On' : 'Off';
    els.senseSpeech.closest('.sense').classList.toggle('is-off', !state.speakReplies);
    els.senseRunner.textContent = 'JS·Py·C';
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
    const keyInvalid = Boolean(health.keyInvalid);
    const isLive = health.provider === 'gemini' && !keyInvalid;
    els.modeCard.className = `mode-card ${isLive ? 'is-live' : 'is-library'}`;
    els.statusPill.className = `status-pill ${isLive ? 'is-live' : 'is-library'}`;

    if (keyInvalid) {
      els.modeTitle.textContent = 'Library mode';
      els.modeSub.textContent = 'No model connected · files and runner ready';
      els.statusText.textContent = 'Library mode';
      els.modeHint.innerHTML = `Ed is running from the library — files, workspace, and the JavaScript, Python, C, and C++ runners all work. A model key can be connected later; it is optional.`;
    } else if (isLive) {
      const model = health.model || 'Gemini';
      els.modeTitle.textContent = 'Neural link live';
      els.modeSub.textContent = `${model} · ${state.docs.length} files indexed`;
      els.statusText.textContent = 'AI online';
      els.modeHint.innerHTML = `Ed is connected and ready to <strong>see, hear, design, build programs, and write and run code</strong> beside you, grounded in your ${state.docs.length} files. Tap the mic to talk and the speaker to hear replies.`;
    } else {
      els.modeTitle.textContent = 'Library mode';
      els.modeSub.textContent = `${state.docs.length} files indexed · key not connected`;
      els.statusText.textContent = 'Library mode';
      els.modeHint.innerHTML = `Ed is in <strong>library mode</strong> — answers come straight from your files. Connect the Gemini key to unlock full conversation, optic vision, voice, program building, and code. Tap the mic to dictate.`;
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

  function loadWorkspace() {
    try {
      const raw = localStorage.getItem(WORKSPACE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((file) => file && typeof file.name === 'string' && typeof file.content === 'string')
        .slice(0, MAX_WORKSPACE_FILES)
        .map((file) => ({
          name: file.name.slice(0, 120),
          content: file.content.slice(0, MAX_WORKSPACE_BYTES),
          language: typeof file.language === 'string' ? file.language : 'text',
        }));
    } catch {
      return [];
    }
  }

  function saveWorkspace() {
    try {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state.workspace));
    } catch {
      showStatus('Workspace could not be saved in this browser; it is still in memory.', 'error', 3500);
    }
  }

  function workspaceByteSize(content) {
    return new Blob([String(content || '')]).size;
  }

  function suggestFilename(language, existingNames) {
    const lang = String(language || '').toLowerCase().replace(/[^a-z0-9+#]/g, '');
    const map = {
      js: ['app.js', 'js'],
      javascript: ['app.js', 'js'],
      node: ['app.js', 'js'],
      jsx: ['App.jsx', 'jsx'],
      ts: ['main.ts', 'ts'],
      typescript: ['main.ts', 'ts'],
      tsx: ['App.tsx', 'tsx'],
      py: ['main.py', 'py'],
      python: ['main.py', 'py'],
      html: ['index.html', 'html'],
      css: ['styles.css', 'css'],
      json: ['data.json', 'json'],
      md: ['NOTES.md', 'md'],
      markdown: ['NOTES.md', 'md'],
      c: ['main.c', 'c'],
      cpp: ['main.cpp', 'cpp'],
      'c++': ['main.cpp', 'cpp'],
      sh: ['run.sh', 'sh'],
      bash: ['run.sh', 'sh'],
      sql: ['query.sql', 'sql'],
      java: ['Main.java', 'java'],
      text: ['notes.txt', 'txt'],
    };
    const [baseName, ext] = map[lang] || [`main.${lang || 'txt'}`, lang || 'txt'];
    const dot = baseName.lastIndexOf('.');
    const stem = dot > 0 ? baseName.slice(0, dot) : baseName;
    const extension = dot > 0 ? baseName.slice(dot) : '';
    let candidate = baseName;
    let counter = 2;
    while (existingNames.has(candidate)) {
      candidate = `${stem}-${counter}${extension}`;
      counter += 1;
    }
    return candidate;
  }

  function normalizeFileName(raw) {
    const parts = String(raw || '')
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.?\//, '')
      .split('/')
      .filter((part) => part && part !== '.' && part !== '..')
      .map((part) => part.replace(/[^A-Za-z0-9._ -]/g, '-').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const name = parts.join('/');
    return name && name.length <= 120 ? name : null;
  }

  function handleSaveCodeBlock(button) {
    const block = button.closest('.code-block');
    const codeEl = block && block.querySelector('pre code');
    if (!codeEl) return;
    const code = codeEl.textContent || '';
    const language = block.dataset.lang || 'text';
    const existingNames = new Set(state.workspace.map((file) => file.name));
    const suggested = suggestFilename(language, existingNames);
    const raw = window.prompt('Save this code as which file? (A folder is fine, like src/app.js)', suggested);
    if (raw === null) return;
    const name = normalizeFileName(raw);
    if (!name) {
      showStatus('Use a file name like app.js or src/app.js.', 'error', 3000);
      return;
    }
    const existing = state.workspace.find((file) => file.name === name);
    const nextSize = state.workspace.reduce((total, file) => total + (file.name === name ? 0 : workspaceByteSize(file.content)), 0) + workspaceByteSize(code);
    if (nextSize > MAX_WORKSPACE_BYTES) {
      showStatus('Workspace is full. Remove a file or clear the workspace first.', 'error', 3500);
      return;
    }
    if (!existing && state.workspace.length >= MAX_WORKSPACE_FILES) {
      showStatus(`Workspace holds ${MAX_WORKSPACE_FILES} files at a time.`, 'error', 3500);
      return;
    }
    if (existing) {
      existing.content = code;
      existing.language = language;
    } else {
      state.workspace.push({ name, content: code, language });
    }
    saveWorkspace();
    renderWorkspace();
    showStatus(`${existing ? 'Updated' : 'Saved'} ${name} in Workspace.`, 'info', 2800);
  }

  function renderWorkspace() {
    els.workspaceCount.textContent = String(state.workspace.length);
    els.workspaceFiles.innerHTML = '';
    const hasFiles = state.workspace.length > 0;
    els.workspaceEmpty.hidden = hasFiles;
    els.workspaceActions.hidden = !hasFiles;
    for (const file of state.workspace) {
      const row = document.createElement('div');
      row.className = 'ws-file';
      const icon = document.createElement('span');
      icon.className = 'ws-file-icon';
      icon.innerHTML = '<svg aria-hidden="true"><use href="#icon-file"></use></svg>';
      row.appendChild(icon);
      const info = document.createElement('div');
      info.className = 'ws-file-info';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'ws-file-name';
      name.textContent = file.name;
      name.title = `View ${file.name}`;
      name.addEventListener('click', () => viewWorkspaceFile(file));
      info.appendChild(name);
      const meta = document.createElement('span');
      meta.className = 'ws-file-meta';
      const lines = file.content.split('\n').length;
      meta.textContent = `${file.language || 'text'} · ${lines} lines · ${workspaceByteSize(file.content).toLocaleString()} bytes`;
      info.appendChild(meta);
      row.appendChild(info);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ws-file-remove';
      remove.setAttribute('aria-label', `Remove ${file.name} from workspace`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        state.workspace = state.workspace.filter((item) => item.name !== file.name);
        saveWorkspace();
        renderWorkspace();
      });
      row.appendChild(remove);
      els.workspaceFiles.appendChild(row);
    }
  }

  function openWorkspace() {
    closeSidebar();
    renderWorkspace();
    els.workspaceModal.hidden = false;
    els.closeWorkspace.focus({ preventScroll: true });
  }

  function closeWorkspaceModal() {
    els.workspaceModal.hidden = true;
  }

  function viewWorkspaceFile(file) {
    closeWorkspaceModal();
    openSource({
      group: 'Workspace',
      title: file.name,
      heading: `${file.language || 'text'} · ${file.content.split('\n').length} lines`,
      excerpt: file.content.slice(0, 8000),
    });
  }

  function buildWorkspaceReadme() {
    const names = state.workspace.map((file) => `- \`${file.name}\``).join('\n');
    return [
      '# Ed Workspace',
      '',
      'Assembled with Ed — the merged artificial intelligence of AARPOTECH,',
      'built from Ricky and Bench Press 2027, Sonny 2.7, and Minty Moe.',
      '',
      '## Files',
      names,
      '',
      '## Credit',
      '',
      'Minty Moe, by Richard Dale Medcoff Jr., AARPOTECH.',
      '',
    ].join('\n');
  }

  function makeZip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((now.getFullYear() - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);
    const parts = [];
    const central = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = encoder.encode(file.content);
      const crc = crc32(dataBytes);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, dataBytes);

      const dir = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(dir.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      dir.set(nameBytes, 46);
      central.push(dir);

      offset += local.length + dataBytes.length;
    }

    let centralSize = 0;
    for (const dir of central) centralSize += dir.length;
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function downloadWorkspaceZip() {
    if (!state.workspace.length) return;
    const files = state.workspace.map((file) => ({ name: file.name, content: file.content }));
    if (!files.some((file) => file.name.toLowerCase() === 'readme.md')) {
      files.unshift({ name: 'Ed-README.md', content: buildWorkspaceReadme() });
    }
    const blob = makeZip(files);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'ed-workspace.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    showStatus(`Downloaded ed-workspace.zip (${files.length} file${files.length === 1 ? '' : 's'}).`, 'info', 3000);
  }

  function clearWorkspace() {
    if (!state.workspace.length) return;
    if (!window.confirm('Clear every file in the Workspace? This cannot be undone.')) return;
    state.workspace = [];
    saveWorkspace();
    renderWorkspace();
    showStatus('Workspace cleared.', 'info', 2200);
  }

  function setGithubResult(message, isError, link) {
    els.githubResult.innerHTML = '';
    els.githubResult.classList.toggle('is-error', Boolean(isError));
    els.githubResult.appendChild(document.createTextNode(message));
    if (link) {
      els.githubResult.appendChild(document.createTextNode(' '));
      const anchor = document.createElement('a');
      anchor.href = link;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = link.replace(/^https?:\/\//, '');
      els.githubResult.appendChild(anchor);
    }
    els.githubResult.hidden = false;
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  async function pushToGithub() {
    const token = els.githubToken.value.trim();
    if (!token) {
      setGithubResult('Add a GitHub token first.', true);
      return;
    }
    if (!state.workspace.length) {
      setGithubResult('Add at least one file to the Workspace first.', true);
      return;
    }
    const repoName = (els.githubRepo.value.trim() || 'ed-build').replace(/\s+/g, '-');
    if (!/^[A-Za-z0-9._-]+$/.test(repoName)) {
      setGithubResult('Use letters, numbers, dots, dashes, or underscores for the repository name.', true);
      return;
    }
    const files = state.workspace.map((file) => ({ name: file.name, content: file.content }));
    if (!files.some((file) => file.name.toLowerCase() === 'readme.md')) {
      files.unshift({ name: 'README.md', content: buildWorkspaceReadme() });
    }
    els.pushGithubBtn.disabled = true;
    setGithubResult('Talking to GitHub…', false);
    try {
      const gh = async (apiPath, options = {}) => {
        const response = await fetch(`https://api.github.com${apiPath}`, {
          ...options,
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
          },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(data.message || `GitHub returned ${response.status}`);
          error.status = response.status;
          throw error;
        }
        return data;
      };

      const user = await gh('/user');
      const owner = user.login;
      let repo = null;
      let isNew = false;
      try {
        repo = await gh(`/repos/${owner}/${repoName}`);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      if (!repo) {
        repo = await gh('/user/repos', {
          method: 'POST',
          body: JSON.stringify({
            name: repoName,
            private: true,
            auto_init: false,
            description: 'Built with Ed — the AARPOTECH merged artificial intelligence.',
          }),
        });
        isNew = true;
      }

      let pushed = 0;
      let baseBranch = repo.default_branch || 'master';
      let commitBranch = baseBranch;
      let prBranch = null;
      if (!isNew && els.githubPr.checked) {
        const ref = await gh(`/repos/${owner}/${repoName}/git/ref/heads/${encodeURIComponent(baseBranch)}`);
        prBranch = `ed/workspace-${Date.now()}`;
        await gh(`/repos/${owner}/${repoName}/git/refs`, {
          method: 'POST',
          body: JSON.stringify({ ref: `refs/heads/${prBranch}`, sha: ref.object.sha }),
        });
        commitBranch = prBranch;
      }
      for (const file of files) {
        setGithubResult(`Pushing ${pushed + 1} of ${files.length}: ${file.name}…`, false);
        const encodedPath = file.name.split('/').map(encodeURIComponent).join('/');
        let sha = null;
        if (!isNew) {
          try {
            const current = await gh(`/repos/${owner}/${repoName}/contents/${encodedPath}?ref=${encodeURIComponent(commitBranch)}`);
            sha = current.sha;
          } catch (error) {
            if (error.status !== 404) throw error;
          }
        }
        const body = {
          message: `Add ${file.name} — Ed Workspace`,
          content: utf8ToBase64(file.content),
        };
        if (sha) body.sha = sha;
        if (!isNew) body.branch = commitBranch;
        await gh(`/repos/${owner}/${repoName}/contents/${encodedPath}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        pushed += 1;
      }

      if (prBranch && !isNew) {
        const pr = await gh(`/repos/${owner}/${repoName}/pulls`, {
          method: 'POST',
          body: JSON.stringify({
            title: 'Ed Workspace update',
            head: prBranch,
            base: baseBranch,
            body: 'This update was assembled in Ed Workspace and pushed after review.\n\nMinty Moe, by Richard Dale Medcoff Jr., AARPOTECH.',
          }),
        });
        setGithubResult(`Opened pull request #${pr.number} in`, false, pr.html_url || `https://github.com/${owner}/${repoName}/pulls`);
      } else {
        const url = repo.html_url || `https://github.com/${owner}/${repoName}`;
        setGithubResult(`Pushed ${pushed} file${pushed === 1 ? '' : 's'} to`, false, url);
      }
      els.githubToken.value = '';
    } catch (error) {
      let message = error.message || 'GitHub did not answer.';
      if (error.status === 401) message = 'GitHub did not accept that token. Check it and try again.';
      if (error.status === 403) message = 'That token is missing permission. It needs Administration: write and Contents: write.';
      setGithubResult(`Push failed: ${message}`, true);
    } finally {
      els.pushGithubBtn.disabled = false;
    }
  }

  async function importGithubRepo() {
    const token = els.githubToken.value.trim();
    const spec = els.githubImportRepo.value.trim();
    if (!token) {
      setGithubResult('Add a GitHub token above first.', true);
      return;
    }
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(spec)) {
      setGithubResult('Use owner/repo, like aarpotech1/bench-press-2027.', true);
      return;
    }
    els.importGithubBtn.disabled = true;
    setGithubResult(`Reading ${spec} from GitHub…`, false);
    try {
      const gh = async (apiPath) => {
        const response = await fetch(`https://api.github.com${apiPath}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
          },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(data.message || `GitHub returned ${response.status}`);
          error.status = response.status;
          throw error;
        }
        return data;
      };
      const repo = await gh(`/repos/${spec}`);
      const tree = await gh(`/repos/${spec}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`);
      const textExt = /\.(txt|md|markdown|json|js|mjs|cjs|ts|tsx|jsx|py|css|html|htm|csv|sh|yml|yaml|xml|sql|java|c|h|cpp|hpp|rs|tool|toml|ini)$/i;
      const blobs = (tree.tree || [])
        .filter((item) => item.type === 'blob' && item.size <= 60000 && textExt.test(item.path))
        .slice(0, 12);
      let imported = 0;
      let skipped = 0;
      for (const blob of blobs) {
        if (state.workspace.length >= MAX_WORKSPACE_FILES) {
          skipped += 1;
          continue;
        }
        const data = await gh(`/repos/${spec}/git/blobs/${blob.sha}`);
        let text = '';
        if (data.encoding === 'base64') {
          const binary = atob(String(data.content || '').replace(/\s+/g, ''));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
          text = new TextDecoder().decode(bytes);
        } else {
          text = String(data.content || '');
        }
        text = text.slice(0, 24000);
        if (!text.trim()) {
          skipped += 1;
          continue;
        }
        const name = normalizeFileName(blob.path) || blob.path.slice(0, 120);
        const existing = state.workspace.find((file) => file.name === name);
        if (existing) {
          existing.content = text;
          existing.language = (name.split('.').pop() || 'text').toLowerCase();
        } else {
          state.workspace.push({ name, content: text, language: (name.split('.').pop() || 'text').toLowerCase() });
        }
        imported += 1;
      }
      saveWorkspace();
      renderWorkspace();
      setGithubResult(`Imported ${imported} file${imported === 1 ? '' : 's'} from ${spec}${skipped ? ` · ${skipped} skipped` : ''}.`, false);
    } catch (error) {
      let message = error.message || 'GitHub did not answer.';
      if (error.status === 401) message = 'GitHub did not accept that token.';
      if (error.status === 404) message = 'Repository not found, or the token cannot read it.';
      if (error.status === 403) message = 'That token cannot read this repository (needs Contents: read).';
      setGithubResult(`Import failed: ${message}`, true);
    } finally {
      els.importGithubBtn.disabled = false;
    }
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
        showStatus(`Ed can carry ${MAX_ATTACHMENTS} attachments at a time.`, 'error', 3500);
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
            showStatus('That file is large; Ed will carry the first 20,000 characters.', 'info', 3500);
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
        showStatus('Listening — speak now.', 'listening');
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
    const on = state.speakReplies;
    els.speakBtn.classList.toggle('is-on', on);
    els.speakBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    els.speakBtn.title = on ? "Ed's open-source voice is on — tap to mute" : "Speech — hear Ed's open-source voice";
    const icon = els.speakBtn.querySelector('use');
    if (icon) icon.setAttribute('href', on ? '#icon-speaker' : '#icon-speaker-off');
    updateSenses();
  }

  function toggleSpeak() {
    state.speakReplies = !state.speakReplies;
    try { localStorage.setItem(SPEAK_KEY, state.speakReplies ? '1' : '0'); } catch { /* optional */ }
    if (!state.speakReplies) {
      stopSpeech();
      showStatus('Speech is off.', 'info', 1800);
    } else {
      showStatus("Speech is on — Ed will speak with his own open-source voice.", 'info', 2800);
    }
    updateSpeakUi();
  }

  function setLanguage(language) {
    const code = ['en', 'es', 'pt'].includes(language) ? language : 'en';
    state.language = code;
    try { localStorage.setItem(LANGUAGE_KEY, code); } catch { /* optional */ }
    updateLanguageUi();
    const labels = { en: 'English', es: 'Español', pt: 'Português' };
    showStatus(`Language set to ${labels[code]}.`, 'info', 2000);
  }

  function updateLanguageUi() {
    document.querySelectorAll('.lang-btn').forEach((button) => {
      const on = button.dataset.lang === state.language;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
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
      if (data.stage === 'compile' && data.exitCode !== 0) lines.push('Build failed:');
      if (data.stdout) lines.push(data.stdout);
      if (data.stderr) lines.push(data.stderr);
      if (data.timedOut) lines.push('Timed out — the program ran too long.');
      if (typeof data.exitCode === 'number' && data.exitCode !== 0 && !data.stderr && data.stage !== 'compile') {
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

  async function collectDiagnostic() {
    const checks = [];
    const add = (name, ok, detail, level) => {
      checks.push({ name, ok: Boolean(ok), detail: detail || '', level: level || (ok ? 'ok' : 'error') });
    };

    let canvasOk = false;
    try {
      canvasOk = Boolean(window.FileReader && document.createElement('canvas').getContext);
    } catch {
      canvasOk = false;
    }
    add('Optic (browser)', canvasOk, canvasOk ? 'Camera, photo, and image attachments are ready' : 'Image reading is unavailable in this browser');

    add('Voice input', Boolean(SpeechRecognitionCtor), SpeechRecognitionCtor ? 'Browser dictation is ready' : 'Use the keyboard dictation key', SpeechRecognitionCtor ? 'ok' : 'warn');
    add('Speech output', true, state.speakReplies ? "Ed's open-source voice is on" : "Ed's open-source voice is ready (currently off)", 'ok');

    let storageOk = false;
    try {
      localStorage.setItem('ed.diag', '1');
      storageOk = localStorage.getItem('ed.diag') === '1';
      localStorage.removeItem('ed.diag');
    } catch {
      storageOk = false;
    }
    add('Browser storage', storageOk, storageOk ? `Chat and workspace persistence ready · ${state.workspace.length} workspace file${state.workspace.length === 1 ? '' : 's'}` : 'Storage unavailable; the chat stays in memory', storageOk ? 'ok' : 'warn');

    try {
      const response = await fetch('/api/diagnose', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (Array.isArray(data.checks)) {
        for (const check of data.checks) {
          add(String(check.name || 'Check'), Boolean(check.ok), String(check.detail || ''), check.level === 'warn' ? 'warn' : check.ok ? 'ok' : 'error');
        }
      } else {
        add('Server diagnostic', false, 'The server returned no diagnostic report');
      }
    } catch {
      add('Server diagnostic', false, 'The server diagnostic did not answer');
    }

    return { ok: checks.every((check) => check.ok || check.level === 'warn'), checks };
  }

  function renderDiagnostic() {
    const report = state.diagnostic;
    els.diagnosticList.innerHTML = '';
    if (!report) {
      els.diagnosticSummary.textContent = 'No diagnostic has run yet.';
      return;
    }
    const checks = Array.isArray(report.checks) ? report.checks : [];
    const errors = checks.filter((check) => !check.ok && check.level !== 'warn').length;
    const warnings = checks.filter((check) => !check.ok && check.level === 'warn').length;
    if (errors) {
      els.diagnosticSummary.textContent = `${errors} issue${errors === 1 ? '' : 's'} found${warnings ? ` · ${warnings} note${warnings === 1 ? '' : 's'}` : ''}`;
    } else if (warnings) {
      els.diagnosticSummary.textContent = `Core systems are up · ${warnings} note${warnings === 1 ? '' : 's'}`;
    } else {
      els.diagnosticSummary.textContent = 'All systems go';
    }
    for (const check of checks) {
      const row = document.createElement('div');
      row.className = `diag-row ${check.ok ? 'ok' : check.level === 'warn' ? 'warn' : 'error'}`;
      const dot = document.createElement('span');
      dot.className = 'diag-dot';
      dot.setAttribute('aria-hidden', 'true');
      row.appendChild(dot);
      const info = document.createElement('div');
      info.className = 'diag-info';
      const name = document.createElement('span');
      name.className = 'diag-name';
      name.textContent = `${check.ok ? 'OK' : check.level === 'warn' ? 'NOTE' : 'ISSUE'} · ${check.name}`;
      info.appendChild(name);
      if (check.detail) {
        const detail = document.createElement('span');
        detail.className = 'diag-detail';
        detail.textContent = check.detail;
        info.appendChild(detail);
      }
      row.appendChild(info);
      els.diagnosticList.appendChild(row);
    }
  }

  async function runDiagnostic(options = {}) {
    const { silent = false, boot = false } = options;
    if (!silent) {
      closeSidebar();
      els.diagnosticModal.hidden = false;
      els.diagnosticSummary.textContent = "Checking Ed's systems…";
      els.diagnosticList.innerHTML = '<div class="diag-loading">Running checks…</div>';
      els.closeDiagnostic.focus({ preventScroll: true });
    }
    const report = await collectDiagnostic();
    state.diagnostic = report;
    const geminiCheck = report.checks.find((check) => check.name === 'Gemini link');
    if (geminiCheck && state.health && state.health.provider === 'gemini') {
      const invalid = !geminiCheck.ok && geminiCheck.level !== 'warn';
      if (Boolean(state.health.keyInvalid) !== invalid) {
        state.health.keyInvalid = invalid;
        applyHealth();
      }
    }
    if (!silent) {
      renderDiagnostic();
    } else if (boot) {
      const issue = report.checks.find((check) => !check.ok && check.level !== 'warn');
      if (issue) {
        showStatus(`Boot diagnostic: ${issue.name} — ${issue.detail}`, 'error', 6500);
      }
    }
    return report;
  }

  function openDiagnostic() {
    runDiagnostic();
  }

  function closeDiagnosticModal() {
    els.diagnosticModal.hidden = true;
  }

  function openAirQuality() {
    closeSidebar();
    lastFocused = document.activeElement;
    els.airQualityError.hidden = true;
    els.airQualityError.textContent = '';
    els.airQualityModal.hidden = false;
    els.closeAirQuality.focus({ preventScroll: true });
  }

  function closeAirQualityModal() {
    els.airQualityModal.hidden = true;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus({ preventScroll: true });
    }
  }

  function readAirHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(AIR_HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.stationKey === 'string' && Number.isFinite(Number(item.aqi)) && Number.isFinite(Number(item.at))) : [];
    } catch {
      return [];
    }
  }

  function showAirQualityReport(report) {
    const history = readAirHistory();
    const stationKey = String(report.station || 'My sensor').trim().toLowerCase();
    const stationHistory = history.filter((item) => item.stationKey === stationKey).slice(-3);
    let trend = 'This is the first saved check for this station on this device.';
    if (stationHistory.length) {
      const recentAverage = stationHistory.reduce((sum, item) => sum + Number(item.aqi), 0) / stationHistory.length;
      const difference = Math.round(Number(report.aqi) - recentAverage);
      const when = new Date(Number(stationHistory[stationHistory.length - 1].at)).toLocaleString();
      if (difference <= -5) trend = `Improving by about ${Math.abs(difference)} AQI points versus the last ${stationHistory.length} check${stationHistory.length === 1 ? '' : 's'} (through ${when}).`;
      else if (difference >= 5) trend = `Worsening by about ${difference} AQI points versus the last ${stationHistory.length} check${stationHistory.length === 1 ? '' : 's'} (through ${when}).`;
      else trend = `About the same as the recent average (${Math.round(recentAverage)} AQI across ${stationHistory.length} check${stationHistory.length === 1 ? '' : 's'}).`;
    }

    const now = Date.now();
    const updated = history.concat({ stationKey, station: report.station, pm25: report.pm25, pm10: report.pm10, aqi: report.aqi, at: now }).slice(-80);
    try {
      localStorage.setItem(AIR_HISTORY_KEY, JSON.stringify(updated));
    } catch {
      trend += ' This browser could not save the trend history.';
    }

    state.airQualityReport = { ...report, trend };
    els.airQualityHeadline.textContent = report.category;
    els.airQualityHeadline.className = `aq-category aq-${report.level}`;
    els.airQualityIndex.textContent = String(report.aqi);
    els.airQualityAdvice.textContent = report.advice;
    els.airQualityTrend.textContent = `${report.station}: ${trend}`;
    els.airQualityPollutants.innerHTML = '';

    for (const [label, reading] of [['PM2.5', report.pollutants.pm25], ['PM10', report.pollutants.pm10]]) {
      const card = document.createElement('div');
      card.className = 'aq-pollutant';
      const name = document.createElement('span');
      name.className = 'aq-pollutant-name';
      name.textContent = label;
      const value = document.createElement('strong');
      value.textContent = `${label === 'PM2.5' ? Number(reading.value).toFixed(1) : Math.round(Number(reading.value))} µg/m³`;
      const subIndex = document.createElement('span');
      subIndex.className = 'aq-subindex';
      subIndex.textContent = `Sub-index ${reading.aqi}`;
      card.append(name, value, subIndex);
      els.airQualityPollutants.appendChild(card);
    }

    els.airQualityError.hidden = true;
    els.airQualityResult.hidden = false;
  }

  async function runAirQualityCheck(event) {
    event.preventDefault();
    els.airQualityError.hidden = true;
    els.runAirQuality.disabled = true;
    els.runAirQuality.textContent = 'Checking…';
    try {
      const response = await fetch('/api/air-quality-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          station: els.airStation.value.trim() || 'My sensor',
          pm25: Number(els.pm25Input.value),
          pm10: Number(els.pm10Input.value),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) throw new Error((data && data.error) || 'The air-quality check did not answer.');
      showAirQualityReport(data);
    } catch (error) {
      els.airQualityError.textContent = error.message || 'The air-quality check could not be completed.';
      els.airQualityError.hidden = false;
    } finally {
      els.runAirQuality.disabled = false;
      els.runAirQuality.textContent = 'Check air quality';
    }
  }

  function askEdAboutAirQuality() {
    const report = state.airQualityReport;
    if (!report) return;
    const prompt = [
      'Please explain this Ed air-quality check in plain language and give practical, cautious next steps.',
      `Room or station: ${report.station}.`,
      `User-entered 24-hour mean PM2.5: ${Number(report.pm25).toFixed(1)} µg/m³ (pollutant sub-index ${report.pollutants.pm25.aqi}).`,
      `User-entered 24-hour mean PM10: ${Math.round(Number(report.pm10))} µg/m³ (pollutant sub-index ${report.pollutants.pm10.aqi}).`,
      `Calculated overall U.S. EPA AQI estimate: ${report.aqi}, ${report.category}.`,
      `Recent trend on this device: ${report.trend}`,
      'Treat the supplied AQI and category as the calculator result; do not invent readings or recalculate it. Clarify that this is not an official local monitor report or medical advice.',
    ].join('\n');
    closeAirQualityModal();
    sendMessage(prompt);
  }

  async function bootDiagnostic() {
    await runDiagnostic({ silent: true, boot: true });
  }

  function formatMoney(cents) {
    const value = Number(cents || 0) / 100;
    return `$${value.toFixed(2).replace(/\.00$/, '')}`;
  }

  function renderPlans() {
    const plans = state.health && Array.isArray(state.health.plans) ? state.health.plans : [];
    els.plans.innerHTML = '';
    for (const plan of plans) {
      const row = document.createElement('div');
      row.className = 'plan-card';
      const info = document.createElement('div');
      info.className = 'plan-info';
      const name = document.createElement('span');
      name.className = 'plan-name';
      name.textContent = plan.name || plan.id;
      info.appendChild(name);
      const desc = document.createElement('span');
      desc.className = 'plan-desc';
      desc.textContent = plan.description || '';
      info.appendChild(desc);
      row.appendChild(info);
      const buy = document.createElement('div');
      buy.className = 'plan-buy';
      const price = document.createElement('span');
      price.className = 'plan-price';
      price.textContent = `${formatMoney(plan.amount)}${plan.mode === 'subscription' ? ' / month' : ' once'}`;
      buy.appendChild(price);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ws-btn primary';
      button.textContent = 'Pay with Stripe';
      button.addEventListener('click', () => buyPlan(plan.id));
      buy.appendChild(button);
      row.appendChild(buy);
      els.plans.appendChild(row);
    }
    const configured = Boolean(state.health && state.health.payments);
    els.pricingNote.textContent = configured
      ? 'Checkout is open. Stripe processes the card securely and Ed never sees its details.'
      : 'Stripe is not connected yet. Add the Stripe secret key in FreeMilk and publish again. The plans are ready for when you do.';
    els.pricingNote.classList.toggle('is-warn', !configured);
  }

  function openPayments() {
    closeSidebar();
    els.paymentModal.hidden = false;
    els.paymentResult.hidden = true;
    renderPlans();
    els.closePayment.focus({ preventScroll: true });
  }

  function closePayments() {
    els.paymentModal.hidden = true;
  }

  async function buyPlan(planId) {
    els.paymentResult.hidden = false;
    els.paymentResult.classList.remove('is-error');
    els.paymentResult.textContent = 'Opening secure Stripe Checkout…';
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) throw new Error((data && data.error) || 'Checkout did not start.');
      if (!data.url) throw new Error('Stripe did not return a checkout link.');
      window.location.href = data.url;
    } catch (error) {
      els.paymentResult.classList.add('is-error');
      els.paymentResult.textContent = error.message || 'Checkout did not start.';
    }
  }

  async function handleCheckoutReturn() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'cancelled') {
      history.replaceState(null, '', window.location.pathname);
      showStatus('Checkout cancelled. No charge was made.', 'info', 5000);
      return;
    }
    if (params.get('checkout') !== 'success') return;
    const sessionId = params.get('session_id') || '';
    history.replaceState(null, '', window.location.pathname);
    if (!sessionId) {
      showStatus('Checkout returned without a session id.', 'error', 4000);
      return;
    }
    showStatus('Checking the payment with Stripe…', 'info');
    try {
      const response = await fetch(`/api/checkout/verify?session_id=${encodeURIComponent(sessionId)}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) throw new Error((data && data.error) || 'Verification failed.');
      if (data.paid) {
        const amount = formatMoney(data.amountTotal);
        const currency = String(data.currency || 'usd').toUpperCase();
        const message = `Payment received — ${amount} ${currency}. Thank you.`;
        showStatus(message, 'info', 8000);
        els.paymentResult.hidden = false;
        els.paymentResult.classList.remove('is-error');
        els.paymentResult.textContent = message;
      } else {
        showStatus(`Payment status: ${data.paymentStatus || 'not paid yet'}.`, 'error', 6000);
      }
    } catch (error) {
      showStatus(`Could not verify the payment: ${error.message || 'Stripe did not answer.'}`, 'error', 6000);
    }
  }

  function renderBench(report) {
    els.benchList.innerHTML = '';
    const tests = Array.isArray(report.tests) ? report.tests : [];
    const passed = tests.filter((test) => test.passed).length;
    const notChecked = tests.filter((test) => !test.passed && test.status === 'NOT CHECKED').length;
    els.benchSummary.textContent = `${passed} of ${tests.length} passed${notChecked ? ` · ${notChecked} not checked` : ''}`;
    for (const item of tests) {
      const row = document.createElement('div');
      row.className = `diag-row ${item.passed ? 'ok' : item.status === 'NOT CHECKED' || item.status === 'UPDATE' ? 'warn' : 'error'}`;
      const dot = document.createElement('span');
      dot.className = 'diag-dot';
      dot.setAttribute('aria-hidden', 'true');
      row.appendChild(dot);
      const info = document.createElement('div');
      info.className = 'diag-info';
      const name = document.createElement('span');
      name.className = 'diag-name';
      name.textContent = `${item.status || (item.passed ? 'PASS' : 'FAIL')} · ${item.name}`;
      info.appendChild(name);
      const detail = document.createElement('span');
      detail.className = 'diag-detail';
      detail.textContent = `${item.detail || ''}${typeof item.ms === 'number' ? ` · ${item.ms} ms` : ''}`;
      info.appendChild(detail);
      row.appendChild(info);
      els.benchList.appendChild(row);
    }
  }

  function openBench() {
    closeSidebar();
    els.benchModal.hidden = false;
    els.benchSummary.textContent = "Run the house checks against Ed. Honest results, with timings.";
    els.benchList.innerHTML = '<div class="diag-loading">Tap Run bench test to begin.</div>';
    els.closeBench.focus({ preventScroll: true });
  }

  function closeBenchModal() {
    els.benchModal.hidden = true;
  }

  async function runBench() {
    if (els.runBenchBtn.disabled) return;
    els.runBenchBtn.disabled = true;
    els.benchSummary.textContent = "Running the house checks…";
    els.benchList.innerHTML = '<div class="diag-loading">Compiling, running, and checking Ed…</div>';
    try {
      const response = await fetch('/api/bench', { headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) throw new Error((data && data.error) || 'The bench did not answer.');
      renderBench(data);
    } catch (error) {
      els.benchSummary.textContent = 'The bench could not finish.';
      els.benchList.innerHTML = '';
      const row = document.createElement('div');
      row.className = 'diag-row error';
      row.innerHTML = '<span class="diag-dot"></span><div class="diag-info"><span class="diag-name">FAIL · Bench Press 2027</span><span class="diag-detail"></span></div>';
      row.querySelector('.diag-detail').textContent = error.message || 'The bench did not answer.';
      els.benchList.appendChild(row);
    } finally {
      els.runBenchBtn.disabled = false;
    }
  }

  function setAddonContext(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    state.addonContext = clean.slice(0, 6000);
    els.addonContextText.textContent = clean.slice(0, 180);
    els.addonContext.hidden = false;
  }

  function clearAddonContext() {
    state.addonContext = '';
    els.addonContext.hidden = true;
    els.addonContextText.textContent = '';
  }

  function initAddon() {
    const params = new URLSearchParams(window.location.search);
    state.isAddon = params.get('addon') === '1' || params.get('embed') === '1';
    if (state.isAddon) document.body.classList.add('addon-mode');
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'kujo:context' && typeof data.text === 'string') setAddonContext(data.text);
      else if (data.type === 'kujo:clear') clearAddonContext();
      else if (data.type === 'kujo:ask' && typeof data.text === 'string') sendMessage(data.text);
    });
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'kujo:ready', addon: state.isAddon }, '*');
      }
    } catch {
      // Embedding is optional; a blocked parent postMessage never affects the chat.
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

    els.workspaceBtn.addEventListener('click', openWorkspace);
    els.closeWorkspace.addEventListener('click', closeWorkspaceModal);
    els.downloadZipBtn.addEventListener('click', downloadWorkspaceZip);
    els.clearWorkspaceBtn.addEventListener('click', clearWorkspace);
    els.pushGithubBtn.addEventListener('click', pushToGithub);
    els.workspaceModal.addEventListener('click', (event) => {
      if (event.target === els.workspaceModal) closeWorkspaceModal();
    });

    els.diagnoseBtn.addEventListener('click', openDiagnostic);
    els.closeDiagnostic.addEventListener('click', closeDiagnosticModal);
    els.rerunDiagnostic.addEventListener('click', () => runDiagnostic());
    els.diagnosticModal.addEventListener('click', (event) => {
      if (event.target === els.diagnosticModal) closeDiagnosticModal();
    });

    els.airQualityBtn.addEventListener('click', openAirQuality);
    els.heroAirQualityBtn.addEventListener('click', openAirQuality);
    els.closeAirQuality.addEventListener('click', closeAirQualityModal);
    els.airQualityForm.addEventListener('submit', runAirQualityCheck);
    els.askEdBtn.addEventListener('click', askEdAboutAirQuality);
    els.airQualityModal.addEventListener('click', (event) => {
      if (event.target === els.airQualityModal) closeAirQualityModal();
    });

    els.benchBtn.addEventListener('click', openBench);
    els.closeBench.addEventListener('click', closeBenchModal);
    els.runBenchBtn.addEventListener('click', runBench);
    els.benchModal.addEventListener('click', (event) => {
      if (event.target === els.benchModal) closeBenchModal();
    });

    els.payBtn = null;
    els.paymentModal = null;
    els.closePayment = null;
    els.plans = null;
    els.pricingNote = null;
    els.paymentResult = null;
    els.clearAddonContext.addEventListener('click', clearAddonContext);
    els.importGithubBtn.addEventListener('click', importGithubRepo);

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
    document.querySelectorAll('.lang-btn').forEach((button) => {
      button.addEventListener('click', () => setLanguage(button.dataset.lang || 'en'));
    });

    els.messages.addEventListener('click', (event) => {
      const saveCode = event.target.closest('.save-code');
      if (saveCode) {
        handleSaveCodeBlock(saveCode);
        return;
      }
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
      if (!els.workspaceModal.hidden) {
        closeWorkspaceModal();
        return;
      }
      if (!els.airQualityModal.hidden) {
        closeAirQualityModal();
        return;
      }
      if (!els.diagnosticModal.hidden) {
        closeDiagnosticModal();
        return;
      }
      if (!els.benchModal.hidden) {
        closeBenchModal();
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
    state.workspace = loadWorkspace();
    initAddon();
    bindEvents();
    renderAll();
    renderAttachments();
    renderWorkspace();
    autoResize();
    updateSpeakUi();
    updateLanguageUi();
    updateSenses();
    loadHealth().then(() => bootDiagnostic());
  }

  init();
})();
