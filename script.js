(function () {
    // Central API base (match the running backend port)
    const API_BASE = 'http://127.0.0.1:8010';
    const apiStatusBadge = document.getElementById('apiStatusBadge');
    const themeToggle = document.getElementById('themeToggle');
    const toastContainer = document.getElementById('toastContainer');
    // Cross-browser fetch with timeout helper
    async function fetchWithTimeout(url, options, timeoutMs) {
        try {
            if (AbortSignal && typeof AbortSignal.timeout === 'function') {
                return await fetch(url, { ...(options||{}), signal: AbortSignal.timeout(timeoutMs) });
            }
        } catch (_) {}
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, { ...(options||{}), signal: controller.signal });
        } finally {
            clearTimeout(id);
        }
    }

    // Theme persistence
    try {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        if (savedTheme === 'light') document.documentElement.classList.add('theme-light');
        themeToggle && (themeToggle.textContent = savedTheme === 'light' ? '🌞' : '🌓');
        themeToggle && themeToggle.addEventListener('click', () => {
            const isLight = document.documentElement.classList.toggle('theme-light');
            localStorage.setItem('theme', isLight ? 'light' : 'dark');
            themeToggle.textContent = isLight ? '🌞' : '🌓';
        });
    } catch (_) {}

    // API health polling
    async function pollHealth() {
        try {
            const res = await fetchWithTimeout(API_BASE + '/progress', { method: 'GET' }, 6000);
            if (res && res.ok) {
                apiStatusBadge && (apiStatusBadge.textContent = 'Online', apiStatusBadge.className = 'badge badge--ok');
            } else {
                apiStatusBadge && (apiStatusBadge.textContent = 'Degraded', apiStatusBadge.className = 'badge badge--warn');
            }
        } catch (e) {
            apiStatusBadge && (apiStatusBadge.textContent = 'Offline', apiStatusBadge.className = 'badge badge--err');
        }
        setTimeout(pollHealth, 8000);
    }
    apiStatusBadge && pollHealth();
    const modal = document.getElementById('atrModal');
    const openBtn = document.getElementById('openModalBtn');
    const closeBtn = document.getElementById('closeModalBtn');
    const backdrop = modal.querySelector('[data-close]');

    const tabs = Array.from(document.querySelectorAll('.tab'));
    const panels = Array.from(document.querySelectorAll('.tabpanel'));

    const fileInput = document.getElementById('audioFile');
    const dropArea = document.getElementById('dropArea');
    const fileInfo = document.getElementById('fileInfo');
    const uploadAudio = document.getElementById('uploadAudio');

    // Toasts
    function showToast(message, kind) {
        if (!toastContainer) return;
        try {
            const el = document.createElement('div');
            el.className = 'toast' + (kind === 'err' ? ' toast--err' : ' toast--ok');
            el.textContent = message;
            toastContainer.appendChild(el);
            setTimeout(() => { el.style.opacity = '0'; }, 3000);
            setTimeout(() => { el.remove(); }, 3600);
        } catch (_) {}
    }

    // Phase 3 elements
    const recStartBtn = document.getElementById('recStartBtn');
    const recStopBtn = document.getElementById('recStopBtn');
    const recStatus = document.getElementById('recStatus');
    const recordedPreview = document.getElementById('recordedPreview');
    const textPrompt = document.getElementById('textPrompt');
    const submitInteractBtn = document.getElementById('submitInteractBtn');
    const multiAskBtn = document.getElementById('multiAskBtn');
    const multiAskFromAudioBtn = document.getElementById('multiAskFromAudioBtn');
    const fileSelect = document.getElementById('fileSelect');
    const fileSelectStatus = document.getElementById('fileSelectStatus');
    const multiPrompt = document.getElementById('multiPrompt');
    const multiResults = document.getElementById('multiResults');
    const summaryBox = document.getElementById('summaryBox');
    const summarizeBtn = document.getElementById('summarizeBtn');
    const summaryLength = document.getElementById('summaryLength');
    const summaryPlayBtn = document.getElementById('summaryPlayBtn');
    const summaryDownloadWavBtn = document.getElementById('summaryDownloadWavBtn');
    const summaryDownloadTxtBtn = document.getElementById('summaryDownloadTxtBtn');
    const summaryCopyBtn = document.getElementById('summaryCopyBtn');
    const summaryClearBtn = document.getElementById('summaryClearBtn');
    const summaryCount = document.getElementById('summaryCount');
    const summaryAudio = document.getElementById('summaryAudio');
    const submitStatus = document.getElementById('submitStatus');
    const responseText = document.getElementById('responseText');
    const responseAudio = document.getElementById('responseAudio');

    // Training elements
    const startRealTrainBtn = document.getElementById('startRealTrainBtn');
    const trainStatus = document.getElementById('trainStatus');
    const trainProgressBar = document.getElementById('trainProgressBar');
    const trainProgressText = document.getElementById('trainProgressText');
    const trainArtifact = document.getElementById('trainArtifact');
    const trainStages = document.getElementById('trainStages');
    let trainPollTimer = null;

    let mediaRecorder = null;
    let recordedChunks = [];
    let recordedBlob = null;

    function openModal() {
        modal.classList.add('modal--open');
        modal.setAttribute('aria-hidden', 'false');
    }

    function closeModal() {
        modal.classList.remove('modal--open');
        modal.setAttribute('aria-hidden', 'true');
    }

    openBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', closeModal);
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeModal();
    });

    // Tabs
    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            const target = this.getAttribute('data-tab');
            tabs.forEach(function (t) { t.classList.remove('tab--active'); t.setAttribute('aria-selected', 'false'); });
            panels.forEach(function (p) { p.classList.remove('tabpanel--active'); });
            this.classList.add('tab--active');
            this.setAttribute('aria-selected', 'true');
            const panel = document.querySelector('.tabpanel[data-panel="' + target + '"]');
            if (panel) panel.classList.add('tabpanel--active');
        });
    });

    // Upload logic
    // Drag & Drop
    if (dropArea) {
        ['dragenter','dragover'].forEach(evt => dropArea.addEventListener(evt, (e) => {
            e.preventDefault(); e.stopPropagation(); dropArea.classList.add('drop-area--over');
        }));
        ['dragleave','drop'].forEach(evt => dropArea.addEventListener(evt, (e) => {
            e.preventDefault(); e.stopPropagation(); dropArea.classList.remove('drop-area--over');
        }));
        dropArea.addEventListener('click', () => fileInput && fileInput.click());
        dropArea.addEventListener('drop', (e) => {
            const dt = e.dataTransfer; if (!dt || !dt.files || !dt.files.length) return;
            const file = dt.files[0];
            const list = new DataTransfer(); list.items.add(file); fileInput.files = list.files;
            fileInput.dispatchEvent(new Event('change'));
        });
    }
    fileInput.addEventListener('change', function () {
        const file = this.files && this.files[0];
        
        // Reset upload button state when new file is selected
        uploadBtn.textContent = 'Upload';
        uploadBtn.style.backgroundColor = '';
        uploadBtn.disabled = false;
        
        if (!file) {
            fileInfo.textContent = 'No file chosen.';
            uploadAudio.removeAttribute('src');
            uploadAudio.load();
            return;
        }

        const valid = ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a', 'audio/x-m4a'];
        if (file.type && !valid.includes(file.type)) {
            fileInfo.textContent = 'Unsupported file type: ' + file.type;
            uploadAudio.removeAttribute('src');
            uploadAudio.load();
            return;
        }

        fileInfo.textContent = 'Selected: ' + file.name;
        const objectUrl = URL.createObjectURL(file);
        uploadAudio.src = objectUrl;
        uploadAudio.load();
    });

    // Upload button functionality with retry logic
    const uploadBtn = document.getElementById('uploadBtn');
    uploadBtn.addEventListener('click', async function () {
        const file = fileInput.files && fileInput.files[0];
        if (!file) {
            fileInfo.textContent = 'Please select a file first.';
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        // Retry logic
        let retryCount = 0;
        const maxRetries = 3;
        
        const attemptUpload = async () => {
            try {
                fileInfo.textContent = `Uploading... (Attempt ${retryCount + 1}/${maxRetries})`;
                uploadBtn.disabled = true;
                uploadBtn.textContent = 'Uploading...';
                
                // First check if backend is available
                if (retryCount === 0) {
                    try {
                        const healthCheck = await fetchWithTimeout(API_BASE + '/progress', {
                            method: 'GET'
                        }, 8000); // 8s timeout for health check
                        if (!healthCheck.ok) {
                            throw new Error('Backend not responding');
                        }
                    } catch (healthError) {
                        throw new Error('Backend server not available. Please ensure the backend is running.');
                    }
                }
                
                const response = await fetchWithTimeout(API_BASE + '/upload', {
                    method: 'POST',
                    body: formData,
                }, 120000); // 120s timeout

                if (response.ok) {
                    const data = await response.json();
                    
                    if (data.status === 'already_trained') {
                        fileInfo.textContent = data.message || 'File already trained!';
                        uploadBtn.textContent = 'Already Trained ✓';
                        uploadBtn.style.backgroundColor = '#17a2b8'; // Blue color for already trained
                    } else {
                        fileInfo.textContent = data.message || 'Upload successful!';
                        uploadBtn.textContent = 'Uploaded ✓';
                        uploadBtn.style.backgroundColor = '#28a745'; // Green color for new upload
                    }
                    showToast('Upload successful', 'ok');
                    return true; // Success
                } else {
                    const errorData = await response.json().catch(() => ({ error: response.statusText }));
                    throw new Error(errorData.error || response.statusText);
                }
            } catch (error) {
                retryCount++;
                console.log(`Upload attempt ${retryCount} failed:`, error.message);
                
                if (retryCount < maxRetries) {
                    // Wait before retry (exponential backoff)
                    const delay = Math.pow(2, retryCount) * 1000; // 2s, 4s, 8s
                    fileInfo.textContent = `Upload failed, retrying in ${delay/1000}s... (${retryCount}/${maxRetries})`;
                    await new Promise(resolve => setTimeout(resolve, delay));
                    return attemptUpload(); // Retry
                } else {
                    // All retries failed
                    fileInfo.textContent = 'Upload failed after ' + maxRetries + ' attempts: ' + error.message;
                    uploadBtn.textContent = 'Upload Failed';
                    uploadBtn.style.backgroundColor = '#dc3545';
                    showToast('Upload failed: ' + error.message, 'err');
                    return false;
                }
            } finally {
                if (retryCount >= maxRetries) {
                    uploadBtn.disabled = false;
                    // Reset button after 5 seconds
                    setTimeout(() => {
                        uploadBtn.textContent = 'Upload';
                        uploadBtn.style.backgroundColor = '';
                    }, 5000);
                }
            }
        };

        // Start upload attempt
        await attemptUpload();
    });

    // Recording logic
    async function startRecording() {
        recordedChunks = [];
        recordedBlob = null;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            mediaRecorder.ondataavailable = function (e) {
                if (e.data && e.data.size > 0) recordedChunks.push(e.data);
            };
            mediaRecorder.onstop = function () {
                recordedBlob = new Blob(recordedChunks, { type: 'audio/webm' });
                const url = URL.createObjectURL(recordedBlob);
                recordedPreview.src = url;
                recordedPreview.load();
                recStatus.textContent = 'Recorded';
            };
            mediaRecorder.start();
            recStatus.textContent = 'Recording...';
            recStartBtn.disabled = true;
            recStopBtn.disabled = false;
        } catch (err) {
            recStatus.textContent = 'Mic access denied or unavailable';
            console.error(err);
        }
    }

    function stopRecording() {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
            recStartBtn.disabled = false;
            recStopBtn.disabled = true;
        }
    }

    recStartBtn && recStartBtn.addEventListener('click', startRecording);
    recStopBtn && recStopBtn.addEventListener('click', stopRecording);

    // Submit to backend /interact
    submitInteractBtn && submitInteractBtn.addEventListener('click', async function () {
        submitStatus.textContent = 'Sending...';
        responseText.textContent = '';
        responseAudio.removeAttribute('src');
        responseAudio.load();

        const form = new FormData();
        const text = (textPrompt && textPrompt.value || '').trim();
        if (text) form.append('text', text);
        if (!text && recordedBlob) {
            // File name with extension expected by backend, use webm; backend accepts any for demo
            form.append('audio', recordedBlob, 'recording.webm');
        }

        if (!text && !recordedBlob) {
            submitStatus.textContent = 'Provide text or record audio first.';
            return;
        }

        try {
            const res = await fetch(API_BASE + '/interact', {
                method: 'POST',
                body: form
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            responseText.textContent = data.text || '';
            if (data.audio_b64_wav) {
                const wavBlob = b64ToBlob(data.audio_b64_wav, 'audio/wav');
                const url = URL.createObjectURL(wavBlob);
                responseAudio.src = url;
                responseAudio.load();
                // switch to Response tab
                const responseTab = document.querySelector('.tab[data-tab="response"]');
                responseTab && responseTab.click();
            }
            submitStatus.textContent = 'Done';
            showToast('Response ready', 'ok');
        } catch (e) {
            console.error(e);
            submitStatus.textContent = 'Failed: ' + e.message;
            showToast('Interact failed: ' + e.message, 'err');
        }
    });

    // Summarize latest transcript
    summarizeBtn && summarizeBtn.addEventListener('click', async function () {
        summarizeBtn.disabled = true;
        try {
            const form = new FormData();
            const tid = fileSelect && fileSelect.value || '';
            if (tid) form.append('transcript_id', tid);
            const res = await fetch(API_BASE + '/summarize-latest', { method: 'POST', body: form });
            const data = await res.json();
            if (res.ok) {
                summaryBox.value = data.summary || '';
                showToast(data.cached ? 'Loaded cached summary' : 'Summary generated', 'ok');
            } else {
                showToast('Summarize failed: ' + (data.error || ('HTTP ' + res.status)), 'err');
            }
        } catch (e) {
            showToast('Summarize failed: ' + e.message, 'err');
        } finally {
            summarizeBtn.disabled = false;
        }
    });

    // Summary helpers
    function updateSummaryCount() {
        if (!summaryBox || !summaryCount) return;
        const text = (summaryBox.value || '').trim();
        summaryCount.textContent = text ? `(${text.length} chars)` : '';
    }
    summaryBox && summaryBox.addEventListener('input', updateSummaryCount);
    updateSummaryCount();
    summaryCopyBtn && summaryCopyBtn.addEventListener('click', async function(){
        try { await navigator.clipboard.writeText(summaryBox.value || ''); showToast('Summary copied', 'ok'); }
        catch(e){ showToast('Copy failed', 'err'); }
    });
    summaryClearBtn && summaryClearBtn.addEventListener('click', function(){
        summaryBox.value = ''; updateSummaryCount(); showToast('Cleared', 'ok');
    });

    // Summary: Play via TTS
    summaryPlayBtn && summaryPlayBtn.addEventListener('click', async function(){
        const text = (summaryBox && summaryBox.value || '').trim();
        if (!text) return;
        try {
            const form = new FormData();
            form.append('text', text);
            const res = await fetch(API_BASE + '/tts', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
            if (data.audio_b64_wav) {
                const wavBlob = b64ToBlob(data.audio_b64_wav, 'audio/wav');
                const url = URL.createObjectURL(wavBlob);
                if (summaryAudio) {
                    summaryAudio.src = url;
                    summaryAudio.load();
                    summaryAudio.play();
                }
            }
        } catch (e) { }
    });

    // Summary: Download WAV
    summaryDownloadWavBtn && summaryDownloadWavBtn.addEventListener('click', async function(){
        const text = (summaryBox && summaryBox.value || '').trim();
        if (!text) return;
        try {
            const form = new FormData();
            form.append('text', text);
            const res = await fetch(API_BASE + '/tts', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
            if (data.audio_b64_wav) {
                const wavBlob = b64ToBlob(data.audio_b64_wav, 'audio/wav');
                const url = URL.createObjectURL(wavBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'summary.wav';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }
        } catch (e) { }
    });

    // Summary: Download TXT
    summaryDownloadTxtBtn && summaryDownloadTxtBtn.addEventListener('click', function(){
        const text = (summaryBox && summaryBox.value || '').trim();
        if (!text) return;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'summary.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    });

    // Multi-question ask
    multiAskBtn && multiAskBtn.addEventListener('click', async function () {
        const prompt = (multiPrompt && multiPrompt.value || '').trim();
        if (!prompt) return;
        multiAskBtn.disabled = true;
        multiResults.innerHTML = '';
        try {
            const form = new FormData();
            form.append('prompt', prompt);
            const tid = fileSelect && fileSelect.value || '';
            if (tid) form.append('transcript_id', tid);
            const res = await fetch(API_BASE + '/multiqa', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
            const items = data.items || [];
            items.forEach((it, i) => {
                const block = document.createElement('div');
                block.className = 'qa-block';
                block.innerHTML = `<div class="label">Q${i+1}: ${it.q}</div><div class="answer">A${i+1}: ${it.a}</div>`;
                const controls = document.createElement('div');
                controls.className = 'controls';
                const downloadTxtBtn = document.createElement('button');
                downloadTxtBtn.className = 'btn-secondary';
                downloadTxtBtn.textContent = 'Download Q&A TXT';
                const downloadQaAudioBtn = document.createElement('button');
                downloadQaAudioBtn.className = 'btn-secondary';
                downloadQaAudioBtn.textContent = 'Download Q&A Audio';
                const playBtn = document.createElement('button');
                playBtn.className = 'btn-secondary';
                playBtn.textContent = 'Play Audio';
                const downloadBtn = document.createElement('button');
                downloadBtn.className = 'btn-secondary';
                downloadBtn.textContent = 'Download WAV';
                const audioEl = document.createElement('audio');
                audioEl.controls = true;
                controls.appendChild(downloadTxtBtn);
                controls.appendChild(downloadQaAudioBtn);
                controls.appendChild(playBtn);
                controls.appendChild(downloadBtn);
                block.appendChild(controls);
                block.appendChild(audioEl);

                downloadTxtBtn.addEventListener('click', () => {
                    const text = `Q${i+1}: ${it.q}\nA${i+1}: ${it.a}`;
                    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `qa_${i+1}.txt`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                });

                downloadQaAudioBtn.addEventListener('click', async () => {
                    try {
                        const qaText = `Question ${i+1}: ${it.q}. Answer: ${it.a}`;
                        const form = new FormData();
                        form.append('text', qaText);
                        const res = await fetch(API_BASE + '/tts', { method: 'POST', body: form });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
                        if (data.audio_b64_wav) {
                            const wavBlob = b64ToBlob(data.audio_b64_wav, 'audio/wav');
                            const url = URL.createObjectURL(wavBlob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `qa_${i+1}_complete.wav`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                        }
                    } catch (e) { }
                });

                playBtn.addEventListener('click', async () => {
                    try {
                        const form2 = new FormData();
                        form2.append('text', it.a);
                        const res2 = await fetch(API_BASE + '/tts', { method: 'POST', body: form2 });
                        const d2 = await res2.json();
                        if (!res2.ok) throw new Error(d2.error || ('HTTP ' + res2.status));
                        if (d2.audio_b64_wav) {
                            const wavBlob = b64ToBlob(d2.audio_b64_wav, 'audio/wav');
                            const url = URL.createObjectURL(wavBlob);
                            audioEl.src = url;
                            audioEl.load();
                            audioEl.play();
                        }
                    } catch (e) {}
                });

                downloadBtn.addEventListener('click', async () => {
                    try {
                        const form2 = new FormData();
                        form2.append('text', it.a);
                        const res2 = await fetch(API_BASE + '/tts', { method: 'POST', body: form2 });
                        const d2 = await res2.json();
                        if (!res2.ok) throw new Error(d2.error || ('HTTP ' + res2.status));
                        if (d2.audio_b64_wav) {
                            const wavBlob = b64ToBlob(d2.audio_b64_wav, 'audio/wav');
                            const url = URL.createObjectURL(wavBlob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `answer_${i+1}.wav`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                        }
                    } catch (e) {}
                });
                multiResults.appendChild(block);
            });
        } catch (e) {
            const block = document.createElement('div');
            block.textContent = 'Error: ' + e.message;
            multiResults.appendChild(block);
        } finally {
            multiAskBtn.disabled = false;
        }
    });

    // Multi-question from recorded audio
    multiAskFromAudioBtn && multiAskFromAudioBtn.addEventListener('click', async function () {
        if (!recordedBlob) return;
        multiResults.innerHTML = '';
        multiAskFromAudioBtn.disabled = true;
        try {
            const form = new FormData();
            form.append('audio', recordedBlob, 'multiqa.webm');
            const tid = fileSelect && fileSelect.value || '';
            if (tid) form.append('transcript_id', tid);
            const res = await fetch(API_BASE + '/multiqa', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
            const items = data.items || [];
            items.forEach((it, i) => {
                const block = document.createElement('div');
                block.className = 'qa-block';
                block.innerHTML = `<div class="label">Q${i+1}: ${it.q}</div><div class="answer">A${i+1}: ${it.a}</div>`;
                const controls = document.createElement('div');
                controls.className = 'controls';
                const downloadTxtBtn = document.createElement('button');
                downloadTxtBtn.className = 'btn-secondary';
                downloadTxtBtn.textContent = 'Download Q&A TXT';
                const downloadQaAudioBtn = document.createElement('button');
                downloadQaAudioBtn.className = 'btn-secondary';
                downloadQaAudioBtn.textContent = 'Download Q&A Audio';
                controls.appendChild(downloadTxtBtn);
                controls.appendChild(downloadQaAudioBtn);
                block.appendChild(controls);

                downloadTxtBtn.addEventListener('click', () => {
                    const text = `Q${i+1}: ${it.q}\nA${i+1}: ${it.a}`;
                    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `qa_${i+1}.txt`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                });

                downloadQaAudioBtn.addEventListener('click', async () => {
                    try {
                        const qaText = `Question ${i+1}: ${it.q}. Answer: ${it.a}`;
                        const form = new FormData();
                        form.append('text', qaText);
                        const res = await fetch(API_BASE + '/tts', { method: 'POST', body: form });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
                        if (data.audio_b64_wav) {
                            const wavBlob = b64ToBlob(data.audio_b64_wav, 'audio/wav');
                            const url = URL.createObjectURL(wavBlob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `qa_${i+1}_complete.wav`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                        }
                    } catch (e) { }
                });
                multiResults.appendChild(block);
            });
        } catch (e) {
            const block = document.createElement('div');
            block.textContent = 'Error: ' + e.message;
            multiResults.appendChild(block);
        } finally {
            multiAskFromAudioBtn.disabled = false;
        }
    });

    function b64ToBlob(b64, contentType) {
        const byteChars = atob(b64);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
        const byteArray = new Uint8Array(byteNumbers);
        return new Blob([byteArray], { type: contentType });
    }

    // Training logic
    async function startTraining() {
        trainStatus.textContent = 'Starting AI training...';
        try {
            const res = await fetch(API_BASE + '/train-real', { method: 'POST' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            trainStatus.textContent = data.status || 'AI training started';
            showToast('Training started', 'ok');
            pollTraining();
        } catch (e) {
            trainStatus.textContent = 'Failed: ' + e.message;
            showToast('Training failed to start: ' + e.message, 'err');
        }
    }

    async function pollTraining() {
        if (trainPollTimer) clearInterval(trainPollTimer);
        trainPollTimer = setInterval(async function () {
            try {
                const res = await fetch(API_BASE + '/progress');
                if (!res.ok) return;
                const data = await res.json();
                const p = Math.max(0, Math.min(100, Number(data.progress || 0)));
                trainProgressBar.style.width = p + '%';
                trainProgressText.textContent = p + '%';
                
                // Show more detailed status
                if (data.is_training) {
                    trainStatus.textContent = `Training... ${data.current_stage || ''}`;
                } else if (data.trained) {
                    trainStatus.textContent = 'Training Complete!';
                } else {
                    trainStatus.textContent = 'Ready to train';
                }
                
                trainArtifact.textContent = data.artifact || '—';
                // Update stages stepper
                if (trainStages) {
                    const order = ['prepare','transcribe','chunk','embed','qa_setup','summary','finalize'];
                    const current = String(data.current_stage || '').toLowerCase();
                    const items = Array.from(trainStages.querySelectorAll('.stage'));
                    items.forEach((el) => {
                        el.classList.remove('stage--active','stage--done');
                        const stage = el.getAttribute('data-stage');
                        const idx = order.indexOf(stage);
                        const curIdx = order.indexOf(current);
                        if (curIdx === -1) return;
                        if (idx < curIdx) el.classList.add('stage--done');
                        if (idx === curIdx) el.classList.add('stage--active');
                    });
                    if (!data.is_training && data.trained) {
                        items.forEach((el) => el.classList.add('stage--done'));
                    }
                    if (!data.is_training && !data.trained) {
                        items.forEach((el) => el.classList.remove('stage--active','stage--done'));
                    }
                }
                if (!data.is_training) clearInterval(trainPollTimer);
            } catch (e) {
                // ignore intermittent errors
            }
        }, 300); // Reduced polling interval for more responsive updates
    }

    startRealTrainBtn && startRealTrainBtn.addEventListener('click', startTraining);

    // Load audio file list for context selection
    (async function loadAudioFiles(){
        if (!fileSelect) return;
        fileSelect.innerHTML = '';
        try {
            const res = await fetch(API_BASE + '/audio-files');
            const data = await res.json();
            const items = (data && data.items) || [];
            if (!items.length) {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = 'No audio files';
                fileSelect.appendChild(opt);
                fileSelect.disabled = true;
                if (fileSelectStatus) fileSelectStatus.textContent = '—';
                return;
            }
            const anyOpt = document.createElement('option');
            anyOpt.value = '';
            anyOpt.textContent = 'All files';
            fileSelect.appendChild(anyOpt);
            items.forEach(it => {
                const opt = document.createElement('option');
                opt.value = it.id;
                opt.textContent = it.filename || it.id;
                fileSelect.appendChild(opt);
            });
            fileSelect.disabled = false;
        } catch (e) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'Error loading files';
            fileSelect.appendChild(opt);
            fileSelect.disabled = true;
            if (fileSelectStatus) fileSelectStatus.textContent = 'Failed to load list';
        }
    })();
})();


