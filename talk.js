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

        await new Promise((resolve, reject) => {
            const audio = new Audio(src);

            const cleanupAndResolve = () => {
                audio.onended = null;
                audio.onerror = null;
                resolve();
            };

            audio.onended = cleanupAndResolve;
            audio.onerror = (err) => {
                console.warn(`Failed to play audio "${src}" for "${words[i]}":`, err);
                cleanupAndResolve(); // Continue sequence even if one file fails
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