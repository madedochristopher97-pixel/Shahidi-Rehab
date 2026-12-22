'use strict';

// Email through Resend (https://resend.com). Locally, without RESEND_API_KEY, messages are written
// to STORIES_DEV_DIR/outbox as .html files instead of being sent.

const fs = require('fs');
const path = require('path');
const { escapeHtml } = require('./http');

const MODERATOR = () => process.env.MODERATOR_EMAIL || 'restoracentreforrecovery@gmail.com';
const FROM = () => process.env.MAIL_FROM || 'Restora Stories <stories@restorarehabcenter.com>';

async function sendMail({ to, subject, html, text, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (!process.env.STORIES_DEV_DIR) throw new Error('RESEND_API_KEY is not set; email not sent: ' + subject);
    const dir = path.join(process.env.STORIES_DEV_DIR, 'outbox');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, Date.now() + '-' + subject.replace(/[^a-z0-9]+/gi, '-').slice(0, 60) + '.html');
    fs.writeFileSync(file, '<!-- to: ' + to + ' -->\n' + html);
    console.log('[mail] (dev) ' + subject + ' -> ' + to + ' saved to ' + file);
    return { id: 'dev' };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM(), to: [to], subject, html, text, reply_to: replyTo || undefined }),
  });
  if (!res.ok) throw new Error('Resend failed: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 300));
  return res.json();
}

// Plain, table-free layout that reads well in Gmail on a phone.
function layout(title, bodyHtml) {
  return '<!doctype html><html><body style="margin:0;background:#f2f1ec;font-family:Arial,Helvetica,sans-serif;color:#14222f">' +
    '<div style="max-width:560px;margin:0 auto;padding:28px 20px">' +
    '<p style="margin:0 0 18px;font-size:14px;color:#4a5d6d">Restora Centre for Recovery</p>' +
    '<div style="background:#ffffff;border-radius:14px;padding:26px 24px">' +
    '<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:normal;font-size:24px;line-height:1.25;color:#00335e">' + escapeHtml(title) + '</h1>' +
    bodyHtml + '</div></div></body></html>';
}

function button(href, label) {
  return '<p style="margin:22px 0"><a href="' + escapeHtml(href) + '" style="display:inline-block;background:#00335e;color:#ffffff;' +
    'text-decoration:none;padding:14px 22px;border-radius:999px;font-size:16px;font-weight:bold">' + escapeHtml(label) + '</a></p>';
}

function para(text, style) {
  return '<p style="margin:0 0 12px;font-size:16px;line-height:1.55;' + (style || '') + '">' + escapeHtml(text).replace(/\n/g, '<br>') + '</p>';
}

module.exports = { sendMail, layout, button, para, MODERATOR };
