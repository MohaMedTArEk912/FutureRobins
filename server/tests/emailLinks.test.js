import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import nodemailer from 'nodemailer';
import { buildAppLink, resolvePublicAppOrigin } from '../utils/appLinks.js';

const publicOrigin = 'https://quiz-platform-mt.vercel.app';
const production = { NODE_ENV: 'production', CLIENT_URL: publicOrigin };
const learner = 'fixture+student@example.com';
const sample = { email: learner, name: 'Fixture Learner' };
const sent = [];
let accept = true;
let mail;
const touched = [
  'NODE_ENV', 'APP_URL', 'FRONTEND_URL', 'CLIENT_URL', 'GMAIL_USER', 'GMAIL_APP_PASSWORD',
  'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'
];
const preTestEnv = new Map(touched.map(key => [key, process.env[key]]));
const originalCreateTransport = nodemailer.createTransport;

before(async () => {
  for (const key of touched) delete process.env[key];
  Object.assign(process.env, production, {
    APP_URL: 'http://localhost:5173', // a stale dev env must not mask CLIENT_URL
    GMAIL_USER: 'fixture-sender@example.com',
    GMAIL_APP_PASSWORD: 'fixture-no-real-smtp'
  });
  nodemailer.createTransport = () => ({
    async sendMail(message) {
      sent.push(message);
      return { messageId: 'fixture-only', accepted: accept ? [message.to] : [], rejected: accept ? [] : [message.to] };
    }
  });
  mail = await import('../services/emailService.js');
});

after(() => {
  nodemailer.createTransport = originalCreateTransport;
  for (const [key, value] of preTestEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const href = (url) => url.replaceAll('&', '&amp;');
async function verifyMail(send, expectedLinks) {
  const start = sent.length;
  const result = await send();
  assert.equal(result.status, 'sent');
  assert.equal(sent.length, start + 1);
  const message = sent.at(-1);
  for (const link of expectedLinks) {
    assert.ok(message.html.includes(`href="${href(link)}"`), `HTML did not contain ${link}`);
    assert.ok(message.text.includes(link), `Plain text did not contain ${link}`);
  }
  assert.doesNotMatch(message.html, /localhost|127\.0\.0\.1/);
  assert.doesNotMatch(message.text, /localhost|127\.0\.0\.1/);
}

test('canonical app origin is configured, stable across previews, and local only for development', () => {
  assert.equal(resolvePublicAppOrigin(production), publicOrigin);
  assert.equal(resolvePublicAppOrigin({ ...production, APP_URL: 'http://localhost:5173' }), publicOrigin);
  assert.equal(resolvePublicAppOrigin({ ...production, APP_URL: ' https://class.example.org/ ' }), 'https://class.example.org');
  assert.equal(resolvePublicAppOrigin({ NODE_ENV: 'production', APP_URL: 'invalid', VERCEL_URL: 'preview.vercel.app' }), publicOrigin);
  assert.equal(resolvePublicAppOrigin({ VERCEL_ENV: 'preview', VERCEL_PROJECT_PRODUCTION_URL: 'class.example.org' }), 'https://class.example.org');
  assert.equal(resolvePublicAppOrigin({ NODE_ENV: 'development', APP_URL: 'http://127.0.0.1:4173/' }), 'http://127.0.0.1:4173');
  assert.equal(mail.getAppBaseUrl({ headers: { origin: 'https://example.org' } }), publicOrigin);
});

test('app links keep deep paths and queries; only alert templates opt in to external HTTPS', () => {
  const path = '/quiz/pictoblox-s02-loops-variables-quiz?class=fixture&page=2';
  assert.equal(buildAppLink(path, {}, production), publicOrigin + path);
  assert.equal(buildAppLink(`http://localhost:5173${path}`, {}, production), publicOrigin + path);
  assert.equal(buildAppLink('https://quiz-platform-dun.vercel.app/tracks', {}, production), publicOrigin + '/tracks');
  assert.equal(buildAppLink('https://example.org/guide', {}, production), publicOrigin + '/');
  assert.equal(buildAppLink('https://example.org/guide', { allowExternal: true }, production), 'https://example.org/guide');
  assert.equal(buildAppLink('//example.org/example', { fallback: '/daily', allowExternal: true }, production), publicOrigin + '/daily');
  assert.equal(buildAppLink('mailto:help@example.org', {}, production), publicOrigin + '/');
});

test('welcome, homework, alerts, verification and password-reset templates agree in HTML and plain text', async () => {
  await verifyMail(() => mail.sendWelcomeEmail(sample), [publicOrigin + '/']);
  const homework = '/quiz/pictoblox-s02-loops-variables-quiz?class=fixture&lesson=2';
  await verifyMail(() => mail.sendHomeworkAlertEmail({ ...sample, actionPath: homework }), [publicOrigin + homework]);
  await verifyMail(() => mail.sendGeneralAlertEmail({ ...sample, link: 'https://example.org/class-notes' }), ['https://example.org/class-notes']);
  const verification = `/register?email=${encodeURIComponent(learner)}&token=fixture-only`;
  await verifyMail(() => mail.sendRegistrationVerificationEmail({ ...sample, otp: '123456', verifyUrl: publicOrigin + verification }), [publicOrigin + verification]);
  const recovery = `/forgot-password?email=${encodeURIComponent(learner)}&code=654321`;
  await verifyMail(() => mail.sendPasswordResetEmail({ ...sample, resetCode: '654321' }), [publicOrigin + recovery]);
});

test('track and tournament invites, daily challenge mail, and unsubscribe use the public app', async () => {
  await verifyMail(() => mail.sendTrackApprovalEmail(sample), [publicOrigin + '/tracks']);
  await verifyMail(() => mail.sendClanInviteEmail(sample), [publicOrigin + '/clans']);
  await verifyMail(() => mail.sendTournamentInviteEmail({ ...sample, tournamentId: 'fixture/id' }), [publicOrigin + '/tournaments?invite=fixture%2Fid']);
  const unsubscribe = publicOrigin + '/api/newsletter/unsubscribe?email=' + encodeURIComponent(learner) + '&token=fixture';
  await verifyMail(() => mail.sendWeeklyChallengeWelcomeEmail({ ...sample, unsubscribeToken: 'fixture' }), [publicOrigin + '/daily', unsubscribe]);
  await verifyMail(() => mail.sendChallengeDropBroadcastEmail({ ...sample, challengeUrl: '/daily?fixture=1', unsubscribeToken: 'fixture' }), [publicOrigin + '/daily?fixture=1', unsubscribe]);
});

test('mail transport does not claim success for invalid, rejected, or unconfigured recipients', async () => {
  const start = sent.length;
  assert.equal((await mail.sendWelcomeEmail({ email: 'not-an-email' })).status, 'skipped_undeliverable');
  assert.equal(sent.length, start);
  accept = false;
  try {
    const result = await mail.sendWelcomeEmail(sample);
    assert.equal(result.success, false);
    assert.equal(result.status, 'failed');
  } finally {
    accept = true;
  }
  const key = process.env.GMAIL_APP_PASSWORD;
  delete process.env.GMAIL_APP_PASSWORD;
  try {
    await mail.getTransporter(true);
    const result = await mail.sendWelcomeEmail(sample);
    assert.equal(result.success, false);
    assert.equal(result.status, 'failed');
  } finally {
    process.env.GMAIL_APP_PASSWORD = key;
  }
});

test('old app links preserve their destination on the Quiz Platform domain', () => {
  assert.equal(buildAppLink('https://futurerobins.vercel.app/tracks?topic=js#start', {}, production), publicOrigin + '/tracks?topic=js#start');
});
