// A jogosultsági szabályok önmagukban (az API-n keresztüli ellenőrzés az integracio/jogosultsagok.test.js-ben van).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { JOGOK, SZEREPKOROK, szerepkorJogai, vanJoga } = require('../utils/jogosultsagok');

test('ismeretlen jog vagy szerepkör: nincs jog', () => {
    assert.equal(vanJoga('admin', 'nincsIlyenJog'), false);
    assert.equal(vanJoga('hacker', 'kezelofelulet'), false);
    assert.equal(vanJoga(undefined, 'kezelofelulet'), false);
    assert.deepEqual(szerepkorJogai('hacker'), []);
});

test('a vásárlónak nincs munkatársi joga', () => {
    assert.deepEqual(szerepkorJogai('felhasznalo'), []);
});

test('az adminnak minden joga megvan', () => {
    assert.deepEqual(szerepkorJogai('admin'), Object.keys(JOGOK));
});

test('az értékesítő: kezel, de nem töröl, nem lát pénzügyet, nem kezel kupont, értékelést, felhasználót', () => {
    for (const jog of ['kezelofelulet', 'hirdetesSzerkesztes', 'erdeklodesKezeles', 'alkatreszSzerkesztes', 'rendelesKezeles']) {
        assert.equal(vanJoga('ertekesito', jog), true, jog);
    }
    for (const jog of ['hirdetesTorles', 'erdeklodesTorles', 'alkatreszTorles', 'penzugy', 'kuponKezeles', 'ertekelesKezeles', 'telephelyKezeles', 'felhasznaloKezeles']) {
        assert.equal(vanJoga('ertekesito', jog), false, jog);
    }
});

test('minden jognál csak létező szerepkör szerepel', () => {
    for (const jog in JOGOK) {
        for (const szerepkor of JOGOK[jog]) {
            assert.ok(SZEREPKOROK.includes(szerepkor), jog + ': ' + szerepkor);
        }
    }
    assert.deepEqual([...SZEREPKOROK].sort(), ['admin', 'ertekesito', 'felhasznalo']);
});
