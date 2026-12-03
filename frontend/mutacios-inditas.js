// A mutációs tesztelés (Stryker) indítása: npm run test:mutacios
//
// Ugyanaz a gond, mint a vitest-inditas.js-nél: ha a VS Code terminálja kisbetűs meghajtóval (c:\...)
// nyitja meg a mappát, a Vitest nem találja a teszteket. Ezért nagybetűs meghajtóval indítjuk.
import { spawn } from 'node:child_process';

const mappa = process.cwd().replace(/^[a-z]:/, (meghajto) => meghajto.toUpperCase());

const stryker = spawn(process.execPath, ['node_modules/@stryker-mutator/core/bin/stryker.js', 'run', ...process.argv.slice(2)], {
    cwd: mappa,
    stdio: 'inherit',
});

stryker.on('exit', (kod) => {
    if (kod === null) {
        process.exit(1);
    }
    process.exit(kod);
});
