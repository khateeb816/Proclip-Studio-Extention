// Proclip Studio Content Script - Link Extraction Engine

let isScraping = false;
let collectedLinks = new Set();
let scrapingButton = null;
let tipBanner = null;
let scrapingOverlay = null;

const sleep = ms => new Promise(r => setTimeout(r, ms));

// UI Injection
function injectUI() {
    if (document.getElementById('proclip-scrapper-btn')) return;

    // Create Button
    scrapingButton = document.createElement('div');
    scrapingButton.id = 'proclip-scrapper-btn';
    scrapingButton.innerHTML = `
        <div class="proclip-btn-content">
            <span class="proclip-icon">▶</span>
            <span class="proclip-text">Start Scraping</span>
            <span class="proclip-count">(0)</span>
        </div>
    `;

    // Inline Styles for isolation
    const style = document.createElement('style');
    style.textContent = `
        #proclip-scrapper-btn {
            position: fixed;
            bottom: 20px;
            right: 20px;
            z-index: 999999;
            background: linear-gradient(135deg, #6366f1 0%, #a855f7 100%);
            color: white;
            padding: 12px 20px;
            border-radius: 50px;
            cursor: pointer;
            font-family: 'Inter', system-ui, sans-serif;
            font-weight: 600;
            box-shadow: 0 4px 20px rgba(0,0,0,0.3);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            user-select: none;
            display: flex;
            align-items: center;
            gap: 10px;
            border: 1px solid rgba(255,255,255,0.2);
        }
        #proclip-scrapper-btn:hover {
            transform: translateY(-3px) scale(1.02);
            box-shadow: 0 6px 25px rgba(99, 102, 241, 0.4);
        }
        #proclip-scrapper-btn.active {
            background: linear-gradient(135deg, #ef4444 0%, #f97316 100%);
        }
        .proclip-icon { font-size: 1.2em; }
        .proclip-count { opacity: 0.9; font-variant-numeric: tabular-nums; }
        
        #proclip-tip-banner {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            background: #fbbf24;
            color: #78350f;
            padding: 10px;
            text-align: center;
            z-index: 1000000;
            font-weight: bold;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            display: none;
        }
            
        #proclip-scraping-overlay {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(15, 23, 42, 0.95);
            backdrop-filter: blur(12px);
            color: white;
            padding: 30px 50px;
            border-radius: 24px;
            z-index: 1000001;
            text-align: center;
            border: 1px solid rgba(255,255,255,0.1);
            box-shadow: 0 25px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(99, 102, 241, 0.4);
            display: none;
            pointer-events: none;
            animation: proclip-pulse 2s infinite ease-in-out;
        }
        @keyframes proclip-pulse {
            0% { transform: translate(-50%, -50%) scale(1); }
            50% { transform: translate(-50%, -50%) scale(1.02); }
            100% { transform: translate(-50%, -50%) scale(1); }
        }
        #proclip-scraping-overlay h2 {
            margin: 0 0 12px 0;
            background: linear-gradient(to right, #818cf8, #c084fc);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            font-size: 1.8rem;
            font-weight: 800;
            letter-spacing: -0.02em;
        }
        #proclip-scraping-overlay p {
            margin: 0;
            opacity: 0.9;
            font-size: 1.1rem;
            color: #94a3b8;
            font-weight: 500;
        }
    `;
    document.head.appendChild(style);

    scrapingButton.onclick = toggleScraping;
    document.body.appendChild(scrapingButton);

    // Tip Banner
    tipBanner = document.createElement('div');
    tipBanner.id = 'proclip-tip-banner';
    tipBanner.innerHTML = '⚠️ Tip: Please enable Developer Mode or allow scripts for full functionality in Chrome Extensions settings.';
    document.body.appendChild(tipBanner);

    // Scraping Overlay
    scrapingOverlay = document.createElement('div');
    scrapingOverlay.id = 'proclip-scraping-overlay';
    scrapingOverlay.innerHTML = `
        <h2>Scraping in Progress...</h2>
        <p>Stay on this page to avoid errors and ensure all videos are captured.</p>
    `;
    document.body.appendChild(scrapingOverlay);

    checkDeveloperMode();
}

function checkDeveloperMode() {
    // Check if we can reach the background script
    try {
        chrome.runtime.sendMessage({ action: 'ping' }, (response) => {
            if (chrome.runtime.lastError || !response) {
                console.warn('Proclip: Could not connect to background script. Extension might be restricted.');
                tipBanner.style.display = 'block';
            } else {
                tipBanner.style.display = 'none';
            }
        });
    } catch (e) {
        tipBanner.style.display = 'block';
    }
}

function updateButtonUI() {
    if (!scrapingButton) return;
    const text = isScraping ? 'Stop Scraping' : 'Start Scraping';
    const icon = isScraping ? '■' : '▶';
    scrapingButton.querySelector('.proclip-text').innerText = text;
    scrapingButton.querySelector('.proclip-icon').innerText = icon;
    scrapingButton.querySelector('.proclip-count').innerText = `(${collectedLinks.size})`;
    
    if (isScraping) {
        scrapingButton.classList.add('active');
        scrapingOverlay.style.display = 'block';
    } else {
        scrapingButton.classList.remove('active');
        scrapingOverlay.style.display = 'none';
    }
}

function exportToCSV() {
    if (collectedLinks.size === 0) return;

    const host = window.location.hostname;
    let rows = [];
    
    // Header based on platform or default
    if (host.includes('facebook.com')) {
        rows.push(["S.No", "Video URL", "Published", "Duration"]);
    } else if (host.includes('instagram.com')) {
        rows.push(["S.No", "Post Link", "Timestamp", "Is Video"]);
    } else {
        rows.push(["S.No", "URL"]);
    }

    let i = 1;
    collectedLinks.forEach(item => {
        if (typeof item === 'string') {
            rows.push([i++, item]);
        } else {
            // It's an object with metadata
            if (host.includes('facebook.com')) {
                rows.push([i++, item.url, `"${item.date || ''}"`, item.duration || '']);
            } else if (host.includes('instagram.com')) {
                rows.push([i++, item.url, item.timestamp || '', item.isVideo || '']);
            } else {
                rows.push([i++, item.url]);
            }
        }
    });

    const csvContent = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const filename = `proclip_${host.replace('www.', '').split('.')[0]}_export_${Date.now()}.csv`;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function toggleScraping() {
    if (isScraping) {
        isScraping = false;
        exportToCSV();
    } else {
        startScraping();
        
    }
}

function getVisibleLinks() {
    const links = new Set();
    const host = window.location.hostname;

    if (host.includes('youtube.com')) {
        const containers = document.querySelectorAll(
            'ytd-rich-grid-media, ytd-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer, ' +
            'ytm-shorts-lockup-view-model, ytd-shorts-video-renderer, ytm-reel-item-renderer'
        );
        
        containers.forEach(container => {
            if (container.offsetWidth === 0 && container.offsetHeight === 0) return;
            container.querySelectorAll('a[href*="/watch?v="], a[href*="/shorts/"]').forEach(a => {
                const href = a.getAttribute('href') || '';
                const fullUrl = href.startsWith('http') ? href : window.location.origin + href;
                const match = fullUrl.match(/(?:v=|\/shorts\/)([a-zA-Z0-9_-]{11})/);
                if (match) {
                    const id = match[1];
                    let exists = false;
                    collectedLinks.forEach(l => { if(l.id === id || (l.url && l.url.includes(id))) exists = true; });
                    links.forEach(l => { if(l.id === id || (l.url && l.url.includes(id))) exists = true; });
                    if (!exists) {
                        links.add({
                            id: id,
                            url: fullUrl.includes('/shorts/') ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`
                        });
                    }
                }
            });
        });
    } else if (host.includes('tiktok.com')) {
        const postItems = document.querySelectorAll('div[data-e2e="user-post-item"], div[data-e2e="recommend-list-item-container"]');
        const target = postItems.length > 0 ? Array.from(postItems) : [document];

        target.forEach(container => {
            container.querySelectorAll('a[href*="/video/"]').forEach(a => {
                const match = a.href.match(/\/video\/(\d+)/);
                if (match) {
                    const videoId = match[1];
                    let exists = false;
                    collectedLinks.forEach(l => { if(l.id === videoId || (l.url && l.url.includes(videoId))) exists = true; });
                    links.forEach(l => { if(l.id === videoId || (l.url && l.url.includes(videoId))) exists = true; });
                    if (!exists) {
                        const usernameMatch = a.href.match(/@([a-zA-Z0-9._-]+)/);
                        const user = usernameMatch ? usernameMatch[1] : 'user';
                        links.add({
                            id: videoId,
                            url: `https://www.tiktok.com/@${user}/video/${videoId}`
                        });
                    }
                }
            });
        });
    } else if (host.includes('instagram.com')) {
        const gridItems = document.querySelectorAll('article div._ac7v, div._imagina_item, a[href*="/reels/"], a[href*="/p/"]');
        gridItems.forEach(item => {
            const anchors = item.tagName === 'A' ? [item] : item.querySelectorAll('a');
            anchors.forEach(a => {
                const match = a.href.match(/\/(p|reels|reel)\/([A-Za-z0-9_-]+)/);
                if (match) {
                    const code = match[2];
                    let exists = false;
                    collectedLinks.forEach(l => { if(l.id === code || (l.url && l.url.includes(code))) exists = true; });
                    links.forEach(l => { if(l.id === code || (l.url && l.url.includes(code))) exists = true; });
                    if (!exists) links.add({ id: code, url: `https://www.instagram.com/p/${code}/` });
                }
            });
        });
    } else if (host.includes('facebook.com')) {
        const containers = document.querySelectorAll('div[role="main"], div[role="gridcell"], div[data-pagelet="ProfileTimeline"], div[data-pagelet="FBFeed"]');
        const target = containers.length > 0 ? Array.from(containers) : [document];
        
        target.forEach(c => {
            c.querySelectorAll('a[href*="/reel/"], a[href*="/watch/?v="], a[href*="/videos/"]').forEach(anchor => {
                const reelMatch = anchor.href.match(/\/reel\/(\d+)/);
                const watchMatch = anchor.href.match(/v=(\d+)/);
                const videoMatch = anchor.href.match(/\/videos\/(\d+)/);
                const id = (reelMatch ? reelMatch[1] : (watchMatch ? watchMatch[1] : (videoMatch ? videoMatch[1] : null)));
                
                if (id) {
                    let exists = false;
                    collectedLinks.forEach(l => { if(l.id === id || (l.url && l.url.includes(id))) exists = true; });
                    links.forEach(l => { if(l.id === id || (l.url && l.url.includes(id))) exists = true; });
                    if (!exists) {
                        // Extract metadata
                        const tile = anchor.closest('div[role="gridcell"]') || anchor.parentElement;
                        let date = "";
                        let duration = "";
                        if (tile) {
                            const abbr = tile.querySelector("abbr");
                            if (abbr) date = abbr.getAttribute("aria-label") || "";
                            const durMatch = tile.innerText.match(/\b\d{1,2}:\d{2}\b/);
                            if (durMatch) duration = durMatch[0];
                        }

                        links.add({
                            id: id,
                            url: reelMatch ? `https://www.facebook.com/reel/${id}` : `https://www.facebook.com/watch/?v=${id}`,
                            date: date,
                            duration: duration
                        });
                    }
                }
            });
        });
    }

    return links;
}

// Initialize with settings check
async function initializeScrapper() {
    const data = await chrome.storage.local.get(['isPremium', 'scraperSettings']);
    const isPremium = data.isPremium === true;
    const settings = data.scraperSettings || {
        youtube: true,
        instagram: true,
        tiktok: true,
        facebook: true
    };

    const host = window.location.hostname;
    let enabled = false;

    if (host.includes('youtube.com') && settings.youtube) enabled = true;
    if (host.includes('instagram.com') && settings.instagram) enabled = true;
    if (host.includes('tiktok.com') && settings.tiktok) enabled = true;
    if (host.includes('facebook.com') && settings.facebook) enabled = true;

    if (enabled && isPremium) {
        injectUI();
    } else {
        removeUI();
    }
}

function removeUI() {
    const btn = document.getElementById('proclip-scrapper-btn');
    if (btn) btn.remove();
    const overlay = document.getElementById('proclip-scraping-overlay');
    if (overlay) overlay.remove();
}

async function startScraping() {
    const data = await chrome.storage.local.get(['isPremium']);
    if (!data.isPremium) {
        alert('⭐ Premium Required: Please upgrade your account to use the Proclip Scrapper.');
        return;
    }

    if (isScraping) return;
    isScraping = true;
    collectedLinks.clear();
    updateButtonUI();

    const host = window.location.hostname;

    if (host.includes('instagram.com')) {
        await startInstagramScraping();
    } else {
        await startGenericScraping();
    }

    if (isScraping) { // If it finished automatically
        isScraping = false;
        exportToCSV();
    }
    
    // Reset overlay text for next time
    if (scrapingOverlay) {
        scrapingOverlay.querySelector('p').innerText = 'Stay on this page to avoid errors and ensure all videos are captured.';
    }
    updateButtonUI();
}

async function startInstagramScraping() {
    // Extract username from profile URL
    const parts = window.location.pathname.split('/').filter(p => p);
    const username = parts[0];
    if (!username || parts.length > 1 && !['reels', 'tagged'].includes(parts[1])) {
        // Not a profile page? Fallback to generic or stop
        await startGenericScraping();
        return;
    }

    let maxId = null;
    let hasMore = true;

    while (hasMore && isScraping) {
        let url = `https://www.instagram.com/api/v1/feed/user/${username}/username/?count=50`;
        if (maxId) url += `&max_id=${maxId}`;

        try {
            const res = await fetch(url, {
                credentials: "include",
                headers: { "x-ig-app-id": "936619743392459" }
            });
            const data = await res.json();
            
            if (!data.items) {
                // If API fails or no items, try one scroll to see if it helps
                window.scrollTo(0, document.documentElement.scrollHeight);
                await sleep(2000);
                break;
            }

            data.items.forEach(item => {
                const link = `https://www.instagram.com/p/${item.code}/`;
                // Deduplicate by code
                let exists = false;
                collectedLinks.forEach(l => { if(l.includes(item.code)) exists = true; });
                if (!exists) collectedLinks.add(link);
            });

            updateButtonUI();
            
            if (scrapingOverlay) {
                scrapingOverlay.querySelector('p').innerText = `Collected ${collectedLinks.size} posts using API...`;
            }

            hasMore = data.more_available;
            maxId = data.next_max_id;

            await sleep(1500); // Respectful delay
        } catch (e) {
            console.error('Proclip: Instagram API error', e);
            // Fallback to generic scraping if API fails (e.g. rate limit)
            await startGenericScraping();
            break;
        }
    }
}

async function startGenericScraping() {
    let lastCount = 0;
    let stableCycles = 0;
    const maxStableCycles = 15;

    while (isScraping && stableCycles < maxStableCycles) {
        const newLinks = getVisibleLinks();
        let changed = false;
        newLinks.forEach(l => {
            if (!collectedLinks.has(l)) {
                collectedLinks.add(l);
                changed = true;
            }
        });

        if (changed) {
            stableCycles = 0;
            updateButtonUI();
        } else {
            stableCycles++;
            if (stableCycles > 5 && scrapingOverlay) {
                scrapingOverlay.querySelector('p').innerText = `Waiting for more content to load... (${stableCycles}/${maxStableCycles})`;
            }
        }

        window.scrollTo(0, document.documentElement.scrollHeight);
        const waitTime = stableCycles > 5 ? 4000 : 2500;
        await sleep(waitTime);
    }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'settingsChanged') {
        initializeScrapper();
    } else if (request.action === 'extractLinks') {
        const links = Array.from(getVisibleLinks());
        sendResponse({ links: links });
    } else if (request.action === 'startScraping') {
        startScraping().then(() => {
            sendResponse({ links: Array.from(collectedLinks) });
        });
        return true;
    } else if (request.action === 'stopScraping') {
        isScraping = false;
        exportToCSV();
        sendResponse({ links: Array.from(collectedLinks) });
    }
    return true;
});

// Initialize
initializeScrapper();
console.log('Proclip Studio Content Script Loaded');

