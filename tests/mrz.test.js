'use strict';
// Passport MRZ parsing (visa application auto-fill): a misread check digit must never produce
// silently-wrong applicant data, so every case here either gets the exact right answer or null.
const test = require('node:test');
const assert = require('node:assert');
const mrz = require('../server/lib/mrz');

// The standard ICAO Doc 9303 TD3 specimen (fictitious country code UTO = "Utopia").
const ICAO_L1 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<';
const ICAO_L2 = 'L898902C36UTO7408122F1204159ZE184226B<<<<<10';

test('mrz: parses the ICAO specimen exactly', () => {
  const p = mrz.parseTD3(ICAO_L1, ICAO_L2);
  assert.ok(p);
  assert.strictEqual(p.passportNumber, 'L898902C3');
  assert.strictEqual(p.fullName, 'ANNA MARIA ERIKSSON');
  assert.strictEqual(p.surname, 'ERIKSSON');
  assert.strictEqual(p.givenNames, 'ANNA MARIA');
  assert.strictEqual(p.birthDate, '1974-08-12');
  assert.strictEqual(p.sex, 'F');
  assert.strictEqual(p.expiryDate, '2012-04-15');
});

test('mrz: maps a real alpha-3 nationality to this site\'s alpha-2 codes', () => {
  const l1 = 'P<PAKKHAN<<MUHAMMAD<ALI<<<<<<<<<<<<<<<<<<<<<';
  const l2 = 'AB123456<4PAK9005156M3001019<<<<<<<<<<<<<<<<';
  const p = mrz.parseTD3(l1, l2);
  assert.ok(p);
  assert.strictEqual(p.nationality, 'PK');
  assert.strictEqual(p.issuingCountry, 'PK');
  assert.strictEqual(p.passportNumber, 'AB123456');
  assert.strictEqual(p.birthDate, '1990-05-15');
  assert.strictEqual(p.expiryDate, '2030-01-01');
  assert.strictEqual(p.sex, 'M');
});

test('mrz: a wrong check digit is rejected, not guessed', () => {
  const corrupted = ICAO_L2.slice(0, 9) + '9' + ICAO_L2.slice(10); // flips the passport-number check digit
  assert.strictEqual(mrz.parseTD3(ICAO_L1, corrupted), null);
});

test('mrz: rejects lines of the wrong shape', () => {
  assert.strictEqual(mrz.parseTD3('too short', ICAO_L2), null);
  assert.strictEqual(mrz.parseTD3(ICAO_L1, 'A<UTO<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<'), null); // doesn't start with P
  assert.strictEqual(mrz.parseTD3(ICAO_L1.toLowerCase(), ICAO_L2), null); // MRZ is upper-case only
});

test('mrz: findAndParse locates the MRZ among other OCR text', () => {
  const text = `REPUBLIC OF UTOPIA\nPASSPORT\nSurname ERIKSSON\nGiven names ANNA MARIA\n${ICAO_L1}\n${ICAO_L2}\n`;
  const p = mrz.findAndParse(text);
  assert.ok(p);
  assert.strictEqual(p.passportNumber, 'L898902C3');
});

test('mrz: findAndParse returns null for ordinary text with no MRZ', () => {
  assert.strictEqual(mrz.findAndParse('Just some unrelated document text.\nWith a second line.'), null);
  assert.strictEqual(mrz.findAndParse(''), null);
});
