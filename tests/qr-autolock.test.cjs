const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../js/12c_qr_autolock_patch.js'), 'utf8');

function setup() {
  const pending = [];
  const ui = {
    loading: 0, messages: [],
    showLoading() { this.loading++; },
    hideLoading() { this.loading--; },
    toast(message) { this.messages.push(message); }
  };
  const qr = {
    _seenBeepUids: new Set(), _selectedUids: new Set(),
    startCamera() {
      this.stopCamera();
      this._scanning = true;
      this._frozen = false;
      this._lastScanAt = 0;
    },
    stopCamera() { this._scanning = this._scanBusy = false; },
    _renderScanTab() {}, _renderActiveTabBody() {},
    _captureVideoToCanvas() { return {}; },
    _ingestDetectedItems(items) { this._detectedItems.push(...items); }
  };
  const NEXUS = {
    MOD_QR_BRIDGE: qr, UI: ui,
    QR_ENGINE: { scanCanvas: () => new Promise(resolve => pending.push(resolve)) }
  };
  const document = {
    getElementById: id => id === 'qruVideo' ? { readyState: 2, pause() {} }
      : id === 'qruCaptureCanvas' ? {} : null,
    createElement: () => ({}), head: { appendChild() {} }
  };
  vm.runInNewContext(source, {
    window: { NEXUS }, NEXUS, document, performance: { now: () => 500 },
    requestAnimationFrame() {}
  });
  return { qr, pending, ui };
}

test('late live results cannot add codes or unlock a newer frame', async () => {
  const { qr, pending } = setup();
  await qr.startCamera();
  qr._scanLoop();
  await qr.startCamera();
  qr._scanLoop();
  pending[0]([{ uid: 'old' }]);
  await new Promise(setImmediate);
  assert.equal(qr._alObservedUids.size, 0);
  assert.equal(qr._scanBusy, true);
  pending[1]([]);
  await new Promise(setImmediate);
  assert.equal(qr._scanBusy, false);
});

test('repeated lock requests only decode once', async () => {
  const { qr, pending } = setup();
  await qr.startCamera();
  qr._alBestSnapCanvas = { width: 640, height: 480 };
  const first = qr._freezeToResultsView();
  const second = qr._freezeToResultsView();
  assert.equal(pending.length, 1);
  pending[0]([]);
  await Promise.all([first, second]);
});

test('a cancelled deep scan cannot affect the next results or loading indicator', async () => {
  const { qr, pending, ui } = setup();
  await qr.startCamera();
  const first = qr._freezeToResultsView();
  await qr.startCamera();
  assert.equal(ui.loading, 0);
  const second = qr._freezeToResultsView();
  pending[0]([{ uid: 'old' }]);
  await first;
  assert.equal(qr._detectedItems.length, 0);
  assert.equal(ui.messages.length, 0);
  assert.equal(ui.loading, 1);
  pending[1]([{ uid: 'new' }, { uid: 'another' }]);
  await second;
  assert.equal(qr._detectedItems.length, 2);
  assert.equal(ui.messages.length, 1);
  assert.equal(ui.loading, 0);
});
