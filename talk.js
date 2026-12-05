/**
 * Plays sound files sequentially for each word in a string.
 *
 * @param {string} text - Space-separated words to speak.
 * @param {Record<string, string>} soundMap - Map of lowercase word -> sound file path (e.g. { "nisinska": "sounds/nisinska.wav" }).
 * @param {Object} [options]
 * @param {boolean} [options.skipMissing=true] - Skip words without a sound entry instead of throwing.
 * @param {number} [options.gapMs=0] - Optional pause (in ms) between words.
 * @returns {Promise<void>} Resolves when all sounds finish playing.
 */
async function playWordsInSequence(text, soundMap, { skipMissing = true, gapMs = 0 } = {}) {
    if (!text || typeof text !== "string") return;

    const words = text.trim().split(/\s+/).filter(Boolean);

    for (let i = 0; i < words.length; i++) {
        const key = words[i].toLowerCase();
        const src = soundMap[key];

        if (!src) {
            if (skipMissing) {
                console.warn(`No sound found for word: "${words[i]}"`);
                continue;
            }
            throw new Error(`No sound found for word: "${words[i]}"`);
        }

        await new Promise((resolve) => {
            const audio = new Audio(src);

            const cleanupAndResolve = () => {
                audio.onended = null;
                audio.onerror = null;
                resolve();
            };

            audio.onended = cleanupAndResolve;
            audio.onerror = (err) => {
                console.warn(`Failed to play audio "${src}" for "${words[i]}":`, err);
                cleanupAndResolve();
            };

            audio.play().catch((playErr) => {
                console.warn(`Playback blocked or failed for "${src}":`, playErr);
                cleanupAndResolve();
            });
        });

        if (gapMs > 0 && i < words.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, gapMs));
        }
    }
}

// Shared playback queue so consecutive calls run one after another
let speechQueue = Promise.resolve();

function enqueueSpeech(taskFn) {
    speechQueue = speechQueue
        .catch(() => {}) // Keep queue alive even if an earlier task warned/errored
        .then(taskFn);
    return speechQueue;
}

function Pause(ms) {
    return enqueueSpeech(() => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms || 0))));
}

function SayNumber(number, gapInMs = 0) {
    const soundFiles = [
        "/sounds/numbers/taba.wav",
        "/sounds/numbers/pazokw.wav",
        "/sounds/numbers/nis.wav",
        "/sounds/numbers/nas.wav",
        "/sounds/numbers/iaw.wav",
        "/sounds/numbers/n8lan.wav",
        "/sounds/numbers/ngwed8s.wav",
        "/sounds/numbers/t8baw8s.wav",
        "/sounds/numbers/ns8zek.wav",
        "/sounds/numbers/noliwi.wav",
        "/sounds/numbers/mdala.wav",
        "/sounds/numbers/ngwed8kaw.wav",
        "/sounds/numbers/nis8kaw.wav",
        "/sounds/numbers/nas8kaw.wav",
        "/sounds/numbers/iaw8kaw.wav",
        "/sounds/numbers/n8nn8kaw.wav",
        "/sounds/numbers/nisinska.wav",
        "/sounds/numbers/nasinska.wav",
        "/sounds/numbers/iawinska.wav",
        "/sounds/numbers/n8nninska.wav",
        "/sounds/numbers/kasinska.wav",
        "/sounds/numbers/ngwedatgwa.wav",
        "/sounds/numbers/nisatgwa.wav",
        "/sounds/numbers/nasatgwa.wav",
        "/sounds/numbers/iawatgwa.wav",
        "/sounds/numbers/n8nnatgwa.wav",
        "/sounds/numbers/kasatgwa.wav",
        "/sounds/numbers/ngwed8mkwaki.wav",
        "/sounds/numbers/nis8mkwaki.wav",
        "/sounds/numbers/nas8mkwaki.wav",
        "/sounds/numbers/iaw8mkwaki.wav",
        "/sounds/numbers/n8nn8mkwaki.wav",
        "/sounds/numbers/kas8mkwaki.wav",
        "/sounds/numbers/kas8kaw.wav",        
    ];

    return Say(soundFiles, number, gapInMs);
}

function SayLetter(letter, gapInMs = 0) {
    const soundFiles = [
        "/sounds/letters/p.wav",
        "/sounds/letters/i.wav",
        "/sounds/letters/n.wav",
        "/sounds/letters/g.wav",
        "/sounds/letters/o.wav",
    ];

    return Say(soundFiles, letter, gapInMs);
}

function Say(soundFiles, word, gapInMs = 0) {
    if (!word || typeof word !== "string") return speechQueue;

    const wordSoundMap = Object.fromEntries(
        soundFiles.map((path) => {
            const fileName = path.split("/").pop().replace(/\.[^/.]+$/, "").toLowerCase();
            return [fileName, path];
        })
    );

    return enqueueSpeech(() =>
        playWordsInSequence(word.toLowerCase(), wordSoundMap, { gapMs: gapInMs })
    );
}