const API_BASE_URL = API;
const ABENAKI_API_URL = `${API_BASE_URL}/api/search/?language=abenaki`;
const morphemeApi = new MorphemeApiClient(API_BASE_URL);
const morphemeStore = new MorphemeStore(morphemeApi);
let graph = new WordPatternGraph();
let activePattern = '';
let activeWordFilter = null;
let editingMorphemeId = null;
// Dictionary words with DB ids for linking
let dbWords = [];
let linkedWordsForSelectedMorpheme = [];
let linkedMorphemesForActiveWord = [];

// DOM refs
const wordInput = document.getElementById('wordInput');
const patternInput = document.getElementById('patternInput');
const minFreqInput = document.getElementById('minFreqInput');
const statusMsg = document.getElementById('statusMsg');
const seedStatus = document.getElementById('seedStatus');
const seedAbenakiBtn = document.getElementById('seedAbenakiBtn');
const patternStatus = document.getElementById('patternStatus');
const patternListEl = document.getElementById('patternList');
const wordListEl = document.getElementById('wordList');
const wordCountEl = document.getElementById('wordCount');

// Linking DOM refs
const linkStatus = document.getElementById('linkStatus');
const wordLinkedMorphemesBox = document.getElementById('wordLinkedMorphemesBox');

// Morpheme DOM refs
const morphSearchInput = document.getElementById('morphSearchInput');
const morphTypeFilterInput = document.getElementById('morphTypeFilterInput');
const morphSearchBtn = document.getElementById('morphSearchBtn');
const morphFormToken = document.getElementById('morphFormToken');
const morphFormType = document.getElementById('morphFormType');
const morphFormDesc = document.getElementById('morphFormDesc');
const morphSaveBtn = document.getElementById('morphSaveBtn');
const morphCancelEditBtn = document.getElementById('morphCancelEditBtn');
const morphStatus = document.getElementById('morphStatus');
const morphemeListEl = document.getElementById('morphemeList');

function getSelectedMorpheme() {
    if (morphemeStore.selectedId == null) return null;
    return morphemeStore.items.find(m => m.id === morphemeStore.selectedId) || null;
}

function render() {
    const stats = graph.getStats();
    document.getElementById('statWords').textContent = stats.wordCount;
    updateWordList();
    updateMatchesView();
}

function getLinkRecordForWord(word, meta = null) {
    const normWord = String(word || '').trim().toLowerCase();
    const wordId = meta?.id ?? dbWords.find(w => (w.abenaki || '').trim().toLowerCase() === normWord)?.id;

    return linkedWordsForSelectedMorpheme.find(w => {
        if (wordId != null && (w.id === wordId || w.word_id === wordId)) return true;
        return (w.abenaki || '').trim().toLowerCase() === normWord;
    }) || null;
}

function resolveWordId(word, meta = null) {
    if (meta?.id != null) return meta.id;
    const normWord = String(word || '').trim().toLowerCase();
    const found = dbWords.find(w => (w.abenaki || '').trim().toLowerCase() === normWord);
    return found?.id ?? null;
}

// Fetch all words linked to a morpheme
async function fetchWordsForMorpheme(morphemeId) {
    const directRes = await fetch(`${API_BASE_URL}/api/morphemes/${encodeURIComponent(morphemeId)}/words`);
    if (directRes.ok) {
        return await directRes.json();
    }
    throw new Error(`HTTP ${directRes.status}`);
}

async function fetchMorphemesForWord(wordId) {
    const res = await fetch(`${API_BASE_URL}/api/words/${encodeURIComponent(wordId)}/morphemes`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
}

async function refreshSelectedMorphemeLinks() {
    const morph = getSelectedMorpheme();
    if (!morph) {
        linkedWordsForSelectedMorpheme = [];
        linkStatus.textContent = '';
        updateMatchesView();
        return;
    }
    linkStatus.style.color = 'var(--text-muted)';
    linkStatus.textContent = 'Chargement des mots liés...';
    try {
        linkedWordsForSelectedMorpheme = await fetchWordsForMorpheme(morph.id);
        linkStatus.textContent = `${linkedWordsForSelectedMorpheme.length} mot(s) lié(s) à « ${morph.morpheme} »`;
    } catch (err) {
        linkStatus.style.color = 'var(--danger)';
        linkStatus.textContent = `Erreur chargement liens : ${err.message}`;
        linkedWordsForSelectedMorpheme = [];
    }
    updateMatchesView();
}

async function handleToggleWordMorpheme(word, meta = null) {
    const morph = getSelectedMorpheme();
    if (!morph) {
        linkStatus.style.color = 'var(--danger)';
        linkStatus.textContent = 'Sélectionnez un morphème à droite pour associer ou dissocier ce mot.';
        return;
    }

    const existingLink = getLinkRecordForWord(word, meta);

    try {
        if (existingLink && existingLink.link_id) {
            linkStatus.style.color = 'var(--text-muted)';
            linkStatus.textContent = `Dissociation de « ${word} »...`;
            const res = await fetch(`${API_BASE_URL}/api/word-morphemes/${encodeURIComponent(existingLink.link_id)}`, {
                method: 'DELETE',
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            linkStatus.style.color = 'var(--entry-color)';
            linkStatus.textContent = `« ${word} » dissocié de « ${morph.morpheme} »`;
        } else {
            const wordId = resolveWordId(word, meta);
            if (!wordId) {
                linkStatus.style.color = 'var(--danger)';
                linkStatus.textContent = `« ${word} » n'a pas d'identifiant en base (chargez le dictionnaire).`;
                return;
            }
            linkStatus.style.color = 'var(--text-muted)';
            linkStatus.textContent = `Association de « ${word} »...`;
            const res = await fetch(`${API_BASE_URL}/api/words/${encodeURIComponent(wordId)}/morphemes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ morpheme_id: morph.id }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            linkStatus.style.color = 'var(--entry-color)';
            linkStatus.textContent = `« ${word} » lié à « ${morph.morpheme} »`;
        }

        await refreshSelectedMorphemeLinks();

        if (activeWordFilter && activeWordFilter.toLowerCase() === String(word).toLowerCase()) {
            const wordId = resolveWordId(word, meta);
            if (wordId) {
                linkedMorphemesForActiveWord = await fetchMorphemesForWord(wordId);
                renderActiveWordMorphemes();
            }
        }
    } catch (err) {
        linkStatus.style.color = 'var(--danger)';
        linkStatus.textContent = `Erreur : ${err.message}`;
    }
}

async function handleUnlinkByLinkId(linkId, label = '') {
    if (!linkId) return;
    linkStatus.style.color = 'var(--text-muted)';
    linkStatus.textContent = `Dissociation${label ? ` de « ${label} »` : ''}...`;
    try {
        const res = await fetch(`${API_BASE_URL}/api/word-morphemes/${encodeURIComponent(linkId)}`, {
            method: 'DELETE',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        linkStatus.style.color = 'var(--entry-color)';
        linkStatus.textContent = `Lien supprimé${label ? ` (${label})` : ''}`;
        await refreshSelectedMorphemeLinks();
        if (activeWordFilter) {
            const meta = graph.lexicon.get(activeWordFilter);
            const wordId = resolveWordId(activeWordFilter, meta);
            if (wordId) {
                linkedMorphemesForActiveWord = await fetchMorphemesForWord(wordId);
                renderActiveWordMorphemes();
            }
        }
    } catch (err) {
        linkStatus.style.color = 'var(--danger)';
        linkStatus.textContent = `Erreur de dissociation : ${err.message}`;
    }
}

function renderActiveWordMorphemes() {
    if (!activeWordFilter) {
        wordLinkedMorphemesBox.style.display = 'none';
        wordLinkedMorphemesBox.innerHTML = '';
        return;
    }
    const meta = graph.lexicon.get(activeWordFilter);
    const wordId = resolveWordId(activeWordFilter, meta);
    if (!wordId) {
        wordLinkedMorphemesBox.style.display = 'none';
        return;
    }
    wordLinkedMorphemesBox.style.display = 'block';
    let html = `<div class="occ-card"><div style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 0.25rem;">Morphèmes liés à ce mot :</div><div class="linked-chips">`;
    if (!linkedMorphemesForActiveWord.length) {
        html += `<span style="color: var(--text-muted); font-size: 0.74rem;">Aucun morphème lié.</span>`;
    } else {
        for (const m of linkedMorphemesForActiveWord) {
            html += `
                <span class="link-chip" data-link-id="${m.link_id}">
                    <span>${escapeHtml(m.morpheme)} <em style="color: var(--text-muted);">(${escapeHtml(m.type)})</em></span>
                    <button type="button" class="unlink-btn" title="Dissocier ce morphème">×</button>
                </span>
            `;
        }
    }
    html += `</div></div>`;
    wordLinkedMorphemesBox.innerHTML = html;
    wordLinkedMorphemesBox.querySelectorAll('.unlink-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const chip = btn.closest('.link-chip');
            const linkId = chip?.dataset.linkId;
            await handleUnlinkByLinkId(linkId, activeWordFilter);
        });
    });
}

function applyMatchCardLinkState(card, word, meta) {
    const selectedMorph = getSelectedMorpheme();
    card.classList.remove('match-interactive', 'linked');
    card.title = '';

    const existingBadge = card.querySelector('.match-link-badge');
    if (existingBadge) existingBadge.remove();

    if (!selectedMorph) return;

    const isLinked = Boolean(getLinkRecordForWord(word, meta));
    card.classList.add('match-interactive');

    const badge = document.createElement('span');
    badge.className = 'match-link-badge';

    if (isLinked) {
        card.classList.add('linked');
        badge.textContent = 'Lié';
        card.title = `Lié à « ${selectedMorph.morpheme} » — cliquer pour dissocier`;
    } else {
        badge.textContent = 'Non lié';
        card.title = `Non lié à « ${selectedMorph.morpheme} » — cliquer pour associer`;
    }

    const topRow = card.querySelector('.occ-card-top');
    if (topRow) {
        topRow.appendChild(badge);
    }

    card.addEventListener('click', async () => {
        await handleToggleWordMorpheme(word, meta);
    });
}

function updateMatchesView() {
    const matchesList = document.getElementById('matchesList');
    const matchesHeading = document.getElementById('matchesHeading');
    if (activePattern) {
        wordLinkedMorphemesBox.style.display = 'none';
        const occs = graph.findPatternOccurrences(activePattern);
        matchesHeading.textContent = `Motif « ${activePattern} » (${occs.length} correspondances)`;
        renderOccurrences(occs);
    } else if (activeWordFilter && graph.lexicon.has(activeWordFilter)) {
        const meta = graph.lexicon.get(activeWordFilter);
        matchesHeading.textContent = `Mot : ${activeWordFilter}`;
        matchesList.innerHTML = '';
        const card = document.createElement('div');
        card.className = 'occ-card';
        card.innerHTML = `
            <div class="occ-card-top">
                <div class="occ-word">${escapeHtml(activeWordFilter)}</div>
            </div>
            ${meta?.french ? `<div class="occ-gloss">${escapeHtml(meta.french)} ${meta.type ? `(${escapeHtml(meta.type)})` : ''}</div>` : ''}
            ${meta?.source ? `<div class="occ-ctx">${escapeHtml(meta.source)}</div>` : ''}
        `;
        applyMatchCardLinkState(card, activeWordFilter, meta);
        matchesList.appendChild(card);
        renderActiveWordMorphemes();
    } else {
        wordLinkedMorphemesBox.style.display = 'none';
        matchesHeading.textContent = 'Mots et contextes correspondants';
        matchesList.innerHTML = '<span style="color: var(--text-muted); font-size: 0.78rem;">Sélectionnez un motif, un morphème ou un mot pour afficher les contextes correspondants.</span>';
    }
}

function renderOccurrences(occs) {
    const matchesList = document.getElementById('matchesList');
    matchesList.innerHTML = '';
    if (occs.length === 0) {
        matchesList.innerHTML = '<span style="color: var(--text-muted); font-size: 0.78rem;">Aucun mot correspondant.</span>';
        return;
    }
    occs.slice(0, 100).forEach(o => {
        const meta = graph.lexicon.get(o.word);
        const matchText = o.match !== undefined ? o.match : activePattern;
        const div = document.createElement('div');
        div.className = 'occ-card';
        div.innerHTML = `
            <div class="occ-card-top">
                <div class="occ-ctx">${escapeHtml(o.left)}<mark>${escapeHtml(matchText)}</mark>${escapeHtml(o.right)}</div>
            </div>
            ${meta?.french ? `<div class="occ-gloss">${escapeHtml(meta.french)} ${meta.type ? `[${escapeHtml(meta.type)}]` : ''}</div>` : ''}
            ${meta?.source ? `<div class="occ-ctx">${escapeHtml(meta.source)}</div>` : ''}
        `;
        applyMatchCardLinkState(div, o.word, meta);
        matchesList.appendChild(div);
    });
}

function updateWordList() {
    const words = graph.getAllWords();
    wordCountEl.textContent = words.length;
    wordListEl.innerHTML = '';
    words.forEach(word => {
        const li = document.createElement('li');
        li.className = `word-chip ${activeWordFilter === word ? 'active' : ''}`;
        li.innerHTML = `<span>${escapeHtml(word)}</span><span class="del-btn" title="Supprimer">×</span>`;
        li.addEventListener('click', async (e) => {
            if (e.target.classList.contains('del-btn')) {
                graph.removeWord(word);
                if (activeWordFilter === word) {
                    activeWordFilter = null;
                    linkedMorphemesForActiveWord = [];
                }
                statusMsg.textContent = `« ${word} » supprimé`;
                render();
            } else {
                activePattern = '';
                patternInput.value = '';
                patternStatus.textContent = '';
                if (activeWordFilter === word) {
                    activeWordFilter = null;
                    linkedMorphemesForActiveWord = [];
                    render();
                } else {
                    activeWordFilter = word;
                    const meta = graph.lexicon.get(word);
                    const wordId = resolveWordId(word, meta);
                    if (wordId) {
                        try {
                            linkedMorphemesForActiveWord = await fetchMorphemesForWord(wordId);
                        } catch (_) {
                            linkedMorphemesForActiveWord = [];
                        }
                    } else {
                        linkedMorphemesForActiveWord = [];
                    }
                    render();
                }
            }
        });
        wordListEl.appendChild(li);
    });
}

function updateRecurringPatterns() {
    const minFreq = Math.max(2, parseInt(minFreqInput.value, 10) || 2);
    const candidates = graph.discoverRecurringPatterns(2, 6, minFreq);
    patternListEl.innerHTML = '';
    if (candidates.length === 0) {
        patternListEl.innerHTML = '<span style="color: var(--text-muted); font-size: 0.78rem;">Aucune sous-chaîne récurrente trouvée à ce seuil.</span>';
        return;
    }
    candidates.forEach(cand => {
        const div = document.createElement('div');
        div.className = `pattern-item ${activePattern === cand.pattern ? 'active' : ''}`;
        div.innerHTML = `
            <span class="pattern-str">${escapeHtml(cand.pattern)}</span>
            <span class="pattern-meta">${cand.wordCount} mots</span>
        `;
        div.addEventListener('click', () => {
            activeWordFilter = null;
            linkedMorphemesForActiveWord = [];
            activePattern = activePattern === cand.pattern ? '' : cand.pattern;
            patternInput.value = activePattern;
            patternStatus.textContent = activePattern ? `Mise en surbrillance de « ${activePattern} »` : '';
            render();
        });
        patternListEl.appendChild(div);
    });
}

// ---------------------------------------------------------
// Morpheme CRUD & Search Handlers
// ---------------------------------------------------------
function resetMorphemeForm() {
    editingMorphemeId = null;
    morphFormToken.value = '';
    morphFormType.value = '';
    morphFormDesc.value = '';
    morphSaveBtn.textContent = 'Ajouter un morphème';
    morphCancelEditBtn.style.display = 'none';
}

function startEditMorpheme(item) {
    editingMorphemeId = item.id;
    morphemeStore.selectedId = item.id;
    morphFormToken.value = item.morpheme || '';
    morphFormType.value = item.type || '';
    morphFormDesc.value = item.description || '';
    morphSaveBtn.textContent = 'Enregistrer les modifications';
    morphCancelEditBtn.style.display = 'inline-block';
    renderMorphemeList();
    refreshSelectedMorphemeLinks();
}

function renderMorphemeList() {
    morphemeListEl.innerHTML = '';
    if (!morphemeStore.items.length) {
        morphemeListEl.innerHTML = '<span style="color: var(--text-muted); font-size: 0.76rem;">Aucun morphème trouvé.</span>';
        return;
    }
    morphemeStore.items.forEach(item => {
        const card = document.createElement('div');
        card.className = `morpheme-card ${morphemeStore.selectedId === item.id ? 'selected' : ''}`;
        card.innerHTML = `
            <div class="morpheme-header">
                <span class="morpheme-token">${escapeHtml(item.morpheme)}</span>
                <span class="morpheme-type-badge">${escapeHtml(item.type)}</span>
            </div>
            <div class="morpheme-desc">${escapeHtml(item.description)}</div>
            <div class="morpheme-actions">
                <button type="button" class="secondary edit-morph-btn">Modifier</button>
                <button type="button" class="danger del-morph-btn">Supprimer</button>
            </div>
        `;
        card.addEventListener('click', async (e) => {
            if (e.target.closest('button')) return;
            morphemeStore.selectedId = item.id;
            const cleanToken = String(item.morpheme || '').replace(/^-|-$/g, '').trim().toLowerCase();
            if (cleanToken) {
                activeWordFilter = null;
                linkedMorphemesForActiveWord = [];
                activePattern = cleanToken;
                patternInput.value = cleanToken;
                patternStatus.textContent = `Suivi du morphème « ${cleanToken} »`;
                render();
            }
            renderMorphemeList();
            await refreshSelectedMorphemeLinks();
        });
        card.querySelector('.edit-morph-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            startEditMorpheme(item);
        });
        card.querySelector('.del-morph-btn').addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
                morphStatus.style.color = 'var(--text-muted)';
                morphStatus.textContent = `Suppression de « ${item.morpheme} »...`;
                await morphemeStore.delete(item.id);
                if (editingMorphemeId === item.id) {
                    resetMorphemeForm();
                }
                if (morphemeStore.selectedId === item.id) {
                    morphemeStore.selectedId = null;
                    linkedWordsForSelectedMorpheme = [];
                    linkStatus.textContent = '';
                    updateMatchesView();
                }
                morphStatus.style.color = 'var(--entry-color)';
                morphStatus.textContent = `« ${item.morpheme} » supprimé`;
                renderMorphemeList();
            } catch (err) {
                morphStatus.style.color = 'var(--danger)';
                morphStatus.textContent = `Erreur de suppression : ${err.message}`;
            }
        });
        morphemeListEl.appendChild(card);
    });
}

async function handleSearchMorphemes() {
    const q = morphSearchInput.value.trim();
    const type = morphTypeFilterInput.value.trim();
    try {
        morphStatus.style.color = 'var(--text-muted)';
        morphStatus.textContent = 'Recherche de morphèmes...';
        await morphemeStore.refresh({ q, type });
        morphStatus.style.color = 'var(--text-muted)';
        morphStatus.textContent = `${morphemeStore.items.length} morphème(s) trouvé(s)`;
        renderMorphemeList();
        await refreshSelectedMorphemeLinks();
    } catch (err) {
        morphStatus.style.color = 'var(--danger)';
        morphStatus.textContent = `Erreur de recherche : ${err.message}`;
    }
}

async function handleSaveMorpheme() {
    const morpheme = morphFormToken.value.trim();
    const type = morphFormType.value.trim();
    const description = morphFormDesc.value.trim();
    if (!morpheme || !type || !description) {
        morphStatus.style.color = 'var(--danger)';
        morphStatus.textContent = 'Le morphème, le type et la description sont requis.';
        return;
    }
    morphSaveBtn.disabled = true;
    try {
        if (editingMorphemeId !== null) {
            morphStatus.textContent = 'Mise à jour du morphème...';
            await morphemeStore.edit(editingMorphemeId, { morpheme, type, description });
            morphStatus.style.color = 'var(--entry-color)';
            morphStatus.textContent = `« ${morpheme} » mis à jour`;
            resetMorphemeForm();
        } else {
            morphStatus.textContent = 'Ajout du morphème...';
            await morphemeStore.create({ morpheme, type, description });
            morphStatus.style.color = 'var(--entry-color)';
            morphStatus.textContent = `« ${morpheme} » ajouté`;
            resetMorphemeForm();
        }
        renderMorphemeList();
        await refreshSelectedMorphemeLinks();
    } catch (err) {
        morphStatus.style.color = 'var(--danger)';
        morphStatus.textContent = `Erreur d'enregistrement : ${err.message}`;
    } finally {
        morphSaveBtn.disabled = false;
    }
}

morphSearchBtn.addEventListener('click', handleSearchMorphemes);
morphSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearchMorphemes();
});
morphTypeFilterInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearchMorphemes();
});
morphSaveBtn.addEventListener('click', handleSaveMorpheme);
morphCancelEditBtn.addEventListener('click', () => {
    resetMorphemeForm();
    morphStatus.textContent = 'Modification annulée';
    renderMorphemeList();
});

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Lexicon Actions
function handleAddWord() {
    const raw = wordInput.value.trim();
    if (!raw) return;
    const norm = raw.toLowerCase();
    graph.addWord(norm, { raw });
    wordInput.value = '';
    statusMsg.textContent = `« ${norm} » ajouté`;
    render();
}

function handleRemoveWord() {
    const raw = wordInput.value.trim().toLowerCase();
    if (!raw) return;
    const ok = graph.removeWord(raw);
    statusMsg.textContent = ok ? `« ${raw} » supprimé` : `« ${raw} » introuvable`;
    wordInput.value = '';
    render();
}

document.getElementById('addBtn').addEventListener('click', handleAddWord);
wordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleAddWord();
});
document.getElementById('removeBtn').addEventListener('click', handleRemoveWord);

document.getElementById('clearBtn').addEventListener('click', () => {
    GraphNode.nextId = 0;
    graph = new WordPatternGraph();
    activePattern = '';
    activeWordFilter = null;
    linkedMorphemesForActiveWord = [];
    patternInput.value = '';
    statusMsg.textContent = 'Lexique effacé';
    seedStatus.textContent = '';
    patternStatus.textContent = '';
    render();
});

patternInput.addEventListener('input', () => {
    activeWordFilter = null;
    linkedMorphemesForActiveWord = [];
    activePattern = patternInput.value.trim().toLowerCase();
    const occs = graph.findPatternOccurrences(activePattern);
    patternStatus.textContent = activePattern ? `${occs.length} occurrence(s)` : '';
    render();
});

document.getElementById('clearPatternBtn').addEventListener('click', () => {
    activePattern = '';
    activeWordFilter = null;
    linkedMorphemesForActiveWord = [];
    patternInput.value = '';
    patternStatus.textContent = '';
    render();
});

document.getElementById('scanPatternsBtn').addEventListener('click', () => {
    updateRecurringPatterns();
});

async function fetchDbWordsList() {
    const res = await fetch(ABENAKI_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Tableau JSON attendu');
    return data.filter(item => item && typeof item.abenaki === 'string' && item.abenaki.trim());
}

async function seedFromAbenakiApi() {
    seedAbenakiBtn.disabled = true;
    seedStatus.style.color = 'var(--text-muted)';
    seedStatus.textContent = 'Récupération des entrées abénaquises...';

    try {
        const data = await fetchDbWordsList();
        dbWords = data;

        GraphNode.nextId = 0;
        graph = new WordPatternGraph();
        let count = 0;

        for (const item of data) {
            const word = item.abenaki.trim().toLowerCase();
            if (word) {
                graph.addWord(word, {
                    id: item.id,
                    french: item.french || '',
                    type: item.type || '',
                    source: item.source || '',
                    raw: item.abenaki
                });
                count++;
            }
        }

        activePattern = '';
        activeWordFilter = null;
        linkedMorphemesForActiveWord = [];
        patternInput.value = '';
        seedStatus.style.color = 'var(--entry-color)';
        seedStatus.textContent = `${count} entrées abénaquises chargées`;
        render();
    } catch (err) {
        seedStatus.style.color = 'var(--danger)';
        seedStatus.textContent = `Erreur API : ${err.message}`;
    } finally {
        seedAbenakiBtn.disabled = false;
    }
}

seedAbenakiBtn.addEventListener('click', seedFromAbenakiApi);

// Boot
handleSearchMorphemes();
fetchDbWordsList()
    .then(list => {
        dbWords = list;
    })
    .catch(() => {});