// Mutációs tesztelés (Stryker): npm run test:mutacios
// A Stryker apró hibákat tesz a kódba (pl. < helyett <=, true helyett false), és lefuttatja rá a teszteket.
// Ha egy teszt elbukik, a hibát "elkapták" (killed); ha minden teszt átmegy, a hiba "túlélt" (survived),
// vagyis ott a teszt nem ellenőriz elég alaposan.
export default {
    testRunner: 'vitest',
    plugins: ['@stryker-mutator/vitest-runner'],
    // csak a lib mappát vizsgáljuk, mert a unit tesztek ezt tesztelik;
    // a ceg.js és az autoValasztasiLehetosegek.js csak állandó adatot tartalmaz (logika nincs benne)
    mutate: [
        'src/lib/**/*.{js,jsx}',
        '!src/lib/**/*.test.{js,jsx}',
        '!src/lib/ceg.js',
        '!src/lib/autoValasztasiLehetosegek.js',
    ],
    vitest: { configFile: 'vite.config.js' },
    coverageAnalysis: 'perTest',
    reporters: ['clear-text', 'progress', 'html'],
    htmlReporter: { fileName: 'reports/mutacios/index.html' },
    tempDirName: '.stryker-tmp',
    thresholds: { high: 80, low: 60, break: null },
};
