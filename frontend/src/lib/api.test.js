import { describe, expect, it, vi } from 'vitest';
import { API_URL, apiKeres } from './api';

// kamu fetch válasz
const valasz = (status, torzs) => {
    return {
        ok: status >= 200 && status < 300,
        status: status,
        json: async () => {
            if (torzs === undefined) {
                throw new SyntaxError('nem JSON');
            }
            return torzs;
        },
    };
};

describe('apiKeres', () => {
    it('GET kérés a sütikkel együtt, a JSON választ adja vissza', async () => {
        const fetchMock = vi.fn().mockResolvedValue(valasz(200, { autok: [] }));
        vi.stubGlobal('fetch', fetchMock);

        const adat = await apiKeres('/autok');
        expect(adat).toEqual({ autok: [] });

        const [url, beallitasok] = fetchMock.mock.calls[0];
        expect(url).toBe(API_URL + '/autok');
        expect(beallitasok.credentials).toBe('include');
        expect(beallitasok.body).toBeUndefined();
        // törzs nélkül Content-Type fejléc sem kell (a mutációs teszt mutatta meg, hogy ezt nem ellenőriztük)
        expect(beallitasok.headers).toBeUndefined();
    });

    it('a törzset JSON-ként küldi, Content-Type fejléccel', async () => {
        const fetchMock = vi.fn().mockResolvedValue(valasz(201, { uzenet: 'ok' }));
        vi.stubGlobal('fetch', fetchMock);

        await apiKeres('/kosar', { method: 'POST', body: { tetelek: [] } });

        const beallitasok = fetchMock.mock.calls[0][1];
        expect(beallitasok.method).toBe('POST');
        expect(beallitasok.body).toBe('{"tetelek":[]}');
        expect(beallitasok.headers['Content-Type']).toBe('application/json');
    });

    it('hibás válasznál a szerver hibaüzenetével és a státusszal dob hibát', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(valasz(403, { hiba: 'Nincs jogosultságod.' })));

        await expect(apiKeres('/admin/autok')).rejects.toMatchObject({ message: 'Nincs jogosultságod.', status: 403 });
    });

    it('ha a hibás válasz nem JSON, a megadott alap üzenetet használja', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(valasz(502)));

        await expect(apiKeres('/autok', {}, 'Az autók betöltése nem sikerült.'))
            .rejects.toMatchObject({ message: 'Az autók betöltése nem sikerült.', status: 502 });
    });
});
