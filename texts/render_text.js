function loadAndRenderText(path)
{
    async function loadAndRenderTextAsync(path) {
        const title = document.getElementById('text-title');
        const textContentDiv = document.getElementById('text-content');

        try {
            // Fetch the external text file (assuming it is in the same directory)
            const response = await fetch(path);
            if (!response.ok) {
                throw new Error('Failed to load ' + path);
            }
            const rawText = await response.text();

            // Split on new lines.
            sentences = rawText.split('\n').map(s => s.trim()).filter(s => s.length > 0);
            title.textContent = sentences.shift();

            // Render each sentence in a paragraph tag to force a single line break
            textContentDiv.innerHTML = '';
            sentences.forEach(sentence => {
                const p = document.createElement('p');
                p.textContent = sentence.trim();
                textContentDiv.appendChild(p);
            });

        } catch (error) {
            textContentDiv.textContent = 'Error loading text: ' + error.message;
        }
    }

    // Run the function when the page is fully loaded
    document.addEventListener('DOMContentLoaded', loadAndRenderTextAsync(path));
}