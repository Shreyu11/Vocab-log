/* ==========================================================================
   VOCABULARY LOG - Core Application Logic
   ========================================================================== */

(function () {
  'use strict';

  // --- Seed Data matching vocab-log.md ---
  const INITIAL_WORDS = [
    {
      id: 'w-1',
      word: 'Industrious',
      pronunciation: '/ɪnˈdʌs.tri.əs/',
      meaning: '1. diligent and hard-working.\n2. characterized by enticement or constant activity.',
      example: 'She was industrious enough to finish the report a full week before the deadline.',
      date: '2026-08-02', // 02 Aug 2026
      dateFormatted: '02 Aug 2026'
    },
    {
      id: 'w-2',
      word: 'Predicament',
      pronunciation: '/prɪˈdɪk.ə.mənt/',
      meaning: '1. a difficult, unpleasant, or embarrassing situation.\n2. a category of logical or philosophical assertion.',
      example: 'Losing his passport the night before the flight left him in quite a predicament.',
      date: '2026-08-02', // 02 Aug 2026
      dateFormatted: '02 Aug 2026'
    },
    {
      id: 'w-3',
      word: 'Mortis',
      pronunciation: '/ˈmɔː.tɪs/',
      meaning: 'Latin for "of death" — most familiar in English via compounds like "rigor mortis" (the stiffening of a body after death) and "post-mortem" (after death). Not typically used as a standalone English word.',
      example: 'The coroner noted that rigor mortis had already set in by the time the body was found.',
      date: '2026-08-06', // 06 Aug 2026
      dateFormatted: '06 Aug 2026'
    }
  ];

  const STORAGE_KEY = 'vocab_log_words_v1';

  // State
  let wordsState = [];
  let searchQuery = '';
  let flashcardIndex = 0;
  let flashcardFlipped = false;
  let quickAddTimer = null;
  let modalWordTimer = null;
  let pendingDeleteId = null;

  // --- Firebase / Sync State ---
  let currentUser = null;           // Firebase user object when signed in
  let firestoreUnsubscribe = null;  // Unsubscribe fn for onSnapshot listener
  let syncDotEl = null;             // Cached sync dot element
  let isSyncing = false;            // True while a write is in flight
  const IMPORT_DONE_KEY = 'vocab_local_import_done'; // localStorage flag

  // Track collapsible date section states (Mobile only)
  const collapsedDateKeys = new Set();
  const userToggledDates = new Set();

  // DOM Elements
  const wordsFeedEl = document.getElementById('words-feed');
  const emptyStateEl = document.getElementById('empty-state');
  const emptyStateMsgEl = document.getElementById('empty-state-msg');
  const tocNavEl = document.getElementById('toc-nav');
  
  // Search Elements (Desktop & Mobile)
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  const searchDropdown = document.getElementById('search-autocomplete');

  const mobileSearchInput = document.getElementById('mobile-search-input');
  const mobileClearSearchBtn = document.getElementById('mobile-clear-search');
  const mobileSearchDropdown = document.getElementById('mobile-search-autocomplete');

  const matrixGridEl = document.getElementById('matrix-grid');
  const matrixMonthsEl = document.getElementById('matrix-months');

  // Quick Add
  const quickAddContainerEl = document.getElementById('quick-add-container');
  const formQuickAdd = document.getElementById('form-quick-add');
  const quickAddInput = document.getElementById('quick-add-input');

  // Autocomplete Dropdowns
  const quickAddDropdown = document.getElementById('quick-add-autocomplete');
  const modalWordDropdown = document.getElementById('modal-word-autocomplete');

  // Duplicate Pop-up Elements
  const modalDuplicate = document.getElementById('modal-duplicate');
  const duplicateMsg = document.getElementById('duplicate-msg');
  const btnViewDuplicate = document.getElementById('btn-view-duplicate');

  // Invalid Word Pop-up Elements
  const modalInvalid = document.getElementById('modal-invalid');
  const invalidMsg = document.getElementById('invalid-msg');

  // Delete Modal Elements
  const modalDelete = document.getElementById('modal-delete');
  const deleteMsg = document.getElementById('delete-msg');
  const btnConfirmDelete = document.getElementById('btn-confirm-delete');

  // Stats
  const statTotalEl = document.getElementById('stat-total');
  const statThisWeekEl = document.getElementById('stat-this-week');
  const statStreakEl = document.getElementById('stat-streak');

  // Modals
  const modalWord = document.getElementById('modal-word');
  const modalWordTitle = document.getElementById('modal-word-title');
  const formWord = document.getElementById('form-word');
  const wordIdInput = document.getElementById('word-id');
  const inputWord = document.getElementById('input-word');
  const inputPronunciation = document.getElementById('input-pronunciation');
  const inputDate = document.getElementById('input-date');
  const inputMeaning = document.getElementById('input-meaning');
  const inputExample = document.getElementById('input-example');
  const btnAutofill = document.getElementById('btn-autofill');
  const autofillHint = document.getElementById('autofill-hint');

  const modalActivity = document.getElementById('modal-activity');
  const mobileActivityBody = document.getElementById('mobile-activity-body');
  const btnMobileActivity = document.getElementById('btn-mobile-activity');

  const modalFlashcards = document.getElementById('modal-flashcards');
  const flashcard = document.getElementById('flashcard');
  const fcWordEl = document.getElementById('fc-word');
  const fcBackWordEl = document.getElementById('fc-back-word');
  const fcPronEl = document.getElementById('fc-pron');
  const fcAudioBtn = document.getElementById('fc-audio-btn');
  const fcMeaningEl = document.getElementById('fc-meaning');
  const fcExampleEl = document.getElementById('fc-example');
  const fcCounterEl = document.getElementById('flashcard-counter');
  const fcPrevBtn = document.getElementById('fc-prev-btn');
  const fcFlipBtn = document.getElementById('fc-flip-btn');
  const fcNextBtn = document.getElementById('fc-next-btn');

  const modalSync = document.getElementById('modal-sync');
  const importText = document.getElementById('import-text');

  // Mobile Scroll Hide / Slide-Up Debounce Timer
  let mobileScrollSettledTimer = null;

  // --- Date Helpers ---
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatDateToRequired(dateObj) {
    const d = String(dateObj.getDate()).padStart(2, '0');
    const m = MONTHS[dateObj.getMonth()];
    const y = dateObj.getFullYear();
    return `${d} ${m} ${y}`;
  }

  function formatDateNoZero(dateObj) {
    const d = dateObj.getDate();
    const m = MONTHS[dateObj.getMonth()];
    const y = dateObj.getFullYear();
    return `${d} ${m} ${y}`;
  }

  function parseFormattedDate(dateStr) {
    if (!dateStr) return new Date();
    const parts = dateStr.trim().split(' ');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const monthIdx = MONTHS.indexOf(parts[1]);
      const year = parseInt(parts[2], 10);
      if (!isNaN(day) && monthIdx !== -1 && !isNaN(year)) {
        return new Date(year, monthIdx, day);
      }
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function isoToFormatted(isoStr) {
    if (!isoStr) return formatDateToRequired(new Date());
    const [y, m, d] = isoStr.split('-').map(Number);
    if (y && m && d) {
      const dateObj = new Date(y, m - 1, d);
      return formatDateToRequired(dateObj);
    }
    return formatDateToRequired(new Date());
  }

  function formattedToIso(formattedStr) {
    const dObj = parseFormattedDate(formattedStr);
    const y = dObj.getFullYear();
    const m = String(dObj.getMonth() + 1).padStart(2, '0');
    const d = String(dObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // --- Auto-expanding Quick Add Textarea Helper (Max 5 lines ~120px) ---
  function autoResizeQuickAddInput() {
    if (!quickAddInput) return;
    quickAddInput.style.height = 'auto';
    const newHeight = Math.min(quickAddInput.scrollHeight, 120);
    quickAddInput.style.height = newHeight + 'px';
  }

  function resetQuickAddInputHeight() {
    if (!quickAddInput) return;
    quickAddInput.style.height = 'auto';
  }

  // --- Smart Part-of-Speech Aware Fallback Use-Case Generator ---
  function generateFallbackUseCase(word, meaning) {
    if (!word) return 'Used to demonstrate clear context in everyday vocabulary.';
    const w = word.trim();
    const lower = w.toLowerCase();
    const cleanMeaning = (meaning || '').toLowerCase();

    // 1. Curated Dictionary Map for popular lexicon words
    const CURATED_EXAMPLES = {
      'sacrilege': 'Damaging the ancient temple artifacts was considered an unforgivable act of sacrilege.',
      'sacrilige': 'Damaging the ancient temple artifacts was considered an unforgivable act of sacrilege.',
      'coroner': 'The coroner concluded that the cause of death was due to natural circumstances.',
      'elephantine': 'The museum featured an elephantine bronze sculpture that awed every visitor.',
      'industrious': 'She was industrious enough to finish the complex report a full week before the deadline.',
      'predicament': 'Losing his passport the night before the international flight left him in quite a predicament.',
      'mortis': 'The forensic expert noted that rigor mortis had set in shortly after midnight.',
      'serendipity': 'Finding that rare out-of-print book in a small coastal shop was pure serendipity.',
      'ephemeral': 'The beauty of the cherry blossoms is notoriously ephemeral, lasting only a few days.',
      'ubiquitous': 'Smartphones have become ubiquitous companions in modern daily life.',
      'pragmatic': 'We need a pragmatic approach to solve these budget constraints effectively.',
      'quintessential': 'Her warm hospitality makes her the quintessential host.',
      'resilient': 'The local community proved remarkably resilient in recovering from the storm.',
      'juxtapose': 'The artist chose to juxtapose bright modern colors with classical shadows.',
      'nostalgia': 'Flipping through the old family photo album filled her with deep nostalgia.',
      'elucidate': 'The professor was asked to elucidate the intricate theory during the lecture.',
      'mitigate': 'Proper risk assessment will help mitigate potential losses in the project.',
      'benevolent': 'The charity was founded by a benevolent donor wishing to support education.'
    };

    if (CURATED_EXAMPLES[lower]) {
      return CURATED_EXAMPLES[lower];
    }

    // 2. Part of Speech Detection Logic
    let pos = 'noun'; // Default

    // Detect Adjectives
    if (lower.endsWith('ine') || lower.endsWith('ous') || lower.endsWith('ful') || lower.endsWith('ic') || lower.endsWith('al') || lower.endsWith('ive') || lower.endsWith('able') || lower.endsWith('ible') || cleanMeaning.includes('relating to') || cleanMeaning.includes('characterized by') || cleanMeaning.includes('having the quality')) {
      pos = 'adjective';
    }
    // Detect Verbs
    else if (lower.endsWith('ate') || lower.endsWith('ify') || lower.endsWith('ize') || lower.endsWith('ise') || cleanMeaning.includes('to make') || cleanMeaning.includes('to cause') || cleanMeaning.includes('to provide') || cleanMeaning.includes('to perform')) {
      pos = 'verb';
    }
    // Detect Adverbs
    else if (lower.endsWith('ly')) {
      pos = 'adverb';
    }

    // Hash word to select diverse scenario templates deterministically
    let hash = 0;
    for (let i = 0; i < lower.length; i++) {
      hash = (hash << 5) - hash + lower.charCodeAt(i);
      hash |= 0;
    }
    const index = Math.abs(hash);

    if (pos === 'adjective') {
      const adjTemplates = [
        `The critics praised the ${lower} atmosphere created throughout the performance.`,
        `Her ${lower} insights helped the team view the problem from a fresh perspective.`,
        `The architect was renowned for his ${lower} style and attention to detail.`,
        `They maintained a ${lower} attitude even during the most demanding phases.`
      ];
      return adjTemplates[index % adjTemplates.length];
    } else if (pos === 'verb') {
      const verbTemplates = [
        `The team met regularly to ${lower} key details before the final release.`,
        `His discovery helped to ${lower} long-standing questions in the field.`,
        `Careful planning allowed them to ${lower} resources more effectively.`,
        `The author sought to ${lower} complex themes in an accessible manner.`
      ];
      return verbTemplates[index % verbTemplates.length];
    } else if (pos === 'adverb') {
      const advTemplates = [
        `The team ${lower} executed the plan despite unexpected obstacles.`,
        `She ${lower} articulated the core principles during the discussion.`,
        `The project was ${lower} managed from inception to completion.`
      ];
      return advTemplates[index % advTemplates.length];
    } else {
      // Noun templates
      const nounTemplates = [
        `Scholars often cite the significance of ${lower} in historical literature.`,
        `The sudden occurrence of ${lower} prompted an immediate reevaluation of the plan.`,
        `Her thorough exploration of ${lower} added depth to the entire study.`,
        `The concept of ${lower} remains a central theme in modern discourse.`
      ];
      return nounTemplates[index % nounTemplates.length];
    }
  }

  // --- Storage Management & Data Migration ---
  const ROBOTIC_PATTERNS = [
    'lexicon entry',
    'can be observed in everyday situations',
    'provided an excellent opportunity to',
    'played a pivotal part in the investigation',
    'impacts the broader organization',
    'made a detailed study of',
    'approach to solving the problem'
  ];

  function isRoboticOrPlaceholder(w) {
    if (!w) return false;
    const meaning = (w.meaning || '').toLowerCase();
    const example = (w.example || '').toLowerCase();
    return ROBOTIC_PATTERNS.some(p => meaning.includes(p) || example.includes(p));
  }

  // Helper to repair legacy placeholder meanings and generic fallback sentences
  function autoRepairWordEntry(w) {
    let repaired = false;
    if (!w.example || w.example.trim() === '' || isRoboticOrPlaceholder(w)) {
      w.example = generateFallbackUseCase(w.word, w.meaning);
      repaired = true;
    }
    if (isRoboticOrPlaceholder(w) || (w.meaning && w.meaning.includes('lexicon entry'))) {
      fetchComprehensiveWordDetails(w.word).then(res => {
        if (res && res.meaning && !res.meaning.includes('lexicon entry')) {
          w.meaning = res.meaning;
          if (res.word) w.word = res.word;
          if (res.pronunciation) w.pronunciation = res.pronunciation;
          w.example = res.example || generateFallbackUseCase(w.word, w.meaning);
          saveWordsLocal();
          if (currentUser) saveWordToFirestore(w);
          renderApp();
        }
      });
    }
    return repaired;
  }

  // Helper: Sort words canonically:
  // 1. Date descending (latest date first)
  // 2. Creation timestamp / ID descending (latest added word on top within the same day)
  function compareWordsDesc(a, b) {
    const da = parseFormattedDate(a.dateFormatted || a.date).getTime();
    const db2 = parseFormattedDate(b.dateFormatted || b.date).getTime();
    if (da !== db2) return db2 - da;

    const getTimestamp = (w) => {
      if (w.createdAt) {
        if (typeof w.createdAt === 'number') return w.createdAt;
        if (w.createdAt.toMillis) return w.createdAt.toMillis();
        if (w.createdAt.seconds) return w.createdAt.seconds * 1000;
      }
      if (w.id && typeof w.id === 'string') {
        const parts = w.id.split('-');
        if (parts.length >= 2) {
          const num = parseInt(parts[1], 10);
          if (!isNaN(num)) return num;
        }
      }
      return 0;
    };

    return getTimestamp(b) - getTimestamp(a);
  }

  function loadWords() {
    // Only used in local (signed-out) mode
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        wordsState = JSON.parse(stored);

        // Auto-repair existing words in storage
        let repaired = false;
        wordsState.forEach(w => {
          if (autoRepairWordEntry(w)) repaired = true;
        });
        wordsState.sort(compareWordsDesc);
        if (repaired) saveWordsLocal();
      } else {
        wordsState = [...INITIAL_WORDS];
        wordsState.sort(compareWordsDesc);
        saveWordsLocal();
      }
    } catch (e) {
      console.error('Failed to load words from localStorage:', e);
      wordsState = [...INITIAL_WORDS];
    }
  }

  // Save to localStorage (always, as a local cache)
  function saveWordsLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wordsState));
    } catch (e) {
      console.error('Failed to save words locally:', e);
    }
  }

  // Main saveWords — routes to Firestore when signed in, localStorage when not
  function saveWords() {
    saveWordsLocal(); // always keep local cache in sync
    if (currentUser) {
      // Firestore writes happen individually via saveWordToFirestore / deleteWordFromFirestore
    }
  }

  // Save a single word document to Firestore
  async function saveWordToFirestore(wordEntry) {
    if (!currentUser || !window._fbDb) return;
    setSyncDot('syncing');
    try {
      const docRef = window._fbDoc(
        window._fbDb,
        'users', currentUser.uid, 'words', wordEntry.id
      );
      await window._fbSetDoc(docRef, {
        ...wordEntry,
        updatedAt: window._fbServerTimestamp()
      });
    } catch (e) {
      console.error('Firestore write failed:', e);
    } finally {
      setSyncDot('synced');
    }
  }

  // Delete a single word document from Firestore
  async function deleteWordFromFirestore(wordId) {
    if (!currentUser || !window._fbDb) return;
    setSyncDot('syncing');
    try {
      const docRef = window._fbDoc(
        window._fbDb,
        'users', currentUser.uid, 'words', wordId
      );
      await window._fbDeleteDoc(docRef);
    } catch (e) {
      console.error('Firestore delete failed:', e);
    } finally {
      setSyncDot('synced');
    }
  }

  // Batch upload all words to Firestore (chunked up to 450 items per batch)
  async function batchUploadWordsToFirestore(words) {
    if (!currentUser || !window._fbDb || !words || words.length === 0) return;
    setSyncDot('syncing');
    try {
      const CHUNK_SIZE = 450;
      for (let i = 0; i < words.length; i += CHUNK_SIZE) {
        const chunk = words.slice(i, i + CHUNK_SIZE);
        const batch = window._fbWriteBatch(window._fbDb);
        chunk.forEach(w => {
          const docRef = window._fbDoc(
            window._fbDb,
            'users', currentUser.uid, 'words', w.id
          );
          batch.set(docRef, { ...w, updatedAt: window._fbServerTimestamp() });
        });
        await batch.commit();
      }
    } catch (e) {
      console.error('Batch upload to Firestore failed:', e);
    } finally {
      setSyncDot('synced');
    }
  }

  // Attach real-time Firestore listener for the signed-in user's words
  function attachFirestoreListener(uid) {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    if (!window._fbDb) return;

    const wordsCol = window._fbCollection(window._fbDb, 'users', uid, 'words');
    firestoreUnsubscribe = window._fbOnSnapshot(wordsCol, (snapshot) => {
      wordsState = snapshot.docs.map(d => d.data());
      // Sort by date desc, then by creation timestamp desc
      wordsState.sort(compareWordsDesc);
      // Auto-repair any placeholder entries
      wordsState.forEach(w => autoRepairWordEntry(w));
      saveWordsLocal(); // keep local cache updated
      renderApp();
      setSyncDot('synced');
    }, (err) => {
      console.error('Firestore listener error:', err);
      setSyncDot('local');
    });
  }

  // Detach Firestore listener and revert to local mode
  function detachFirestoreListener() {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  }

  // --- Helper to derive base/root word candidates by stripping common English suffixes ---
  // Returns an array of candidate base words to try (best guesses first)
  function deriveBaseWords(word) {
    if (!word || word.length < 4) return [];

    // Common suffix stripping rules ordered by specificity (longest first)
    const suffixRules = [
      { suffix: 'ically', minStem: 3 },
      { suffix: 'iously', minStem: 3 },
      { suffix: 'ously', minStem: 3 },
      { suffix: 'fully', minStem: 3 },
      { suffix: 'ation', minStem: 3 },
      { suffix: 'sion', minStem: 3 },
      { suffix: 'tion', minStem: 3 },
      { suffix: 'ment', minStem: 3 },
      { suffix: 'ness', minStem: 3 },
      { suffix: 'able', minStem: 3 },
      { suffix: 'ible', minStem: 3 },
      { suffix: 'less', minStem: 3 },
      { suffix: 'ance', minStem: 3 },
      { suffix: 'ence', minStem: 3 },
      { suffix: 'ious', minStem: 3 },
      { suffix: 'eous', minStem: 3 },
      { suffix: 'ally', minStem: 3 },
      { suffix: 'ive', minStem: 3 },
      { suffix: 'ous', minStem: 3 },
      { suffix: 'ful', minStem: 3 },
      { suffix: 'ing', minStem: 3 },
      { suffix: 'est', minStem: 3 },
      { suffix: 'ely', minStem: 3 },
      { suffix: 'er', minStem: 3 },
      { suffix: 'ed', minStem: 3 },
      { suffix: 'ly', minStem: 3 },
    ];

    const candidates = [];
    for (const rule of suffixRules) {
      if (word.endsWith(rule.suffix)) {
        const stem = word.slice(0, -rule.suffix.length);
        // Try silent-e restoration first (e.g., "brusquely" → "brusque")
        const stemWithE = stem + 'e';
        if (stem.length >= rule.minStem - 1 && stemWithE.length >= 4) {
          candidates.push(stemWithE);
        }
        if (stem.length >= rule.minStem) {
          candidates.push(stem);
        }
        break; // Only use the first matching (most specific) suffix
      }
    }

    // Deduplicate while preserving order
    return [...new Set(candidates)];
  }

  // --- Helper to extract Primary & Secondary Meanings from Dictionary API full data array ---
  // Accepts the full `data` array returned by the API (multiple entries, each may have different
  // parts of speech). Uses a preference order: adjective > verb > noun > other, so that the
  // most commonly-known sense of a word is shown (e.g. "mercurial" as an adjective, not a plant).
  function extractPrimaryAndSecondaryMeanings(dataOrEntry) {
    // Accept either the full data array or a single entry (backwards compat)
    const entries = Array.isArray(dataOrEntry) ? dataOrEntry : [dataOrEntry];
    if (!entries || entries.length === 0) return '';

    // Collect all meanings across all entries, tagged with their part of speech
    const POS_PRIORITY = ['adjective', 'verb', 'adverb', 'noun', 'pronoun', 'preposition', 'conjunction', 'interjection'];

    // Build a map: pos -> [definitions]
    const posMap = {};
    for (const entry of entries) {
      if (!entry || !entry.meanings) continue;
      for (const m of entry.meanings) {
        const pos = (m.partOfSpeech || 'other').toLowerCase();
        if (!posMap[pos]) posMap[pos] = [];
        if (m.definitions) {
          for (const defObj of m.definitions) {
            if (defObj.definition && defObj.definition.trim()) {
              const cleanDef = defObj.definition.trim();
              if (!posMap[pos].includes(cleanDef)) {
                posMap[pos].push(cleanDef);
              }
            }
          }
        }
      }
    }

    // Collect definitions in priority order
    const definitionsList = [];
    for (const pos of POS_PRIORITY) {
      if (posMap[pos] && posMap[pos].length > 0) {
        for (const def of posMap[pos]) {
          if (!definitionsList.includes(def)) {
            definitionsList.push(def);
            if (definitionsList.length >= 2) break;
          }
        }
      }
      if (definitionsList.length >= 2) break;
    }

    // If still not enough, fill from remaining parts of speech
    if (definitionsList.length < 2) {
      for (const pos of Object.keys(posMap)) {
        if (POS_PRIORITY.includes(pos)) continue; // already tried
        for (const def of posMap[pos]) {
          if (!definitionsList.includes(def)) {
            definitionsList.push(def);
            if (definitionsList.length >= 2) break;
          }
        }
        if (definitionsList.length >= 2) break;
      }
    }

    if (definitionsList.length >= 2) {
      return `1. ${definitionsList[0]}\n2. ${definitionsList[1]}`;
    } else if (definitionsList.length === 1) {
      return definitionsList[0];
    }
    return '';
  }

  // --- Helper to extract a usage example from the best-matching entry in a full data array ---
  function extractBestExample(dataOrEntry) {
    const entries = Array.isArray(dataOrEntry) ? dataOrEntry : [dataOrEntry];
    const POS_PRIORITY = ['adjective', 'verb', 'adverb', 'noun'];
    // Try preferred parts of speech first
    for (const pos of POS_PRIORITY) {
      for (const entry of entries) {
        if (!entry || !entry.meanings) continue;
        for (const m of entry.meanings) {
          if ((m.partOfSpeech || '').toLowerCase() !== pos) continue;
          if (m.definitions) {
            for (const defObj of m.definitions) {
              if (defObj.example) return defObj.example;
            }
          }
        }
      }
    }
    // Fallback: any example from any entry
    for (const entry of entries) {
      if (!entry || !entry.meanings) continue;
      for (const m of entry.meanings) {
        if (m.definitions) {
          for (const defObj of m.definitions) {
            if (defObj.example) return defObj.example;
          }
        }
      }
    }
    return '';
  }

  // --- Check Duplicate Word Popup ---
  function checkDuplicateAndShowPopup(wordVal) {
    if (!wordVal) return false;
    const clean = wordVal.trim().toLowerCase();
    const existing = wordsState.find(w => w.word.toLowerCase() === clean);

    if (existing) {
      duplicateMsg.innerHTML = `This word already exists. Added by you on <strong>${escapeHtml(existing.dateFormatted)}</strong>.`;
      
      btnViewDuplicate.onclick = () => {
        closeModal(modalDuplicate);
        closeModal(modalWord);
        setSearchVal(existing.word);
        renderWordsFeed();
        
        setTimeout(() => {
          const el = document.querySelector(`article[data-id="${existing.id}"]`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.remove('highlight-shimmer');
            void el.offsetWidth;
            el.classList.add('highlight-shimmer');
            setTimeout(() => el.classList.remove('highlight-shimmer'), 1800);
          }
        }, 100);
      };

      modalDuplicate.classList.remove('hidden');
      return true;
    }
    return false;
  }

  // --- Show Invalid Word Modal Alert ---
  function showInvalidWordModal(wordText) {
    if (!modalInvalid || !invalidMsg) return;
    invalidMsg.innerHTML = `The word <strong>"${escapeHtml(wordText)}"</strong> does not appear to be a valid English word. Please check your spelling and try again.`;
    modalInvalid.classList.remove('hidden');
  }

  // --- Delete Word Modal Management ---
  function openDeleteModal(id, wordText) {
    pendingDeleteId = id;
    deleteMsg.innerHTML = `Are you sure you want to delete <strong>"${escapeHtml(wordText)}"</strong> from your vocabulary log? This action cannot be undone.`;
    modalDelete.classList.remove('hidden');
  }

  function handleConfirmDelete() {
    if (!pendingDeleteId) return;
    const idToDelete = pendingDeleteId;
    wordsState = wordsState.filter(w => w.id !== idToDelete);
    pendingDeleteId = null;
    saveWordsLocal();
    if (currentUser) deleteWordFromFirestore(idToDelete);
    renderApp();
    closeModal(modalDelete);
  }

  function setSearchVal(val) {
    searchQuery = val.trim().toLowerCase();
    if (searchInput) searchInput.value = val;
    if (mobileSearchInput) mobileSearchInput.value = val;
    const hasValue = searchQuery !== '';
    if (clearSearchBtn) clearSearchBtn.classList.toggle('hidden', !hasValue);
    if (mobileClearSearchBtn) mobileClearSearchBtn.classList.toggle('hidden', !hasValue);
  }

  // --- Natural Speech Synthesis & Human Audio Pronunciation ---
  let selectedSpeechVoice = null;

  function getBestNaturalVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    // Preferred natural, expressive English voices
    const PREFERRED_VOICES = [
      'Google US English',
      'Google UK English Female',
      'Samantha (Enhanced)',
      'Samantha',
      'Daniel (Enhanced)',
      'Daniel',
      'Karen',
      'Moira',
      'Serena',
      'Tessa',
      'Victoria',
      'Alex',
      'Microsoft Jenny Online (Natural)',
      'Microsoft Guy Online (Natural)',
      'Microsoft Aria Online (Natural)',
      'Microsoft Steffan Online (Natural)'
    ];

    for (const name of PREFERRED_VOICES) {
      const match = voices.find(v => v.name.toLowerCase().includes(name.toLowerCase()));
      if (match) return match;
    }

    // High-quality English fallback
    const enVoice = voices.find(v => (v.lang === 'en-US' || v.lang === 'en-GB') && !v.name.includes('Bad') && !v.name.includes('Bells')) ||
                    voices.find(v => v.lang.startsWith('en'));
    return enVoice || voices[0];
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      selectedSpeechVoice = getBestNaturalVoice();
    };
  }

  async function speakWord(wordText, directAudioUrl = '') {
    if (!wordText || !wordText.trim()) return;
    const clean = wordText.trim();

    // 1. If direct human recording URL is provided, play authentic recording
    if (directAudioUrl && directAudioUrl.startsWith('http')) {
      try {
        const audio = new Audio(directAudioUrl);
        await audio.play();
        return;
      } catch (e) {
        console.warn('Direct audio playback failed, falling back to natural speech synthesis:', e);
      }
    }

    // 2. High-quality Text-to-Speech
    if (!('speechSynthesis' in window)) {
      alert('Text-to-speech audio is not supported in this browser.');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);

    if (!selectedSpeechVoice) {
      selectedSpeechVoice = getBestNaturalVoice();
    }
    if (selectedSpeechVoice) {
      utterance.voice = selectedSpeechVoice;
    }

    utterance.rate = 0.95; // Natural human cadence (not dragged or pitched down)
    utterance.pitch = 1.0; // Clear, balanced pitch
    utterance.lang = 'en-US';

    window.speechSynthesis.speak(utterance);
  }

  // --- Skeleton Shimmer Helper for Instant AI Auto-Add ---
  function renderSkeletonCard(skeletonId, wordText) {
    const todayFormatted = formatDateToRequired(new Date());

    let firstDateGroup = wordsFeedEl.querySelector('.date-group');
    let firstGroupTitle = firstDateGroup ? firstDateGroup.querySelector('.date-title')?.textContent : null;

    let targetListEl;
    if (firstDateGroup && firstGroupTitle === todayFormatted) {
      targetListEl = firstDateGroup.querySelector('.words-list');
    } else {
      const newGroup = document.createElement('div');
      newGroup.className = 'date-group';
      newGroup.dataset.date = todayFormatted;
      newGroup.innerHTML = `
        <div class="date-header">
          <svg class="date-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          <span class="date-title">${escapeHtml(todayFormatted)}</span>
          <div class="date-divider"></div>
          <span class="date-count-text">Adding word...</span>
        </div>
        <div class="words-list"></div>
      `;
      wordsFeedEl.insertBefore(newGroup, wordsFeedEl.firstChild);
      targetListEl = newGroup.querySelector('.words-list');
      if (emptyStateEl) emptyStateEl.classList.add('hidden');
    }

    const skCard = document.createElement('article');
    skCard.className = 'skeleton-card';
    skCard.id = skeletonId;

    skCard.innerHTML = `
      <div class="skeleton-header-row">
        <div class="skeleton-shimmer skeleton-title"></div>
        <div class="skeleton-shimmer skeleton-badge"></div>
      </div>
      <div class="skeleton-shimmer skeleton-text"></div>
      <div class="skeleton-shimmer skeleton-text-short"></div>
      <div class="skeleton-box">
        <div class="skeleton-shimmer skeleton-box-line"></div>
      </div>
    `;

    targetListEl.insertBefore(skCard, targetListEl.firstChild);
    skCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // --- Multi-Source Dictionary Engine (Free Dictionary API + Datamuse Spell Correction + Wiktionary REST) ---
  async function fetchComprehensiveWordDetails(wordText) {
    if (!wordText || !wordText.trim()) return null;
    const cleanWord = wordText.trim();
    const formatted = cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1);
    const lower = cleanWord.toLowerCase();

    let phonetic = '';
    let meaning = '';
    let example = '';

    const stripHtml = (html) => html.replace(/<[^>]*>?/gm, '').trim();

    // 1. Try Primary Free Dictionary API
    try {
      const resp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.length > 0) {
          const entry = data[0];
          phonetic = entry.phonetic || (entry.phonetics?.find(p => p.text)?.text || '');
          if (phonetic && !phonetic.startsWith('/')) phonetic = `/${phonetic}/`;
          meaning = extractPrimaryAndSecondaryMeanings(data);
          example = extractBestExample(data);
          if (meaning) {
            return { found: true, word: formatted, pronunciation: phonetic, meaning, example };
          }
        }
      }
    } catch (e) {
      console.warn('Primary Dictionary API lookup failed:', e);
    }

    // 2. Try Datamuse for spelling corrections & definitions
    try {
      const datamuseResp = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(lower)}&md=dp&max=5`);
      if (datamuseResp.ok) {
        const list = await datamuseResp.json();
        if (list && list.length > 0) {
          for (const item of list) {
            if (!item.word) continue;

            // If the item word differs (spelling correction, e.g. "sacrilige" -> "sacrilege"), try Dictionary API with corrected word
            if (item.word.toLowerCase() !== lower) {
              try {
                const fixResp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(item.word)}`);
                if (fixResp.ok) {
                  const fixData = await fixResp.json();
                  if (fixData && fixData.length > 0) {
                    const fixMeaning = extractPrimaryAndSecondaryMeanings(fixData);
                    if (fixMeaning) {
                      const fixPhonetic = fixData[0].phonetic || (fixData[0].phonetics?.find(p => p.text)?.text || '');
                      const fixFormatted = item.word.charAt(0).toUpperCase() + item.word.slice(1);
                      return {
                        found: true,
                        word: fixFormatted,
                        pronunciation: fixPhonetic ? (fixPhonetic.startsWith('/') ? fixPhonetic : `/${fixPhonetic}/`) : '',
                        meaning: fixMeaning,
                        example: extractBestExample(fixData) || generateFallbackUseCase(fixFormatted, fixMeaning)
                      };
                    }
                  }
                }
              } catch (e) { /* continue */ }
            }

            // If item has definitions directly in Datamuse
            if (item.defs && item.defs.length > 0) {
              const defs = item.defs
                .map(d => {
                  const parts = d.split('\t');
                  return parts.length > 1 ? parts[1].trim() : d.trim();
                })
                .filter(d => d.length > 0);

              if (defs.length > 0) {
                const itemFormatted = item.word.charAt(0).toUpperCase() + item.word.slice(1);
                meaning = defs.length >= 2 ? `1. ${defs[0]}\n2. ${defs[1]}` : defs[0];
                return {
                  found: true,
                  word: itemFormatted,
                  pronunciation: phonetic,
                  meaning,
                  example: generateFallbackUseCase(itemFormatted, meaning)
                };
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('Datamuse lookup failed:', e);
    }

    // 3. Try Wiktionary REST API for rich definitions
    try {
      const wikiResp = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(lower)}`);
      if (wikiResp.ok) {
        const wikiData = await wikiResp.json();
        if (wikiData && wikiData.en && wikiData.en.length > 0) {
          const wikiDefs = [];
          for (const posBlock of wikiData.en) {
            if (posBlock.definitions) {
              for (const defObj of posBlock.definitions) {
                if (defObj.definition) {
                  const clean = stripHtml(defObj.definition);
                  if (clean && !wikiDefs.includes(clean)) {
                    wikiDefs.push(clean);
                  }
                }
              }
            }
          }
          if (wikiDefs.length > 0) {
            meaning = wikiDefs.length >= 2 ? `1. ${wikiDefs[0]}\n2. ${wikiDefs[1]}` : wikiDefs[0];
            return {
              found: true,
              word: formatted,
              pronunciation: phonetic,
              meaning,
              example: generateFallbackUseCase(formatted, meaning)
            };
          }
        }
      }
    } catch (e) {
      console.warn('Wiktionary lookup failed:', e);
    }

    // 4. Try base/stem words via suffix stripping
    const baseCandidates = deriveBaseWords(lower);
    for (const baseWord of baseCandidates) {
      if (baseWord === lower) continue;
      try {
        const baseResp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(baseWord)}`);
        if (baseResp.ok) {
          const baseData = await baseResp.json();
          if (baseData && baseData.length > 0) {
            const baseMeaning = extractPrimaryAndSecondaryMeanings(baseData);
            if (baseMeaning) {
              const basePhon = baseData[0].phonetic || (baseData[0].phonetics?.find(p => p.text)?.text || '');
              return {
                found: true,
                word: formatted,
                pronunciation: basePhon ? (basePhon.startsWith('/') ? basePhon : `/${basePhon}/`) : '',
                meaning: baseMeaning,
                example: extractBestExample(baseData) || generateFallbackUseCase(formatted, baseMeaning)
              };
            }
          }
        }
      } catch (e) { /* continue */ }
    }

    if (meaning) {
      return { found: true, word: formatted, pronunciation: phonetic, meaning, example: example || generateFallbackUseCase(formatted, meaning) };
    }

    return null;
  }

  // --- Instant AI Auto-Add Word with Multi-Source Dictionary Validation & Rich Meanings ---
  async function aiAutoAddWord(wordText, fromSuggestion = false) {
    if (!wordText || !wordText.trim()) return;
    const cleanWord = wordText.trim();
    let formattedWord = cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1);

    // Check duplicate first
    if (checkDuplicateAndShowPopup(formattedWord)) return;

    const skeletonId = 'sk-' + Date.now();
    const startTime = Date.now();

    // 1. Instantly render skeleton shimmer card to show processing state
    renderSkeletonCard(skeletonId, formattedWord);

    const todayIso = getTodayIso();
    const todayFormatted = formatDateToRequired(new Date());
    const newId = 'w-' + Date.now();

    let isValidWord = fromSuggestion;
    let fetchedMeaning = '';
    let fetchedPron = '';
    let fetchedExample = '';

    // 2. Query Multi-Source Dictionary Engine
    const result = await fetchComprehensiveWordDetails(cleanWord);

    if (result && result.meaning) {
      isValidWord = true;
      formattedWord = result.word; // auto-correct spelling if detected (e.g. Sacrilige -> Sacrilege)
      fetchedPron = result.pronunciation || '';
      fetchedMeaning = result.meaning;
      fetchedExample = result.example || generateFallbackUseCase(formattedWord, fetchedMeaning);
    }

    // Ensure smooth processing state (minimum 600ms shimmer pulse)
    const elapsedTime = Date.now() - startTime;
    const minDelay = 600;
    if (elapsedTime < minDelay) {
      await new Promise(resolve => setTimeout(resolve, minDelay - elapsedTime));
    }

    // Validation Failed: Word does NOT exist across any dictionary sources
    if (!isValidWord) {
      // Remove skeleton shimmer card
      const skCard = document.getElementById(skeletonId);
      if (skCard) skCard.remove();

      // Clean up empty date group if it has no word cards left
      const groupEl = document.querySelector(`.date-group[data-date="${todayFormatted}"]`);
      if (groupEl) {
        const listEl = groupEl.querySelector('.words-list');
        if (listEl && listEl.children.length === 0) {
          groupEl.remove();
          if (wordsState.length === 0 && emptyStateEl) {
            emptyStateEl.classList.remove('hidden');
          }
        }
      }

      showInvalidWordModal(formattedWord);
      return;
    }

    if (!fetchedMeaning) {
      fetchedMeaning = `1. Characteristic of or related to ${formattedWord.toLowerCase()}.`;
    }

    if (fetchedExample) {
      fetchedExample = fetchedExample.replace(/^"|"$/g, '');
    } else {
      fetchedExample = generateFallbackUseCase(formattedWord, fetchedMeaning);
    }

    const wordEntry = {
      id: newId,
      word: formattedWord,
      pronunciation: fetchedPron,
      meaning: fetchedMeaning,
      example: fetchedExample,
      date: todayIso,
      dateFormatted: todayFormatted
    };

    // Ensure today's date section stays expanded
    collapsedDateKeys.delete(todayFormatted);
    userToggledDates.add(todayFormatted);

    // 3. Prepend to state, save, and replace skeleton card with real word card
    wordsState.unshift(wordEntry);
    saveWordsLocal();
    if (currentUser) saveWordToFirestore(wordEntry);
    renderApp();

    // Scroll to the newly added word card smoothly & trigger shimmer pulse
    setTimeout(() => {
      const el = document.querySelector(`article[data-id="${newId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('highlight-shimmer');
        void el.offsetWidth;
        el.classList.add('highlight-shimmer');
        setTimeout(() => el.classList.remove('highlight-shimmer'), 1800);
      }
    }, 50);
  }

  // --- Dictionary Auto-Fill API (Primary & Secondary Meanings) ---
  async function fetchDictionaryData(wordText) {
    if (!wordText || !wordText.trim()) {
      autofillHint.textContent = 'Please enter a word first!';
      autofillHint.style.color = '#dc2626';
      return;
    }
    btnAutofill.disabled = true;
    autofillHint.textContent = 'Searching dictionaries...';
    autofillHint.style.color = 'var(--text-muted)';

    try {
      const result = await fetchComprehensiveWordDetails(wordText.trim());
      if (!result || !result.meaning) {
        throw new Error('Word not found in any dictionary source');
      }

      if (result.word && inputWord.value.toLowerCase() !== result.word.toLowerCase()) {
        inputWord.value = result.word; // auto-correct spelling in input
      }
      if (result.pronunciation && !inputPronunciation.value) inputPronunciation.value = result.pronunciation;
      if (result.meaning && !inputMeaning.value) inputMeaning.value = result.meaning;
      if (!inputExample.value) inputExample.value = result.example || generateFallbackUseCase(result.word, result.meaning);

      autofillHint.textContent = 'Successfully filled primary & secondary details!';
      autofillHint.style.color = '#16a34a';
    } catch (err) {
      autofillHint.textContent = 'Could not find automatic details. You can enter them manually.';
      autofillHint.style.color = '#d9730d';
    } finally {
      btnAutofill.disabled = false;
    }
  }

  // --- Real-time Datamuse API Word Completion Suggestions ---
  async function fetchWordSuggestions(prefix) {
    if (!prefix || prefix.trim().length < 2) return [];
    try {
      const resp = await fetch(`https://api.datamuse.com/sug?s=${encodeURIComponent(prefix.trim())}`);
      if (!resp.ok) return [];
      const suggestions = await resp.json();
      return suggestions.slice(0, 5).map(item => item.word);
    } catch (e) {
      return [];
    }
  }

  // --- Keyboard Up/Down/Enter Navigation Helper ---
  function attachDropdownKeyboardNav(inputEl, dropdownEl) {
    if (!inputEl || !dropdownEl) return;
    let currentActiveIdx = -1;

    function updateActiveItem(items) {
      items.forEach((item, idx) => {
        if (idx === currentActiveIdx) {
          item.classList.add('active');
          item.scrollIntoView({ block: 'nearest' });
        } else {
          item.classList.remove('active');
        }
      });
    }

    inputEl.addEventListener('keydown', (e) => {
      if (dropdownEl.classList.contains('hidden')) return;
      const items = Array.from(dropdownEl.querySelectorAll('.autocomplete-item'));
      if (items.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        currentActiveIdx = (currentActiveIdx + 1) % items.length;
        updateActiveItem(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        currentActiveIdx = (currentActiveIdx - 1 + items.length) % items.length;
        updateActiveItem(items);
      } else if (e.key === 'Enter' && !e.shiftKey) {
        if (currentActiveIdx >= 0 && items[currentActiveIdx]) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          items[currentActiveIdx].click();
          currentActiveIdx = -1;
        }
      } else if (e.key === 'Escape') {
        dropdownEl.classList.add('hidden');
        currentActiveIdx = -1;
      }
    });

    const observer = new MutationObserver(() => {
      currentActiveIdx = -1;
    });
    observer.observe(dropdownEl, { childList: true });
  }

  // --- Search Autocomplete Handler ---
  function handleSearchInput(val, dropdownEl) {
    setSearchVal(val);

    if (!searchQuery) {
      if (dropdownEl) dropdownEl.classList.add('hidden');
      renderWordsFeed();
      return;
    }

    const matches = wordsState.filter(w => 
      w.word.toLowerCase().includes(searchQuery) || (w.meaning && w.meaning.toLowerCase().includes(searchQuery))
    ).slice(0, 5);

    if (matches.length === 0 || !dropdownEl) {
      if (dropdownEl) dropdownEl.classList.add('hidden');
      renderWordsFeed();
      return;
    }

    dropdownEl.innerHTML = '';
    matches.forEach(item => {
      const div = document.createElement('div');
      div.className = 'autocomplete-item';
      div.dataset.word = item.word;
      div.innerHTML = `
        <span class="autocomplete-word">${escapeHtml(item.word)}</span>
        <span class="autocomplete-sub">${escapeHtml(item.meaning || '')}</span>
      `;

      div.addEventListener('mouseenter', () => {
        dropdownEl.querySelectorAll('.autocomplete-item').forEach(el => el.classList.remove('active'));
        div.classList.add('active');
      });

      div.addEventListener('click', () => {
        setSearchVal(item.word);
        dropdownEl.classList.add('hidden');
        renderWordsFeed();
      });
      dropdownEl.appendChild(div);
    });
    dropdownEl.classList.remove('hidden');
    renderWordsFeed();
  }

  // --- Autocomplete System ---
  function initAutocomplete() {
    // 1. Search Autocomplete (Desktop & Mobile)
    if (searchInput) {
      searchInput.addEventListener('input', (e) => handleSearchInput(e.target.value, searchDropdown));
    }
    if (mobileSearchInput) {
      mobileSearchInput.addEventListener('input', (e) => handleSearchInput(e.target.value, mobileSearchDropdown));
    }

    // 2. Quick Add Box Autocomplete (Auto-expands vertically up to 5 lines)
    if (quickAddInput) {
      quickAddInput.addEventListener('input', (e) => {
        autoResizeQuickAddInput();
        const val = e.target.value.trim();
        clearTimeout(quickAddTimer);

        if (val.length < 2) {
          quickAddDropdown.classList.add('hidden');
          return;
        }

        quickAddTimer = setTimeout(async () => {
          const suggestions = await fetchWordSuggestions(val);
          if (suggestions.length === 0) {
            quickAddDropdown.classList.add('hidden');
            return;
          }

          quickAddDropdown.innerHTML = '';
          suggestions.forEach((suggestedWord, index) => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.dataset.word = suggestedWord;
            div.innerHTML = `
              <span class="autocomplete-word">${escapeHtml(suggestedWord)}</span>
              <span class="autocomplete-sub">Add word</span>
            `;

            div.addEventListener('mouseenter', () => {
              quickAddDropdown.querySelectorAll('.autocomplete-item').forEach(el => el.classList.remove('active'));
              div.classList.add('active');
            });


            div.addEventListener('click', () => {
              quickAddInput.value = '';
              resetQuickAddInputHeight();
              quickAddDropdown.classList.add('hidden');
              aiAutoAddWord(suggestedWord, true);
            });
            quickAddDropdown.appendChild(div);
          });
          quickAddDropdown.classList.remove('hidden');
        }, 150);
      });

      // Submit on Enter (If suggestion item is active in dropdown, add THAT full word instead of raw input)
      quickAddInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          if (quickAddDropdown && !quickAddDropdown.classList.contains('hidden')) {
            const activeItem = quickAddDropdown.querySelector('.autocomplete-item.active');
            if (activeItem) {
              e.preventDefault();
              e.stopPropagation();
              activeItem.click(); // Add the focused suggested word!
              return;
            }
          }

          e.preventDefault();
          const val = quickAddInput.value.trim();
          if (!val) return;
          quickAddInput.value = '';
          resetQuickAddInputHeight();
          if (quickAddDropdown) quickAddDropdown.classList.add('hidden');
          aiAutoAddWord(val);
        }
      });
    }

    // 3. Modal Word Autocomplete
    inputWord.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      clearTimeout(modalWordTimer);

      if (val.length < 2) {
        modalWordDropdown.classList.add('hidden');
        return;
      }

      modalWordTimer = setTimeout(async () => {
        const suggestions = await fetchWordSuggestions(val);
        if (suggestions.length === 0) {
          modalWordDropdown.classList.add('hidden');
          return;
        }

        modalWordDropdown.innerHTML = '';
        suggestions.forEach(suggestedWord => {
          const div = document.createElement('div');
          div.className = 'autocomplete-item';
          div.dataset.word = suggestedWord;
          div.innerHTML = `
            <span class="autocomplete-word">${escapeHtml(suggestedWord)}</span>
            <span class="autocomplete-sub">Suggest word</span>
          `;

          div.addEventListener('mouseenter', () => {
            modalWordDropdown.querySelectorAll('.autocomplete-item').forEach(el => el.classList.remove('active'));
            div.classList.add('active');
          });

          div.addEventListener('click', () => {
            inputWord.value = suggestedWord;
            modalWordDropdown.classList.add('hidden');
            if (!checkDuplicateAndShowPopup(suggestedWord)) {
              fetchDictionaryData(suggestedWord);
            }
          });
          modalWordDropdown.appendChild(div);
        });
        modalWordDropdown.classList.remove('hidden');
      }, 150);
    });

    // Attach Keyboard Navigation to all dropdowns
    attachDropdownKeyboardNav(searchInput, searchDropdown);
    attachDropdownKeyboardNav(mobileSearchInput, mobileSearchDropdown);
    attachDropdownKeyboardNav(quickAddInput, quickAddDropdown);
    attachDropdownKeyboardNav(inputWord, modalWordDropdown);

    // Close autocomplete on click outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#search-wrapper') && searchDropdown) searchDropdown.classList.add('hidden');
      if (!e.target.closest('#mobile-search-wrapper') && mobileSearchDropdown) mobileSearchDropdown.classList.add('hidden');
      if (!e.target.closest('#form-quick-add') && quickAddDropdown) quickAddDropdown.classList.add('hidden');
      if (!e.target.closest('#modal-word') && modalWordDropdown) modalWordDropdown.classList.add('hidden');
    });
  }

  // --- Rendering & UI Updates ---
  function renderApp() {
    renderWordsFeed();
    renderAnalytics();
  }

  function getFilteredWords() {
    if (!searchQuery) return wordsState;
    const q = searchQuery.toLowerCase();
    return wordsState.filter(w => 
      w.word.toLowerCase().includes(q) ||
      (w.meaning && w.meaning.toLowerCase().includes(q)) ||
      (w.example && w.example.toLowerCase().includes(q)) ||
      (w.dateFormatted && w.dateFormatted.toLowerCase().includes(q))
    );
  }

  function renderWordsFeed() {
    const filtered = getFilteredWords();
    wordsFeedEl.innerHTML = '';

    if (filtered.length === 0) {
      emptyStateEl.classList.remove('hidden');
      emptyStateMsgEl.textContent = searchQuery 
        ? `No vocabulary matching "${searchQuery}".` 
        : 'No words added yet. Add your first word using the input box above!';
      renderTOC(new Map(), []);
      return;
    } else {
      emptyStateEl.classList.add('hidden');
    }

    const groupsMap = new Map();
    filtered.forEach(w => {
      const dateKey = w.dateFormatted || formatDateToRequired(new Date());
      if (!groupsMap.has(dateKey)) {
        groupsMap.set(dateKey, []);
      }
      groupsMap.get(dateKey).push(w);
    });

    const sortedGroupKeys = Array.from(groupsMap.keys()).sort((a, b) => {
      const dateA = parseFormattedDate(a);
      const dateB = parseFormattedDate(b);
      return dateB - dateA;
    });

    const isMobile = window.innerWidth <= 680;

    sortedGroupKeys.forEach((dateKey, index) => {
      const items = groupsMap.get(dateKey);
      items.sort(compareWordsDesc);
      
      const groupEl = document.createElement('div');
      groupEl.className = 'date-group';
      groupEl.dataset.date = dateKey;

      // On desktop: NEVER collapse date sections
      let isCollapsed = false;
      if (isMobile) {
        if (userToggledDates.has(dateKey)) {
          isCollapsed = collapsedDateKeys.has(dateKey);
        } else {
          isCollapsed = index >= 2;
          if (isCollapsed) collapsedDateKeys.add(dateKey);
        }
      }

      if (isCollapsed) {
        groupEl.classList.add('is-collapsed');
      }

      // Chevron SVG icon (Mobile only)
      const chevronSvg = `<svg class="date-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;

      const headerEl = document.createElement('div');
      headerEl.className = 'date-header';
      if (isMobile) {
        headerEl.title = isCollapsed ? 'Click to expand' : 'Click to collapse';
      }
      
      headerEl.innerHTML = `
        ${chevronSvg}
        <span class="date-title">${escapeHtml(dateKey)}</span>
        <div class="date-divider"></div>
        <span class="date-count-text">${items.length} ${items.length === 1 ? 'word' : 'words'}</span>
      `;

      // Collapsible functionality enabled strictly on mobile view
      headerEl.addEventListener('click', () => {
        if (window.innerWidth <= 680) {
          userToggledDates.add(dateKey);
          groupEl.classList.toggle('is-collapsed');
          const nowCollapsed = groupEl.classList.contains('is-collapsed');
          if (nowCollapsed) {
            collapsedDateKeys.add(dateKey);
          } else {
            collapsedDateKeys.delete(dateKey);
          }
          headerEl.title = nowCollapsed ? 'Click to expand' : 'Click to collapse';
        }
      });

      groupEl.appendChild(headerEl);

      const listEl = document.createElement('div');
      listEl.className = 'words-list';

      items.forEach(item => {
        const cardEl = createWordCard(item);
        listEl.appendChild(cardEl);
      });

      groupEl.appendChild(listEl);
      wordsFeedEl.appendChild(groupEl);
    });

    renderTOC(groupsMap, sortedGroupKeys);
  }

  // Render Table of Contents (Unboxed Minimalist List Sidebar with Smooth Scroll & Shimmer Highlight)
  function renderTOC(groupsMap, sortedGroupKeys) {
    if (!tocNavEl) return;
    tocNavEl.innerHTML = '';

    if (sortedGroupKeys.length === 0) {
      tocNavEl.innerHTML = '<div style="font-size:12px; color:var(--text-muted); font-style:italic; padding:4px;">No entries</div>';
      return;
    }

    sortedGroupKeys.forEach(dateKey => {
      const items = groupsMap.get(dateKey);
      
      const groupDiv = document.createElement('div');
      groupDiv.className = 'toc-date-group';

      const dateLink = document.createElement('div');
      dateLink.className = 'toc-date-link';
      dateLink.textContent = dateKey;

      dateLink.addEventListener('click', () => {
        const groupEl = document.querySelector(`.date-group[data-date="${dateKey}"]`);
        if (groupEl) {
          userToggledDates.add(dateKey);
          groupEl.classList.remove('is-collapsed');
          collapsedDateKeys.delete(dateKey);
          groupEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });

      groupDiv.appendChild(dateLink);

      const wordsList = document.createElement('div');
      wordsList.className = 'toc-words-list';

      items.forEach(w => {
        const wordLink = document.createElement('div');
        wordLink.className = 'toc-word-link';
        wordLink.textContent = w.word;
        wordLink.title = w.word;

        wordLink.addEventListener('click', (e) => {
          e.stopPropagation();

          // Highlight active TOC link
          document.querySelectorAll('.toc-word-link').forEach(el => el.classList.remove('active'));
          wordLink.classList.add('active');

          const groupEl = document.querySelector(`.date-group[data-date="${dateKey}"]`);
          if (groupEl) {
            userToggledDates.add(dateKey);
            groupEl.classList.remove('is-collapsed');
            collapsedDateKeys.delete(dateKey);
          }

          const cardEl = document.querySelector(`article[data-id="${w.id}"]`);
          if (cardEl) {
            // Scroll / snap to card seamlessly
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });

            // Trigger outline shimmer pulse animation
            cardEl.classList.remove('highlight-shimmer');
            void cardEl.offsetWidth; // Trigger reflow
            cardEl.classList.add('highlight-shimmer');

            setTimeout(() => {
              cardEl.classList.remove('highlight-shimmer');
            }, 1800);
          }
        });

        wordsList.appendChild(wordLink);
      });

      groupDiv.appendChild(wordsList);
      tocNavEl.appendChild(groupDiv);
    });
  }

  // Format Primary & Secondary Meanings HTML
  function formatMeaningHtml(meaningStr) {
    if (!meaningStr) return '';
    const clean = escapeHtml(meaningStr);

    if (clean.includes('1. ') && clean.includes('2. ')) {
      const parts = clean.split('\n');
      let html = '';
      parts.forEach(p => {
        const trimmed = p.trim();
        if (trimmed.startsWith('1. ')) {
          html += `<div class="meaning-item"><span class="meaning-num">1.</span><span class="meaning-content">${trimmed.substring(3)}</span></div>`;
        } else if (trimmed.startsWith('2. ')) {
          html += `<div class="meaning-item"><span class="meaning-num">2.</span><span class="meaning-content">${trimmed.substring(3)}</span></div>`;
        } else if (trimmed) {
          html += `<div class="meaning-item"><span class="meaning-content">${trimmed}</span></div>`;
        }
      });
      return html;
    }

    return `<div class="meaning-item"><span class="meaning-content">${clean}</span></div>`;
  }

  // Create Word Card
  function createWordCard(item) {
    const card = document.createElement('article');
    card.className = 'word-card';
    card.dataset.id = item.id;

    // Use-Case quote block is guaranteed to exist
    const exampleHtml = item.example 
      ? `<div class="word-example-box">
          <span class="example-prefix">USE-CASE:</span>
          "${escapeHtml(item.example)}"
         </div>`
      : '';

    // Official Lucide: volume-2
    const volumeSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;

    // Official Lucide: trash-2
    const trashSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`;

    const meaningHtml = formatMeaningHtml(item.meaning);

    card.innerHTML = `
      <div class="word-card-header">
        <div class="word-heading-wrap">
          <h3 class="word-title">${escapeHtml(item.word)}</h3>
          <button class="audio-btn btn-speak" title="Pronounce word" data-word="${escapeHtml(item.word)}">
            ${volumeSvg}
          </button>
        </div>
        <div class="word-actions">
          <button class="btn-delete btn-trigger-delete" title="Delete word" data-id="${item.id}" data-word="${escapeHtml(item.word)}">
            ${trashSvg}
          </button>
        </div>
      </div>
      <div class="word-meaning">${meaningHtml}</div>
      ${exampleHtml}
    `;

    return card;
  }

  // --- Analytics & GitHub Contribution Matrix Math ---
  function renderAnalytics() {
    statTotalEl.textContent = wordsState.length;

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thisWeekWords = wordsState.filter(w => {
      const d = parseFormattedDate(w.dateFormatted);
      return d >= sevenDaysAgo;
    });
    statThisWeekEl.textContent = thisWeekWords.length;

    const uniqueDates = Array.from(new Set(wordsState.map(w => {
      const d = parseFormattedDate(w.dateFormatted);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    }))).sort().reverse();

    let streak = 0;
    let checkDate = new Date();
    checkDate.setHours(0,0,0,0);

    for (let i = 0; i < 30; i++) {
      const dateStr = `${checkDate.getFullYear()}-${String(checkDate.getMonth()+1).padStart(2,'0')}-${String(checkDate.getDate()).padStart(2,'0')}`;
      if (uniqueDates.includes(dateStr)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        if (i === 0) {
          checkDate.setDate(checkDate.getDate() - 1);
          continue;
        }
        break;
      }
    }
    statStreakEl.textContent = streak;

    renderGitHubMatrix();
  }

  function renderGitHubMatrix() {
    if (!matrixGridEl || !matrixMonthsEl) return;
    matrixGridEl.innerHTML = '';
    matrixMonthsEl.innerHTML = '';

    // 13 Weeks = Current Month + Last 2 Months (Jun, Jul, Aug)
    const WEEKS_COUNT = 13;
    const now = new Date();
    
    const countByDate = {};
    wordsState.forEach(w => {
      const iso = formattedToIso(w.dateFormatted);
      countByDate[iso] = (countByDate[iso] || 0) + 1;
    });

    const totalDays = WEEKS_COUNT * 7;
    const startDate = new Date(now.getTime() - (totalDays - 1) * 24 * 60 * 60 * 1000);
    startDate.setHours(0, 0, 0, 0);

    let lastMonth = -1;
    const weekMonthMap = {};

    const tempDate = new Date(startDate);
    for (let col = 0; col < WEEKS_COUNT; col++) {
      const m = tempDate.getMonth();
      if (m !== lastMonth) {
        weekMonthMap[col] = MONTHS[m];
        lastMonth = m;
      }
      
      for (let row = 0; row < 7; row++) {
        const isoStr = `${tempDate.getFullYear()}-${String(tempDate.getMonth()+1).padStart(2,'0')}-${String(tempDate.getDate()).padStart(2,'0')}`;
        const count = countByDate[isoStr] || 0;

        let level = 0;
        if (count === 1) level = 1;
        else if (count === 2) level = 2;
        else if (count === 3) level = 3;
        else if (count >= 4) level = 4;

        const dateNoZeroStr = formatDateNoZero(tempDate);
        const countLabel = count === 0 ? 'No words' : `${count} ${count === 1 ? 'word' : 'words'}`;
        const tooltipText = `${countLabel} on ${dateNoZeroStr}`;

        const cell = document.createElement('div');
        cell.className = `contrib-cell level-${level}`;
        cell.dataset.tooltip = tooltipText;

        cell.addEventListener('click', () => {
          setSearchVal(dateNoZeroStr);
          renderWordsFeed();
        });

        matrixGridEl.appendChild(cell);
        tempDate.setDate(tempDate.getDate() + 1);
      }
    }

    for (let col = 0; col < WEEKS_COUNT; col++) {
      if (weekMonthMap[col]) {
        const span = document.createElement('span');
        span.textContent = weekMonthMap[col];
        span.style.gridColumnStart = col + 1;
        matrixMonthsEl.appendChild(span);
      }
    }
  }

  // --- Mobile Activity Modal Sheet ---
  function openMobileActivity() {
    const cardContent = document.getElementById('analytics-card').cloneNode(true);
    const headerInside = cardContent.querySelector('.analytics-header');
    if (headerInside) headerInside.remove();
    mobileActivityBody.innerHTML = '';
    mobileActivityBody.appendChild(cardContent);
    modalActivity.classList.remove('hidden');
  }

  // --- Flashcard Review System ---
  function openFlashcards() {
    const list = getFilteredWords();
    if (list.length === 0) {
      alert('No words available for flashcards review. Add some words first!');
      return;
    }
    flashcardIndex = 0;
    flashcardFlipped = false;
    modalFlashcards.classList.remove('hidden');
    updateFlashcardUI();
  }

  function updateFlashcardUI() {
    const list = getFilteredWords();
    if (list.length === 0) return;

    if (flashcardIndex < 0) flashcardIndex = list.length - 1;
    if (flashcardIndex >= list.length) flashcardIndex = 0;

    const currentWord = list[flashcardIndex];
    
    flashcardFlipped = false;
    flashcard.classList.remove('is-flipped');
    if (fcFlipBtn) {
      const span = fcFlipBtn.querySelector('span');
      if (span) span.textContent = 'Show Meaning';
    }

    fcWordEl.textContent = currentWord.word;
    if (fcBackWordEl) fcBackWordEl.textContent = currentWord.word;
    fcPronEl.textContent = currentWord.pronunciation || '/—/';
    fcAudioBtn.dataset.word = currentWord.word;
    fcMeaningEl.innerHTML = formatMeaningHtml(currentWord.meaning);

    if (currentWord.example) {
      fcExampleEl.textContent = `"${currentWord.example}"`;
      document.getElementById('fc-example-box').style.display = 'block';
    } else {
      document.getElementById('fc-example-box').style.display = 'none';
    }

    fcCounterEl.textContent = `${flashcardIndex + 1} of ${list.length}`;
  }

  function flipFlashcard() {
    flashcardFlipped = !flashcardFlipped;
    flashcard.classList.toggle('is-flipped', flashcardFlipped);

    if (fcFlipBtn) {
      const span = fcFlipBtn.querySelector('span');
      if (span) {
        span.textContent = flashcardFlipped ? 'Hide Meaning' : 'Show Meaning';
      }
    }
  }

  function closeModal(modalEl) {
    if (modalEl) modalEl.classList.add('hidden');
  }

  function handleSaveWord(e) {
    e.preventDefault();
    const wordVal = inputWord.value.trim();
    const meaningVal = inputMeaning.value.trim();
    const isoDate = inputDate.value;

    if (!wordVal || !meaningVal || !isoDate) return;

    if (checkDuplicateAndShowPopup(wordVal)) return;

    const formattedDate = isoToFormatted(isoDate);

    const newWord = {
      id: 'w-' + Date.now(),
      word: wordVal,
      pronunciation: inputPronunciation.value.trim(),
      meaning: meaningVal,
      example: inputExample.value.trim() || generateFallbackUseCase(wordVal, meaningVal),
      date: isoDate,
      dateFormatted: formattedDate
    };
    wordsState.unshift(newWord);

    saveWordsLocal();
    if (currentUser) saveWordToFirestore(newWord);
    renderApp();
    closeModal(modalWord);
  }

  // --- Export & Import Markdown ---
  function exportMarkdown() {
    let md = `# Vocabulary Log\n\n`;

    const groupsMap = new Map();
    wordsState.forEach(w => {
      const dateKey = w.dateFormatted || formatDateToRequired(new Date());
      if (!groupsMap.has(dateKey)) groupsMap.set(dateKey, []);
      groupsMap.get(dateKey).push(w);
    });

    const sortedGroupKeys = Array.from(groupsMap.keys()).sort((a, b) => {
      return parseFormattedDate(b) - parseFormattedDate(a);
    });

    sortedGroupKeys.forEach(dateKey => {
      md += `## ${dateKey}\n\n`;
      groupsMap.get(dateKey).forEach(w => {
        const pronStr = w.pronunciation ? ` (noted as "${w.pronunciation}")` : '';
        md += `**${w.word}**${pronStr}\n`;
        md += `Meaning: ${w.meaning}\n`;
        if (w.example) {
          md += `Example: "${w.example.replace(/^"|"$/g, '')}"\n`;
        }
        md += `\n`;
      });
    });

    downloadFile(md, 'vocab-log.md', 'text/markdown');
  }

  function exportJson() {
    const jsonStr = JSON.stringify(wordsState, null, 2);
    downloadFile(jsonStr, 'vocab-log-backup.json', 'application/json');
  }

  function downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importMarkdownText() {
    const text = importText.value.trim();
    if (!text) {
      alert('Please paste some Markdown content to import.');
      return;
    }

    const lines = text.split('\n');
    let currentDateStr = formatDateToRequired(new Date());
    let importedCount = 0;
    let currentItem = null;
    const newItems = [];

    const commitCurrent = () => {
      if (currentItem && currentItem.word && currentItem.meaning) {
        currentItem.id = 'w-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
        wordsState.push(currentItem);
        newItems.push(currentItem);
        importedCount++;
      }
      currentItem = null;
    };

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) return;

      if (trimmed.startsWith('## ')) {
        commitCurrent();
        currentDateStr = trimmed.replace('## ', '').trim();
        return;
      }

      if (trimmed.startsWith('**')) {
        commitCurrent();
        const wordMatch = trimmed.match(/\*\*(.*?)\*\*/);
        if (wordMatch) {
          const wordText = wordMatch[1];
          let pronText = '';
          const pronMatch = trimmed.match(/\(noted as "(.*?)"\)/);
          if (pronMatch) pronText = pronMatch[1];

          currentItem = {
            word: wordText,
            pronunciation: pronText,
            meaning: '',
            example: '',
            dateFormatted: currentDateStr,
            date: formattedToIso(currentDateStr)
          };
        }
        return;
      }

      if (currentItem) {
        if (trimmed.startsWith('Meaning:')) {
          currentItem.meaning = trimmed.replace('Meaning:', '').trim();
        } else if (trimmed.startsWith('Example:')) {
          let ex = trimmed.replace('Example:', '').trim();
          ex = ex.replace(/^"|"$/g, '');
          currentItem.example = ex;
        }
      }
    });

    commitCurrent();

    if (importedCount > 0) {
      saveWordsLocal();
      if (currentUser) {
        batchUploadWordsToFirestore(newItems);
      }
      renderApp();
      closeModal(modalSync);
      importText.value = '';
      alert(`Successfully imported ${importedCount} words!`);
    } else {
      alert('Could not parse any valid word entries from the provided markdown.');
    }
  }

  // Helper
  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, function (m) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      }[m];
    });
  }

  // --- Mobile Scroll Hide / Slide Up Handler ---
  function handleMobileScrollHide() {
    if (window.innerWidth > 680 || !quickAddContainerEl) return;

    // Do not hide if quick add textarea is currently focused by user
    if (document.activeElement === quickAddInput) return;

    quickAddContainerEl.classList.add('is-scrolling-hidden');

    clearTimeout(mobileScrollSettledTimer);
    mobileScrollSettledTimer = setTimeout(() => {
      quickAddContainerEl.classList.remove('is-scrolling-hidden');
    }, 300);
  }

  // --- Event Listeners Initialization ---
  function initEvents() {
    // Mobile Scroll Listener for Add Word Container Hide/Show
    window.addEventListener('scroll', handleMobileScrollHide, { passive: true });

    // Quick Add Form (Instant AI Auto-Add with Validation Check & Skeleton Shimmer Processing State)
    formQuickAdd.addEventListener('submit', (e) => {
      e.preventDefault();

      // If an autocomplete suggestion is highlighted/active in the dropdown, add THAT full word
      if (quickAddDropdown && !quickAddDropdown.classList.contains('hidden')) {
        const activeItem = quickAddDropdown.querySelector('.autocomplete-item.active');
        if (activeItem) {
          activeItem.click();
          return;
        }
      }

      const val = quickAddInput.value.trim();
      if (!val) return;
      
      quickAddInput.value = '';
      resetQuickAddInputHeight();
      if (quickAddDropdown) quickAddDropdown.classList.add('hidden');
      aiAutoAddWord(val);
    });

    // Clear Search Buttons (Desktop & Mobile)
    const clearSearch = () => {
      setSearchVal('');
      if (searchDropdown) searchDropdown.classList.add('hidden');
      if (mobileSearchDropdown) mobileSearchDropdown.classList.add('hidden');
      renderWordsFeed();
    };

    if (clearSearchBtn) clearSearchBtn.addEventListener('click', clearSearch);
    if (mobileClearSearchBtn) mobileClearSearchBtn.addEventListener('click', clearSearch);

    // Keyboard Hotkey '/' for search
    window.addEventListener('keydown', (e) => {
      const activeEl = document.activeElement;
      if (e.key === '/' && activeEl !== searchInput && activeEl !== mobileSearchInput && activeEl !== quickAddInput && !isModalOpen()) {
        e.preventDefault();
        const targetInput = window.innerWidth <= 680 ? mobileSearchInput : searchInput;
        if (targetInput) targetInput.focus();
      } else if (e.key === 'Escape') {
        if (isModalOpen()) {
          closeModal(modalWord);
          closeModal(modalFlashcards);
          closeModal(modalSync);
          closeModal(modalActivity);
          closeModal(modalDuplicate);
          closeModal(modalInvalid);
          closeModal(modalDelete);
        } else if (activeEl === searchInput || activeEl === mobileSearchInput) {
          activeEl.blur();
        }
      } else if (!modalFlashcards.classList.contains('hidden')) {
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          flipFlashcard();
        } else if (e.key === 'ArrowRight') {
          flashcardIndex++;
          updateFlashcardUI();
        } else if (e.key === 'ArrowLeft') {
          flashcardIndex--;
          updateFlashcardUI();
        }
      }
    });

    function isModalOpen() {
      return !modalWord.classList.contains('hidden') ||
             !modalFlashcards.classList.contains('hidden') ||
             !modalSync.classList.contains('hidden') ||
             !modalActivity.classList.contains('hidden') ||
             !modalDuplicate.classList.contains('hidden') ||
             !modalInvalid.classList.contains('hidden') ||
             !modalDelete.classList.contains('hidden');
    }

    // Modal Triggers
    const btnFlashcards = document.getElementById('btn-flashcards');
    if (btnFlashcards) btnFlashcards.addEventListener('click', openFlashcards);

    const btnExportImport = document.getElementById('btn-export-import');
    if (btnExportImport) btnExportImport.addEventListener('click', () => {
      if (modalSync) modalSync.classList.remove('hidden');
    });

    if (btnMobileActivity) btnMobileActivity.addEventListener('click', openMobileActivity);

    // Profile & Auth Triggers
    const btnProfile = document.getElementById('btn-profile');
    if (btnProfile) btnProfile.addEventListener('click', openProfileModal);

    const btnGoogleSignin = document.getElementById('btn-google-signin');
    if (btnGoogleSignin) btnGoogleSignin.addEventListener('click', signInWithGoogle);

    const btnSignout = document.getElementById('btn-signout');
    if (btnSignout) btnSignout.addEventListener('click', signOutUser);

    // Document-level delegation for buttons just in case of DOM re-renders
    document.addEventListener('click', (e) => {
      const profileBtn = e.target.closest('#btn-profile, .btn-profile');
      if (profileBtn) {
        e.preventDefault();
        openProfileModal();
        return;
      }
      const flashcardsBtn = e.target.closest('#btn-flashcards');
      if (flashcardsBtn) {
        e.preventDefault();
        openFlashcards();
        return;
      }
      const downloadBtn = e.target.closest('#btn-export-import');
      if (downloadBtn) {
        e.preventDefault();
        if (modalSync) modalSync.classList.remove('hidden');
        return;
      }
    });

    // Local import prompt buttons
    const btnConfirmImport = document.getElementById('btn-confirm-local-import');
    if (btnConfirmImport) btnConfirmImport.addEventListener('click', confirmLocalImport);

    const btnSkipImport = document.getElementById('btn-skip-local-import');
    if (btnSkipImport) btnSkipImport.addEventListener('click', () => {
      localStorage.setItem(IMPORT_DONE_KEY, '1');
      closeModal(document.getElementById('modal-import-local'));
    });

    // Modal Close Buttons (must re-query to pick up new modals added to HTML)
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const overlay = e.target.closest('.modal-overlay');
        if (overlay) closeModal(overlay);
      });
    });

    // Close modal on background click (re-query to include new modals)
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay);
      });
    });

    // Form Word submit & Auto-fill
    formWord.addEventListener('submit', handleSaveWord);
    btnAutofill.addEventListener('click', () => fetchDictionaryData(inputWord.value));

    // Delete Confirmation Listener
    btnConfirmDelete.addEventListener('click', handleConfirmDelete);

    // Delegation for Speak & Delete buttons in Feed
    wordsFeedEl.addEventListener('click', (e) => {
      const speakBtn = e.target.closest('.btn-speak');
      if (speakBtn) {
        const wordStr = speakBtn.dataset.word;
        if (wordStr) speakWord(wordStr);
        return;
      }

      const deleteBtn = e.target.closest('.btn-trigger-delete');
      if (deleteBtn) {
        const id = deleteBtn.dataset.id;
        const wordStr = deleteBtn.dataset.word;
        if (id && wordStr) openDeleteModal(id, wordStr);
      }
    });

    // Flashcard interaction
    flashcard.addEventListener('click', flipFlashcard);
    fcFlipBtn.addEventListener('click', flipFlashcard);
    fcAudioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakWord(fcAudioBtn.dataset.word);
    });

    fcPrevBtn.addEventListener('click', () => {
      flashcardIndex--;
      updateFlashcardUI();
    });

    fcNextBtn.addEventListener('click', () => {
      flashcardIndex++;
      updateFlashcardUI();
    });

    // Touch Swipe support for flashcards
    let touchStartX = 0;
    let touchEndX = 0;
    const scene = document.querySelector('.flashcard-scene');

    scene.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    scene.addEventListener('touchend', (e) => {
      touchEndX = e.changedTouches[0].screenX;
      handleSwipe();
    }, { passive: true });

    function handleSwipe() {
      const diff = touchEndX - touchStartX;
      if (Math.abs(diff) > 50) {
        if (diff < 0) {
          flashcardIndex++;
          updateFlashcardUI();
        } else {
          flashcardIndex--;
          updateFlashcardUI();
        }
      }
    }

    // Window Resize listener to re-render feed layout cleanly
    window.addEventListener('resize', () => {
      renderWordsFeed();
    });

    // Export / Import listeners
    document.getElementById('btn-export-md').addEventListener('click', exportMarkdown);
    document.getElementById('btn-export-json').addEventListener('click', exportJson);
    document.getElementById('btn-import-md').addEventListener('click', importMarkdownText);

    // Initialize Autocomplete System
    initAutocomplete();
  }

  // --- Firebase Auth Handlers ---
  async function signInWithGoogle() {
    if (!window._fbAuth || !window._fbSignInWithPopup || !window._fbGoogleProvider) {
      alert('Firebase is not configured yet. Please follow the setup instructions in firebase-config.js.');
      return;
    }
    try {
      await window._fbSignInWithPopup(window._fbAuth, window._fbGoogleProvider);
      // onAuthStateChanged will fire and handle the rest
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') {
        console.error('Sign-in failed:', err);
        alert('Sign-in failed. Please try again.');
      }
    }
  }

  async function signOutUser() {
    if (!window._fbAuth || !window._fbSignOut) return;
    try {
      detachFirestoreListener();
      await window._fbSignOut(window._fbAuth);
      // onAuthStateChanged will fire and handle the rest
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  }

  function handleAuthStateChange(user) {
    currentUser = user;

    if (user) {
      // --- Signed In ---
      closeModal(document.getElementById('modal-profile'));
      renderProfileButton(user);
      setSyncDot('syncing');

      // Check if we should offer local words import
      const importDone = localStorage.getItem(IMPORT_DONE_KEY);
      const localWordsRaw = localStorage.getItem(STORAGE_KEY);
      let localWords = [];
      try {
        localWords = localWordsRaw ? JSON.parse(localWordsRaw) : [];
        // Filter out the seed/initial words
        localWords = localWords.filter(w =>
          !['w-1', 'w-2', 'w-3'].includes(w.id)
        );
      } catch (e) { localWords = []; }

      if (!importDone && localWords.length > 0) {
        // Show import prompt
        const msg = document.getElementById('import-local-msg');
        if (msg) {
          msg.innerHTML = `You have <strong>${localWords.length} word${localWords.length !== 1 ? 's' : ''}</strong> saved locally on this device. Import them into your account so they sync everywhere?`;
        }
        document.getElementById('modal-import-local').classList.remove('hidden');
      } else {
        localStorage.setItem(IMPORT_DONE_KEY, '1');
      }

      // Start real-time listener (this populates wordsState from Firestore)
      attachFirestoreListener(user.uid);

    } else {
      // --- Signed Out ---
      detachFirestoreListener();
      renderProfileButton(null);
      setSyncDot('local');

      // Fall back to localStorage
      loadWords();
      renderApp();
    }
  }

  async function confirmLocalImport() {
    const localWordsRaw = localStorage.getItem(STORAGE_KEY);
    let localWords = [];
    try {
      localWords = localWordsRaw ? JSON.parse(localWordsRaw) : [];
      localWords = localWords.filter(w => !['w-1', 'w-2', 'w-3'].includes(w.id));
    } catch (e) { localWords = []; }

    localStorage.setItem(IMPORT_DONE_KEY, '1');
    closeModal(document.getElementById('modal-import-local'));

    if (localWords.length > 0) {
      await batchUploadWordsToFirestore(localWords);
      // The onSnapshot listener will auto-refresh wordsState
    }
  }

  // --- Profile UI ---
  function renderProfileButton(user) {
    const btnProfile = document.getElementById('btn-profile');
    const signedOutEl = document.getElementById('profile-signed-out');
    const avatarEl = document.getElementById('profile-avatar');
    if (!signedOutEl || !avatarEl) return;

    if (user) {
      if (btnProfile) btnProfile.classList.add('btn-profile--signed-in');
      signedOutEl.classList.add('hidden');
      avatarEl.classList.remove('hidden');

      if (user.photoURL) {
        avatarEl.innerHTML = `<img src="${user.photoURL}" alt="${escapeHtml(user.displayName || 'User')}" class="profile-avatar-img" referrerpolicy="no-referrer">`;
      } else {
        const initials = (user.displayName || user.email || 'U')
          .split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
        avatarEl.textContent = initials;
        avatarEl.classList.add('profile-avatar-initials');
      }
    } else {
      if (btnProfile) btnProfile.classList.remove('btn-profile--signed-in');
      signedOutEl.classList.remove('hidden');
      avatarEl.classList.add('hidden');
      avatarEl.innerHTML = '';
      avatarEl.classList.remove('profile-avatar-initials');
    }
  }

  function openProfileModal() {
    const modal = document.getElementById('modal-profile');
    const titleEl = document.getElementById('profile-modal-title');
    const signedOutView = document.getElementById('profile-signedout-view');
    const signedInView = document.getElementById('profile-signedin-view');

    if (currentUser) {
      if (titleEl) titleEl.textContent = 'My Account';
      if (signedOutView) signedOutView.classList.add('hidden');
      if (signedInView) signedInView.classList.remove('hidden');

      const nameEl = document.getElementById('profile-display-name');
      const emailEl = document.getElementById('profile-email');
      const modalAvatarEl = document.getElementById('profile-modal-avatar');
      if (nameEl) nameEl.textContent = currentUser.displayName || 'Signed In';
      if (emailEl) emailEl.textContent = currentUser.email || '';
      if (modalAvatarEl) {
        if (currentUser.photoURL) {
          modalAvatarEl.innerHTML = `<img src="${currentUser.photoURL}" alt="avatar" class="profile-modal-avatar-img" referrerpolicy="no-referrer">`;
        } else {
          const initials = (currentUser.displayName || currentUser.email || 'U')
            .split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
          modalAvatarEl.textContent = initials;
          modalAvatarEl.classList.add('profile-avatar-initials');
        }
      }
    } else {
      if (titleEl) titleEl.textContent = 'Sign In';
      if (signedOutView) signedOutView.classList.remove('hidden');
      if (signedInView) signedInView.classList.add('hidden');
    }

    modal.classList.remove('hidden');
  }

  // --- Sync Status Dot ---
  function setSyncDot(state) {
    // state: 'local' | 'syncing' | 'synced'
    const dot = document.getElementById('sync-dot');
    const inlineDot = document.getElementById('profile-sync-dot-inline');
    const syncLabel = document.getElementById('profile-sync-label');

    if (dot) {
      dot.classList.remove('sync-dot--local', 'sync-dot--syncing', 'sync-dot--synced');
      if (state === 'local') {
        dot.classList.add('sync-dot--local');
        dot.title = 'Local mode – sign in to sync across devices';
      } else if (state === 'syncing') {
        dot.classList.add('sync-dot--syncing');
        dot.title = 'Syncing...';
      } else {
        dot.classList.add('sync-dot--synced');
        dot.title = 'Synced across all devices';
      }
    }

    if (inlineDot) {
      inlineDot.classList.remove('sync-dot--local', 'sync-dot--syncing', 'sync-dot--synced');
      if (state === 'local') {
        inlineDot.classList.add('sync-dot--local');
        if (syncLabel) syncLabel.textContent = 'Local mode';
      } else if (state === 'syncing') {
        inlineDot.classList.add('sync-dot--syncing');
        if (syncLabel) syncLabel.textContent = 'Syncing...';
      } else {
        inlineDot.classList.add('sync-dot--synced');
        if (syncLabel) syncLabel.textContent = 'Synced across all devices';
      }
    }
  }

  // --- App Initialization ---
  function init() {
    // Start in local mode
    loadWords();
    initEvents();
    renderApp();
    setSyncDot('local');

    // Wire Firebase auth when ready
    function wireFirebase() {
      if (window._fbOnAuthStateChanged && window._fbAuth) {
        window._fbOnAuthStateChanged(window._fbAuth, handleAuthStateChange);
      }
    }

    if (window._firebaseReady) {
      wireFirebase();
    } else {
      document.addEventListener('firebase-ready', wireFirebase, { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
