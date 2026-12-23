'use strict';

// A plain standalone page for the review and remove links (no site header: these are tools, not content).

const { escapeHtml } = require('./http');

function page(title, inner) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="robots" content="noindex, nofollow"><title>' + escapeHtml(title) + ' | Restora</title>' +
    '<link rel="icon" type="image/svg+xml" href="/images/icon-blue.svg"><style>' + CSS + '</style></head><body><main>' +
    '<p class="brand"><img src="/images/logo-blue.svg" alt="Restora Centre for Recovery" width="152" height="46"></p>' +
    inner + '</main></body></html>';
}

const CSS = [
  '*{box-sizing:border-box}body{margin:0;background:#f2f1ec;color:#14222f;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}',
  'main{max-width:680px;margin:0 auto;padding:28px 20px 64px}.brand{margin:0 0 20px}',
  '.card{background:#fff;border-radius:16px;padding:24px;margin:0 0 18px}',
  'h1{font-family:Georgia,serif;font-weight:normal;color:#00335e;font-size:28px;line-height:1.2;margin:0 0 12px}',
  'h2{font-size:13px;letter-spacing:.05em;text-transform:uppercase;color:#3f7b45;margin:22px 0 4px}',
  '.quote{font-family:Georgia,serif;font-size:22px;line-height:1.35;color:#00335e;margin:0 0 14px}',
  '.meta{font-size:15px;color:#4a5d6d;margin:0}.meta b{color:#14222f;font-weight:600}',
  '.photo{width:100%;max-height:420px;object-fit:cover;border-radius:12px;margin:0 0 16px;display:block}',
  '.status{display:inline-block;font-size:14px;font-weight:600;padding:4px 12px;border-radius:999px;background:#e8eff5;color:#00335e;margin:0 0 14px}',
  '.status.published{background:#eaf3ea;color:#326a38}.status.declined,.status.removed{background:#f6e7e4;color:#8a2f1d}',
  '.note{background:#eaf3ea;color:#1f4d24;border-radius:12px;padding:14px 16px;margin:0 0 18px}',
  'form{margin:0}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}',
  'button{font:inherit;font-weight:600;border:0;border-radius:999px;padding:13px 22px;cursor:pointer;min-height:48px}',
  '.primary{background:#00335e;color:#fff}.secondary{background:#fff;color:#00335e;box-shadow:inset 0 0 0 1.5px #00335e}',
  '.danger{background:#fff;color:#8a2f1d;box-shadow:inset 0 0 0 1.5px #c9877a}',
  'label.check{display:flex;gap:10px;align-items:flex-start;margin-top:14px;font-size:15px}label.check input{width:20px;height:20px;margin-top:2px}',
  'a{color:#00335e}.small{font-size:14px;color:#4a5d6d}',
].join('');

module.exports = { page };
