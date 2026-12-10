const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(`${__dirname}/rewardCredit.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(compiled, { exports: mod.exports, module: mod, Date, Number, Math, parseInt });
const m = mod.exports;
const brand = (consent) => ({ name: 'Rehearsal Brand', slug: 'rehearsal-brand', accent_color: null, link: null, story: null, consent });

test('list eyebrow checks the tile panel without changing the stage eyebrow', () => {
  assert.equal(m.eyebrowColorOn('#EE4485', '#252523'), '#96968E');
  assert.equal(m.eyebrowColorOn('#FFFFFF', '#252523'), '#FFFFFF');
  assert.equal(m.eyebrowColorOn(null, '#252523'), '#96968E');
  assert.equal(m.stageEyebrowColor('#EE4485'), '#EE4485');
});

test('kind labels are the three allowed ones', () =>
  assert.deepEqual({ ...m.CREDIT_KIND_LABELS }, { everyday: 'SPOTLIGHT', official: 'OFFICIAL', direct: 'SPONSORED' }));
test('everyday credit', () => assert.equal(m.creditName('everyday', null), "Members' everyday shopping"));
test('official credit', () => assert.equal(m.creditName('official', null), 'NCTR Alliance'));
test('direct credit names the brand with consent', () => assert.equal(m.creditName('direct', brand(true)), 'Rehearsal Brand'));
test('direct credit without consent shows no credit', () => assert.equal(m.creditName('direct', brand(false)), null));
test('direct without consent shows no kind label and no brand', () => {
  assert.equal(m.creditKindLabel('direct', brand(false)), null);
  assert.equal(m.brandIsShown('direct', brand(false)), false);
});
test('no credit kind shows no credit', () => assert.equal(m.creditName(null, brand(true)), null));
test('statuses join in status order', () => assert.equal(m.joinStatuses(['diamond', 'gold', 'platinum']), 'Gold, Platinum and Diamond'));
test('two statuses', () => assert.equal(m.joinStatuses(['silver', 'gold']), 'Silver and Gold'));
test('one status', () => assert.equal(m.joinStatuses(['diamond']), 'Diamond'));
test('early window runs only before the date', () => {
  const now = Date.parse('2026-12-08T00:00:00Z');
  assert.equal(m.earlyWindowOpen('2026-12-22T00:00:00Z', ['gold'], now), true);
  assert.equal(m.earlyWindowOpen('2026-12-01T00:00:00Z', ['gold'], now), false);
  assert.equal(m.earlyWindowOpen('2026-12-22T00:00:00Z', [], now), false);
  assert.equal(m.earlyWindowOpen(null, ['gold'], now), false);
});
test('cost wording', () => {
  assert.equal(m.costLabel(0), 'costs no Claims');
  assert.equal(m.costLabel(1), '1 Claim');
  assert.equal(m.costLabel(5), '5 Claims');
});
test('availability line', () => {
  assert.equal(m.availabilityLine(1, 0), '1 available · costs no Claims');
  assert.equal(m.availabilityLine(null, 5), '5 Claims');
});
test('not open yet, with and without a date', () => {
  assert.equal(m.notOpenYetText('2026-12-22T12:00:00Z'), "This reward isn't open for claims yet. It opens on December 22, 2026.");
  assert.equal(m.notOpenYetText(null), "This reward isn't open for claims yet.");
});
test('status gate', () => {
  assert.equal(m.belowStatusGate('bronze', 'silver'), true);
  assert.equal(m.belowStatusGate('gold', 'silver'), false);
  assert.equal(m.belowStatusGate(null, 'bronze'), true);
  assert.equal(m.belowStatusGate(null, null), false);
});

const area = (o) => m.claimAreaState({ preview: false, stock: null, opensToAllAt: null, earlyStatuses: [], belowGate: false, signedIn: true, balanceKnown: true, balance: 5, price: 5, now: Date.parse('2026-12-08T00:00:00Z'), ...o });
test('claim area: sold out comes first', () => assert.equal(area({ stock: 0, balance: 0 }), 'sold_out'));
test('claim area: balance below the charge shows no button', () => assert.equal(area({ balance: 4 }), 'needs_claims'));
test('claim area: enough Claims shows the button', () => assert.equal(area({}), 'claim'));
test('claim area: signed out always gets the button', () => assert.equal(area({ signedIn: false, balance: 0, belowGate: true }), 'claim'));
test('claim area: balance not read yet does not refuse', () => assert.equal(area({ balanceKnown: false, balance: 0 }), 'claim'));
test('claim area: future date with no early statuses shows the date, no button', () =>
  assert.equal(area({ opensToAllAt: '2026-12-22T00:00:00Z' }), 'opens_on'));
test('claim area: future date with early statuses keeps the button', () =>
  assert.equal(area({ opensToAllAt: '2026-12-22T00:00:00Z', earlyStatuses: ['gold'] }), 'claim'));
test('claim area: a past date no longer applies', () => assert.equal(area({ opensToAllAt: '2026-12-01T00:00:00Z' }), 'claim'));
test('claim area: member below the status gate', () => assert.equal(area({ belowGate: true }), 'gated'));
test('needs Claims wording', () => {
  assert.equal(m.needsClaimsLine(20, 5), 'Needs 20 Claims. You have 5.');
  assert.equal(m.needsClaimsLine(1, 0), 'Needs 1 Claim. You have 0.');
});
test('status gate wording', () => {
  assert.equal(m.statusGateLine('Silver', 'Gold', true), 'Your Gold status opens this.');
  assert.equal(m.statusGateLine('Silver', 'Bronze', false), 'Opens at Silver.');
  assert.equal(m.statusGateLine('Silver', null, false), 'Opens at Silver.');
});
test('official headline drops the leading NCTR', () => {
  assert.equal(m.officialHeadline('NCTR Hoodie'), 'Hoodie');
  assert.equal(m.officialHeadline('Snapback'), 'Snapback');
});
test('eyebrow takes the accent only at 4.5:1 on the page', () => {
  assert.equal(m.eyebrowColor('#7A8FA6'), '#7A8FA6');
  assert.equal(m.eyebrowColor('#5A5A58'), '#A3A3A0');
  assert.equal(m.eyebrowColor(null), '#A3A3A0');
  assert.ok(m.contrastRatio('#A3A3A0', '#0D0D0D') >= 4.5);
  assert.ok(m.contrastRatio('#8A8A88', '#131313') >= 4.5);
});

// List card (slice B)
const line = (o) => m.tileStateLine({ stock: null, claimLimit: null, totalClaims: 0, opensToAllAt: null, earlyStatuses: [], gate: null, signedIn: true, statusKnown: true, memberStatus: 'gold', now: Date.parse('2026-12-08T00:00:00Z'), ...o });
test('card: all claimed at zero stock', () => assert.equal(line({ stock: 0, gate: 'diamond' }), 'All claimed.'));
test('card: all claimed when the claim limit is reached', () => assert.equal(line({ claimLimit: 3, totalClaims: 3 }), 'All claimed.'));
test('card: stock not tracked and limit not reached show nothing', () => assert.equal(line({ claimLimit: 3, totalClaims: 2 }), null));
test('card: early window names the statuses', () =>
  assert.equal(line({ opensToAllAt: '2026-12-22T00:00:00Z', earlyStatuses: ['diamond', 'gold', 'platinum'], gate: 'diamond' }), 'Open to Gold, Platinum and Diamond now.'));
test('card: signed out sees the status gate', () => assert.equal(line({ gate: 'bronze', signedIn: false, memberStatus: null }), 'Opens at Bronze.'));
test('card: below the gate sees it, at or above sees nothing', () => {
  assert.equal(line({ gate: 'silver', memberStatus: 'bronze' }), 'Opens at Silver.');
  assert.equal(line({ gate: 'silver', memberStatus: null }), 'Opens at Silver.');
  assert.equal(line({ gate: 'silver', memberStatus: 'silver' }), null);
  assert.equal(line({ gate: 'silver', memberStatus: 'gold' }), null);
});
test('card: no line is guessed while status loads', () => assert.equal(line({ gate: 'silver', statusKnown: false, memberStatus: null }), null));
test('card: kind label; direct needs its brand', () => {
  assert.equal(m.tileKindLabel('official', true), 'OFFICIAL');
  assert.equal(m.tileKindLabel('everyday', false), 'SPOTLIGHT');
  assert.equal(m.tileKindLabel('direct', false), null);
  assert.equal(m.tileKindLabel('direct', true), 'SPONSORED');
  assert.equal(m.tileKindLabel(null, true), null);
});
test('card: Claims count', () => {
  assert.equal(m.claimsCount(5), '5 Claims');
  assert.equal(m.claimsCount(1), '1 Claim');
  assert.equal(m.claimsCount(0), '0 Claims');
});

// Listing window (same rule as get_rewards_list)
const NOW = Date.parse('2026-12-08T12:00:00Z');
test('list: no dates is listed', () => assert.equal(m.isListedNow(null, null, NOW), true));
test('list: not listed before publish_at, listed from it', () => {
  assert.equal(m.isListedNow('2026-12-09T00:00:00Z', null, NOW), false);
  assert.equal(m.isListedNow('2026-12-08T12:00:00Z', null, NOW), true);
});
test('list: listed until unpublish_at, not at or after it', () => {
  assert.equal(m.isListedNow(null, '2026-12-09T00:00:00Z', NOW), true);
  assert.equal(m.isListedNow(null, '2026-12-08T12:00:00Z', NOW), false);
  assert.equal(m.isListedNow('2026-12-01T00:00:00Z', '2026-12-07T00:00:00Z', NOW), false);
});

// Reward page, split design: stage eyebrow and claim button colour
const joined = (o = {}) => ({ name: 'Joined Brand', slug: 'joined-brand', accent_color: '#7A8FA6', link: null, story: null, consent: true, hidden: false, ...o });
const alliance = { name: 'NCTR Alliance', slug: 'nctr-alliance', accent_color: '#7A8FA6', link: null, story: null, consent: true, hidden: false };
test('stage eyebrow checks the accent against #1C1C1A and falls back to #96968E', () => {
  assert.equal(m.stageEyebrowColor('#7A8FA6'), '#7A8FA6');
  assert.equal(m.stageEyebrowColor('#5A5A58'), '#96968E');
  assert.equal(m.stageEyebrowColor(null), '#96968E');
  assert.ok(m.contrastRatio('#7A8FA6', '#1C1C1A') >= 4.5);
  assert.ok(m.contrastRatio('#5A5A58', '#1C1C1A') < 4.5);
});
test('the list eyebrow is unchanged: #0D0D0D and #A3A3A0', () => {
  assert.equal(m.eyebrowColor('#5A5A58'), '#A3A3A0');
  assert.equal(m.eyebrowColor(null), '#A3A3A0');
});
test('joined brand: consent, not hidden, not the Alliance', () => {
  assert.equal(m.isJoinedBrand(joined()), true);
  assert.equal(m.isJoinedBrand(joined({ hidden: true })), false);
  assert.equal(m.isJoinedBrand(joined({ consent: false })), false);
  assert.equal(m.isJoinedBrand(alliance), false);
  assert.equal(m.isJoinedBrand(joined({ hidden: undefined })), false);
  assert.equal(m.isJoinedBrand(null), false);
});
test('claim button a: joined brand, accent passes (#131313 on #7A8FA6 is 5.58:1): accent', () => {
  assert.ok(Math.abs(m.contrastRatio('#131313', '#7A8FA6') - 5.58) < 0.01);
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined()), '#7A8FA6');
});
test('claim button b: joined brand, accent fails (#131313 on #5A5A58 is 2.69:1): off-white', () => {
  assert.ok(Math.abs(m.contrastRatio('#131313', '#5A5A58') - 2.69) < 0.01);
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined({ accent_color: '#5A5A58' })), '#EDEDE6');
});
test('claim button c: spotlight (everyday) reward with a joined brand and a passing accent: off-white', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'everyday' }, joined()), '#EDEDE6'));
test('claim button d: official reward, brand nctr-alliance: off-white', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'official' }, alliance), '#EDEDE6'));
test('claim button: hidden brand: off-white', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined({ hidden: true })), '#EDEDE6'));
test('claim button: brand with consent false: off-white', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined({ consent: false })), '#EDEDE6'));
test('claim button: no brand, no accent, not a colour: off-white', () => {
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, null), '#EDEDE6');
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined({ accent_color: null })), '#EDEDE6');
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, joined({ accent_color: 'blue' })), '#EDEDE6');
});
test('split design text colours read at 4.5:1 on their backgrounds', () => {
  const pairs = [
    ['#EDEDE6', '#1C1C1A'], ['#C4C4BC', '#1C1C1A'], ['#96968E', '#1C1C1A'], ['#EDEDE6', '#252523'],
    ['#131313', '#EDEDE6'], ['#131313', '#F5F4F0'], ['#3D3D3A', '#F5F4F0'], ['#62625E', '#F5F4F0'],
    ['#131313', '#FCFBF8'], ['#3D3D3A', '#FCFBF8'], ['#62625E', '#FCFBF8'],
  ];
  for (const [fg, bg] of pairs) assert.ok(m.contrastRatio(fg, bg) >= 4.5, `${fg} on ${bg}`);
});

// Rad, the first joined brand (database change 0022)
const rad = (over = {}) => ({ name: 'Rad', slug: 'rad', accent_color: '#EE4485', link: 'https://rad.live', story: null, consent: true, hidden: false, ...over });
const radWithoutHidden = () => { const b = rad(); delete b.hidden; return b; };
test('brand page eyebrow', () => assert.equal(m.BRAND_PAGE_EYEBROW, 'BRAND ALLY'));
test('Rad accent: #131313 on #EE4485 is 5.13:1, and #EE4485 on the stage is 4.71:1', () => {
  assert.ok(Math.abs(m.contrastRatio('#131313', '#EE4485') - 5.13) < 0.01);
  assert.ok(Math.abs(m.contrastRatio('#EE4485', '#1C1C1A') - 4.71) < 0.01);
  assert.equal(m.stageEyebrowColor('#EE4485'), '#EE4485');
});
test('claim button: Rad as the page read returns it (hidden false): #EE4485', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, rad()), '#EE4485'));
test('claim button: Rad with hidden true: #EDEDE6', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, rad({ hidden: true })), '#EDEDE6'));
test('claim button: Rad with hidden absent: #EDEDE6', () =>
  assert.equal(m.claimButtonColour({ credit_kind: 'direct' }, radWithoutHidden()), '#EDEDE6'));
test('visit button: Rad: #EE4485', () => assert.equal(m.visitButtonColour(rad()), '#EE4485'));
test('visit button: joined brand whose accent fails 4.5:1 (#5A5A58): #EDEDE6', () =>
  assert.equal(m.visitButtonColour(rad({ accent_color: '#5A5A58' })), '#EDEDE6'));
test('visit button: no accent, or not a colour: #EDEDE6', () => {
  assert.equal(m.visitButtonColour(rad({ accent_color: null })), '#EDEDE6');
  assert.equal(m.visitButtonColour(rad({ accent_color: 'pink' })), '#EDEDE6');
  assert.equal(m.visitButtonColour(null), '#EDEDE6');
});
test('image fit: cover only when the reward says cover; every other value is contain', () => {
  assert.equal(m.imageFit('cover'), 'cover');
  assert.equal(m.imageFit('contain'), 'contain');
  for (const v of [null, undefined, '', 'Cover', 'fill', true]) assert.equal(m.imageFit(v), 'contain');
});
test('headline logo: a joined brand with a logo shows it', () =>
  assert.equal(m.headlineLogo(rad({ logo_url: 'https://x/rad-logo.svg' })), 'https://x/rad-logo.svg'));
test('headline logo: no logo, hidden, hidden not known, no consent, or the Alliance: the name stays in type', () => {
  assert.equal(m.headlineLogo(rad()), null);
  assert.equal(m.headlineLogo(rad({ logo_url: '  ' })), null);
  assert.equal(m.headlineLogo(rad({ logo_url: 'https://x/l.svg', hidden: true })), null);
  assert.equal(m.headlineLogo({ ...radWithoutHidden(), logo_url: 'https://x/l.svg' }), null);
  assert.equal(m.headlineLogo(rad({ logo_url: 'https://x/l.svg', consent: false })), null);
  assert.equal(m.headlineLogo(rad({ logo_url: 'https://x/l.svg', slug: 'nctr-alliance' })), null);
  assert.equal(m.headlineLogo(null), null);
});
test('joined brand: Rad yes; nctr-alliance and rehearsal-brand no', () => {
  assert.equal(m.isJoinedBrand(rad()), true);
  assert.equal(m.isJoinedBrand({ name: 'NCTR Alliance', slug: 'nctr-alliance', accent_color: null, link: null, story: null, consent: true, hidden: false }), false);
  assert.equal(m.isJoinedBrand({ name: 'Rehearsal Brand', slug: 'rehearsal-brand', accent_color: '#7A8FA6', link: 'https://nctr.live', story: null, consent: true, hidden: true }), false);
});
