(() => {
  const cfg = window.SAHARA_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  let photo = null;      // data URL (JPEG)
  let coords = null;     // {lat, lon}
  let stream = null;
  let busy = false;

  // ---------- photo ----------
  function toJpeg(source, w, h) {
    const max = cfg.MAX_PHOTO_SIDE || 1280, k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78);
  }
  function setPhoto(dataUrl) {
    photo = dataUrl;
    $('previewImg').src = dataUrl;
    $('preview').hidden = !dataUrl;
  }
  function fromFile(file) {
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { setPhoto(toJpeg(img, img.naturalWidth, img.naturalHeight)); URL.revokeObjectURL(url); };
    img.onerror = () => showError('That file could not be read as a photo. Please try another one.');
    img.src = url;
  }
  $('fileInput').addEventListener('change', (e) => { fromFile(e.target.files[0]); e.target.value = ''; });
  $('fileCapture').addEventListener('change', (e) => { fromFile(e.target.files[0]); e.target.value = ''; });
  $('removePhoto').addEventListener('click', () => setPhoto(null));

  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.HTMLDialogElement) return $('fileCapture').click();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      $('video').srcObject = stream;
      $('cameraDialog').showModal();
    } catch (e) { $('fileCapture').click(); }   // permission denied or no camera: fall back to the phone's camera app / file picker
  }
  function closeCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; $('video').srcObject = null;
    if ($('cameraDialog').open) $('cameraDialog').close();
  }
  $('btnCamera').addEventListener('click', openCamera);
  $('camCancel').addEventListener('click', closeCamera);
  $('cameraDialog').addEventListener('cancel', closeCamera);
  $('camShoot').addEventListener('click', () => {
    const v = $('video');
    if (v.videoWidth) setPhoto(toJpeg(v, v.videoWidth, v.videoHeight));
    closeCamera();
  });

  // ---------- location ----------
  function setLoc(state, text) {
    $('locStatus').className = 'loc-status ' + state;
    $('locText').textContent = text;
  }
  function locate() {
    if (!navigator.geolocation) return setLoc('fail', 'This browser cannot share location. Type the place below.');
    setLoc('busy', 'Detecting your location\u2026');
    navigator.geolocation.getCurrentPosition(async (p) => {
      coords = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) };
      setLoc('ok', 'Location detected from your device');
      const box = $('location');
      if (!box.value.trim() || box.dataset.auto === '1') {
        box.value = coords.lat + ', ' + coords.lon; box.dataset.auto = '1';
        try {   // optional: turn coordinates into a readable place name (free OpenStreetMap service, no key)
          const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=' + coords.lat + '&lon=' + coords.lon);
          const j = await r.json();
          if (j && j.display_name && box.dataset.auto === '1') box.value = j.display_name;
        } catch (e) { /* keep the coordinates */ }
      }
    }, (err) => {
      coords = null;
      setLoc('fail', err && err.code === 1 ? 'Location permission was denied. Type the place below.' : 'Could not detect your location. Type the place below.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  $('btnLocate').addEventListener('click', locate);
  $('location').addEventListener('input', (e) => { e.target.dataset.auto = '0'; });
  locate();   // try automatically when the page opens

  // ---------- submit ----------
  function showError(msg) { $('formError').textContent = msg || ''; }
  $('reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    showError('');
    const place = $('location').value.trim();
    if (!photo) return showError('Please add a photo. It is required.');
    if (!coords && !place) return showError('Please share your location or type the place. It is required.');
    if (!$('consent').checked) return showError('Please tick the confirmation box before sending.');
    const url = (cfg.WEB_APP_URL || '').trim();
    if (!/^https:\/\/script\.google\.com\//.test(url)) return showError('This website is not connected to Google Sheets yet. The site owner must add the Web App URL in js/config.js.');

    busy = true; $('btnSubmit').disabled = true; $('btnSubmit').textContent = 'Sending\u2026';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // keeps it a "simple" request, so no CORS pre-check is needed
        body: JSON.stringify({
          type: 'report', name: $('name').value, contact: $('contact').value, description: $('description').value,
          location: place, lat: coords ? coords.lat : '', lon: coords ? coords.lon : '', photo
        })
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'The report could not be saved.');
      $('entryId').textContent = 'Report ID: ' + j.id;
      $('formArea').hidden = true; $('success').hidden = false; window.scrollTo(0, 0);
    } catch (err) {
      showError('Sorry, the report was not sent. Please check your internet and try again. (' + (err.message || err) + ')');
    } finally {
      busy = false; $('btnSubmit').disabled = false; $('btnSubmit').textContent = 'Send report';
    }
  });

  $('again').addEventListener('click', () => {
    $('reportForm').reset(); setPhoto(null); $('formArea').hidden = false; $('success').hidden = true;
    $('location').dataset.auto = '0'; locate(); window.scrollTo(0, 0);
  });
})();
