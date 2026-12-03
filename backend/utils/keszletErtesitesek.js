const AlkatreszModel = require('../models/Alkatresz');
const KeszletErtesitesModel = require('../models/KeszletErtesites');
const { emailKuldes, oldalUrl } = require('./email');
const { alkatreszSlug } = require('./slug');

const arFormatum = new Intl.NumberFormat('hu-HU');
const EMAIL_MINTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// a beírt e-mail cím ellenőrzése, a tisztított címet adja vissza (vagy null-t, ha rossz)
const emailTisztitasa = (nyers) => {
    if (typeof nyers !== 'string') {
        return null;
    }
    const email = nyers.trim().toLowerCase();
    if (email.length > 120 || !EMAIL_MINTA.test(email)) {
        return null;
    }
    return email;
};

// Ha egy termék újra kapható lett, szólunk mindenkinek, aki kérte.
// Bármikor meg lehet hívni (készlet módosítás, lemondott rendelés után):
// ha nincs készlet vagy nincs feliratkozó, nem csinál semmit.
const ujraKaphatoErtesites = async (alkatreszIdk) => {
    try {
        for (const id of alkatreszIdk) {
            const alkatresz = await AlkatreszModel.findById(id).select('nev gyarto keszlet lathato aktualisAr');
            if (!alkatresz || !alkatresz.lathato || alkatresz.keszlet <= 0) {
                continue;
            }

            // Egyenként vesszük ki és töröljük a feliratkozásokat.
            // Így ha két kérés egyszerre futna, akkor sem kap senki két levelet.
            let feliratkozas = await KeszletErtesitesModel.findOneAndDelete({ alkatresz: alkatresz._id });
            while (feliratkozas) {
                const sorok = [
                    'Kedves Vásárlónk!',
                    '',
                    'Újra kapható a termék, amelyről értesítést kértél:',
                    '',
                    alkatresz.gyarto + ' ' + alkatresz.nev + ' – ' + arFormatum.format(alkatresz.aktualisAr) + ' Ft',
                    oldalUrl() + '/alkatreszek/' + alkatreszSlug(alkatresz),
                    '',
                    'A készlet korlátozott, és nem tudjuk lefoglalni neked, ezért érdemes hamar megrendelni.',
                    'Ezt az egyszeri értesítést a termék oldalán kérted. Ha nem te voltál, nincs teendőd, több levelet nem küldünk.',
                ];
                await emailKuldes({
                    cimzett: feliratkozas.email,
                    targy: 'Újra kapható: ' + alkatresz.nev,
                    szoveg: sorok.join('\n'),
                });
                feliratkozas = await KeszletErtesitesModel.findOneAndDelete({ alkatresz: alkatresz._id });
            }
        }
    } catch (error) {
        console.error('Készlet értesítés sikertelen: ' + error.message);
    }
};

module.exports = { emailTisztitasa, ujraKaphatoErtesites };
