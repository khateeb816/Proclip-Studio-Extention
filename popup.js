// Proclip Studio Extension Popup
// DOM Elements
const loadingView = document.getElementById('loadingView');
const loginView = document.getElementById('loginView');
const appView = document.getElementById('appView');
const scrapperView = document.getElementById('scrapperView');
const submitView = document.getElementById('submitView');
const premiumView = document.getElementById('premiumView');
const premiumBadge = document.getElementById('premiumBadge');

const menuScrapper = document.getElementById('menuScrapper');
const menuSubmit = document.getElementById('menuSubmit');
const menuWebsite = document.getElementById('menuWebsite');
const backToMenu1 = document.getElementById('backToMenu1');
const backToMenu2 = document.getElementById('backToMenu2');

// Scrapper Toggles
const toggles = {
  youtube: document.getElementById('toggleYoutube'),
  instagram: document.getElementById('toggleInstagram'),
  tiktok: document.getElementById('toggleTiktok'),
  facebook: document.getElementById('toggleFacebook')
};

// Form Elements
const formUrl = document.getElementById('formUrl');
const fetchFieldsBtn = document.getElementById('fetchFieldsBtn');
const resetFormBtn = document.getElementById('resetFormBtn');
const linksArea = document.getElementById('linksArea');
const dynamicFieldsContainer = document.getElementById('dynamicFieldsContainer');
const fetchStatus = document.getElementById('fetchStatus');
const submitBtn = document.getElementById('submitBtn');
const stopSubmitBtn = document.getElementById('stopSubmitBtn');
const copyBtn = document.getElementById('copyBtn');

const progressSection = document.getElementById('progressSection');
const progressCount = document.getElementById('progressCount');
const progressFill = document.getElementById('progressFill');
const statusMessage = document.getElementById('statusMessage');

const loginBtn = document.getElementById('loginBtn');
const googleLoginBtn = document.getElementById('googleLoginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const logoutBtnPremium = document.getElementById('logoutBtnPremium');
const refreshPremiumBtn = document.getElementById('refreshPremiumBtn');

const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginError = document.getElementById('loginError');

let submissionInterrupt = false;
let currentFields = []; // { label, id, value, isRepeatable }
let resolvedFormResponseUrl = "";

// Views that should be remembered across popup reopens
const REMEMBERED_VIEWS = ['appView', 'scrapperView', 'submitView'];

// View management
function showView(viewId) {
  const views = [loadingView, loginView, appView, scrapperView, submitView, premiumView];
  views.forEach(v => {
    if (v) v.classList.remove('active');
  });
  const activeView = document.getElementById(viewId);
  if (activeView) {
    activeView.classList.add('active');
  }
  // Persist view for premium/logged-in users
  if (REMEMBERED_VIEWS.includes(viewId)) {
    chrome.storage.local.set({ lastView: viewId });
  }
}

// Menu Navigation
if (menuScrapper) menuScrapper.onclick = function () { showView('scrapperView'); };
if (menuSubmit) menuSubmit.onclick = function () { showView('submitView'); };
if (menuWebsite) menuWebsite.onclick = function () {
  chrome.tabs.create({ url: 'https://proclip-studio.vercel.app/' });
};
if (backToMenu1) backToMenu1.onclick = function () { showView('appView'); };
if (backToMenu2) backToMenu2.onclick = function () { showView('appView'); };

// Scrapper Settings Sync
async function loadScrapperSettings() {
  const data = await chrome.storage.local.get(['scraperSettings']);
  if (data.scraperSettings) {
    Object.keys(toggles).forEach(key => {
      if (toggles[key] && data.scraperSettings[key] !== undefined) {
        toggles[key].checked = data.scraperSettings[key];
      }
    });
  }
}

function saveScrapperSettings() {
  const scraperSettings = {};
  Object.keys(toggles).forEach(key => {
    if (toggles[key]) scraperSettings[key] = toggles[key].checked;
  });
  chrome.storage.local.set({ scraperSettings });
  chrome.tabs.query({}, tabs => {
    tabs.forEach(tab => {
      chrome.tabs.sendMessage(tab.id, { action: 'settingsChanged' }).catch(() => { });
    });
  });
}

Object.values(toggles).forEach(toggle => {
  if (toggle) toggle.onchange = saveScrapperSettings;
});

// --- Dynamic Form Logic ---

async function loadSavedForm() {
  const data = await chrome.storage.local.get(['savedForm']);
  if (data.savedForm) {
    formUrl.value = data.savedForm.url || "";
    resolvedFormResponseUrl = data.savedForm.responseUrl || "";
    currentFields = data.savedForm.fields || [];
    renderFields();
  }
}

function saveCurrentForm() {
  chrome.storage.local.set({
    savedForm: {
      url: formUrl.value,
      responseUrl: resolvedFormResponseUrl,
      fields: currentFields
    }
  });
}

if (fetchFieldsBtn) fetchFieldsBtn.onclick = async function () {
  const url = formUrl.value.trim();
  if (!url) {
    fetchStatus.textContent = "⚠️ Please enter a Google Form URL.";
    fetchStatus.style.color = "var(--accent-red)";
    return;
  }

  fetchFieldsBtn.disabled = true;
  fetchFieldsBtn.textContent = "Fetching...";
  fetchStatus.style.color = "var(--text-muted)";
  fetchStatus.textContent = "⏳ Fetching form structure...";

  chrome.runtime.sendMessage({ action: 'fetchFormFields', url: url }, response => {
    fetchFieldsBtn.disabled = false;
    fetchFieldsBtn.textContent = "Fetch";

    if (!response || response.error) {
      const err = response ? response.error : "No response from background.";
      fetchStatus.textContent = "❌ Error: " + err;
      fetchStatus.style.color = "var(--accent-red)";
      return;
    }

    if (response.fields.length === 0) {
      fetchStatus.textContent = "⚠️ No fields found. Is this a public Google Form?";
      fetchStatus.style.color = "#fbbf24";
      return;
    }

    resolvedFormResponseUrl = response.formResponseUrl;

    // Merge with existing values if IDs match
    const newFields = response.fields.map((f, i) => {
      const existing = currentFields.find(ef => ef.id === f.id);
      return {
        ...f,
        value: existing ? existing.value : "",
        isRepeatable: existing ? existing.isRepeatable : (i === response.fields.length - 1)
      };
    });

    currentFields = newFields;
    renderFields();
    saveCurrentForm();
    fetchStatus.style.color = "#22c55e";
    fetchStatus.textContent = `✅ Found ${currentFields.length} field(s). Set static values below.`;
  });
};

if (resetFormBtn) resetFormBtn.onclick = resetForm;

function resetForm() {
  if (confirm("Clear current form structure and values?")) {
    currentFields = [];
    resolvedFormResponseUrl = "";
    if (formUrl) formUrl.value = "";
    renderFields();
    saveCurrentForm();
    fetchStatus.textContent = "Form cleared.";
    fetchStatus.style.color = "var(--text-muted)";
  }
}

function renderFields() {
  if (!dynamicFieldsContainer) return;
  dynamicFieldsContainer.innerHTML = "";

  if (currentFields.length === 0) {
    dynamicFieldsContainer.innerHTML = '<p class="subtitle" style="margin: 0; font-style: italic;">Enter a Form URL and click Fetch to see fields.</p>';
    return;
  }

  currentFields.forEach((field, index) => {
    const div = document.createElement('div');
    div.className = `field-item ${field.isRepeatable ? 'is-repeatable' : ''}`;

    div.innerHTML = `
      <div class="field-header">
        <span class="field-label">${field.label}</span>
        <label class="repeat-toggle" style="cursor:pointer; user-select:none;">
          <input type="radio" name="repeatableField" value="${index}" ${field.isRepeatable ? 'checked' : ''} style="cursor:pointer;">
          <span>Links go here</span>
        </label>
      </div>
      <input type="text" value="${field.value}" placeholder="Enter static value..." ${field.isRepeatable ? 'disabled' : ''}>
    `;

    // Handle static value change
    const textInput = div.querySelector('input[type="text"]');
    textInput.oninput = (e) => {
      currentFields[index].value = e.target.value;
      saveCurrentForm();
    };

    // Handle repeatable toggle - use onchange for reliable cross-browser behavior
    const radio = div.querySelector('input[type="radio"]');
    radio.onchange = () => {
      if (radio.checked) {
        currentFields.forEach((f, i) => f.isRepeatable = (i === index));
        renderFields();
        saveCurrentForm();
      }
    };

    dynamicFieldsContainer.appendChild(div);
  });
}

if (copyBtn) copyBtn.onclick = function () {
  if (!linksArea || !linksArea.value) return;
  navigator.clipboard.writeText(linksArea.value);
  const originalText = copyBtn.textContent;
  copyBtn.textContent = 'Copied!';
  setTimeout(() => copyBtn.textContent = originalText, 2000);
};

if (submitBtn) submitBtn.onclick = async function () {
  const links = linksArea.value.split('\n').filter(l => l.trim().length > 0);
  if (!links.length) return alert("No links to process.");
  if (!resolvedFormResponseUrl) return alert("Please fetch form fields first.");

  const repeatableField = currentFields.find(f => f.isRepeatable);
  if (!repeatableField) return alert("Please select which field should receive the links.");

  submissionInterrupt = false;
  submitBtn.style.display = 'none';
  if (stopSubmitBtn) stopSubmitBtn.style.display = 'block';
  if (progressSection) progressSection.style.display = 'block';

  const total = links.length;
  let successCount = 0;

  for (let i = 0; i < total; i++) {
    if (submissionInterrupt) break;

    const currentLink = links[i];
    statusMessage.textContent = `Submitting (${i + 1}/${total}): ${currentLink.substring(0, 30)}...`;

    try {
      const body = new URLSearchParams();
      currentFields.forEach(f => {
        const value = f.isRepeatable ? currentLink : f.value;
        body.append(f.id, value);
      });

      await fetch(resolvedFormResponseUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      });
      successCount++;
    } catch (e) {
      console.error("Submission failed", e);
    }

    const progress = Math.round(((i + 1) / total) * 100);
    if (progressFill) progressFill.style.width = `${progress}%`;
    if (progressCount) progressCount.textContent = `${i + 1}/${total}`;

    if (i < total - 1) await new Promise(r => setTimeout(r, 2000));
  }

  statusMessage.textContent = submissionInterrupt ? 'Stopped.' : `Done! ${successCount} entries submitted.`;
  submitBtn.style.display = 'block';
  if (stopSubmitBtn) stopSubmitBtn.style.display = 'none';
};

if (stopSubmitBtn) stopSubmitBtn.onclick = function () {
  submissionInterrupt = true;
};

// --- Auth & Init ---

// Generate or retrieve persistent Agent ID
function getAgentId() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['agentId'], (result) => {
      if (result.agentId) {
        resolve(result.agentId);
      } else {
        const newAgentId = crypto.randomUUID();
        chrome.storage.local.set({ agentId: newAgentId }, () => {
          resolve(newAgentId);
        });
      }
    });
  });
}

// Check initial auth state
async function checkAuthState() {
  const { authToken, isPremium, lastView } = await chrome.storage.local.get(['authToken', 'isPremium', 'lastView']);

  if (authToken) {
    if (isPremium) {
      premiumBadge.style.display = 'inline-block';
      loadScrapperSettings();
      loadSavedForm();
      const view = lastView && REMEMBERED_VIEWS.includes(lastView) ? lastView : 'appView';
      showView(view);
      
      // Silently verify premium status in the background
      verifyPremiumStatusSilent(authToken);
    } else {
      showView('premiumView');
      premiumBadge.style.display = 'none';
      verifyPremiumStatusSilent(authToken); // Double check just in case they were upgraded
    }
  } else {
    showView('loginView');
    premiumBadge.style.display = 'none';
  }
}

// Silently verify premium status and update UI if it changed
async function verifyPremiumStatusSilent(token) {
  try {
    const data = await authenticateWithBackend({ token });
    const currentlyPremium = data.isPremium === true;
    
    // Check if status changed
    const stored = await chrome.storage.local.get(['isPremium']);
    if (stored.isPremium !== currentlyPremium) {
      await chrome.storage.local.set({ isPremium: currentlyPremium });
      if (currentlyPremium) {
        premiumBadge.style.display = 'inline-block';
        showView('appView');
      } else {
        premiumBadge.style.display = 'none';
        showView('premiumView');
      }
    }
  } catch (error) {
    // If the token is invalid or session expired, log them out
    if (error && error.message && (error.message.toLowerCase().includes('expired') || error.message.toLowerCase().includes('invalid'))) {
      handleLogout();
    }
  }
}

// Initial Check
checkAuthState();

// Vercel API Login function
async function authenticateWithBackend(payload) {
  const agentId = await getAgentId();
  // TODO: Replace with live Vercel URL
  const backendUrl = "https://proclip-studio.vercel.app/api/login";

  const response = await fetch(backendUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, agentId })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.reason || data.error || 'Authentication failed on server.');
  }

  return data;
}

if (loginBtn) loginBtn.onclick = async () => {
  if (loginError) {
    loginError.textContent = '';
    loginError.style.display = 'none';
  }

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    loginError.textContent = "Please enter both email and password.";
    loginError.style.display = 'block';
    return;
  }

  try {
    loginBtn.disabled = true;
    loginBtn.innerHTML = '<span class="btn-spinner"></span> Signing in...';

    const data = await authenticateWithBackend({ email, password });

    // Store dummy token (or real one if Vercel returns it) so state is 'logged in'
    await chrome.storage.local.set({
      authToken: data.token || "email_auth_token",
      isPremium: data.isPremium
    });

    checkAuthState();

  } catch (error) {
    if (loginError) {
      loginError.textContent = error.message;
      loginError.style.display = 'block';
    }
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Login';
  }
};

if (googleLoginBtn) googleLoginBtn.onclick = async function () {
  if (loginError) {
    loginError.textContent = '';
    loginError.style.display = 'none';
  }

  try {
    googleLoginBtn.disabled = true;
    googleLoginBtn.innerHTML = '<span class="btn-spinner"></span> Signing in...';

    const token = await new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive: true }, (token) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(token);
      });
    });

    const data = await authenticateWithBackend({ token });

    // Success
    await chrome.storage.local.set({
      authToken: token,
      isPremium: data.isPremium
    });

    checkAuthState();

  } catch (error) {
    if (loginError) {
      loginError.textContent = error.message;
      loginError.style.display = 'block';
    }
  } finally {
    googleLoginBtn.disabled = false;
    googleLoginBtn.innerHTML = '<img src="https://www.google.com/favicon.ico" width="16" height="16" alt="Google" style="vertical-align:middle; margin-right:6px;"> Sign in with Google';
  }
};

async function handleLogout() {
  const { authToken } = await chrome.storage.local.get(['authToken']);
  if (authToken) {
    // Remove cached token from Chrome Identity
    chrome.identity.removeCachedAuthToken({ token: authToken });
  }
  // Clear local storage but keep agentId if you want it strictly persistent, 
  // or clear entirely. We'll clear everything except agentId to be safe.
  const agentId = await getAgentId();
  await chrome.storage.local.clear();
  await chrome.storage.local.set({ agentId });

  checkAuthState();
}

if (logoutBtn) logoutBtn.onclick = handleLogout;
if (logoutBtnPremium) logoutBtnPremium.onclick = handleLogout;

if (refreshPremiumBtn) refreshPremiumBtn.onclick = async () => {
  refreshPremiumBtn.textContent = "Checking...";
  try {
    const { authToken } = await chrome.storage.local.get(['authToken']);
    if (!authToken) throw new Error("Not logged in.");

    const data = await authenticateWithBackend({ token: authToken });
    await chrome.storage.local.set({ isPremium: data.isPremium });

    if (data.isPremium) {
      checkAuthState();
    } else {
      alert('Premium access not found.');
    }
  } catch (error) {
    alert(error.message);
  } finally {
    refreshPremiumBtn.textContent = "I have Premium (Refresh)";
  }
};
