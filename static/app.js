const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const runBtn = document.getElementById('runBtn');
const loading = document.getElementById('loading');
const resultsSection = document.getElementById('resultsSection');
const resultsBody = document.getElementById('resultsBody');
const runControls = document.getElementById('runControls');
const fileInfo = document.getElementById('fileInfo');
const totalCountEl = document.getElementById('totalCount');
const successCountEl = document.getElementById('successCount');
const failCountEl = document.getElementById('failCount');

let uploadedFilename = '';

// --- Event Listeners ---

// Drag & Drop
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.add('drag-over'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => dropZone.classList.remove('drag-over'), false);
});

dropZone.addEventListener('drop', handleDrop, false);
fileInput.addEventListener('change', handleFiles, false);

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles({ target: { files: files } });
}

async function handleFiles(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.har')) {
        alert('Please upload a valid .har file.');
        return;
    }

    uploadFile(file);
}

async function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);

    loading.classList.remove('hidden');
    fileInfo.innerText = '';

    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        const data = await response.json();

        uploadedFilename = data.filename;
        fileInfo.innerHTML = `<span style="color: #73c990;"><i class="fas fa-check-circle"></i> ${file.name}</span>`;
        runControls.classList.remove('hidden');
    } catch (err) {
        fileInfo.innerHTML = `<span style="color: #f93e3e;">Error: ${err.message}</span>`;
    } finally {
        loading.classList.add('hidden');
    }
}

runBtn.addEventListener('click', async () => {
    if (!uploadedFilename) return;

    loading.classList.remove('hidden');
    runBtn.disabled = true;
    resultsSection.classList.add('hidden');

    try {
        const response = await fetch(`/run-check/${uploadedFilename}`, { method: 'POST' });
        const results = await response.json();
        renderResults(results);
    } catch (err) {
        alert("Failed to run health check: " + err);
    } finally {
        loading.classList.add('hidden');
        runBtn.disabled = false;
    }
});

function renderResults(results) {
    resultsBody.innerHTML = '';

    if (!Array.isArray(results)) {
        console.error("Results is not an array:", results);
        alert("Received invalid data format from server.");
        return;
    }

    let successCount = 0;

    results.forEach((res, index) => {
        if (res.success) successCount++;

        const rowId = `row-${index}`;
        const tr = document.createElement('tr');
        tr.className = 'api-row';
        tr.onclick = () => toggleDetails(index);

        const statusClass = res.success ? 'status-2xx' : 'status-4xx'; // Simplified check

        tr.innerHTML = `
            <td><span class="method-badge ${res.method}">${res.method}</span></td>
            <td><div class="url-cell" title="${res.url}">${res.url}</div></td>
            <td class="status-cell ${statusClass}">${res.status_code || 'ERR'} <span style="font-size:0.7em; font-weight:normal;">${res.success ? 'OK' : 'FAIL'}</span></td>
            <td class="time-cell">${res.response_time ? res.response_time + 's' : '-'}</td>
        `;

        const detailsTr = document.createElement('tr');
        detailsTr.className = 'details-row';
        detailsTr.id = `detail-${index}`;

        const reqStr = res.request_body ? formatJSON(res.request_body) : '(No Body)';
        const resStr = res.response_body ? formatJSON(res.response_body) : '(No Response Body)';

        let errorHtml = '';
        if (!res.success) {
            // Fallback if short_error is missing
            const errorTitle = res.short_error || "Check Failed";
            const errorDetail = res.error || "Unknown Error";
            errorHtml = `
                 <div class="error-container">
                     <div class="error-header">
                        <i class="fas fa-exclamation-triangle"></i> ${errorTitle}
                     </div>
                     <pre class="error-detail">${formatJSON(errorDetail)}</pre>
                 </div>
             `;
        }

        const assertResult = res.result || '(No Assertion Info)';
        const resultClass = res.success ? 'text-success' : 'text-danger';

        detailsTr.innerHTML = `
            <td colspan="4" style="padding: 0;">
                <div class="details-wrapper">
                    ${errorHtml}
                    
                    <div style="margin-bottom: 1rem; padding: 0.5rem; background: #252526; border: 1px solid #3e3e42; border-radius: 4px;">
                        <strong>Assertion Result:</strong> <span class="${resultClass}" style="font-weight:bold;">${assertResult}</span>
                    </div>

                    <div style="display: flex; gap: 1rem;">
                        <div style="flex: 1;">
                            <div class="tabs">
                                <div class="tab active">Request Body</div>
                            </div>
                            <div class="code-container">
                                <button class="copy-btn" onclick="copyText('${index}-req')">Copy</button>
                                <pre id="${index}-req">${reqStr}</pre>
                            </div>
                        </div>
                        <div style="flex: 1;">
                            <div class="tabs">
                                <div class="tab active">Response Body</div>
                            </div>
                            <div class="code-container">
                                <button class="copy-btn" onclick="copyText('${index}-res')">Copy</button>
                                <pre id="${index}-res">${resStr}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </td>
        `;

        resultsBody.appendChild(tr);
        resultsBody.appendChild(detailsTr);
    });

    // Update Stats
    totalCountEl.innerText = results.length;
    successCountEl.innerText = successCount;
    failCountEl.innerText = results.length - successCount;

    resultsSection.classList.remove('hidden');
}

function toggleDetails(index) {
    const detailRow = document.getElementById(`detail-${index}`);
    if (detailRow.style.display === 'table-row') {
        detailRow.style.display = 'none';
        // Remove active class from parent row manually if needed
    } else {
        detailRow.style.display = 'table-row';
    }
}

function formatJSON(data) {
    // 1. If object, convert to string
    if (typeof data !== 'string') {
        data = JSON.stringify(data, null, 2);
    } else {
        // 2. Try to parse string as JSON to beautify it
        try {
            data = JSON.stringify(JSON.parse(data), null, 2);
        } catch (e) {
            // It's a plain string (HTML, text, etc.)
        }
    }

    // 3. Escape HTML characters to prevent rendering
    return data
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

window.copyText = (id) => {
    const text = document.getElementById(id).innerText;
    navigator.clipboard.writeText(text);
    // Optional: Show toast
};
