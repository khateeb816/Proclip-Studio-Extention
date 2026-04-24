// Background service worker for Proclip Studio Extension
console.log('Proclip Studio Background Service Worker Initialized');

// Listen for installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed');
});

// Message listener for health checks and form fetching
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'ping') {
        sendResponse({ status: 'ok' });
    } else if (request.action === 'fetchFormFields') {
        fetchFormFields(request.url).then(sendResponse).catch(err => sendResponse({ error: err.message }));
        return true;
    }
    return true;
});

async function fetchFormFields(formUrl) {
    try {
        const response = await fetch(formUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}: Could not load form page.`);
        const html = await response.text();
        
        // Use a broad match to capture the full JSON blob (which can be large)
        const match = html.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
        if (!match) {
            // Fallback: try simpler pattern
            const match2 = html.match(/FB_PUBLIC_LOAD_DATA_ = (.*)/);
            if (!match2) throw new Error("Could not find form data. Make sure the form is public and the URL is correct.");
            var rawJson = match2[1].replace(/;$/, '');
            var data = JSON.parse(rawJson);
        } else {
            var data = JSON.parse(match[1]);
        }
        
        const fields = [];
        
        // Google Forms FB_PUBLIC_LOAD_DATA_ structure:
        // data[1][1] = array of question items
        // q[1]       = question label (string)
        // q[3]       = question type (0=short, 1=paragraph, 2=radio, etc.)
        // q[4]       = array of input groups
        // q[4][0][0] = entry ID (a number, e.g. 123456789)
        const questionList = data[1][1];
        questionList.forEach(q => {
            const label = q[1];
            const itemType = q[3];
            
            if (q[4] && Array.isArray(q[4])) {
                for (const inputGroup of q[4]) {
                    // Entry ID is a NUMBER at index 0, not an array
                    if (inputGroup && typeof inputGroup[0] === 'number') {
                        const entryId = `entry.${inputGroup[0]}`;
                        fields.push({ 
                            label: label || "Untitled Question", 
                            id: entryId,
                            type: itemType 
                        });
                        break;
                    }
                }
            }
        });
        
        // Also find formResponse URL
        const formIdMatch = html.match(/\/forms\/d\/e\/(.*?)\//);
        const formResponseUrl = formIdMatch 
            ? `https://docs.google.com/forms/d/e/${formIdMatch[1]}/formResponse`
            : formUrl.replace(/viewform|edit/, 'formResponse');

        return { fields, formResponseUrl };
    } catch (error) {
        console.error("Form fetch error:", error);
        throw error;
    }
}
